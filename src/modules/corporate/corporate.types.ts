import {
  CorporateDeliveryMode,
  CorporateQuotationStatus,
  CorporateRequestStatus,
  CorporateShortlistStatus,
} from '@prisma/client';

export interface QuotationLineItem {
  label: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface CreateCorporateRequestInput {
  companyName: string;
  contactPersonName: string;
  contactEmail: string;
  contactPhone: string;
  billingAddress?: string;
  gstOrTaxId?: string;
  technologyScope: string;
  trainingObjectives?: string;
  participantCount: number;
  deliveryMode: CorporateDeliveryMode;
  preferredStartDate: string;
  preferredEndDate?: string;
  preferredStartTime: string;
  preferredEndTime: string;
  applicantTimezone: string;
  durationHours?: number;
  durationDays?: number;
  locationCity?: string;
  locationVenue?: string;
}

export interface ListCorporateRequestsFilter {
  page: number;
  limit: number;
  status?: CorporateRequestStatus;
  search?: string;
}

export interface ShortlistTrainersInput {
  trainerProfileIds: string[];
  inquiryNotes?: string;
}

export interface TrainerCorporateResponseInput {
  available: boolean;
  trainerProposedFee?: number;
  currency?: string;
  responseNote?: string;
}

export interface CreateCorporateQuotationInput {
  title: string;
  lineItems: Array<{
    label: string;
    description?: string;
    quantity: number;
    unitPrice: number;
  }>;
  taxAmount: number;
  currency: string;
  validUntil: string;
  termsAndConditions?: string;
}

export interface QuotationDecisionInput {
  decision: 'ACCEPT' | 'DECLINE';
  remarks?: string;
}

export interface FinalizeCorporateBookingInput {
  trainerProfileId: string;
  trainerSkillId?: string;
  confirmedStartDate?: string;
  confirmedStartTime?: string;
  confirmedEndTime?: string;
  meetingLinkOrVenue?: string;
  trainerPayoutFee?: number;
  trainerPayoutCurrency?: string;
  adminNotes?: string;
}

export interface TrainerCorporateInquiriesFilter {
  page: number;
  limit: number;
  status?: CorporateShortlistStatus;
}

export type QuotationStatusType = CorporateQuotationStatus;
