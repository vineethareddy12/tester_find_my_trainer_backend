# Public Marketplace Module (`modules/public`)

Publicly accessible unauthenticated endpoints powering Find My Trainer marketplace discovery.

## Strict Visibility Rules
- Only trainers with `accountStatus = APPROVED`, `profileApprovalStatus = APPROVED`, `isPublished = true`, and `user.status = ACTIVE` are returned.
- Only `APPROVED` skill demo videos (`reviewStatus = APPROVED`), active training offerings (`isActive = true`), active availability schedules (`isActive = true`), upcoming `AVAILABLE` slots, and moderated reviews (`isApproved = true`) are exposed.
- Trainer emails, phones, private review notes, and identity documents are never returned on public routes.

## Routes (`/api/v1/public/*`)
- `GET /trainers` — Multi-filter search, sorting, and pagination
- `GET /trainers/:id` — Full public trainer profile
- `GET /demos` — Approved skill demo videos gallery
- `GET /skills` — Active skill categories & skills with published trainer counts
- `POST /contact` — Submit public contact inquiry (stored in `contact_inquiries` & emailed to admin)
