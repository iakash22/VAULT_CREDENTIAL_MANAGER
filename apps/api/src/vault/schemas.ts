import { validateEncryptedPayload } from "@vault/crypto";
import { z } from "zod";
import { HttpError } from "../httpError.js";

const encryptedPayload = z.custom<ReturnType<typeof validateEncryptedPayload>>(
  (value) => {
    try {
      validateEncryptedPayload(value);
      return true;
    } catch {
      return false;
    }
  },
  { message: "Invalid encrypted payload" },
);

export const putVaultKeyBodySchema = z.object({
  wrappedKey: encryptedPayload,
});

export const keyChangeParamsSchema = z.object({ changeId: z.string().uuid("changeId must be a UUID") });

export const keyChangeCopiesBodySchema = z.object({
  copies: z
    .array(
      z.object({
        kind: z.enum(["secret", "pending", "version"]),
        id: z.string().uuid(),
        revision: z.number().int().positive(),
        encryptedPayload,
      }),
    )
    .max(200),
  more: z.boolean().optional(),
});

export type PutVaultKeyBody = z.infer<typeof putVaultKeyBodySchema>;

export function parseEncryptedPayload(data: unknown): ReturnType<typeof validateEncryptedPayload> {
  try {
    return validateEncryptedPayload(data);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "Invalid encrypted payload");
  }
}
