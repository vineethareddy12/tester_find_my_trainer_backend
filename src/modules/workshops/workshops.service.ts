import { NotificationType } from '@prisma/client';
import { prisma } from '../../config/database';
import { BadRequestError, NotFoundError } from '../../common/errors';
import { env } from '../../config/env';
import { emailService } from '../../integrations/email/email.service';
import { notificationsService } from '../notifications/notifications.service';

export interface CurriculumModuleInput {
  moduleTitle: string;
  duration?: string;
  topics: string[];
}

export interface WorkshopInput {
  title: string;
  category: string;
  shortDescription: string;
  fullDescription?: string;
  mode?: string;
  duration: string;
  fee?: number | null;
  currency?: string;
  upcomingDate?: string | null;
  locationOrPlatform?: string;
  curriculumJson?: CurriculumModuleInput[];
  curriculumFileId?: string | null;
  isPublished?: boolean;
  displayOrder?: number;
}

function toSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export const workshopsService = {
  async listPublic(filters: { search?: string; category?: string; mode?: string; upcomingOnly?: boolean }) {
    const items = await prisma.workshop.findMany({
      where: {
        isPublished: true,
        ...(filters.category && filters.category !== 'ALL' ? { category: filters.category } : {}),
        ...(filters.mode && filters.mode !== 'ALL' ? { mode: { contains: filters.mode, mode: 'insensitive' } } : {}),
        ...(filters.upcomingOnly ? { upcomingDate: { gte: new Date() } } : {}),
      },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
    });

    const q = filters.search?.trim().toLowerCase();
    const filtered = q
      ? items.filter((w) => {
          const hay = [
            w.title,
            w.category,
            w.shortDescription,
            w.fullDescription ?? '',
            JSON.stringify(w.curriculumJson ?? []),
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : items;

    return filtered.map((w) => ({
      ...w,
      fee: w.fee !== null ? Number(w.fee) : null,
      curriculumPdfUrl: w.curriculumFileId ? `/api/v1/media/${w.curriculumFileId}/download` : null,
    }));
  },

  async getPublicBySlug(slug: string) {
    const w = await prisma.workshop.findFirst({
      where: { slug, isPublished: true },
    });
    if (!w) throw new NotFoundError('Workshop not found');
    return {
      ...w,
      fee: w.fee !== null ? Number(w.fee) : null,
      curriculumPdfUrl: w.curriculumFileId ? `/api/v1/media/${w.curriculumFileId}/download` : null,
    };
  },

  async submitInquiry(
    workshopId: string,
    input: {
      name: string;
      email: string;
      phone: string;
      organization?: string;
      participantsCount?: number;
      message?: string;
    },
  ) {
    const workshop = await prisma.workshop.findFirst({
      where: { id: workshopId, isPublished: true },
    });
    if (!workshop) throw new NotFoundError('Workshop not found');

    const phone = input.phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(phone)) {
      throw new BadRequestError('Phone number must be exactly 10 digits.');
    }

    const inquiry = await prisma.workshopInquiry.create({
      data: {
        workshopId: workshop.id,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phone,
        organization: input.organization?.trim() || null,
        participantsCount: Math.max(1, Number(input.participantsCount) || 1),
        message: input.message?.trim() || null,
      },
    });

    await emailService.send({
      to: inquiry.email,
      subject: `${env.APP_NAME} — Workshop Inquiry Received: ${workshop.title}`,
      html: `<p>Hello ${inquiry.name},</p><p>Thank you for your interest in our workshop <strong>${workshop.title}</strong>.</p><p>Our team will reach out to you shortly on ${inquiry.phone}.</p>`,
      text: `Hello ${inquiry.name}, thank you for your interest in ${workshop.title}. Our team will contact you shortly on ${inquiry.phone}.`,
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.GENERAL,
      title: `New Workshop Inquiry: ${workshop.title}`,
      message: `${inquiry.name} (${inquiry.phone}) inquired about ${workshop.title} (${inquiry.participantsCount} participant(s)).`,
      link: '/admin/workshops',
      sendEmail: false,
    });

    return inquiry;
  },

  async listAdmin() {
    const items = await prisma.workshop.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
      include: { _count: { select: { inquiries: true } } },
    });
    return items.map((w) => ({
      ...w,
      fee: w.fee !== null ? Number(w.fee) : null,
      curriculumPdfUrl: w.curriculumFileId ? `/api/v1/media/${w.curriculumFileId}/download` : null,
    }));
  },

  async create(input: WorkshopInput) {
    const baseSlug = toSlug(input.title) || 'workshop';
    const existing = await prisma.workshop.findUnique({ where: { slug: baseSlug } });
    const slug = existing ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    return prisma.workshop.create({
      data: {
        title: input.title.trim(),
        slug,
        category: input.category.trim(),
        shortDescription: input.shortDescription.trim(),
        fullDescription: input.fullDescription?.trim() || null,
        mode: input.mode || 'ONLINE',
        duration: input.duration.trim(),
        fee: input.fee !== undefined && input.fee !== null ? input.fee : null,
        currency: input.currency || 'INR',
        upcomingDate: input.upcomingDate ? new Date(input.upcomingDate) : null,
        locationOrPlatform: input.locationOrPlatform?.trim() || null,
        curriculumJson: (input.curriculumJson ?? []) as unknown as object,
        curriculumFileId: input.curriculumFileId ?? null,
        isPublished: Boolean(input.isPublished),
        displayOrder: input.displayOrder ?? 0,
      },
    });
  },

  async update(id: string, input: Partial<WorkshopInput>) {
    const existing = await prisma.workshop.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Workshop not found');

    return prisma.workshop.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category.trim() } : {}),
        ...(input.shortDescription !== undefined ? { shortDescription: input.shortDescription.trim() } : {}),
        ...(input.fullDescription !== undefined ? { fullDescription: input.fullDescription?.trim() || null } : {}),
        ...(input.mode !== undefined ? { mode: input.mode } : {}),
        ...(input.duration !== undefined ? { duration: input.duration.trim() } : {}),
        ...(input.fee !== undefined ? { fee: input.fee } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.upcomingDate !== undefined
          ? { upcomingDate: input.upcomingDate ? new Date(input.upcomingDate) : null }
          : {}),
        ...(input.locationOrPlatform !== undefined
          ? { locationOrPlatform: input.locationOrPlatform?.trim() || null }
          : {}),
        ...(input.curriculumJson !== undefined ? { curriculumJson: input.curriculumJson as unknown as object } : {}),
        ...(input.curriculumFileId !== undefined ? { curriculumFileId: input.curriculumFileId } : {}),
        ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
        ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
      },
    });
  },

  async remove(id: string) {
    await prisma.workshop.delete({ where: { id } });
    return { deleted: true };
  },

  async listInquiries(filters: { status?: string; workshopId?: string }) {
    return prisma.workshopInquiry.findMany({
      where: {
        ...(filters.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
        ...(filters.workshopId ? { workshopId: filters.workshopId } : {}),
      },
      include: { workshop: { select: { id: true, title: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    });
  },

  async updateInquiry(id: string, input: { status?: string; adminNotes?: string }) {
    const existing = await prisma.workshopInquiry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Workshop inquiry not found');

    return prisma.workshopInquiry.update({
      where: { id },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.adminNotes !== undefined ? { adminNotes: input.adminNotes } : {}),
      },
    });
  },

  parseDocumentText(rawText: string) {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !/^sample content/i.test(l) && !/^\d+$/.test(l) && !/^find my trainer$/i.test(l));

    let title = '';
    let category = '';
    let duration = '';
    let fee: number | null = null;
    let upcomingDate = '';
    let locationOrPlatform = '';
    const shortDescLines: string[] = [];
    const fullDescLines: string[] = [];
    const curriculum: CurriculumModuleInput[] = [];
    let currentMod: CurriculumModuleInput | null = null;
    let section: 'header' | 'short' | 'full' | 'curriculum' | 'done' = 'header';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (/^2\.\s*short description/i.test(line)) { section = 'short'; continue; }
      if (/^3\.\s*full description/i.test(line)) { section = 'full'; continue; }
      if (/^4\.\s*curriculum modules/i.test(line)) { section = 'curriculum'; continue; }
      if (/^5\.\s*workshop curriculum summary/i.test(line)) {
        if (currentMod) { curriculum.push(currentMod); currentMod = null; }
        section = 'done';
        continue;
      }

      if (section === 'short') { shortDescLines.push(line); continue; }
      if (section === 'full') { fullDescLines.push(line); continue; }
      if (section === 'done') continue;

      if (/^(?:workshop\s*)?title\s*[:\-–]?$/i.test(line) && lines[i + 1]) {
        if (!title && !/^category$/i.test(lines[i + 1])) title = lines[++i];
        continue;
      }
      if (/^title\s*[:\-–]\s*(.+)$/i.test(line)) {
        title = line.replace(/^title\s*[:\-–]\s*/i, '').trim();
        continue;
      }
      if (/^category\s*[:\-–]\s*(.+)$/i.test(line)) {
        category = line.replace(/^category\s*[:\-–]\s*/i, '').trim();
        continue;
      }
      if (/^duration\s*[:\-–]\s*(.+)$/i.test(line)) {
        const val = line.replace(/^duration\s*[:\-–]\s*/i, '').trim();
        if (currentMod) currentMod.duration = val;
        else if (!duration) duration = val;
        continue;
      }
      if (/^(?:fee|price)(?:\s*\([^)]*\))?\s*[:\-–]\s*(.+)$/i.test(line)) {
        const num = line.replace(/[^0-9.]/g, '');
        if (num) fee = Number(num);
        continue;
      }
      if (/^location(?:\s+or\s+platform)?\s*[:\-–]\s*(.+)$/i.test(line)) {
        locationOrPlatform = line.replace(/^location(?:\s+or\s+platform)?\s*[:\-–]\s*/i, '').trim();
        continue;
      }
      if (/^\d{2}-\d{2}-\d{4}$/.test(line) && !upcomingDate) {
        const [dd, mm, yyyy] = line.split('-');
        upcomingDate = `${yyyy}-${mm}-${dd}`;
        continue;
      }

      const modMatch = line.match(/^(?:module|unit|day|session)\s*\d+\s*[:\-–—]?\s*(.+)$/i);
      if (modMatch) {
        if (currentMod) curriculum.push(currentMod);
        const rawTitle = modMatch[1].trim();
        const durMatch = rawTitle.match(/\(([^)]*(?:hr|hour|day|min)[^)]*)\)\s*$/i);
        currentMod = {
          moduleTitle: durMatch ? rawTitle.replace(durMatch[0], '').trim() : rawTitle,
          duration: durMatch ? durMatch[1].trim() : '',
          topics: [],
        };
        continue;
      }

      if (currentMod) {
        const topic = line.replace(/^[-•*▪◦\d.)]+\s*/, '').trim();
        if (topic) currentMod.topics.push(topic);
      }
    }

    if (currentMod) curriculum.push(currentMod);

    return {
      title: title || lines[0] || '',
      category,
      duration,
      fee,
      upcomingDate,
      locationOrPlatform,
      shortDescription: shortDescLines.join(' ').slice(0, 350),
      fullDescription: fullDescLines.join('\n'),
      curriculum,
    };
  },
};
