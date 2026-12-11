import { NotFoundError } from '../../common/errors';
import { env } from '../../config/env';
import { emailService } from '../../integrations/email/email.service';
import {
  toPublicDemoItemDto,
  toPublicSkillCategoriesDto,
  toPublicTrainerCardDto,
  toPublicTrainerDetailDto,
} from './public.mapper';
import { publicRepository } from './public.repository';
import {
  ContactInquiryInput,
  PublicDemosFilter,
  PublicTrainersFilter,
  TrainerBookingInquiryInput,
} from './public.types';
import { ContactInquiryResponseDto, PublicTrainerCardDto } from './public.dto';

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));

function matchesCityOrLocation(card: PublicTrainerCardDto, needle: string): boolean {
  const q = needle.trim().toLowerCase();
  const candidates = [
    card.city,
    card.state,
    card.country,
    ...card.offlineCities,
    ...card.preferredLocations,
  ]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.toLowerCase());

  return candidates.some((c) => c.includes(q));
}

function matchesLanguage(card: PublicTrainerCardDto, languageNeedle: string): boolean {
  const q = languageNeedle.trim().toLowerCase();
  return card.languages.some((lang) => lang.toLowerCase().includes(q));
}

function sortCards(cards: PublicTrainerCardDto[], sort: PublicTrainersFilter['sort']): PublicTrainerCardDto[] {
  const sorted = [...cards];
  switch (sort) {
    case 'experience_desc':
      sorted.sort((a, b) => b.experienceYears - a.experienceYears);
      break;
    case 'rating_desc':
      sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviewCount - a.reviewCount);
      break;
    case 'price_asc':
      sorted.sort((a, b) => (a.startingPrice ?? Number.MAX_SAFE_INTEGER) - (b.startingPrice ?? Number.MAX_SAFE_INTEGER));
      break;
    case 'price_desc':
      sorted.sort((a, b) => (b.startingPrice ?? -1) - (a.startingPrice ?? -1));
      break;
    case 'relevance':
    default:
      sorted.sort((a, b) => {
        const scoreA = (a.hasApprovedDemo ? 10 : 0) + (a.rating ?? 0) + a.experienceYears * 0.2;
        const scoreB = (b.hasApprovedDemo ? 10 : 0) + (b.rating ?? 0) + b.experienceYears * 0.2;
        return scoreB - scoreA;
      });
      break;
  }
  return sorted;
}

