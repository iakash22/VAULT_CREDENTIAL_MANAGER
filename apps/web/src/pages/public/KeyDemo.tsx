import { deriveMasterKeySet, encodeAuthVerifier, toBase64 } from "@vault/crypto";
import { useState, type FormEvent } from "react";
import { ActionButton } from "../../components/ui/ActionButton";
import { Surface } from "../../components/ui/Surface";
import { createWrappedVaultKey } from "../../lib/vaultCrypto";

interface Result {
  ms: number;
  rows: Array<{ label: string; value: string; sent: boolean }>;
}

/** Performs a real sign-up's key steps with a made-up password, and sends nothing. */
export function KeyDemo() {
  const [phrase, setPhrase] = useState("tiny paper lantern parade");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(false);

  async function run(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      const start = performance.now();
      const keys = await deriveMasterKeySet(phrase);
      const ms = Math.round(performance.now() - start);
      const { vaultKey, wrappedKey } = await createWrappedVaultKey(keys.encryptionKey);
      setResult({
        ms,
        rows: [
          { label: "Encryption key", value: toBase64(keys.encryptionKey), sent: false },
          { label: "Vault key", value: toBase64(vaultKey), sent: false },
          { label: "Sign-in proof", value: encodeAuthVerifier(keys.authVerifier), sent: true },
          { label: "Locked vault key", value: wrappedKey.ct, sent: true },
        ],
      });
    } catch {
      setResult(null);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Surface label="Try it" className="p-5 md:p-8">
      <h2 className="text-2xl font-semibold tracking-[-0.025em]">Watch your keys being made</h2>
      <p className="mt-2 max-w-[60ch] leading-7 text-mute">Make up a password. Your browser runs the same steps as a real sign-up, then throws the result away.</p>
      <form onSubmit={(event) => void run(event)} className="mt-5 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-[1_1_18rem]">
          <span className="label">Made-up master password</span>
          <input value={phrase} required maxLength={128} autoComplete="off" spellCheck={false} onChange={(event) => setPhrase(event.target.value)} className="field" />
        </label>
        <ActionButton type="submit" pending={busy} pendingLabel="Making keys…" className="btn btn-primary !h-12">Make the keys</ActionButton>
      </form>
      <div aria-live="polite">
        {error ? <p className="mt-4 text-sm text-coral-300">This browser couldn’t make the keys. Open the page over HTTPS and try again.</p> : null}
        {result ? (
          <>
            <dl className="fade mt-6 grid gap-2">
              {result.rows.map((row) => (
                <div key={row.label} className="grid items-center gap-x-4 gap-y-1 rounded-2xl bg-black/30 px-4 py-3 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto]">
                  <dt className="font-medium">{row.label}</dt>
                  <dd className="truncate font-mono text-[13px] text-mute">{row.value}</dd>
                  <dd className={`text-sm font-medium ${row.sent ? "text-amber-300" : "text-accent-300"}`}>{row.sent ? "Sent to the server" : "Stays on your device"}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm leading-6 text-mute">Making the keys took {result.ms} ms here. Run it again and everything changes, because each vault gets its own random salt.</p>
          </>
        ) : null}
      </div>
    </Surface>
  );
}
