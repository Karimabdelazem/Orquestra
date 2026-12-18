-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Position" (
    "visitorId" UUID NOT NULL,
    "registrationId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "zoneId" UUID,
    "revision" INTEGER NOT NULL,

    CONSTRAINT "Position_pkey" PRIMARY KEY ("registrationId")
);

-- CreateTable
CREATE TABLE "Waiting" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "zoneId" UUID NOT NULL,
    "visitorId" UUID NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Waiting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inbox" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Inbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Position_organizationId_eventId_zoneId_idx" ON "Position"("organizationId", "eventId", "zoneId");

-- CreateIndex
CREATE UNIQUE INDEX "Waiting_organizationId_eventId_visitorId_key" ON "Waiting"("organizationId", "eventId", "visitorId");

