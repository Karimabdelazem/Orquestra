-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('draft', 'submitted', 'approved', 'rejected', 'published');

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "event_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "owner_id" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "summary" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "team_members" JSONB NOT NULL DEFAULT '[]',
    "github_repo_url" TEXT,
    "demo_url" TEXT,
    "cover_image_url" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'draft',
    "review_note" TEXT,
    "reviewed_by" TEXT,
    "submitted_at" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3),
    "webhook_secret" TEXT,
    "last_commit" JSONB,
    "last_activity_at" TIMESTAMPTZ(3),
    "push_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "event_id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "slug" TEXT NOT NULL,
    "description" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exhibitors" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "display_name" VARCHAR(80) NOT NULL,
    "bio" VARCHAR(600),
    "website" TEXT,
    "logo_url" TEXT,
    "contact_email" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "exhibitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_deliveries" (
    "id" UUID NOT NULL,
    "delivery_id" TEXT NOT NULL,
    "project_id" UUID NOT NULL,
    "event" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "projects_status_event_id_published_at_idx" ON "projects"("status", "event_id", "published_at");

-- CreateIndex
CREATE INDEX "projects_event_id_idx" ON "projects"("event_id");

-- CreateIndex
CREATE INDEX "projects_owner_id_idx" ON "projects"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_event_id_slug_key" ON "categories"("event_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "exhibitors_user_id_key" ON "exhibitors"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_deliveries_delivery_id_key" ON "webhook_deliveries"("delivery_id");

-- CreateIndex
CREATE INDEX "webhook_deliveries_project_id_idx" ON "webhook_deliveries"("project_id");

-- CreateIndex
CREATE INDEX "webhook_deliveries_received_at_idx" ON "webhook_deliveries"("received_at");

-- AddForeignKey
ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
