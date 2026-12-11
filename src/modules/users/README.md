# Users Module (`src/modules/users`)

## Purpose
Self-service account details and password management for any authenticated user (`ADMIN`, `TRAINER`, `APPLICANT`).

## Endpoints (`/api/v1/users`)
- `GET /me` — Get own account info
- `PATCH /me` — Update own name/phone
- `POST /me/change-password` — Verify current password, update hash, revoke active sessions
