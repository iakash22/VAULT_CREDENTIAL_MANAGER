-- The API also makes these changes when it starts, so each step allows for them being there already.
ALTER TABLE "secrets" ADD COLUMN IF NOT EXISTS "pending_payload" JSONB;
ALTER TABLE "secrets" ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 1;

-- Existing secrets keep the date they were saved.
ALTER TABLE "secrets" ADD COLUMN IF NOT EXISTS "rotated_at" TIMESTAMPTZ(6);
UPDATE "secrets" SET "rotated_at" = "updated_at" WHERE "rotated_at" IS NULL;
ALTER TABLE "secrets" ALTER COLUMN "rotated_at" SET DEFAULT CURRENT_TIMESTAMP, ALTER COLUMN "rotated_at" SET NOT NULL;

CREATE TABLE IF NOT EXISTS "secret_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "secret_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "rotated_at" TIMESTAMPTZ(6) NOT NULL,
    "replaced_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "secret_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "secret_versions_secret_id_revision_key" ON "secret_versions"("secret_id", "revision");

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "secret_versions" ADD CONSTRAINT "secret_versions_secret_id_fkey" FOREIGN KEY ("secret_id") REFERENCES "secrets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
