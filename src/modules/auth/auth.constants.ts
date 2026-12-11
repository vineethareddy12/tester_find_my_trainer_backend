export const AUTH_CONSTANTS = {
  REFRESH_COOKIE_NAME: 'fmt_refresh_token',
  PUBLIC_ALLOWED_ROLES: ['TRAINER', 'APPLICANT'] as const,
  EMAIL_VERIFICATION_EXPIRY_HOURS: 24,
  PASSWORD_RESET_EXPIRY_HOURS: 1,
  INVALID_CREDENTIALS_MESSAGE: 'Invalid email or password',
  REUSE_DETECTED_MESSAGE: 'Session reuse detected; all sessions in family revoked',
} as const;

export const TRAINER_INVITE_PENDING_HASH = 'PENDING_TRAINER_INVITE_V1';
