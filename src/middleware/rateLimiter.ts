import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const windowMs = env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000;

export const authRateLimiter = rateLimit({
  windowMs,
  max: env.RATE_LIMIT_AUTH_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many authentication attempts. Please try again shortly.',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs,
  max: env.NODE_ENV === 'production' ? env.RATE_LIMIT_API_MAX : Math.max(env.RATE_LIMIT_API_MAX, 10000),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many requests from this client. Please wait a moment and try again.',
  },
});
