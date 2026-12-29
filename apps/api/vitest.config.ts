import path from "node:path";
import { config as loadDotenv } from "dotenv";
import { defineConfig } from "vitest/config";

loadDotenv({ path: path.resolve(__dirname, "../../.env") });

export default defineConfig({
  test: {
    environment: "node",
    hookTimeout: 30_000,
    // Some tests start a second API against a slow local database.
    testTimeout: 30_000,
    // Test files share one database, and each creates the tables when it starts.
    fileParallelism: false,
    include: ["src/**/*.test.ts"],
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-jwt-secret-do-not-use-in-prod-32",
      SINGLE_USER_MODE: "false",
    },
  },
});
