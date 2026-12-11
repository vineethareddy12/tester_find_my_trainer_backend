import {
  CorporateDeliveryMode,
  CorporateQuotationStatus,
  CorporateRequestStatus,
  CorporateShortlistStatus,
} from '@prisma/client';
import { QuotationLineItem } from './corporate.types';

export interface CorporateClientDto {
  id: string;
  companyName: string;
  contactPersonName: string;
  contactEmail: string;
  contactPhone: string;
  billingAddress: string | null;
  gstOrTaxId: string | null;
  createdAt: string;
  requestCount?: number;
}

export interface CorporateShortlistDto {
  id: string;
  corporateRequestId: string;
  trainerProfileId: string;
  trainerName: string;
  trainerEmail?: string;
  trainerHeadline?: string | null;
  trainerCity?: string | null;
  status: CorporateShortlistStatus;
  inquiryNotes: string | null;
  trainerResponseNote: string | null;
  trainerProposedFee: number | null;
  currency: string;
  respondedAt: string | null;
  createdAt: string;
}

export interface CorporateQuotationDto {
  id: string;
  quotationNumber: string;
  corporateRequestId: string;
  version: number;
  title: string;
  lineItems: QuotationLineItem[];
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  validUntil: string;
  termsAndConditions: string | null;
  status: CorporateQuotationStatus;
  createdByName: string;
  sentAt: string;
  decidedAt: string | null;
  decisionRemarks: string | null;
}

export interface CorporateRequestSummaryDto {
  id: string;
  referenceCode: string;
  companyName: string;
  contactPersonName: string;
  contactEmail: string;
  contactPhone: string;
  technologyScope: string;
  participantCount: number;
  deliveryMode: CorporateDeliveryMode;
  preferredStartDate: string;
  preferredEndDate: string | null;
  preferredStartTime: string;
  preferredEndTime: string;
  applicantTimezone: string;
  durationHours: number | null;
  durationDays: number | null;
  locationCity: string | null;
  status: CorporateRequestStatus;
  selectedTrainerProfileId: string | null;
  selectedTrainerName: string | null;
  bookingId: string | null;
  bookingNumber: string | null;
  shortlistCount: number;
  quotationCount: number;
  latestQuotation: CorporateQuotationDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface CorporateRequestDetailDto extends CorporateRequestSummaryDto {
  corporateClient: CorporateClientDto;
  trainingObjectives: string | null;
  locationVenue: string | null;
  adminNotes: string | null;
  shortlists: CorporateShortlistDto[];
  quotations: CorporateQuotationDto[];
}

export interface TrainerCorporateInquiryDto {
  shortlistId: string;
  corporateRequestId: string;
  referenceCode: string;
  /** Masked corporate organization summary (no client direct email/phone exposed) */
  organizationSectorLabel: string;
  technologyScope: string;
  trainingObjectives: string | null;
  participantCount: number;
  deliveryMode: CorporateDeliveryMode;
  preferredStartDate: string;
  preferredEndDate: string | null;
  preferredStartTime: string;
  preferredEndTime: string;
  applicantTimezone: string;
  durationHours: number | null;
  durationDays: number | null;
  locationCity: string | null;
  requestStatus: CorporateRequestStatus;
  shortlistStatus: CorporateShortlistStatus;
  inquiryNotes: string | null;
  trainerResponseNote: string | null;
  trainerProposedFee: number | null;
  currency: string;
  respondedAt: string | null;
  createdAt: string;
}
