import type { SecretDetail, SecretPayload } from "@vault/types";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { useLibrary } from "./libraryContext";
import { getSecret } from "./secretsApi";
import { decryptSecretPayload } from "./vaultCrypto";

export interface OpenedSecret {
  detail: SecretDetail;
  payload: SecretPayload;
  /** The new values of an unfinished rotation. */
  pending: SecretPayload | null;
}

/**
 * Fetches and decrypts one secret. With `follow`, it is read again after every change.
 * Forms leave that off, so they keep the revision they were filled in from.
 */
export function useOpenSecret(secretId: string, { follow = false } = {}) {
  const { session } = useAuth();
  const { secrets } = useLibrary();
  const [opened, setOpened] = useState<OpenedSecret | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const token = session?.token;
  const vaultKey = session?.vaultKey;

  const latest = follow ? secrets.find((secret) => secret.id === secretId)?.updatedAt : undefined;
  // Hidden as soon as it is out of date, so nobody copies a password that was just replaced.
  const current = opened && !(latest && latest > opened.detail.updatedAt) ? opened : null;

  useEffect(() => {
    if (!token || !vaultKey || current) {
      return undefined;
    }
    let cancelled = false;
    setError(null);
    getSecret(token, secretId)
      .then(async (detail) => ({
        detail,
        payload: await decryptSecretPayload(vaultKey, detail.encryptedPayload),
        pending: detail.pending ? await decryptSecretPayload(vaultKey, detail.pending) : null,
      }))
      .then((next) => !cancelled && setOpened(next))
      .catch((cause: unknown) => !cancelled && setError(cause instanceof Error ? cause.message : "Could not open this secret."));
    return () => {
      cancelled = true;
    };
  }, [attempt, current, secretId, token, vaultKey]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { opened: current, error, retry };
}
