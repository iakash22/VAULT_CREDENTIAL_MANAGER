/**
 * Create the single vault user for local/dev. Refuses to run in production.
 * Usage: npm run seed:user
 * Env: SEED_PASSWORD (required), SEED_USERNAME (optional)
 *      SEED_REPLACE=yes deletes every existing user and all their secrets first.
 * The password is never printed or stored: keep it in a password manager.
 */
import {
  deriveMasterKeySet,
  encodeAuthVerifier,
  generateVaultKey,
  wrapKey,
} from "@vault/crypto";
import { validateMasterPassword, validateUsername } from "@vault/types";
import { hashAuthVerifier } from "../src/auth/verifier.js";
import { loadConfig } from "../src/config.js";
import { createPrismaClient } from "../src/db.js";
import { loadEnv } from "../src/loadEnv.js";
import { insertUser } from "../src/auth/users.js";

const DEFAULT_USERNAME = "thanos022";

async function main(): Promise<void> {
  loadEnv();
  const config = loadConfig();
  if (config.NODE_ENV === "production") {
    throw new Error("seed:user is for development only and won't run with NODE_ENV=production.");
  }
  if (!config.DATABASE_URL) {
    throw new Error("DATABASE_URL is required. Start Postgres and check .env");
  }

  // Sign-in lowercases usernames, so the stored one must be lowercase too.
  const username = (process.env.SEED_USERNAME?.trim() || DEFAULT_USERNAME).toLowerCase();
  const badUsername = validateUsername(username);
  if (badUsername) {
    throw new Error(`SEED_USERNAME: ${badUsername}`);
  }
  const password = process.env.SEED_PASSWORD;
  if (!password) {
    throw new Error("Set SEED_PASSWORD to the master password you want. There is no default.");
  }
  const weak = validateMasterPassword(password);
  if (weak) {
    throw new Error(`SEED_PASSWORD: ${weak}`);
  }

  const keys = await deriveMasterKeySet(password);
  const hashed = await hashAuthVerifier(encodeAuthVerifier(keys.authVerifier));
  const wrappedKey = await wrapKey(generateVaultKey(), keys.encryptionKey);

  const db = createPrismaClient(config.DATABASE_URL);
  try {
    // One transaction: if anything fails, the existing users are still there.
    await db.$transaction(async (tx) => {
      const existing = await tx.user.count();
      if (existing > 0) {
        if (process.env.SEED_REPLACE !== "yes") {
          const { hostname } = new URL(config.DATABASE_URL!);
          throw new Error(
            `The database on ${hostname} already has ${existing} user(s). Nothing was changed. ` +
              "Set SEED_REPLACE=yes to permanently delete them and all their secrets.",
          );
        }
        console.log(`Removing ${existing} existing user(s) and related vault data…`);
        await tx.user.deleteMany({});
      }
      const user = await insertUser(tx, {
        username,
        authHash: hashed.hash,
        authSalt: hashed.salt,
        kdf: keys.kdf,
        wrappedKey,
      });
      await tx.workspace.create({ data: { userId: user.id, name: "Personal" } });
    });
  } finally {
    await db.$disconnect();
  }

  console.log("\n✓ Seed user ready\n");
  console.log(`  Username: ${username}`);
  console.log("  Password: the one in SEED_PASSWORD");
  console.log("\nSign in at http://localhost:5173/unlock. Save the password somewhere safe; it cannot be recovered.\n");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
