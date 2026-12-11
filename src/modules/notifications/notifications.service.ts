import { NotificationType, Prisma } from '@prisma/client';
import { BadRequestError, NotFoundError } from '../../common/errors';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { emailService } from '../../integrations/email/email.service';
import { toNotificationDto } from './notifications.mapper';
import { notificationsRepository } from './notifications.repository';
import { ListNotificationsFilter, NotificationDispatchInput } from './notifications.types';

export const notificationsService = {
  async notifyUser(input: NotificationDispatchInput) {
    const created = await notificationsRepository.create({
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      link: input.link,
      metadata: input.metadata,
    });

    if (input.sendEmail !== false) {
      let recipientEmail = input.email;
      if (!recipientEmail) {
        const user = await notificationsRepository.findUserById(input.userId);
        recipientEmail = user?.email;
      }

      if (recipientEmail) {
        const subject = input.emailSubject || `${env.APP_NAME} — ${input.title}`;
        void emailService
          .send({
            to: recipientEmail,
            subject,
            html: `<p><strong>${input.title}</strong></p><p>${input.message}</p>`,
            text: `${input.title}\n\n${input.message}`,
          })
          .catch(() => undefined);
      }
    }

    return toNotificationDto(created);
  },

  async notifyAdmins(input: {
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    metadata?: Prisma.InputJsonValue;
    sendEmail?: boolean;
  }) {
    const admins = await notificationsRepository.findActiveAdminUsers();
    await Promise.all(
      admins.map((admin) =>
        notificationsService.notifyUser({
          userId: admin.id,
          email: admin.email,
          type: input.type,
          title: input.title,
          message: input.message,
          link: input.link,
          metadata: input.metadata,
          sendEmail: input.sendEmail ?? true,
        }),
      ),
    );
  },

  async listMyNotifications(filter: ListNotificationsFilter) {
    const { items, total, unreadCount } = await notificationsRepository.findManyByUser(filter);
    return {
      items: items.map(toNotificationDto),
      total,
      unreadCount,
    };
  },

  async markRead(id: string, userId: string) {
    const existing = await notificationsRepository.findOwned(id, userId);
    if (!existing) throw new NotFoundError('Notification not found');
    const updated = existing.isRead ? existing : await notificationsRepository.markAsRead(id);
    return toNotificationDto(updated);
  },

  async markAllRead(userId: string) {
    await notificationsRepository.markAllAsRead(userId);
    return { updated: true };
  },

  async listTemplates() {
    const rows = await notificationsRepository.findAllTemplates();
    return rows.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      channel: r.channel,
      subjectTemplate: r.subjectTemplate,
      bodyTemplate: r.bodyTemplate,
      placeholders: Array.isArray(r.placeholdersJson) ? (r.placeholdersJson as string[]) : [],
      isActive: r.isActive,
      updatedAt: r.updatedAt.toISOString(),
    }));
  },

  async updateTemplate(
    id: string,
    adminUserId: string,
    input: { subjectTemplate: string; bodyTemplate: string; isActive?: boolean },
  ) {
    const existing = await notificationsRepository.findTemplateById(id);
    if (!existing) throw new NotFoundError('Notification template not found');

    const allowed = Array.isArray(existing.placeholdersJson)
      ? (existing.placeholdersJson as string[])
      : [];
    const combinedText = `${input.subjectTemplate} ${input.bodyTemplate}`;
    const usedPlaceholders = Array.from(combinedText.matchAll(/\{\{(\w+)\}\}/g)).map((m) => m[1]);
    const unknown = usedPlaceholders.filter((ph) => !allowed.includes(ph));
    if (unknown.length > 0) {
      throw new BadRequestError(
        `Unknown placeholder(s): ${unknown.join(', ')}. Allowed: ${allowed.join(', ')}`,
      );
    }

    const updated = await notificationsRepository.updateTemplate(id, {
      ...input,
      updatedByUserId: adminUserId,
    });
    await prisma.adminAuditLog.create({
      data: {
        adminUserId,
        action: 'NOTIFICATION_TEMPLATE_UPDATED',
        targetEntity: 'NotificationTemplate',
        targetId: id,
        metadata: { key: updated.key },
      },
    });
    return {
      id: updated.id,
      key: updated.key,
      name: updated.name,
      channel: updated.channel,
      subjectTemplate: updated.subjectTemplate,
      bodyTemplate: updated.bodyTemplate,
      placeholders: allowed,
      isActive: updated.isActive,
      updatedAt: updated.updatedAt.toISOString(),
    };
  },

  async listEmailLogs(page: number, limit: number, status?: string) {
    const { items, total } = await notificationsRepository.findEmailLogs(page, limit, status);
    return {
      items: items.map((l) => ({
        id: l.id,
        recipientEmail: l.recipientEmail,
        subject: l.subject,
        provider: l.provider,
        status: l.status,
        templateKey: l.templateKey,
        errorMessage: l.errorMessage,
        createdAt: l.createdAt.toISOString(),
      })),
      total,
    };
  },
};
