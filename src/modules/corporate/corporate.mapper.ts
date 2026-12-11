import { Prisma } from '@prisma/client';
import { formatUtcDateOnly } from '../../common/utils/timezone.utils';
import {
  CorporateClientDto,
  CorporateQuotationDto,
  CorporateRequestDetailDto,
  CorporateRequestSummaryDto,
  CorporateShortlistDto,
  TrainerCorporateInquiryDto,
} from './corporate.dto';
import { QuotationLineItem } from './corporate.types';

export type CorporateClientRecord = Prisma.CorporateClientGetPayload<{
  include: { _count: { select: { requests: true } } };
}>;

export type CorporateQuotationRecord = Prisma.CorporateQuotationGetPayload<{
  include: { createdByUser: { select: { fullName: true } } };
}>;

export type CorporateShortlistRecord = Prisma.CorporateTrainerShortlistGetPayload<{
  include: {
    trainerProfile: {
      include: {
        user: { select: { id: true; fullName: true; email: true } };
      };
    };
  };
}>;

export type CorporateRequestSummaryRecord = Prisma.CorporateTrainingRequestGetPayload<{
  include: {
    corporateClient: { include: { _count: { select: { requests: true } } } };
    selectedTrainerProfile: { include: { user: { select: { fullName: true } } } };
    booking: { select: { id: true; bookingNumber: true } };
    quotations: {
      include: { createdByUser: { select: { fullName: true } } };
      orderBy: { version: 'desc' };
      take: 1;
    };
    _count: { select: { shortlists: true; quotations: true } };
  };
}>;

export type CorporateRequestDetailRecord = Prisma.CorporateTrainingRequestGetPayload<{
  include: {
    corporateClient: { include: { _count: { select: { requests: true } } } };
    selectedTrainerProfile: { include: { user: { select: { fullName: true } } } };
    booking: { select: { id: true; bookingNumber: true } };
    shortlists: {
      include: {
        trainerProfile: {
          include: { user: { select: { id: true; fullName: true; email: true } } };
        };
      };
      orderBy: { createdAt: 'desc' };
    };
    quotations: {
      include: { createdByUser: { select: { fullName: true } } };
      orderBy: { version: 'desc' };
    };
    _count: { select: { shortlists: true; quotations: true } };
  };
}>;

export type TrainerShortlistWithRequestRecord = Prisma.CorporateTrainerShortlistGetPayload<{
  include: {
    corporateRequest: true;
  };
}>;

export const toCorporateClientDto = (
  record: CorporateClientRecord | (Prisma.CorporateClientGetPayload<object> & { _count?: { requests: number } }),
): CorporateClientDto => ({
  id: record.id,
  companyName: record.companyName,
  contactPersonName: record.contactPersonName,
  contactEmail: record.contactEmail,
  contactPhone: record.contactPhone,
  billingAddress: record.billingAddress,
  gstOrTaxId: record.gstOrTaxId,
  createdAt: record.createdAt.toISOString(),
  requestCount: record._count?.requests,
});

export const toQuotationDto = (record: CorporateQuotationRecord): CorporateQuotationDto => ({
  id: record.id,
  quotationNumber: record.quotationNumber,
  corporateRequestId: record.corporateRequestId,
  version: record.version,
  title: record.title,
  lineItems: Array.isArray(record.lineItems) ? (record.lineItems as unknown as QuotationLineItem[]) : [],
  subtotalAmount: record.subtotalAmount,
  taxAmount: record.taxAmount,
  totalAmount: record.totalAmount,
  currency: record.currency,
  validUntil: formatUtcDateOnly(record.validUntil),
  termsAndConditions: record.termsAndConditions,
  status: record.status,
  createdByName: record.createdByUser.fullName,
  sentAt: record.sentAt.toISOString(),
  decidedAt: record.decidedAt ? record.decidedAt.toISOString() : null,
  decisionRemarks: record.decisionRemarks,
});

export const toShortlistDto = (
  record: CorporateShortlistRecord,
  includePrivateDetails: boolean,
): CorporateShortlistDto => ({
  id: record.id,
  corporateRequestId: record.corporateRequestId,
  trainerProfileId: record.trainerProfileId,
  trainerName: record.trainerProfile.user.fullName,
  trainerEmail: includePrivateDetails ? record.trainerProfile.user.email : undefined,
  trainerHeadline: record.trainerProfile.headline,
  trainerCity: record.trainerProfile.city,
  status: record.status,
  inquiryNotes: includePrivateDetails ? record.inquiryNotes : null,
  trainerResponseNote: includePrivateDetails ? record.trainerResponseNote : null,
  trainerProposedFee: includePrivateDetails ? record.trainerProposedFee : null,
  currency: record.currency,
  respondedAt: record.respondedAt ? record.respondedAt.toISOString() : null,
  createdAt: record.createdAt.toISOString(),
});

