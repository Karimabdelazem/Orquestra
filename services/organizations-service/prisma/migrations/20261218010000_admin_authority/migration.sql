-- Roles assigned under the previous self-service organization policy must
-- not grant authority under the new admin-only policy. Preserve memberships.
UPDATE "Member" SET "role" = 'Visitor' WHERE "role" <> 'Visitor';
-- Existing codes were issued under the old policy and cannot be trusted.
DELETE FROM "Invitation";
