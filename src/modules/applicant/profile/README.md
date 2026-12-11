# Applicant Profile & Admin Governance Module (`modules/applicant/profile`)

Handles applicant self-service profile management (`/api/v1/applicants/me/profile`) and administrator applicant oversight (`/api/v1/admin/applicants/*`).

## Routes
- `GET /api/v1/applicants/me/profile` — Fetch applicant profile and profile completion percentage
- `PATCH /api/v1/applicants/me/profile` — Update student/corporate applicant details, learning goals, and preferred mode
- `GET /api/v1/admin/applicants` — Admin list of applicants filterable by student/corporate type, status, and search query
- `GET /api/v1/admin/applicants/:id` — Admin applicant detail view with booking summary readiness
- `PATCH /api/v1/admin/applicants/:id/status` — Activate/Suspend applicant account with `AdminAuditLog` trail
