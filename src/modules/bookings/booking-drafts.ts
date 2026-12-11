import { BookingStatus, Prisma, RoleCode, UserStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../common/errors';
import { sendSuccess } from '../../common/responses';
import { generateOpaqueToken, hashToken } from '../../common/utils/token.util';
import { env } from '../../config/env';
import { prisma } from '../../config/database';
import { emailService } from '../../integrations/email/email.service';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authorizePermissions } from '../../middleware/authorize';
import { authRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validateRequest';
import { phoneField, registrationName } from '../auth/auth.validation';
import { lockBooking, readScheduleProposal, realDate, sessionWindow } from './bookings.coordination';
import { bookingsService, generateNextBookingNumber } from './bookings.service';

const draftFields = z.object({
  name: registrationName, email: z.string().trim().email().max(180).toLowerCase(), phone: phoneField,
  trainerProfileId: z.string().uuid().optional(),
  skillName: z.string().trim().min(1).max(120),
  preferredMode: z.enum(['ONLINE', 'OFFLINE']),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  applicantType: z.enum(['INDIVIDUAL', 'CORPORATE']),
  organizationName: z.string().trim().max(150).optional(),
  seatCount: z.number().int().min(1).max(500),
  message: z.string().trim().max(2000).optional(),
}).refine(d => d.applicantType === 'INDIVIDUAL' ? d.seatCount === 1 : d.seatCount >= 2,
  { message: 'Individual training requires one learner; Team training requires at least two', path: ['seatCount'] });
const ids = z.object({ id: z.string().uuid() });
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
const guestHash = (token: string) => hashToken('guest-booking:v1:' + token);
const draftInclude = { convertedBooking: { select: { id: true, bookingNumber: true } } } satisfies Prisma.ContactInquiryInclude;
const draftAllow = authorizePermissions('admin.bookings.assign');
const manualDraft = { source: 'TRAINER_BOOKING', subject: 'Admin-created booking draft' } as const;
const canViewInquiries = (user?: { permissions: string[] }) => Boolean(user?.permissions.includes('admin.inquiries.view'));
function requireDraftVisibility(row: { source: string; subject: string }, user?: { permissions: string[] }) {
  if (!canViewInquiries(user) && (row.source !== manualDraft.source || row.subject !== manualDraft.subject)) {
    throw new ForbiddenError('Public Inquiries access is required for this draft');
  }
}
const approveAllow = authorizePermissions('admin.bookings.confirm');
const invalidLink = () => new NotFoundError('This offer link is expired or no longer current. Ask the coordinator for a new link.');
const dateOnly = (value?: string) => { if (value) realDate(value); };

export async function lockDraft(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${id}, 524021))`;
}

export const adminBookingDraftsRouter = Router();

adminBookingDraftsRouter.get('/booking-drafts', draftAllow, asyncHandler(async (req, res) =>
  sendSuccess(res, await prisma.contactInquiry.findMany({
    where: {
      bookingDraft: { not: Prisma.DbNull }, convertedBooking: { is: null }, status: { not: 'ARCHIVED' },
      ...(canViewInquiries(req.user) ? {} : manualDraft),
    },
    orderBy: { updatedAt: 'desc' }, take: 100, include: draftInclude,
  }), 'Booking drafts loaded')));

adminBookingDraftsRouter.get('/booking-drafts/:id', draftAllow, validateRequest(z.object({ params: ids })),
  asyncHandler(async (req, res) => {
    const row = await prisma.contactInquiry.findUnique({ where: { id: String(req.params.id) }, include: draftInclude });
    if (!row) throw new NotFoundError('Inquiry or draft not found');
    requireDraftVisibility(row, req.user);
    return sendSuccess(res, row, 'Booking draft loaded');
  }));

adminBookingDraftsRouter.post('/bookings', draftAllow,
  validateRequest(z.object({ body: z.intersection(draftFields, z.object({
    inquiryId: z.string().uuid().optional(), draftId: z.string().uuid(),
  })) })), asyncHandler(async (req, res) => {
    const { inquiryId, draftId, ...fields } = req.body;
    const input = draftFields.parse(fields);
    dateOnly(input.preferredDate);
    const id = inquiryId ?? draftId;
    const draft = await prisma.$transaction(async tx => {
      await lockDraft(tx, id);
      const prior = await tx.contactInquiry.findUnique({ where: { id }, include: draftInclude });
      if (inquiryId && !prior) throw new NotFoundError('Inquiry not found');
      if (prior) requireDraftVisibility(prior, req.user);
      if (prior?.convertedBooking) return prior;
      if (prior?.status === 'ARCHIVED') throw new ConflictError('Reopen the archived inquiry before starting a booking');
      if (prior && prior.email.toLowerCase() !== input.email) {
        throw new ConflictError('The email on this inquiry or draft cannot be changed');
      }
      const skill = await tx.skill.findFirst({ where: { name: { equals: input.skillName, mode: 'insensitive' } }, select: { id: true, name: true } });
      if (!skill) throw new BadRequestError('Choose a skill from the catalog');
      if (input.trainerProfileId && !await tx.trainerSkill.findFirst({
        where: { trainerProfileId: input.trainerProfileId, skillId: skill.id, trainerProfile: {
          isPublished: true, accountStatus: 'APPROVED', profileApprovalStatus: 'APPROVED', user: { status: 'ACTIVE' },
        } }, select: { id: true },
      })) throw new BadRequestError('Choose a published trainer who teaches this skill');
      const draftData = { ...input, skillName: skill.name };
      if (prior) return tx.contactInquiry.update({ where: { id }, data: { bookingDraft: draftData }, include: draftInclude });
      return tx.contactInquiry.create({
        data: { id, ...manualDraft,
          name: input.name, email: input.email, phone: input.phone, message: input.message || '',
          trainingType: input.applicantType, learnersCount: input.seatCount, bookingDraft: draftData },
        include: draftInclude,
      });
    });
    return sendSuccess(res, draft, 'Booking draft saved', 201);
  }));

adminBookingDraftsRouter.post('/booking-drafts/:id/release', draftAllow,
  validateRequest(z.object({ params: ids })), asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const result = await prisma.$transaction(async tx => {
      await lockDraft(tx, id);
      const draft = await tx.contactInquiry.findUnique({ where: { id }, include: draftInclude });
      if (!draft || !draft.bookingDraft) throw new NotFoundError('Booking draft not found');
      requireDraftVisibility(draft, req.user);
      if (draft.convertedBooking) return draft.convertedBooking;
      if (draft.status === 'ARCHIVED') throw new ConflictError('Reopen the archived inquiry first');
      const input = draftFields.parse(draft.bookingDraft);
      if (!input.trainerProfileId) throw new ConflictError('Choose and save an eligible trainer before releasing the booking');
      const trainerSkill = await tx.trainerSkill.findFirst({ where: {
        trainerProfileId: input.trainerProfileId, skill: { name: { equals: input.skillName, mode: 'insensitive' } },
        trainerProfile: { isPublished: true, accountStatus: 'APPROVED', profileApprovalStatus: 'APPROVED', user: { status: 'ACTIVE' } },
      }, select: { id: true } });
      if (!trainerSkill) throw new ConflictError('The selected trainer no longer offers that skill');
      const person = await tx.user.findFirst({
        where: { email: { equals: input.email, mode: 'insensitive' } },
        select: { id: true, status: true, roleCode: true, emailVerifiedAt: true },
      });
      if (person?.roleCode && person.roleCode !== 'APPLICANT') {
        throw new ConflictError('That email belongs to a non-applicant account');
      }
      if (person && (person.status !== UserStatus.ACTIVE || !person.emailVerifiedAt)) {
        throw new ConflictError('This applicant already has an account but is not active and email verified');
      }
      // Required internal booking foreign key only. This contact has no profile, usable credentials, or login.
      const guest = !person ? await tx.user.create({
        data: { fullName: input.name, email: `guest-${id}@guest.invalid`, phone: input.phone, status: 'INACTIVE',
          passwordHash: 'NON_LOGIN_BOOKING_CONTACT', role: { connect: { code: RoleCode.APPLICANT } } },
        select: { id: true },
      }) : undefined;
      const booking = await tx.booking.create({
        data: {
          sourceInquiryId: id, guestBooking: Boolean(guest), bookingNumber: await generateNextBookingNumber(tx),
          applicantUserId: person?.id ?? guest!.id, requestedTrainerId: input.trainerProfileId,
          assignedTrainerId: input.trainerProfileId, trainerSkillId: trainerSkill.id,
          trainingMode: input.preferredMode, trainingType: input.applicantType === 'CORPORATE' ? 'GROUP' : 'ONE_TO_ONE',
          learnersCount: input.seatCount, coordinationMode: true, timeZone: 'Asia/Kolkata',
          learningGoals: input.message || null, ...(input.preferredDate ? { preferredDate: realDate(input.preferredDate) } : {}),
          status: BookingStatus.ASSIGNED_TO_TRAINER,
        },
        select: { id: true, bookingNumber: true },
      });
      await tx.bookingStatusHistory.create({ data: { bookingId: booking.id, actorUserId: req.user!.id,
        actorRole: RoleCode.ADMIN, toStatus: BookingStatus.ASSIGNED_TO_TRAINER,
        reason: 'Admin created the booking and allotted a trainer; no session time reserved' } });
      await tx.contactInquiry.update({ where: { id }, data: { status: 'CONVERTED' } });
      await tx.adminAuditLog.create({ data: { adminUserId: req.user!.id, targetEntity: 'ContactInquiry', targetId: id,
        action: 'INQUIRY_LINKED_TO_BOOKING', metadata: { bookingId: booking.id, guest: Boolean(guest) } } });
      return booking;
    });
    return sendSuccess(res, result, 'Booking is ready for time and fee coordination');
  }));

const approvalInclude = { sourceInquiry: { select: { email: true } },
  assignedTrainer: { select: { user: { select: { fullName: true } } } },
  trainerSkill: { select: { skill: { select: { name: true } } } } } satisfies Prisma.BookingInclude;
function currentOffer(row: Prisma.BookingGetPayload<{ include: typeof approvalInclude }>) {
  const proposal = readScheduleProposal(row.scheduleProposal);
  if (!row.guestBooking || row.status !== 'PENDING_ADMIN_CONFIRMATION' || proposal?.status !== 'PENDING' ||
      proposal.trainerId !== row.assignedTrainerId || proposal.timeZone !== row.timeZone ||
      proposal.applicantFee === undefined || !proposal.applicantCurrency ||
      row.adminQuotedFee === null || Number(row.adminQuotedFee) !== proposal.applicantFee ||
      row.adminQuotedCurrency !== proposal.applicantCurrency) throw invalidLink();
  return proposal;
}

adminBookingDraftsRouter.post('/bookings/:id/guest-approval/send', approveAllow,
  validateRequest(z.object({ params: ids, body: z.object({ proposalId: z.string().uuid() }) })),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const token = generateOpaqueToken(32), hash = guestHash(token);
    const email = await prisma.$transaction(async tx => {
      await lockBooking(tx, id);
      const row = await tx.booking.findUnique({ where: { id }, include: approvalInclude });
      if (!row) throw invalidLink();
      const offer = currentOffer(row);
      if (offer.id !== req.body.proposalId || !row.sourceInquiry?.email) throw invalidLink();
      if (row.guestApprovalExpiresAt && row.guestApprovalProposalId === offer.id &&
          row.guestApprovalExpiresAt.getTime() > Date.now() + 86400e3 - 60000) {
        throw new ConflictError('Wait a minute before sending another link for this proposal');
      }
      const ends = sessionWindow(offer.date, offer.startTime, offer.endTime, offer.timeZone);
      await tx.booking.update({ where: { id }, data: { guestApprovalTokenHash: hash, guestApprovalProposalId: offer.id,
        guestApprovalExpiresAt: new Date(Math.min(Date.now() + 86400e3, ends.from.getTime())) } });
      return row.sourceInquiry.email;
    });
    const url = new URL('/guest-booking-approval', env.FRONTEND_URL);
    // Fragment keeps the secret out of server navigation URLs and Referer headers.
    url.hash = new URLSearchParams({ token }).toString();
    const clearFailedLink = () => prisma.booking.updateMany({ where: { id, guestApprovalTokenHash: hash }, data: { guestApprovalTokenHash: null, guestApprovalProposalId: null, guestApprovalExpiresAt: null } });
    const delivery = await emailService.send({ to: email, subject: 'Review your Find MY Trainer booking offer',
      html: `<p><a href="${url.href}">Review the time and total fee</a>. No account is required.</p>`,
      text: `Review the time and total fee, without creating an account: ${url.href}`, templateKey: 'GUEST_BOOKING_OFFER' }).catch(async (err) => { await clearFailedLink(); throw err; });
    if (!delivery.delivered) {
      await clearFailedLink();
      throw new BadRequestError('The email provider did not accept the link. Retry when ready.');
    }
    await prisma.adminAuditLog.create({ data: { adminUserId: req.user!.id, action: 'GUEST_APPROVAL_LINK_SENT',
      targetEntity: 'Booking', targetId: id, metadata: { proposalId: req.body.proposalId } } });
    return sendSuccess(res, { loggedOnly: delivery.provider === 'console' }, 'Guest approval link processed');
  }));

adminBookingDraftsRouter.post('/bookings/:id/guest-approval/record', approveAllow, validateRequest(z.object({
  params: ids, body: z.object({ proposalId: z.string().uuid(), method: z.enum(['PHONE', 'EMAIL']),
    evidence: z.string().trim().min(10, 'Record what the guest agreed to').max(500) }),
})), asyncHandler(async (req, res) => sendSuccess(res,
  await bookingsService.decideSchedule(String(req.params.id), req.user!.id, req.body.proposalId, true,
    { method: req.body.method, evidence: req.body.evidence }),
  'Guest approval recorded')));

export const guestBookingRouter = Router();
guestBookingRouter.post('/offer', authRateLimiter, validateRequest(z.object({ body: z.object({ token: tokenSchema }) })),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const row = await prisma.booking.findUnique({ where: { guestApprovalTokenHash: guestHash(req.body.token) }, include: approvalInclude });
    if (!row || !row.guestApprovalExpiresAt || row.guestApprovalExpiresAt <= new Date()) throw invalidLink();
    const offer = currentOffer(row);
    if (offer.id !== row.guestApprovalProposalId) throw invalidLink();
    return sendSuccess(res, { bookingNumber: row.bookingNumber, trainer: row.assignedTrainer?.user.fullName,
      skill: row.trainerSkill.skill.name, mode: row.trainingMode, learners: row.learnersCount,
      date: offer.date, startTime: offer.startTime, endTime: offer.endTime, timeZone: offer.timeZone,
      fee: offer.applicantFee, currency: offer.applicantCurrency, proposalId: offer.id }, 'Current booking offer');
  }));
guestBookingRouter.post('/decision', authRateLimiter, validateRequest(z.object({ body: z.object({
  token: tokenSchema, proposalId: z.string().uuid(), accepted: z.boolean(),
}) })), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const hash = guestHash(req.body.token);
  const row = await prisma.booking.findUnique({ where: { guestApprovalTokenHash: hash },
    select: { id: true, applicantUserId: true } });
  if (!row) throw invalidLink();
  await bookingsService.decideSchedule(row.id, row.applicantUserId, req.body.proposalId, req.body.accepted, { hash });
  return sendSuccess(res, { accepted: req.body.accepted }, 'Guest response saved');
}));
