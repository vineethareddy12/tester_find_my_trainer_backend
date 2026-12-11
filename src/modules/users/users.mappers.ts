import { UserDto } from './users.dtos';
import { UserSummary } from './users.types';

export function toUserDto(user: UserSummary): UserDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    roles: user.roles,
    ...(user.adminProfile !== undefined ? { adminProfile: user.adminProfile } : {}),
  };
}
