import { useCallback, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { useToast } from "../components/ui/Toast";
import { clearCopiedSecret, copyWithAutoClear, wipeClipboard } from "./clipboard";
import { documentFile } from "./documentFile";
import { primaryField } from "./secretFields";
import { getSecret } from "./secretsApi";
import { CLIPBOARD_CLEAR_MS } from "./securityConfig";
import { decryptSecretPayload } from "./vaultCrypto";

/** Copy with a visible countdown, so people can see when the clipboard is wiped. */
export function useSecretCopy() {
  const { session } = useAuth();
  const { pushToast } = useToast();
  const [copyingId, setCopyingId] = useState<string | null>(null);

  const copyValue = useCallback(
    async (label: string, value: string) => {
      try {
        await copyWithAutoClear(value, CLIPBOARD_CLEAR_MS, () =>
          pushToast("A value you copied may still be on your clipboard.", "info", {
            key: "clipboard",
            durationMs: 20_000,
            action: { label: "Clear clipboard", run: wipeClipboard },
          }),
        );
        pushToast(`${label} copied. Clears in ${Math.round(CLIPBOARD_CLEAR_MS / 1000)}s.`, "success", {
          key: "clipboard",
          durationMs: CLIPBOARD_CLEAR_MS,
          countdown: true,
          action: { label: "Clear now", run: clearCopiedSecret },
        });
      } catch {
        pushToast("Your browser blocked the clipboard. Reveal the value and copy it by hand.");
      }
    },
    [pushToast],
  );

  /** Fetch, decrypt and copy the main value without opening the secret. */
  const copyPrimary = useCallback(
    async (secretId: string) => {
      if (!session) {
        return;
      }
      setCopyingId(secretId);
      try {
        const detail = await getSecret(session.token, secretId);
        const payload = await decryptSecretPayload(session.vaultKey, detail.encryptedPayload);
        const field = primaryField(payload);
        if (field) {
          await copyValue(field.label, field.value);
        } else if (documentFile(payload)) {
          pushToast("This file can't be copied as text. Open it to download the file.", "info");
        } else {
          pushToast("This secret has nothing to copy yet.", "info");
        }
      } catch (cause) {
        pushToast(cause instanceof Error ? cause.message : "Could not copy this secret.");
      } finally {
        setCopyingId(null);
      }
    },
    [copyValue, pushToast, session],
  );

  return { copyValue, copyPrimary, copyingId };
}
