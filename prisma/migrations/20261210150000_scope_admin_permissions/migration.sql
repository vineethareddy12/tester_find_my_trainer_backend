-- Keep existing full administrators working without widening restricted users' access.
INSERT INTO "permissions" ("id", "code", "module", "description", "updated_at")
VALUES
  (gen_random_uuid(), 'admin.inquiries.view', 'admin', 'View public inquiries and contact leads', now()),
  (gen_random_uuid(), 'admin.inquiries.update', 'admin', 'Update public inquiry status and follow-up notes', now())
ON CONFLICT ("code") DO NOTHING;

UPDATE "users" u
SET "denied_permissions" = ARRAY(
  SELECT DISTINCT p FROM unnest(u."denied_permissions" ||
    ARRAY(SELECT code FROM unnest(ARRAY['admin.inquiries.view', 'admin.inquiries.update']) AS code
          WHERE NOT code = ANY(u."custom_permissions"))) AS p
)
WHERE u."role_code" = 'ADMIN'
  AND (cardinality(u."custom_permissions") > 0 OR cardinality(u."denied_permissions") > 0);

UPDATE "roles" r
SET "permissions" = r."permissions" ||
  ARRAY(SELECT code FROM unnest(ARRAY['admin.inquiries.view', 'admin.inquiries.update']) AS code
        WHERE NOT code = ANY(r."permissions"))
WHERE r."code" = 'ADMIN'
  AND r."permissions" @> ARRAY['admin.bookings.view', 'admin.settings.manage'];
