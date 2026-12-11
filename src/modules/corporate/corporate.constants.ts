import { CorporateRequestStatus } from '@prisma/client';

export const CORPORATE_REFERENCE_PREFIX = 'CORP';
export const QUOTATION_NUMBER_PREFIX = 'QT';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export const QUOTATABLE_REQUEST_STATUSES: CorporateRequestStatus[] = [
  CorporateRequestStatus.SUBMITTED,
  CorporateRequestStatus.SHORTLISTING,
  CorporateRequestStatus.QUOTED,
  CorporateRequestStatus.PROPOSAL_DECLINED,
];
