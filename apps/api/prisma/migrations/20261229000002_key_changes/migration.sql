-- The API also makes these tables when it starts, so each step allows for them being there already.
CREATE TABLE IF NOT EXISTS "key_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "key_changes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "key_change_items" (
    "change_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "item_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "encrypted_payload" JSONB NOT NULL,

    CONSTRAINT "key_change_items_pkey" PRIMARY KEY ("change_id", "kind", "item_id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "key_changes_user_id_key" ON "key_changes"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "key_changes_session_id_key" ON "key_changes"("session_id");

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "key_changes" ADD CONSTRAINT "key_changes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE "key_changes" ADD CONSTRAINT "key_changes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE "key_change_items" ADD CONSTRAINT "key_change_items_change_id_fkey" FOREIGN KEY ("change_id") REFERENCES "key_changes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
