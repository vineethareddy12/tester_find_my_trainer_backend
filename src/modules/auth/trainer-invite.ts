import bcrypt from 'bcrypt';
import { Prisma, RoleCode, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { BadRequestError, ConflictError, NotFoundError } from '../../common/errors';
import { generateOpaqueToken, hashToken } from '../../common/utils/token.util';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { emailService } from '../../integrations/email/email.service';
import { phoneField, registrationName, strongPassword } from './auth.validation';
import { TRAINER_INVITE_PENDING_HASH } from './auth.constants';

export const trainerDraftSchema = z.object({ body: z.object({
  fullName: registrationName,
  email: z.string().trim().email('Enter a valid email address').max(254).toLowerCase(),
  phone: phoneField,
  headline: z.string().trim().min(3).max(160).optional(),
  primaryExpertise: z.string().trim().min(2).max(160).optional(),
  totalExperienceYears: z.number().int().min(0).max(60).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  expectedFee: z.number().finite().nonnegative().max(100000000).optional(),
  bio: z.string().trim().min(10).max(4000).optional(),
}).strict() });

export const acceptTrainerInviteSchema = z.object({ body: z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid invitation link'),
  newPassword: strongPassword.refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes'),
}) });

const inviteHash = (raw: string) => hashToken('trainer-invite:v1:' + raw);
const pending = { roleCode: RoleCode.TRAINER, status: UserStatus.PENDING_VERIFICATION,
  emailVerifiedAt: null, passwordHash: TRAINER_INVITE_PENDING_HASH };
const TTL = 24 * 60 * 60 * 1000;

export async function createTrainerDraft(input: z.infer<typeof trainerDraftSchema>['body'], adminUserId: string) {
  const { email, fullName, phone, totalExperienceYears, ...profile } = input;
  try {
    return await prisma.$transaction(async (tx) => {
      if (await tx.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } })) {
        throw new ConflictError('A user with this email already exists');
      }
      const draft = await tx.trainerProfile.create({
        data: {
          ...profile, totalExperienceYears: totalExperienceYears ?? 0,
          experienceProvided: totalExperienceYears !== undefined,
          user: { create: { email, fullName, phone, passwordHash: TRAINER_INVITE_PENDING_HASH,
            status: UserStatus.PENDING_VERIFICATION, role: { connect: { code: RoleCode.TRAINER } } } },
        },
        select: { id: true, isPublished: true, accountStatus: true, profileApprovalStatus: true },
      });
      await tx.adminAuditLog.create({ data: { adminUserId, action: 'TRAINER_DRAFT_CREATED', targetEntity: 'TrainerProfile', targetId: draft.id } });
      return draft;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('A user with this email already exists');
    }
    throw err;
  }
}

export async function sendTrainerInvite(trainerId: string, adminUserId: string) {
  const row = await prisma.trainerProfile.findUnique({
    where: { id: trainerId }, select: { user: { select: { id: true, email: true } } },
  });
  if (!row) throw new NotFoundError('Trainer not found');
  const raw = generateOpaqueToken(32);
  const tokenHash = inviteHash(raw);
  const now = Date.now();
  const saved = await prisma.user.updateMany({
    where: { id: row.user.id, ...pending, OR: [
      { verificationExpiresAt: null }, { verificationExpiresAt: { lte: new Date(now + TTL - 60_000) } },
    ] },
    data: { verificationTokenHash: tokenHash, verificationExpiresAt: new Date(now + TTL) },
  });
  if (!saved.count) throw new ConflictError('This trainer no longer needs an invite, or one was sent less than a minute ago.');
  const clearFailedInvite = () => prisma.user.updateMany({
    where: { id: row.user.id, verificationTokenHash: tokenHash, ...pending },
    data: { verificationTokenHash: null, verificationExpiresAt: null },
  });
  const url = new URL('/accept-trainer-invite', env.FRONTEND_URL);
  url.searchParams.set('token', raw);
  const delivery = await emailService.send({
    to: row.user.email, subject: 'Set up your Find MY Trainer account',
    html: `<p>You have been invited to set up your trainer account. <a href="${url.href}">Accept trainer invitation</a>. The link expires in 24 hours.</p>`,
    text: `Set up your trainer account: ${url.href}\nThis link expires in 24 hours.`,
    templateKey: 'TRAINER_INVITE',
  }).catch(async (err) => { await clearFailedInvite(); throw err; });
  if (!delivery.delivered) { await clearFailedInvite(); throw new BadRequestError('The email provider did not accept the invite. You can retry.'); }
  await prisma.adminAuditLog.create({ data: { adminUserId, action: 'TRAINER_INVITE_SENT', targetEntity: 'TrainerProfile', targetId: trainerId } });
  return { sent: true, loggedOnly: delivery.provider === 'console' };
}

export async function acceptTrainerInvite(token: string, password: string) {
  const verificationTokenHash = inviteHash(token);
  const where = () => ({ ...pending, verificationTokenHash, verificationExpiresAt: { gt: new Date() } });
  if (!await prisma.user.findFirst({ where: where(), select: { id: true } })) {
    throw new BadRequestError('Invite link is invalid, expired, or already used');
  }
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
  const result = await prisma.user.updateMany({
    where: where(), data: { passwordHash, status: UserStatus.ACTIVE, emailVerifiedAt: new Date(),
      verificationTokenHash: null, verificationExpiresAt: null, resetTokenHash: null, resetExpiresAt: null },
  });
  if (!result.count) throw new BadRequestError('Invite link is invalid, expired, or already used');
  return { accepted: true };
}
