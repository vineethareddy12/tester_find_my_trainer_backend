import { NotificationType, Prisma } from '@prisma/client';

export interface NotificationDispatchInput {
  userId: string;
  email?: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  metadata?: Prisma.InputJsonValue;
  sendEmail?: boolean;
  emailSubject?: string;
}

export interface ListNotificationsFilter {
  userId: string;
  unreadOnly?: boolean;
  page: number;
  limit: number;
}
