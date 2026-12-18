-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Hall" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "Hall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booth" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "hallId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "projectId" UUID,

    CONSTRAINT "Booth_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Hall_organizationId_eventId_normalizedName_key" ON "Hall"("organizationId", "eventId", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "Booth_organizationId_eventId_label_key" ON "Booth"("organizationId", "eventId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "Booth_organizationId_eventId_projectId_key" ON "Booth"("organizationId", "eventId", "projectId");

-- AddForeignKey
ALTER TABLE "Booth" ADD CONSTRAINT "Booth_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "Hall"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

