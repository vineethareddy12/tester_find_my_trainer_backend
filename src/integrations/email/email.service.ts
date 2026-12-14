import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { logger } from '../../common/services/logger.service';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateKey?: string;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
}

class EmailIntegrationService {
  private resendClient: Resend | null = null;

  private getResendClient(): Resend {
    if (!env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY is not configured in environment.');
    }
    if (!this.resendClient) {
      this.resendClient = new Resend(env.RESEND_API_KEY);
    }
    return this.resendClient;
  }

  private async logDelivery(
    message: EmailMessage,
    provider: string,
    status: 'SENT' | 'FAILED' | 'LOGGED',
    errorMessage?: string,
  ): Promise<void> {
    if (env.NODE_ENV === 'test') return;
    await prisma.emailDeliveryLog
      .create({
        data: {
          recipientEmail: message.to,
          subject: message.subject,
          provider,
          status,
          templateKey: message.templateKey,
          errorMessage,
        },
      })
      .catch(() => undefined);
  }

  private parseSender(): { name: string; email: string } {
    const raw = env.EMAIL_FROM.trim();
    const match = raw.match(/^(.*?)<([^>]+)>$/);
    if (match) {
      return {
        name: match[1].trim() || env.APP_NAME,
        email: match[2].trim(),
      };
    }
    return { name: env.APP_NAME, email: raw };
  }

  private wrapBrandedHtml(subject: string, bodyHtml: string): string {
    if (bodyHtml.includes('<!DOCTYPE html')) return bodyHtml;
    const appName = env.APP_NAME || 'Find My Trainer';
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>${subject}</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#0F3D91;padding:20px 28px;">
              <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-0.2px;">${appName}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;color:#334155;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
              <p style="margin:0;">Best regards,<br/><strong>${appName} Team</strong></p>
              <p style="margin:8px 0 0 0;">This is an automated message from ${appName}. Please do not reply directly to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  async send(message: EmailMessage): Promise<EmailDeliveryResult> {
    message = { ...message, html: this.wrapBrandedHtml(message.subject, message.html) };
    try {
      if (env.EMAIL_PROVIDER === 'brevo') {
        if (!env.BREVO_API_KEY) {
          throw new Error('BREVO_API_KEY is not configured in environment.');
        }
        const sender = this.parseSender();
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': env.BREVO_API_KEY,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            sender,
            to: [{ email: message.to }],
            subject: message.subject,
            htmlContent: message.html,
            textContent: message.text,
          }),
        });

        if (!response.ok) {
          const errorBody = await response.text();
          logger.warn('Brevo delivery failed', { to: message.to, status: response.status, error: errorBody });
          await this.logDelivery(message, 'brevo', 'FAILED', errorBody);
          return { delivered: false, provider: 'brevo' };
        }

        const data = (await response.json()) as { messageId?: string };
        await this.logDelivery(message, 'brevo', 'SENT');
        return {
          delivered: true,
          provider: 'brevo',
          messageId: data.messageId,
        };
      }

      if (env.EMAIL_PROVIDER === 'resend') {
        const client = this.getResendClient();
        const response = await client.emails.send({
          from: env.EMAIL_FROM,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        });

        const delivered = !response.error;
        if (response.error) {
          logger.warn('Resend delivery failed', {
            to: message.to,
            error: response.error.message,
          });
        }
        await this.logDelivery(
          message,
          'resend',
          delivered ? 'SENT' : 'FAILED',
          response.error?.message,
        );
        return {
          delivered,
          provider: 'resend',
          messageId: response.data?.id,
        };
      }

      if (env.EMAIL_PROVIDER === 'smtp') {
        if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
          throw new Error('SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured.');
        }
        const transporter = nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT || 587,
          secure: Boolean(env.SMTP_SECURE),
          connectionTimeout: 8000,
          greetingTimeout: 8000,
          socketTimeout: 10000,
          auth: {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          },
        });
        const info = await transporter.sendMail({
          from: env.EMAIL_FROM,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        });
        await this.logDelivery(message, 'smtp', 'SENT');
        return {
          delivered: true,
          provider: 'smtp',
          messageId: info.messageId,
        };
      }

      logger.info('Email (console dev mode)', {
        to: message.to,
        subject: message.subject,
        previewText: message.text,
      });
      await this.logDelivery(message, 'console', 'LOGGED');
      return { delivered: true, provider: 'console' };
    } catch (error) {
      await this.logDelivery(
        message,
        env.EMAIL_PROVIDER,
        'FAILED',
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }
}

export const emailService = new EmailIntegrationService();
