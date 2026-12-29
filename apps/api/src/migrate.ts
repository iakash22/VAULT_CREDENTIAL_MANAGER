import type { PrismaClient } from "@prisma/client";

/**
 * Creates and upgrades the schema on every API start, in development and production.
 * Safe to run on a database that `npm run db:migrate` manages, before or after it.
 */
export async function migrate(db: PrismaClient): Promise<void> {
  await db.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      username TEXT NOT NULL UNIQUE,
      auth_hash TEXT NOT NULL,
      auth_salt TEXT NOT NULL,
      kdf_algorithm TEXT NOT NULL,
      kdf_salt TEXT NOT NULL,
      kdf_memory_kib INTEGER NOT NULL,
      kdf_iterations INTEGER NOT NULL,
      kdf_parallelism INTEGER NOT NULL,
      kdf_hash_length INTEGER NOT NULL,
      failed_logins INTEGER NOT NULL DEFAULT 0,
      locked_until TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS user_vault_keys (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      wrapped_key JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at TIMESTAMPTZ NOT NULL
    );
  `);
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);`);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (user_id, name)
    );
  `);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS collections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      parent_id UUID REFERENCES collections(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "SecretType" AS ENUM ('password', 'ssh', 'token', 'env', 'database', 'cloud', 'document');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);

  for (const value of ["database", "cloud", "document"]) {
    await db.$executeRawUnsafe(`
      DO $$ BEGIN
        ALTER TYPE "SecretType" ADD VALUE '${value}';
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `);
  }

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS secrets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      collection_id UUID REFERENCES collections(id) ON DELETE SET NULL,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      secret_type "SecretType" NOT NULL DEFAULT 'password',
      title TEXT NOT NULL DEFAULT 'Untitled',
      tags TEXT[] NOT NULL DEFAULT '{}',
      encrypted_payload JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  await db.$executeRawUnsafe(`
    ALTER TABLE secrets ADD COLUMN IF NOT EXISTS secret_type "SecretType" NOT NULL DEFAULT 'password';
  `);
  await db.$executeRawUnsafe(`
    ALTER TABLE secrets ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT 'Untitled';
  `);
  await db.$executeRawUnsafe(`
    ALTER TABLE secrets ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
  `);

  await db.$executeRawUnsafe(`ALTER TABLE secrets ADD COLUMN IF NOT EXISTS pending_payload JSONB;`);
  await db.$executeRawUnsafe(`ALTER TABLE secrets ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;`);
  // Secrets saved before this column existed keep the date they were saved.
  await db.$executeRawUnsafe(`ALTER TABLE secrets ADD COLUMN IF NOT EXISTS rotated_at TIMESTAMPTZ;`);
  await db.$executeRawUnsafe(`UPDATE secrets SET rotated_at = updated_at WHERE rotated_at IS NULL;`);
  await db.$executeRawUnsafe(
    `ALTER TABLE secrets ALTER COLUMN rotated_at SET DEFAULT now(), ALTER COLUMN rotated_at SET NOT NULL;`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS secret_versions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      secret_id UUID NOT NULL REFERENCES secrets(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL,
      encrypted_payload JSONB NOT NULL,
      rotated_at TIMESTAMPTZ NOT NULL,
      replaced_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS secret_versions_secret_id_revision_key ON secret_versions(secret_id, revision);`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS key_changes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      session_id UUID NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
      started_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS key_change_items (
      change_id UUID NOT NULL REFERENCES key_changes(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      item_id UUID NOT NULL,
      revision INTEGER NOT NULL,
      encrypted_payload JSONB NOT NULL,
      PRIMARY KEY (change_id, kind, item_id)
    );
  `);

  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS workspaces_user_id_idx ON workspaces(user_id);`);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS collections_workspace_id_idx ON collections(workspace_id);`,
  );
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS collections_parent_id_idx ON collections(parent_id);`);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS collections_user_workspace_idx ON collections(user_id, workspace_id);`,
  );
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS secrets_workspace_id_idx ON secrets(workspace_id);`);
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS secrets_collection_id_idx ON secrets(collection_id);`);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS secrets_user_workspace_idx ON secrets(user_id, workspace_id);`,
  );
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS secrets_user_secret_type_idx ON secrets(user_id, secret_type);`,
  );
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS secrets_title_idx ON secrets(title);`);
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS secrets_tags_gin_idx ON secrets USING GIN (tags);`);
}
