import { BookingStatus } from '@prisma/client';
import { paymentService } from '../../../integrations/payments/payment.service';
import { AdminReportsSummaryDto } from './reports.dto';
import { buildCsvString } from './reports.mapper';
import { reportsRepository } from './reports.repository';
import { paymentSummary } from '../payments/payments.service';
import { ReportCsvType } from './reports.types';

export const reportsService = {
  async getSummary(months = 6): Promise<AdminReportsSummaryDto> {
    const [raw, bookingPayments] = await Promise.all([reportsRepository.fetchSummaryAggregates(months), paymentSummary()]);

    // Average turnaround in hours from Booking creation to Admin Confirmation
    let averageTurnaroundHours = 0;
    if (raw.confirmationsForTurnaround.length > 0) {
      const totalMs = raw.confirmationsForTurnaround.reduce(
        (sum, c) => sum + Math.max(0, c.confirmedAt.getTime() - c.booking.createdAt.getTime()),
        0,
      );
      averageTurnaroundHours = Number(
        (totalMs / raw.confirmationsForTurnaround.length / (1000 * 60 * 60)).toFixed(1),
      );
    }

    // Repeat applicant rate (% of applicants with >= 2 bookings)
    const uniqueBookingApplicants = raw.applicantBookingCounts.length;
    const repeatApplicants = raw.applicantBookingCounts.filter((a) => a._count.id >= 2).length;
    const repeatApplicantRatePct =
      uniqueBookingApplicants > 0
        ? Math.round((repeatApplicants / uniqueBookingApplicants) * 100)
        : 0;

    // Skill demand & monthly trends
    const skillCountMap = new Map<string, number>();
    const monthCountMap = new Map<string, number>();

    const now = new Date();
    for (let i = months - 1; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      monthCountMap.set(key, 0);
    }

    for (const row of raw.bookingsForAnalytics) {
      const skillName = row.trainerSkill.skill.name;
      skillCountMap.set(skillName, (skillCountMap.get(skillName) ?? 0) + 1);

      const monthKey = `${row.createdAt.getUTCFullYear()}-${String(
        row.createdAt.getUTCMonth() + 1,
      ).padStart(2, '0')}`;
      if (monthCountMap.has(monthKey)) {
        monthCountMap.set(monthKey, (monthCountMap.get(monthKey) ?? 0) + 1);
      }
    }

    const skillDemand = Array.from(skillCountMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const monthlyBookingTrends = Array.from(monthCountMap.entries()).map(([label, count]) => ({
      label,
      count,
    }));

    return {
      bookingPayments,
      kpis: {
        totalTrainers: raw.totalTrainers,
        publishedTrainers: raw.publishedTrainers,
        pendingTrainerApprovals: raw.pendingTrainerApprovals,
        pendingDemoReviews: raw.pendingDemoReviews,
        totalApplicants: raw.totalApplicants,
        studentApplicants: raw.studentApplicants,
        corporateApplicants: raw.corporateApplicants,
        totalBookings: raw.totalBookings,
        pendingBookings: raw.pendingBookings,
        confirmedBookings: raw.confirmedBookings,
        completedBookings: raw.completedBookings,
        cancelledOrRejectedBookings: raw.cancelledBookings,
        averageTurnaroundHours,
        repeatApplicantRatePct,
        totalCorporateRequests: raw.totalCorporateRequests,
        confirmedCorporateBookings: raw.confirmedCorporateBookings,
        pendingReviewsModeration: raw.pendingReviewsModeration,
        paymentGateway: paymentService.getGatewayStatus(),
      },
      bookingStatusDistribution: raw.statusGroups.map((g) => ({
        label: g.status,
        count: g._count.id,
      })),
      modeDistribution: raw.modeGroups.map((m) => ({
        label: m.trainingMode,
        count: m._count.id,
      })),
      skillDemand,
      monthlyBookingTrends,
      topTrainers: raw.topTrainerRows.map((t) => ({
        id: t.id,
        fullName: t.user.fullName,
        averageRating: t.averageRating ? Number(t.averageRating) : null,
        reviewCount: t.reviewCount,
        completedSessions: t.assignedBookings.filter((b) => b.status === BookingStatus.COMPLETED)
          .length,
        confirmedSessions: t.assignedBookings.filter((b) => b.status === BookingStatus.CONFIRMED)
          .length,
        isPublished: t.isPublished,
      })),
      recentActivity: raw.recentAuditRows.map((a) => ({
        id: a.id,
        action: a.action,
        targetEntity: a.targetEntity,
        actorName: a.adminUser.fullName,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  },

  async exportCsv(type: ReportCsvType): Promise<{ fileName: string; csv: string }> {
    const dateStamp = new Date().toISOString().slice(0, 10);

    switch (type) {
      case 'trainers': {
        const rows = await reportsRepository.fetchExportTrainers();
        return {
          fileName: `trainers-report-${dateStamp}.csv`,
          csv: buildCsvString(
            ['Trainer Name', 'Email', 'City', 'Account Status', 'Profile Status', 'Published', 'Avg Rating', 'Reviews', 'Skills Count', 'Bookings Count'],
            rows.map((r) => [
              r.user.fullName,
              r.user.email,
              r.city ?? '',
              r.accountStatus,
              r.profileApprovalStatus,
              r.isPublished ? 'Yes' : 'No',
              r.averageRating ? Number(r.averageRating) : '',
              r.reviewCount,
              r._count.skills,
              r._count.assignedBookings,
            ]),
          ),
        };
      }
      case 'applicants': {
        const rows = await reportsRepository.fetchExportApplicants();
        return {
          fileName: `applicants-report-${dateStamp}.csv`,
          csv: buildCsvString(
            ['Applicant Name', 'Email', 'Type', 'City', 'Organization', 'Bookings Submitted'],
            rows.map((r) => [
              r.user.fullName,
              r.user.email,
              r.applicantType,
              r.city ?? '',
              r.organizationName ?? '',
              r.user._count.applicantBookings,
            ]),
          ),
        };
      }
      case 'corporate': {
        const rows = await reportsRepository.fetchExportCorporate();
        return {
          fileName: `corporate-report-${dateStamp}.csv`,
          csv: buildCsvString(
            ['Reference', 'Company', 'Contact Email', 'Scope', 'Participants', 'Mode', 'Status', 'Finalized Trainer', 'Created At'],
            rows.map((r) => [
              r.referenceCode,
              r.corporateClient.companyName,
              r.corporateClient.contactEmail,
              r.technologyScope,
              r.participantCount,
              r.deliveryMode,
              r.status,
              r.selectedTrainerProfile?.user.fullName ?? '',
              r.createdAt.toISOString(),
            ]),
          ),
        };
      }
      case 'skills': {
        const summary = await this.getSummary(12);
        return {
          fileName: `skill-demand-report-${dateStamp}.csv`,
          csv: buildCsvString(
            ['Skill', 'Booking Requests'],
            summary.skillDemand.map((s) => [s.label, s.count]),
          ),
        };
      }
      case 'bookings':
      default: {
        const rows = await reportsRepository.fetchExportBookings();
        return {
          fileName: `bookings-report-${dateStamp}.csv`,
          csv: buildCsvString(
            ['Booking Number', 'Status', 'Type', 'Mode', 'Skill', 'Applicant', 'Assigned Trainer', 'Learners', 'Preferred Date', 'Admin Quote', 'Trainer Payout'],
            rows.map((r) => [
              r.bookingNumber,
              r.status,
              r.trainingType,
              r.trainingMode,
              r.trainerSkill.skill.name,
              r.applicantUser.fullName,
              r.assignedTrainer?.user.fullName ?? '',
              r.learnersCount,
              r.preferredDate?.toISOString().slice(0, 10) ?? '',
              r.adminQuotedFee ? Number(r.adminQuotedFee) : '',
              r.trainerPayoutFee ? Number(r.trainerPayoutFee) : '',
            ]),
          ),
        };
      }
    }
  },
};
