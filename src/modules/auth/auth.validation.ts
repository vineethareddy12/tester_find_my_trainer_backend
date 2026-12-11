import { ApplicantType } from '@prisma/client';
import { z } from 'zod';

export const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(100)
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

// Text, not a number: preserve the country prefix and any significant leading zero.
export const phoneField = z.string().trim().max(32, 'Phone number is too long').optional()
  .transform((value, ctx) => {
    if (!value) return undefined;
    const compact = value.replace(/[ ()-]/g, '');
    if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
    if (/^[6-9]\d{9}$/.test(compact)) return `+91${compact}`;
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a 10-digit Indian mobile number or a number with its country code (e.g. +91)' });
    return z.NEVER;
  });
export const registrationName = z.string().trim().min(2, 'Enter your full name (at least 2 characters)')
  .max(120, 'Full name must be 120 characters or fewer')
  .refine((name) => /\p{L}/u.test(name), 'Full name must contain at least one letter');
const registrationPassword = strongPassword.refine(
  (password) => new TextEncoder().encode(password).length <= 72,
  'Password is too long (maximum 72 bytes)',
);

export const registerSchema = z.object({
  body: z
    .object({
      email: z.string().trim().email('Enter a valid email address').max(160, 'Email must be 160 characters or fewer'),
      password: registrationPassword,
      fullName: registrationName,
      phone: phoneField,
      role: z.enum(['TRAINER', 'APPLICANT'], {
        errorMap: () => ({ message: 'Public registration only supports TRAINER or APPLICANT roles' }),
      }),
      city: z.string().trim().max(100, 'City must be 100 characters or fewer').optional(),
      primaryExpertise: z.string().trim().max(150, 'Primary expertise must be 150 characters or fewer').optional(),
      applicantType: z.nativeEnum(ApplicantType, {
        errorMap: () => ({ message: 'Applicant type must be INDIVIDUAL or CORPORATE' }),
      }).optional(),
    })
    .superRefine((val, ctx) => {
      if (val.role === 'TRAINER' && !val.phone) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['phone'], message: 'Phone number is required for trainers' });
      if (val.role === 'APPLICANT' && !val.applicantType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['applicantType'],
          message: 'applicantType (INDIVIDUAL or CORPORATE) is required when registering as APPLICANT',
        });
      }
    })
    .transform((val) => ({ ...val, applicantType: val.role === 'APPLICANT' ? val.applicantType : undefined, primaryExpertise: val.role === 'TRAINER' ? val.primaryExpertise || undefined : undefined, city: val.city || undefined })),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Valid email is required'),
    password: z.string().min(1, 'Password is required'),
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    token: z.string().min(10, 'Verification token is required'),
  }),
});

export const resendVerificationSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Valid email is required'),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Valid email is required'),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().min(10, 'Reset token is required'),
    newPassword: strongPassword,
  }),
});
