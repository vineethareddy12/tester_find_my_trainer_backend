# Notifications Module (`modules/notifications`)

Delivers unified in-app database notifications (`notifications` table) and transactional emails via `emailService` across all lifecycle events.

## Routes (`/api/v1/notifications`)
- `GET /` — List current user notifications + `unreadCount`
- `PATCH /read-all` — Mark all unread notifications read
- `PATCH /:id/read` — Mark single notification read
