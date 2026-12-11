import { NextFunction, Request, Response } from 'express';
import { AnyZodObject, ZodError } from 'zod';
import { BadRequestError } from '../common/errors';

export function validateRequest(schema: AnyZodObject, inlineBodyFields = false) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse({
        body: req.body,
        params: req.params,
        query: req.query,
      });
      req.body = parsed.body ?? req.body;
      req.params = parsed.params ?? req.params;
      req.query = parsed.query ?? req.query;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const full = error.flatten().fieldErrors;
        if (inlineBodyFields) {
          const fields: Record<string, string[]> = Object.create(null);
          for (const issue of error.issues) {
            if (issue.path[0] !== 'body' || typeof issue.path[1] !== 'string') continue;
            (fields[issue.path[1]] ??= []).push(issue.message);
          }
          next(new BadRequestError('Check the highlighted fields', Object.keys(fields).length ? fields : full));
        } else next(new BadRequestError('Validation failed', full));
        return;
      }
      next(error);
    }
  };
}
