import { prisma } from '../../config/database';

export const NotificationsPrismaModels = {
  notification: prisma.notification,
  notificationTemplate: prisma.notificationTemplate,
  emailDeliveryLog: prisma.emailDeliveryLog,
  user: prisma.user,
};
