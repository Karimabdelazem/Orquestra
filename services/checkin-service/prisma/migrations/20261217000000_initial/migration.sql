-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Visit" (
    "registrationId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "visitorId" UUID NOT NULL,
    "inside" BOOLEAN NOT NULL DEFAULT false,
    "zoneId" UUID,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "leaseId" UUID,

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("registrationId")
);

-- CreateTable
CREATE TABLE "Scan" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "registrationId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "zoneId" UUID,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Scan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outbox" (
    "id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Visit_organizationId_eventId_zoneId_idx" ON "Visit"("organizationId", "eventId", "zoneId");

-- CreateIndex
CREATE INDEX "Scan_organizationId_eventId_occurredAt_idx" ON "Scan"("organizationId", "eventId", "occurredAt");

-- CreateIndex
CREATE INDEX "Outbox_createdAt_idx" ON "Outbox"("createdAt");