export const publicService = {
  async listTrainers(filter: PublicTrainersFilter) {
    const rawRecords = await publicRepository.findPublishedTrainers(filter);
    let cards = rawRecords.map(toPublicTrainerCardDto);

    const cityNeedle = filter.city || filter.location;
    if (cityNeedle) {
      cards = cards.filter((c) => matchesCityOrLocation(c, cityNeedle));
    }

    if (filter.language) {
      cards = cards.filter((c) => matchesLanguage(c, filter.language!));
    }

    if (filter.minRating !== undefined && filter.minRating > 0) {
      cards = cards.filter((c) => c.rating !== null && c.rating >= filter.minRating!);
    }

    cards = sortCards(cards, filter.sort);

    const total = cards.length;
    const start = (filter.page - 1) * filter.limit;
    const items = cards.slice(start, start + filter.limit);

    return { items, total };
  },

  async getTrainerDetail(id: string) {
    const record = await publicRepository.findPublishedTrainerById(id);
    if (!record) {
      throw new NotFoundError('Published trainer not found');
    }
    return toPublicTrainerDetailDto(record);
  },

  async listDemos(filter: PublicDemosFilter) {
    const { items, total } = await publicRepository.findApprovedPublicDemos(filter);
    return {
      items: items.map(toPublicDemoItemDto),
      total,
    };
  },

  async listSkills() {
    const categories = await publicRepository.findPublicSkillsWithCounts();
    return toPublicSkillCategoriesDto(categories);
  },

  async submitContact(input: ContactInquiryInput): Promise<ContactInquiryResponseDto> {
    const created = await publicRepository.createContactInquiry(input);

    if (env.EMAIL_FROM) {
      await emailService
        .send({
          to: env.EMAIL_FROM,
          subject: `[Find My Trainer Inquiry] ${input.subject}`,
          html: `<p><strong>From:</strong> ${input.name} (${input.email})${input.phone ? ` • ${input.phone}` : ''}</p><p><strong>Subject:</strong> ${input.subject}</p><p>${input.message}</p>`,
          text: `From: ${input.name} (${input.email})${input.phone ? ` | ${input.phone}` : ''}\nSubject: ${input.subject}\n\n${input.message}`,
        })
        .catch(() => undefined);
    }

    await publicRepository
      .notifyAdminsOfPublicInquiry(
        `New Contact Inquiry from ${input.name}`,
        `${input.subject} (${input.email})`,
      )
      .catch(() => undefined);

    return {
      id: created.id,
      source: created.source,
      name: created.name,
      email: created.email,
      phone: created.phone,
      subject: created.subject,
      trainerName: created.trainerName,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  },

  async submitTrainerInquiry(input: TrainerBookingInquiryInput): Promise<ContactInquiryResponseDto> {
    const officialName = input.trainerProfileId
      ? await publicRepository.findPublishedTrainerNameById(input.trainerProfileId)
      : null;
    const isUnassignedTeam = input.trainingType === 'CORPORATE' && !input.trainerProfileId && !input.trainerName;
    const resolvedTrainerName = isUnassignedTeam ? null : officialName || input.trainerName || 'Selected Trainer';
    const subject = isUnassignedTeam ? 'Team Training Inquiry' : `Trainer Booking Inquiry: ${resolvedTrainerName}`;
    const messageText =
      input.message?.trim() ||
      (isUnassignedTeam
        ? `Team training requested for ${input.learnersCount} learners${input.skillName ? ` (${input.skillName})` : ''}.`
        : `Visitor requested booking information for ${resolvedTrainerName}${input.skillName ? ` (${input.skillName})` : ''}.`);

    const created = await publicRepository.createContactInquiry({
      source: 'TRAINER_BOOKING',
      name: input.name,
      email: input.email,
      phone: input.phone,
      subject,
      message: messageText,
      trainerProfileId: input.trainerProfileId,
      trainerName: resolvedTrainerName ?? undefined,
      skillName: input.skillName,
      offeringTitle: input.offeringTitle,
      preferredMode: input.preferredMode,
      preferredDate: input.preferredDate,
      trainingType: input.trainingType,
      learnersCount: input.learnersCount,
    });

    if (env.EMAIL_FROM) {
      await emailService
        .send({
          to: env.EMAIL_FROM,
          subject: `[Find My Trainer Booking Lead] ${subject}`,
          html: `<p><strong>Lead:</strong> ${escapeHtml(input.name)} (${escapeHtml(input.email)} • ${escapeHtml(input.phone)})</p>${resolvedTrainerName ? `<p><strong>Trainer:</strong> ${escapeHtml(resolvedTrainerName)}</p>` : ''}${input.learnersCount ? `<p><strong>Learners:</strong> ${input.learnersCount}</p>` : ''}${input.offeringTitle ? `<p><strong>Offering:</strong> ${escapeHtml(input.offeringTitle)}</p>` : ''}${input.skillName ? `<p><strong>Skill:</strong> ${escapeHtml(input.skillName)}</p>` : ''}${input.preferredMode ? `<p><strong>Mode:</strong> ${escapeHtml(input.preferredMode)}</p>` : ''}${input.preferredDate ? `<p><strong>Preferred Date:</strong> ${escapeHtml(input.preferredDate)}</p>` : ''}<p>${escapeHtml(messageText)}</p>`,
          text: `Lead: ${input.name} (${input.email} | ${input.phone})\n${resolvedTrainerName ? `Trainer: ${resolvedTrainerName}` : `Team size: ${input.learnersCount}`}\n${messageText}`,
        })
        .catch(() => undefined);
    }

    await publicRepository
      .notifyAdminsOfPublicInquiry(
        `New ${subject}`,
        isUnassignedTeam
          ? `${input.name} requested team training for ${input.learnersCount} learners.`
          : `${input.name} (${input.phone} • ${input.email}) wants to book ${resolvedTrainerName}.`,
      )
      .catch(() => undefined);

    return {
      id: created.id,
      source: created.source,
      name: created.name,
      email: created.email,
      phone: created.phone,
      subject: created.subject,
      trainerName: created.trainerName,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  },
};
