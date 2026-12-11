import { RoleCode } from '@prisma/client';

export interface PermissionCatalogItem {
  code: string;
  module: 'admin' | 'trainer' | 'applicant';
  description: string;
}

export const PERMISSION_CATALOG: PermissionCatalogItem[] = [
  { code: 'admin.dashboard.view', module: 'admin', description: 'View admin dashboard overview and analytics' },
  { code: 'admin.trainers.view', module: 'admin', description: 'View all trainers and verification queues' },
  { code: 'admin.trainers.approve', module: 'admin', description: 'Approve trainer accounts, profiles, and demos' },
  { code: 'admin.trainers.reject', module: 'admin', description: 'Reject or request info on trainer accounts and demos' },
  { code: 'admin.trainers.publish', module: 'admin', description: 'Publish, unpublish, suspend, or reactivate trainers' },
  { code: 'admin.bookings.view', module: 'admin', description: 'View all centralized bookings and status history' },
  { code: 'admin.bookings.assign', module: 'admin', description: 'Assign or reassign booking requests to trainers' },
  { code: 'admin.bookings.confirm', module: 'admin', description: 'Finalize, confirm, reschedule, or cancel bookings' },
  { code: 'admin.inquiries.view', module: 'admin', description: 'View public inquiries and contact leads' },
  { code: 'admin.inquiries.update', module: 'admin', description: 'Update public inquiry status and follow-up notes' },
  { code: 'admin.applicants.manage', module: 'admin', description: 'View and manage student and corporate applicants' },
  { code: 'admin.skills.manage', module: 'admin', description: 'Manage skill categories and technologies' },
  { code: 'admin.training.manage', module: 'admin', description: 'Manage platform training modes, offerings, capacities, and pricing config' },
  { code: 'admin.availability.manage', module: 'admin', description: 'View and govern trainer availability schedules, slots, and conflicts' },
  { code: 'admin.corporate.manage', module: 'admin', description: 'Manage corporate requests, shortlists, and quotations' },
  { code: 'admin.reviews.moderate', module: 'admin', description: 'Moderate submitted trainer reviews' },
  { code: 'admin.reports.view', module: 'admin', description: 'View operational reports and analytics' },
  { code: 'admin.settings.manage', module: 'admin', description: 'Manage roles, permissions, users, settings, and audit logs' },

  { code: 'trainer.dashboard.view', module: 'trainer', description: 'View trainer portal dashboard' },
  { code: 'trainer.profile.view', module: 'trainer', description: 'View own trainer profile' },
  { code: 'trainer.profile.update', module: 'trainer', description: 'Update own trainer profile, experience, certifications, documents' },
  { code: 'trainer.skills.manage', module: 'trainer', description: 'Manage own trainer skills' },
  { code: 'trainer.demos.manage', module: 'trainer', description: 'Upload, replace, and delete own skill demo videos' },
  { code: 'trainer.offerings.manage', module: 'trainer', description: 'Manage own training offerings and modes' },
  { code: 'trainer.availability.manage', module: 'trainer', description: 'Manage own availability schedules and blocked dates' },
  { code: 'trainer.bookings.view', module: 'trainer', description: 'View booking requests assigned by admin' },
  { code: 'trainer.bookings.respond', module: 'trainer', description: 'Accept, reject, or suggest alternative timings for assigned bookings' },
  { code: 'trainer.sessions.view', module: 'trainer', description: 'View confirmed, completed, and cancelled sessions' },

  { code: 'applicant.dashboard.view', module: 'applicant', description: 'View applicant portal dashboard' },
  { code: 'applicant.profile.update', module: 'applicant', description: 'Update own applicant profile' },
  { code: 'applicant.trainers.view', module: 'applicant', description: 'View public verified trainer profiles and demos' },
  { code: 'applicant.trainers.search', module: 'applicant', description: 'Search and filter public trainers' },
  { code: 'applicant.bookings.create', module: 'applicant', description: 'Submit centralized training booking requests' },
  { code: 'applicant.bookings.view', module: 'applicant', description: 'View own booking requests and tracking history' },
  { code: 'applicant.bookings.cancel', module: 'applicant', description: 'Cancel or request reschedule for own bookings' },
  { code: 'applicant.corporate.manage', module: 'applicant', description: 'Submit corporate training requests and respond to quotations' },
  { code: 'applicant.reviews.create', module: 'applicant', description: 'Submit reviews for completed trainings' },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  ADMIN: PERMISSION_CATALOG.filter((p) => p.module === 'admin').map((p) => p.code),
  TRAINER: PERMISSION_CATALOG.filter((p) => p.module === 'trainer').map((p) => p.code),
  APPLICANT: PERMISSION_CATALOG.filter((p) => p.module === 'applicant').map((p) => p.code),
};

export function mapPermissionCodesToRecords(codes: string[]) {
  const catalogByCode = new Map(PERMISSION_CATALOG.map((p) => [p.code, p]));
  return codes
    .map((code) => catalogByCode.get(code))
    .filter((item): item is PermissionCatalogItem => Boolean(item))
    .map((item) => ({
      id: item.code,
      code: item.code,
      module: item.module,
      description: item.description,
    }));
}
