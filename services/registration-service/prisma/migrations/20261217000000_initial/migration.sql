-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Reservation" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "visitorId" UUID NOT NULL,
    "passHash" TEXT NOT NULL,
    "cancelled" BOOLEAN NOT NULL DEFAULT false,
    "entryLease" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outbox" (
    "id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_passHash_key" ON "Reservation"("passHash");

-- CreateIndex
CREATE INDEX "Reservation_organizationId_eventId_cancelled_idx" ON "Reservation"("organizationId", "eventId", "cancelled");

-- CreateIndex
CREATE INDEX "Outbox_createdAt_idx" ON "Outbox"("createdAt");

CREATE UNIQUE INDEX "one_active_pass" ON "Reservation" ("organizationId", "eventId", "visitorId") WHERE NOT "cancelled";
