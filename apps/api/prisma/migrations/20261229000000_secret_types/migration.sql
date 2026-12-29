-- The API also adds these when it starts, so they may be there already.
ALTER TYPE "SecretType" ADD VALUE IF NOT EXISTS 'database';
ALTER TYPE "SecretType" ADD VALUE IF NOT EXISTS 'cloud';
ALTER TYPE "SecretType" ADD VALUE IF NOT EXISTS 'document';
