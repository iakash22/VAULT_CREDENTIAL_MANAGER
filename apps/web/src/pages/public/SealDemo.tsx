import { generateVaultKey, type EncryptedPayload } from "@vault/crypto";
import { useEffect, useState } from "react";
import { LiquidGlass } from "../../components/ui/LiquidGlass";
import { decryptSecretPayload, encryptSecretPayload } from "../../lib/vaultCrypto";

type Outcome = { ok: boolean; text: string };

/** Swaps one character, as a damaged disk or a dishonest server might. */
function damage(sealed: EncryptedPayload): EncryptedPayload {
  return { ...sealed, ct: (sealed.ct.startsWith("A") ? "B" : "A") + sealed.ct.slice(1) };
}

/** Runs the same code as the vault. The key is made here and dropped with the page. */
export function SealDemo() {
  const [key] = useState(generateVaultKey);
  const [name, setName] = useState("Staging server");
  const [password, setPassword] = useState("blue-otter-42!");
  const [sealed, setSealed] = useState<EncryptedPayload | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setOutcome(null);
    encryptSecretPayload(key, { type: "password", password })
      .then((next) => !cancelled && setSealed(next))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [key, password]);

  async function open(payload: EncryptedPayload) {
    try {
      const secret = await decryptSecretPayload(key, payload);
      setOutcome({ ok: true, text: `Opened with the key: ${secret.type === "password" ? secret.password || "(empty)" : ""}` });
    } catch {
      setOutcome({ ok: false, text: "Refused. One character was changed, so it won’t open at all." });
    }
  }

  return (
    <section aria-label="Try the encryption" className="glide isolate relative min-w-0 rounded-[2.25rem] p-5 sm:p-7">
      <LiquidGlass radius={36} bend={130} blur={8} tint="rgb(var(--glass) / 0.68)" />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="min-w-0">
          <span className="label">Name</span>
          <input value={name} maxLength={60} autoComplete="off" onChange={(event) => setName(event.target.value)} className="field" />
        </label>
        <label className="min-w-0">
          <span className="label">Password (make one up)</span>
          <input value={password} maxLength={80} autoComplete="off" spellCheck={false} onChange={(event) => setPassword(event.target.value)} className="field font-mono" />
        </label>
      </div>
      <p className="label mt-6">What the server would store</p>
      <dl className="grid gap-x-4 gap-y-2 rounded-2xl bg-black/40 p-4 font-mono text-[13px] leading-6 sm:grid-cols-[6rem_minmax(0,1fr)]">
        <dt className="text-faint">title</dt>
        <dd className="truncate text-fg">{name || "(empty)"}</dd>
        <dt className="text-faint">contents</dt>
        <dd className="max-h-36 min-h-[4.5rem] overflow-hidden text-accent-200 [overflow-wrap:anywhere]">{failed ? "This browser can’t encrypt here. Open the page over HTTPS." : sealed?.ct}</dd>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={!sealed} onClick={() => sealed && void open(sealed)} className="btn btn-glass">Open it</button>
        <button type="button" disabled={!sealed} onClick={() => sealed && void open(damage(sealed))} className="btn btn-glass">Tamper, then open</button>
      </div>
      <p role="status" className={`mt-3 min-h-12 text-sm leading-6 [overflow-wrap:anywhere] ${outcome && !outcome.ok ? "text-coral-300" : outcome ? "text-accent-300" : "text-mute"}`}>
        {outcome?.text ?? "This is the vault’s real encryption, running in your browser. Nothing you type here is sent."}
      </p>
    </section>
  );
}
