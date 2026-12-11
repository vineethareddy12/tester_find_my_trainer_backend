import { Prisma, UserStatus } from '@prisma/client';
import { ForbiddenError, NotFoundError } from '../../../common/errors';
import { toAdminUserDto, toPlatformSettingDto } from './settings.mapper';
import { adminSettingsRepository } from './settings.repository';
import { AdminUserListFilter } from './settings.types';

export const adminSettingsService = {
  async listUsers(filter: AdminUserListFilter) {
    const { items, total } = await adminSettingsRepository.findUsers(filter);
    return {
      items: items.map(toAdminUserDto),
      total,
    };
  },

  async updateUserStatus(
    targetUserId: string,
    status: UserStatus,
    actorAdminId: string,
    ipAddress?: string,
  ) {
    if (targetUserId === actorAdminId && status !== UserStatus.ACTIVE) {
      throw new ForbiddenError('You cannot suspend or deactivate your own administrator account');
    }
    const existing = await adminSettingsRepository.findUserById(targetUserId);
    if (!existing) throw new NotFoundError('User not found');

    const updated = await adminSettingsRepository.updateUserStatus(
      targetUserId,
      status,
      actorAdminId,
      ipAddress,
    );
    return toAdminUserDto(updated);
  },

  async updateUserPermissions(
    targetUserId: string,
    permissions: string[],
    actorAdminId: string,
    ipAddress?: string,
  ) {
    const existing = await adminSettingsRepository.findUserById(targetUserId);
    if (!existing) throw new NotFoundError('User not found');

    const updated = await adminSettingsRepository.updateUserPermissions(
      targetUserId,
      permissions,
      actorAdminId,
      ipAddress,
    );
    return toAdminUserDto(updated);
  },

  async listSettings() {
    const settings = await adminSettingsRepository.listPlatformSettings();
    return settings.map(toPlatformSettingDto);
  },

  async upsertSetting(
    key: string,
    value: Prisma.InputJsonValue,
    description: string | undefined,
    actorAdminId: string,
    ipAddress?: string,
  ) {
    const setting = await adminSettingsRepository.upsertPlatformSetting(
      key,
      value,
      description,
      actorAdminId,
      ipAddress,
    );
    return toPlatformSettingDto(setting);
  },
};
