CREATE TYPE "PlatformRole" AS ENUM ('Visitor', 'Admin');
ALTER TABLE "Account" ADD COLUMN "platformRole" "PlatformRole" NOT NULL DEFAULT 'Visitor',
ADD COLUMN "deletedAt" TIMESTAMP(3);
-- Exactly one platform administrator, provisioned via the private CLI.
CREATE UNIQUE INDEX "Account_single_admin" ON "Account" ("platformRole") WHERE "platformRole" = 'Admin';
