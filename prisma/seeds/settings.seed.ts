import { prisma } from '../../src/config/database';

export async function seedPlatformSettings(): Promise<void> {
  const defaultSettings: Array<{ key: string; value: object; description: string }> = [
    {
      key: 'booking.require_applicant_replacement_approval',
      value: { enabled: true },
      description: 'Require applicant approval before Admin confirms a booking with an alternative trainer',
    },
    {
      key: 'trainer.require_approved_demo_to_publish',
      value: { enabled: true },
      description: 'Require at least one admin-approved skill demo video before publishing a trainer profile',
    },
    {
      key: 'training.configuration',
      value: {
        supportedModes: ['ONLINE', 'OFFLINE'],
        defaultPlatforms: ['Zoom', 'Google Meet'],
        defaultTimeZone: 'Asia/Kolkata',
        supportedCurrencies: ['INR', 'USD'],
        minOfferingPrice: 0,
        batchPresets: {
          ONE_TO_ONE: { label: 'One-to-One', minSeats: 1, maxSeats: 1, allowCustomSize: false },
          GROUP: { label: 'Group Batch', minSeats: 2, maxSeats: 20, allowCustomSize: true },
        },
        pricingNote: '',
      },
      description: 'Platform training modes, batch capacity presets, and pricing guidelines (configured by Admin)',
    },
  ];

  for (const setting of defaultSettings) {
    await prisma.platformSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  const defaultTemplates = [
    {
      key: 'BOOKING_REQUEST_RECEIVED',
      name: 'Booking Request Received',
      channel: 'EMAIL_AND_IN_APP',
      subjectTemplate: '{{appName}} — Booking Request Received ({{bookingNumber}})',
      bodyTemplate:
        'Hello {{applicantName}}, we have received your booking request {{bookingNumber}} for {{skillName}} on {{preferredDate}}. Our Admin team will coordinate trainer availability shortly.',
      placeholdersJson: ['appName', 'applicantName', 'bookingNumber', 'skillName', 'preferredDate'],
    },
    {
      key: 'BOOKING_CONFIRMED',
      name: 'Booking Confirmed',
      channel: 'EMAIL_AND_IN_APP',
      subjectTemplate: '{{appName}} — Session Confirmed ({{bookingNumber}})',
      bodyTemplate:
        'Hello {{applicantName}}, your booking {{bookingNumber}} with {{trainerName}} is confirmed for {{confirmedDate}} ({{confirmedTime}} {{timeZone}}). Access details: {{meetingLinkOrVenue}}.',
      placeholdersJson: [
        'appName',
        'applicantName',
        'bookingNumber',
        'trainerName',
        'confirmedDate',
        'confirmedTime',
        'timeZone',
        'meetingLinkOrVenue',
      ],
    },
    {
      key: 'CORPORATE_QUOTATION_SENT',
      name: 'Corporate Quotation Issued',
      channel: 'EMAIL_AND_IN_APP',
      subjectTemplate: '{{appName}} — Corporate Proposal {{quotationNumber}} Ready',
      bodyTemplate:
        'Dear {{contactPerson}}, your formal corporate quotation {{quotationNumber}} ({{currency}} {{totalAmount}}) for {{companyName}} ({{referenceCode}}) is ready for review.',
      placeholdersJson: [
        'appName',
        'contactPerson',
        'quotationNumber',
        'currency',
        'totalAmount',
        'companyName',
        'referenceCode',
      ],
    },
    {
      key: 'TRAINER_APPROVED',
      name: 'Trainer Account Approved',
      channel: 'EMAIL_AND_IN_APP',
      subjectTemplate: '{{appName}} — Your Trainer Account is Approved',
      bodyTemplate:
        'Congratulations {{trainerName}}! Your trainer account has passed Stage 1 verification. Log in to upload skills, skill demos, offerings, and availability slots.',
      placeholdersJson: ['appName', 'trainerName'],
    },
    {
      key: 'REVIEW_MODERATED',
      name: 'Trainer Review Moderation Notice',
      channel: 'EMAIL_AND_IN_APP',
      subjectTemplate: '{{appName}} — Review Moderation Update',
      bodyTemplate:
        'Hello {{applicantName}}, your review for {{trainerName}} has been reviewed and is now {{status}}.',
      placeholdersJson: ['appName', 'applicantName', 'trainerName', 'status'],
    },
  ];

  for (const tpl of defaultTemplates) {
    await prisma.notificationTemplate.upsert({
      where: { key: tpl.key },
      update: {},
      create: tpl,
    });
  }
}
