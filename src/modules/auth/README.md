# Auth Module (`src/modules/auth`)

## Purpose
Centralized authentication, email verification, password recovery/reset, and HttpOnly refresh token session management for all Find My Trainer portals (`ADMIN`, `TRAINER`, `APPLICANT`).

## Files
`auth.model.ts`, `auth.constants.ts`, `auth.types.ts`, `auth.dto.ts`, `auth.mapper.ts`, `auth.validation.ts`, `auth.repository.ts`, `auth.service.ts`, `auth.controller.ts`, `auth.routes.ts`, `index.ts`.

## Endpoints (`/api/v1/auth`)
- `POST /register` (`TRAINER` or `APPLICANT` only — `ADMIN` rejected)
- `POST /verify-email`, `POST /resend-verification`
- `POST /login`, `POST /refresh`, `POST /logout`, `POST /logout-all`
- `POST /forgot-password`, `POST /reset-password`
- `GET /me`
