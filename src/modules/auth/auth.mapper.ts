import { AuthLoginResponseDto, AuthRegisterResponseDto, AuthUserDto } from './auth.dto';
import { AuthUserModel, PrismaUserWithRbac } from './auth.model';

export function resolveEffectivePermissions(
  rolePermissions: string[] = [],
  customPermissions: string[] = [],
  deniedPermissions: string[] = [],
): string[] {
  const denied = new Set(deniedPermissions);
  return Array.from(new Set([...rolePermissions, ...customPermissions])).filter(
    (code) => !denied.has(code),
  );
}

export function extractAuthUserModel(user: PrismaUserWithRbac): AuthUserModel {
  const roles = [user.role.code];
  const permissions = resolveEffectivePermissions(
    user.role.permissions,
    user.customPermissions,
    user.deniedPermissions,
  );
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    roles,
    roleName: user.role.name,
    permissions,
  };
}

export function toAuthUserDto(user: AuthUserModel): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    roles: user.roles,
    roleName: user.roleName,
    permissions: user.permissions,
  };
}

export function toRegisterResponseDto(user: AuthUserModel): AuthRegisterResponseDto {
  return {
    user: toAuthUserDto(user),
    verificationRequired: true,
  };
}

export function toLoginResponseDto(accessToken: string, user: AuthUserModel): AuthLoginResponseDto {
  return {
    accessToken,
    user: toAuthUserDto(user),
  };
}
