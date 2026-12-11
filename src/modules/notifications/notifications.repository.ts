import { NotificationType, Prisma, RoleCode, UserStatus } from '@prisma/client';
import { NotificationsPrismaModels } from './notifications.model';
import { ListNotificationsFilter } from './notifications.types';

export const notificationsRepository = {
  async create(data: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    metadata?: Prisma.InputJsonValue;
  }) {
    return NotificationsPrismaModels.notification.create({
      data,
    });
  },

  async findActiveAdminUsers() {
    return NotificationsPrismaModels.user.findMany({
      where: {
        status: UserStatus.ACTIVE,
        roleCode: RoleCode.ADMIN,
      },
      select: { id: true, email: true, fullName: true },
    });
  },

  async findUserById(userId: string) {
    return NotificationsPrismaModels.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, fullName: true },
    });
  },

  async findManyByUser(filter: ListNotificationsFilter) {
    const where: Prisma.NotificationWhereInput = {
      userId: filter.userId,
      ...(filter.unreadOnly ? { isRead: false } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      NotificationsPrismaModels.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      NotificationsPrismaModels.notification.count({ where }),
      NotificationsPrismaModels.notification.count({
        where: { userId: filter.userId, isRead: false },
      }),
    ]);

    return { items, total, unreadCount };
  },

  async findOwned(id: string, userId: string) {
    return NotificationsPrismaModels.notification.findFirst({
      where: { id, userId },
    });
  },

  async markAsRead(id: string) {
    return NotificationsPrismaModels.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
  },

  async markAllAsRead(userId: string) {
    return NotificationsPrismaModels.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  },

  async findAllTemplates() {
    return NotificationsPrismaModels.notificationTemplate.findMany({
      orderBy: { key: 'asc' },
    });
  },

  async findTemplateById(id: string) {
    return NotificationsPrismaModels.notificationTemplate.findUnique({ where: { id } });
  },

  async updateTemplate(
    id: string,
    data: { subjectTemplate: string; bodyTemplate: string; isActive?: boolean; updatedByUserId: string },
  ) {
    return NotificationsPrismaModels.notificationTemplate.update({
      where: { id },
      data,
    });
  },

  async findEmailLogs(page: number, limit: number, status?: string) {
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
      NotificationsPrismaModels.emailDeliveryLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      NotificationsPrismaModels.emailDeliveryLog.count({ where }),
    ]);
    return { items, total };
  },
};
