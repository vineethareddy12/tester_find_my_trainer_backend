import {
  ApplicantType,
  ApprovalStatus,
  BookingStatus,
  CorporateRequestStatus,
  ReviewModerationStatus,
  TrainerAccountStatus,
} from '@prisma/client';
import { ReportsPrismaModels } from './reports.model';
import { PENDING_BOOKING_STATUSES } from './reports.constants';

export const reportsRepository = {
  async fetchSummaryAggregates(months: number) {
    const startWindow = new Date();
    startWindow.setUTCMonth(startWindow.getUTCMonth() - (months - 1));
    startWindow.setUTCDate(1);
    startWindow.setUTCHours(0, 0, 0, 0);

    const [
      totalTrainers,
      publishedTrainers,
      pendingTrainerAccounts,
      pendingTrainerProfiles,
      pendingDemoReviews,
      totalApplicants,
      studentApplicants,
      corporateApplicants,
      totalBookings,
      pendingBookings,
      confirmedBookings,
      completedBookings,
      cancelledBookings,
      totalCorporateRequests,
      confirmedCorporateBookings,
      pendingReviewsModeration,
      statusGroups,
      modeGroups,
      bookingsForAnalytics,
      confirmationsForTurnaround,
      applicantBookingCounts,
      topTrainerRows,
      recentAuditRows,
    ] = await Promise.all([
      ReportsPrismaModels.trainerProfile.count(),
      ReportsPrismaModels.trainerProfile.count({ where: { isPublished: true } }),
      ReportsPrismaModels.trainerProfile.count({
        where: { accountStatus: TrainerAccountStatus.PENDING_APPROVAL },
      }),
      ReportsPrismaModels.trainerProfile.count({
        where: { profileApprovalStatus: ApprovalStatus.PENDING },
      }),
      ReportsPrismaModels.skillDemoVideo.count({
        where: { reviewStatus: ApprovalStatus.PENDING },
      }),
      ReportsPrismaModels.applicantProfile.count(),
      ReportsPrismaModels.applicantProfile.count({
        where: { applicantType: ApplicantType.INDIVIDUAL },
      }),
      ReportsPrismaModels.applicantProfile.count({
        where: { applicantType: ApplicantType.CORPORATE },
      }),
      ReportsPrismaModels.booking.count(),
      ReportsPrismaModels.booking.count({ where: { status: { in: PENDING_BOOKING_STATUSES } } }),
      ReportsPrismaModels.booking.count({ where: { status: BookingStatus.CONFIRMED } }),
      ReportsPrismaModels.booking.count({ where: { status: BookingStatus.COMPLETED } }),
      ReportsPrismaModels.booking.count({
        where: {
          status: { in: [BookingStatus.CANCELLED, BookingStatus.REJECTED_BY_TRAINER] },
        },
      }),
      ReportsPrismaModels.corporateTrainingRequest.count(),
      ReportsPrismaModels.corporateTrainingRequest.count({
        where: { status: CorporateRequestStatus.BOOKING_CONFIRMED },
      }),
      ReportsPrismaModels.trainerReview.count({
        where: {
          OR: [{ status: ReviewModerationStatus.PENDING }, { isReported: true }],
        },
      }),
      ReportsPrismaModels.booking.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      ReportsPrismaModels.booking.groupBy({
        by: ['trainingMode'],
        _count: { id: true },
      }),
      ReportsPrismaModels.booking.findMany({
        where: { createdAt: { gte: startWindow } },
        select: {
          createdAt: true,
          trainerSkill: { select: { skill: { select: { name: true } } } },
        },
      }),
      ReportsPrismaModels.bookingConfirmation.findMany({
        select: {
          confirmedAt: true,
          booking: { select: { createdAt: true } },
        },
        take: 250,
        orderBy: { confirmedAt: 'desc' },
      }),
      ReportsPrismaModels.booking.groupBy({
        by: ['applicantUserId'],
        _count: { id: true },
      }),
      ReportsPrismaModels.trainerProfile.findMany({
        take: 10,
        orderBy: [{ reviewCount: 'desc' }, { averageRating: 'desc' }, { createdAt: 'desc' }],
        include: {
          user: { select: { fullName: true } },
          assignedBookings: {
            where: {
              status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
            },
            select: { status: true },
          },
        },
      }),
      ReportsPrismaModels.adminAuditLog.findMany({
        take: 12,
        orderBy: { createdAt: 'desc' },
        include: { adminUser: { select: { fullName: true } } },
      }),
    ]);

    return {
      totalTrainers,
      publishedTrainers,
      pendingTrainerApprovals: pendingTrainerAccounts + pendingTrainerProfiles,
      pendingDemoReviews,
      totalApplicants,
      studentApplicants,
      corporateApplicants,
      totalBookings,
      pendingBookings,
      confirmedBookings,
      completedBookings,
      cancelledBookings,
      totalCorporateRequests,
      confirmedCorporateBookings,
      pendingReviewsModeration,
      statusGroups,
      modeGroups,
      bookingsForAnalytics,
      confirmationsForTurnaround,
      applicantBookingCounts,
      topTrainerRows,
      recentAuditRows,
    };
  },

  async fetchExportTrainers() {
    return ReportsPrismaModels.trainerProfile.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { fullName: true, email: true } },
        _count: { select: { skills: true, assignedBookings: true } },
      },
    });
  },

  async fetchExportBookings() {
    return ReportsPrismaModels.booking.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        applicantUser: { select: { fullName: true, email: true } },
        assignedTrainer: { include: { user: { select: { fullName: true } } } },
        trainerSkill: { include: { skill: { select: { name: true } } } },
      },
    });
  },

  async fetchExportApplicants() {
    return ReportsPrismaModels.applicantProfile.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            fullName: true,
            email: true,
            _count: { select: { applicantBookings: true } },
          },
        },
      },
    });
  },

  async fetchExportCorporate() {
    return ReportsPrismaModels.corporateTrainingRequest.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        corporateClient: { select: { companyName: true, contactEmail: true } },
        selectedTrainerProfile: { include: { user: { select: { fullName: true } } } },
      },
    });
  },
};