export const toCorporateRequestSummaryDto = (
  record: CorporateRequestSummaryRecord,
): CorporateRequestSummaryDto => ({
  id: record.id,
  referenceCode: record.referenceCode,
  companyName: record.corporateClient.companyName,
  contactPersonName: record.corporateClient.contactPersonName,
  contactEmail: record.corporateClient.contactEmail,
  contactPhone: record.corporateClient.contactPhone,
  technologyScope: record.technologyScope,
  participantCount: record.participantCount,
  deliveryMode: record.deliveryMode,
  preferredStartDate: formatUtcDateOnly(record.preferredStartDate),
  preferredEndDate: record.preferredEndDate ? formatUtcDateOnly(record.preferredEndDate) : null,
  preferredStartTime: record.preferredStartTime,
  preferredEndTime: record.preferredEndTime,
  applicantTimezone: record.applicantTimezone,
  durationHours: record.durationHours,
  durationDays: record.durationDays,
  locationCity: record.locationCity,
  status: record.status,
  selectedTrainerProfileId: record.selectedTrainerProfileId,
  selectedTrainerName: record.selectedTrainerProfile?.user.fullName ?? null,
  bookingId: record.booking?.id ?? null,
  bookingNumber: record.booking?.bookingNumber ?? null,
  shortlistCount: record._count.shortlists,
  quotationCount: record._count.quotations,
  latestQuotation: record.quotations[0] ? toQuotationDto(record.quotations[0]) : null,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});

export const toCorporateRequestDetailDto = (
  record: CorporateRequestDetailRecord,
  audience: 'ADMIN' | 'APPLICANT',
): CorporateRequestDetailDto => {
  const isAdmin = audience === 'ADMIN';
  return {
    id: record.id,
    referenceCode: record.referenceCode,
    companyName: record.corporateClient.companyName,
    contactPersonName: record.corporateClient.contactPersonName,
    contactEmail: record.corporateClient.contactEmail,
    contactPhone: record.corporateClient.contactPhone,
    technologyScope: record.technologyScope,
    participantCount: record.participantCount,
    deliveryMode: record.deliveryMode,
    preferredStartDate: formatUtcDateOnly(record.preferredStartDate),
    preferredEndDate: record.preferredEndDate ? formatUtcDateOnly(record.preferredEndDate) : null,
    preferredStartTime: record.preferredStartTime,
    preferredEndTime: record.preferredEndTime,
    applicantTimezone: record.applicantTimezone,
    durationHours: record.durationHours,
    durationDays: record.durationDays,
    locationCity: record.locationCity,
    status: record.status,
    selectedTrainerProfileId: record.selectedTrainerProfileId,
    selectedTrainerName: record.selectedTrainerProfile?.user.fullName ?? null,
    bookingId: record.booking?.id ?? null,
    bookingNumber: record.booking?.bookingNumber ?? null,
    shortlistCount: record._count.shortlists,
    quotationCount: record._count.quotations,
    latestQuotation: record.quotations[0] ? toQuotationDto(record.quotations[0]) : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    corporateClient: toCorporateClientDto(record.corporateClient),
    trainingObjectives: record.trainingObjectives,
    locationVenue: record.locationVenue,
    adminNotes: isAdmin ? record.adminNotes : null,
    // Keep internal trainer shortlisting & payout bids private to Admin
    shortlists: isAdmin ? record.shortlists.map((item) => toShortlistDto(item, true)) : [],
    quotations: record.quotations.map(toQuotationDto),
  };
};

export const toTrainerCorporateInquiryDto = (
  record: TrainerShortlistWithRequestRecord,
): TrainerCorporateInquiryDto => ({
  shortlistId: record.id,
  corporateRequestId: record.corporateRequestId,
  referenceCode: record.corporateRequest.referenceCode,
  organizationSectorLabel: `Enterprise Cohort • ${record.corporateRequest.participantCount} Learners (Admin-Managed)`,
  technologyScope: record.corporateRequest.technologyScope,
  trainingObjectives: record.corporateRequest.trainingObjectives,
  participantCount: record.corporateRequest.participantCount,
  deliveryMode: record.corporateRequest.deliveryMode,
  preferredStartDate: formatUtcDateOnly(record.corporateRequest.preferredStartDate),
  preferredEndDate: record.corporateRequest.preferredEndDate
    ? formatUtcDateOnly(record.corporateRequest.preferredEndDate)
    : null,
  preferredStartTime: record.corporateRequest.preferredStartTime,
  preferredEndTime: record.corporateRequest.preferredEndTime,
  applicantTimezone: record.corporateRequest.applicantTimezone,
  durationHours: record.corporateRequest.durationHours,
  durationDays: record.corporateRequest.durationDays,
  locationCity: record.corporateRequest.locationCity,
  requestStatus: record.corporateRequest.status,
  shortlistStatus: record.status,
  inquiryNotes: record.inquiryNotes,
  trainerResponseNote: record.trainerResponseNote,
  trainerProposedFee: record.trainerProposedFee,
  currency: record.currency,
  respondedAt: record.respondedAt ? record.respondedAt.toISOString() : null,
  createdAt: record.createdAt.toISOString(),
});
