CREATE TABLE "AuditEntry" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "subjectId" UUID,
    "zoneId" UUID,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditEntry_organizationId_eventId_occurredAt_id_idx" ON "AuditEntry"("organizationId", "eventId", "occurredAt", "id");
CREATE INDEX "AuditEntry_organizationId_eventId_kind_occurredAt_id_idx" ON "AuditEntry"("organizationId", "eventId", "kind", "occurredAt", "id");
