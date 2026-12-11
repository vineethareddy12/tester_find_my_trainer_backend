export const OFFERINGS_CONSTANTS = {
  PERMISSION_TRAINER_MANAGE: 'trainer.offerings.manage',
  PERMISSION_ADMIN_MANAGE: 'admin.training.manage',
  SETTING_KEY_TRAINING_CONFIG: 'training.configuration',

  DURATION_UNITS: ['HOURS', 'DAYS', 'WEEKS'] as const,
  DEFAULT_TIMEZONE: 'Asia/Kolkata',
  DEFAULT_PLATFORMS: ['Zoom', 'Google Meet', 'MS Teams'] as const,
  DEFAULT_CURRENCIES: ['INR', 'USD', 'EUR'] as const,

  DEFAULT_CONFIG: {
    supportedModes: [] as string[],
    defaultPlatforms: [] as string[],
    defaultTimeZone: 'Asia/Kolkata',
    supportedCurrencies: [] as string[],
    minOfferingPrice: 0,
    batchPresets: {} as Record<string, { label?: string; min: number; max: number; editable: boolean }>,
    pricingNote: '',
  },
} as const;
