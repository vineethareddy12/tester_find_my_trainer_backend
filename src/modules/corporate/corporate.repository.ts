import { ApprovalStatus, Prisma, TrainerAccountStatus, UserStatus } from '@prisma/client';
import { CorporatePrismaModels } from './corporate.model';
import {
  CorporateRequestDetailRecord,
  CorporateRequestSummaryRecord,
  TrainerShortlistWithRequestRecord,
} from './corporate.mapper';
import { ListCorporateRequestsFilter, TrainerCorporateInquiriesFilter } from './corporate.types';

const SUMMARY_INCLUDE = {
  corporateClient: { include: { _count: { select: { requests: true } } } },
  selectedTrainerProfile: { include: { user: { select: { fullName: true } } } },
  booking: { select: { id: true, bookingNumber: true } },
  quotations: {
    include: { createdByUser: { select: { fullName: true } } },
    orderBy: { version: 'desc' },
    take: 1,
  },
  _count: { select: { shortlists: true, quotations: true } },
} satisfies Prisma.CorporateTrainingRequestInclude;

const DETAIL_INCLUDE = {
  corporateClient: { include: { _count: { select: { requests: true } } } },
  selectedTrainerProfile: { include: { user: { select: { fullName: true } } } },
  booking: { select: { id: true, bookingNumber: true } },
  shortlists: {
    include: {
      trainerProfile: {
        include: { user: { select: { id: true, fullName: true, email: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  },
  quotations: {
    include: { createdByUser: { select: { fullName: true } } },
    orderBy: { version: 'desc' },
  },
  _count: { select: { shortlists: true, quotations: true } },
} satisfies Prisma.CorporateTrainingRequestInclude;

export const corporateRepository = {
  SUMMARY_INCLUDE,
  DETAIL_INCLUDE,

  async countRequestsByPrefix(prefix: string): Promise<number> {
    return CorporatePrismaModels.corporateTrainingRequest.count({
      where: { referenceCode: { startsWith: prefix } },
    });
  },

  async countQuotationsByPrefix(prefix: string): Promise<number> {
    return CorporatePrismaModels.corporateQuotation.count({
      where: { quotationNumber: { startsWith: prefix } },
    });
  },

  async countQuotationsForRequest(corporateRequestId: string): Promise<number> {
    return CorporatePrismaModels.corporateQuotation.count({
      where: { corporateRequestId },
    });
  },

  async findDetailById(id: string): Promise<CorporateRequestDetailRecord | null> {
    return CorporatePrismaModels.corporateTrainingRequest.findUnique({
      where: { id },
      include: DETAIL_INCLUDE,
    });
  },

  async findQuotationWithRequest(quoteId: string) {
    return CorporatePrismaModels.corporateQuotation.findUnique({
      where: { id: quoteId },
      include: {
        createdByUser: { select: { fullName: true } },
        corporateRequest: {
          include: {
            corporateClient: true,
          },
        },
      },
    });
  },

  async findApplicantRequests(
    applicantUserId: string,
    filter: ListCorporateRequestsFilter,
  ): Promise<{ items: CorporateRequestSummaryRecord[]; total: number }> {
    const where: Prisma.CorporateTrainingRequestWhereInput = {
      applicantUserId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.search
        ? {
            OR: [
              { referenceCode: { contains: filter.search, mode: 'insensitive' } },
              { technologyScope: { contains: filter.search, mode: 'insensitive' } },
              { corporateClient: { companyName: { contains: filter.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      CorporatePrismaModels.corporateTrainingRequest.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      CorporatePrismaModels.corporateTrainingRequest.count({ where }),
    ]);

    return { items, total };
  },

  async findAdminRequests(
    filter: ListCorporateRequestsFilter,
  ): Promise<{ items: CorporateRequestSummaryRecord[]; total: number }> {
    const where: Prisma.CorporateTrainingRequestWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.search
        ? {
            OR: [
              { referenceCode: { contains: filter.search, mode: 'insensitive' } },
              { technologyScope: { contains: filter.search, mode: 'insensitive' } },
              { corporateClient: { companyName: { contains: filter.search, mode: 'insensitive' } } },
              { corporateClient: { contactEmail: { contains: filter.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      CorporatePrismaModels.corporateTrainingRequest.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      CorporatePrismaModels.corporateTrainingRequest.count({ where }),
    ]);

    return { items, total };
  },

  async findAdminOrganizations(page: number, limit: number, search?: string) {
    const where: Prisma.CorporateClientWhereInput = search
      ? {
          OR: [
            { companyName: { contains: search, mode: 'insensitive' } },
            { contactPersonName: { contains: search, mode: 'insensitive' } },
            { contactEmail: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      CorporatePrismaModels.corporateClient.findMany({
        where,
        include: { _count: { select: { requests: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      CorporatePrismaModels.corporateClient.count({ where }),
    ]);

    return { items, total };
  },

  async findVerifiedTrainersByIds(ids: string[]) {
    return CorporatePrismaModels.trainerProfile.findMany({
      where: {
        id: { in: ids },
        accountStatus: TrainerAccountStatus.APPROVED,
        profileApprovalStatus: ApprovalStatus.APPROVED,
        user: { status: UserStatus.ACTIVE },
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        skills: { include: { skill: true } },
      },
    });
  },

  async findTrainerInquiries(
    trainerProfileId: string,
    filter: TrainerCorporateInquiriesFilter,
  ): Promise<{ items: TrainerShortlistWithRequestRecord[]; total: number }> {
    const where: Prisma.CorporateTrainerShortlistWhereInput = {
      trainerProfileId,
      ...(filter.status ? { status: filter.status } : {}),
    };

    const [items, total] = await Promise.all([
      CorporatePrismaModels.corporateTrainerShortlist.findMany({
        where,
        include: { corporateRequest: true },
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      CorporatePrismaModels.corporateTrainerShortlist.count({ where }),
    ]);

    return { items, total };
  },

  async findShortlistEntryById(shortlistId: string) {
    return CorporatePrismaModels.corporateTrainerShortlist.findUnique({
      where: { id: shortlistId },
      include: {
        corporateRequest: true,
        trainerProfile: { include: { user: { select: { id: true, fullName: true, email: true } } } },
      },
    });
  },
};
