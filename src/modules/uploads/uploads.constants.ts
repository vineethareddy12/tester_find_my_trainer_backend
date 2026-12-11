export const UPLOADS_CONSTANTS = {
  IMAGE_MAX_BYTES: 5 * 1024 * 1024,
  DOCUMENT_MAX_BYTES: 10 * 1024 * 1024,
  VIDEO_MAX_BYTES: 100 * 1024 * 1024,
  IMAGE_MIMES: ['image/jpeg', 'image/png', 'image/webp'] as readonly string[],
  DOCUMENT_MIMES: ['application/pdf', 'image/jpeg', 'image/png'] as readonly string[],
  VIDEO_MIMES: ['video/mp4', 'video/webm', 'video/quicktime'] as readonly string[],
} as const;
