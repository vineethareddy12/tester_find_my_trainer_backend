import { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { AppError } from '../common/errors';
import { logger } from '../common/services/logger.service';
import { env } from '../config/env';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (err instanceof MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed size limit.'
        : err.message;
    return res.status(400).json({
      success: false,
      code: 'UPLOAD_ERROR',
      message,
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  logger.error('Unhandled API exception', {
    error: err instanceof Error ? err.message : String(err),
    stack: env.NODE_ENV === 'development' && err instanceof Error ? err.stack : undefined,
  });

  return res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected server error occurred',
  });
}
