import { NotificationType } from '@prisma/client';

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationFeedDto {
  items: NotificationDto[];
  unreadCount: number;
}

export interface NotificationTemplateDto {
  id: string;
  key: string;
  name: string;
  channel: string;
  subjectTemplate: string;
  bodyTemplate: string;
  placeholders: string[];
  isActive: boolean;
  updatedAt: string;
}

export interface EmailDeliveryLogDto {
  id: string;
  recipientEmail: string;
  subject: string;
  provider: string;
  status: string;
  templateKey: string | null;
  errorMessage: string | null;
  createdAt: string;
}
