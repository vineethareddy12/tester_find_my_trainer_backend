# Availability Module (`availability`)

Manages **Skill- & Mode-Scoped Availability Rules**, **Blocked Dates / Holidays**, **Concrete Bookable Slots**, and the **Timezone-Normalized Conflict Prevention Engine**.

## Layers
1. `availability.routes.ts` — Trainer (`/trainer/availability`, `/trainer/slots`, `/trainer/blocked-dates`, `/trainers/me/*`) & Admin (`/admin/availability/*`) routes.
2. `availability.controller.ts` — HTTP request parsing & standardized responses.
3. `availability.service.ts` — Conflict Prevention Engine (`rulesConflict`, `findConflictingRule`), concrete slot generator (`buildSlotsForRule`), blocked-date slot synchronization, ownership & approval enforcement.
4. `availability.repository.ts` — Transactional rule + `AvailabilitySlot` materialization and admin queries.
5. `availability.validation.ts` — Zod validation (`HH:mm`, `YYYY-MM-DD`, IANA timezones, duration bounds).
6. `availability.dto.ts` / `availability.types.ts` / `availability.constants.ts` / `availability.mapper.ts` / `availability.model.ts`.
