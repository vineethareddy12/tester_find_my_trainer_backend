import { ApprovalStatus, Prisma, TrainerAccountStatus, UserStatus } from '@prisma/client';

export const PUBLIC_DEFAULT_PAGE = 1;
export const PUBLIC_DEFAULT_LIMIT = 12;
export const PUBLIC_MAX_LIMIT = 48;

export const PUBLIC_SORT_VALUES = [
  'relevance',
  'experience_desc',
  'rating_desc',
  'price_asc',
  'price_desc',
] as const;

export const PUBLISHED_TRAINER_BASE_WHERE: Prisma.TrainerProfileWhereInput = {
  accountStatus: TrainerAccountStatus.APPROVED,
  profileApprovalStatus: ApprovalStatus.APPROVED,
  isPublished: true,
  user: {
    status: UserStatus.ACTIVE,
  },
};
