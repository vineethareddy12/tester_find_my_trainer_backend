import { Notification } from '@prisma/client';
import { NotificationDto } from './notifications.dto';

export function toNotificationDto(record: Notification): NotificationDto {
  return {
    id: record.id,
    type: record.type,
    title: record.title,
    message: record.message,
    link: record.link,
    isRead: record.isRead,
    readAt: record.readAt ? record.readAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  };
}
