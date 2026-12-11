# Offerings Module (`offerings`)

Manages **Trainer Mode Settings** (`ONLINE` / `OFFLINE` delivery configuration) and structured **Training Offerings** (`ONE_TO_ONE`, `SMALL_BATCH`, `GROUP`, `CORPORATE`) along with Admin compliance governance and platform capacity/pricing guidelines.

## Layers
1. `offerings.routes.ts` — Trainer (`/trainer/modes`, `/trainer/offerings`, `/trainers/me/offerings`) & Admin (`/admin/offerings`, `/admin/training-config`) routes with permission guards & Zod validation.
2. `offerings.controller.ts` — Request extraction & standardized JSON responses.
3. `offerings.service.ts` — Ownership checks, `APPROVED` trainer gate, `minBatchSize <= maxBatchSize` & `ONE_TO_ONE` enforcement, compliance audit logging.
4. `offerings.repository.ts` — Prisma queries & transactional creation of `TrainingOffering` + initial `BatchGroup` for multi-seat offerings.
5. `offerings.validation.ts` — Zod schemas including IANA timezone validation.
6. `offerings.dto.ts` / `offerings.types.ts` / `offerings.constants.ts` / `offerings.mapper.ts` / `offerings.model.ts`.
