import type { SecretPayload, SecretSummary } from "@vault/types";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { Icon, TypeMark } from "../components/ui/Icon";
import { RowsSkeleton, Skeleton } from "../components/ui/Skeleton";
import { EmptyState, ErrorNote, PageTitle, Surface } from "../components/ui/Surface";
import { useLibrary } from "../lib/libraryContext";
import { sshCommand } from "../lib/secretFields";
import { getSecret } from "../lib/secretsApi";
import { fingerprintPublicKey, publicKeyAlgorithm } from "../lib/sshFingerprint";
import { useSecretCopy } from "../lib/useSecretCopy";
import { decryptSecretPayload } from "../lib/vaultCrypto";
import { useApp } from "../navigation/appContext";

export function SshKeysPage() {
  const { secrets, loading, error, reload } = useLibrary();
  const { openAddSecret } = useApp();
  const keys = secrets.filter((secret) => secret.secretType === "ssh");

  return (
    <>
      <PageTitle title="SSH keys">Copy a connect command or a public key. Fingerprints are worked out on this device.</PageTitle>
      {error ? <ErrorNote message={error} onRetry={() => void reload()} /> : null}
      {loading ? (
        <Surface className="p-3"><RowsSkeleton count={3} /></Surface>
      ) : keys.length > 0 ? (
        <ul className="grid gap-4 xl:grid-cols-2">
          {keys.map((secret) => (
            <KeyCard key={secret.id} secret={secret} />
          ))}
        </ul>
      ) : !error ? (
        <Surface>
          <EmptyState icon="terminal" title="No SSH keys yet" action={<button type="button" onClick={() => openAddSecret()} className="btn btn-primary">Add an SSH key</button>}>
            Drop a key file into the form and it sorts private from public for you.
          </EmptyState>
        </Surface>
      ) : null}
    </>
  );
}

/** What the card shows. The private key is dropped straight after decryption. */
interface KeyFacts {
  command: string | null;
  publicKey: string;
  algorithm: string | null;
  fingerprint: string | null;
  expiresOn: string;
}

async function readFacts(payload: SecretPayload): Promise<KeyFacts> {
  const publicKey = payload.type === "ssh" ? (payload.publicKey ?? "") : "";
  return {
    command: payload.type === "ssh" ? sshCommand(payload) : null,
    publicKey,
    algorithm: publicKeyAlgorithm(publicKey),
    fingerprint: publicKey ? await fingerprintPublicKey(publicKey) : null,
    expiresOn: payload.type === "ssh" ? (payload.expiresOn ?? "") : "",
  };
}

function KeyCard({ secret }: { secret: SecretSummary }) {
  const { session } = useAuth();
  const { navigate } = useApp();
  const { copyValue } = useSecretCopy();
  const [facts, setFacts] = useState<KeyFacts | null>(null);
  const [failed, setFailed] = useState(false);
  const token = session?.token;
  const vaultKey = session?.vaultKey;

  useEffect(() => {
    if (!token || !vaultKey || facts) {
      return undefined;
    }
    let cancelled = false;
    getSecret(token, secret.id)
      .then((detail) => decryptSecretPayload(vaultKey, detail.encryptedPayload))
      .then(readFacts)
      .then((next) => !cancelled && setFacts(next))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [facts, secret.id, token, vaultKey]);

  const expired = facts?.expiresOn ? new Date(facts.expiresOn) < new Date() : false;

  return (
    <li className="min-w-0">
      <Surface label={secret.title} className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-center gap-3">
          <TypeMark type="ssh" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold tracking-tight">{secret.title}</h2>
            <p className={`truncate text-[13px] ${expired ? "text-coral-300" : "text-faint"}`}>
              {facts?.expiresOn ? `${expired ? "Expired" : "Expires"} ${new Date(facts.expiresOn).toLocaleDateString(undefined, { dateStyle: "medium" })}` : (facts?.algorithm ?? "SSH key")}
            </p>
          </div>
          <button type="button" onClick={() => navigate({ page: "secrets", secretId: secret.id })} className="btn btn-glass btn-sm">Open</button>
        </div>
        {failed ? (
          <p className="text-sm text-coral-300">Could not read this key. Open it to try again.</p>
        ) : !facts ? (
          <Skeleton className="h-12 w-full !rounded-2xl" />
        ) : (
          <>
            {facts.command ? <CopyLine label="SSH command" value={facts.command} prefix="$" onCopy={copyValue} /> : null}
            {facts.fingerprint ? <CopyLine label="Fingerprint" value={facts.fingerprint} onCopy={copyValue} /> : null}
            {facts.publicKey ? (
              <button type="button" onClick={() => void copyValue("Public key", facts.publicKey)} className="btn btn-glass btn-sm self-start">
                <Icon name="copy" className="h-4 w-4" />
                Copy public key
              </button>
            ) : (
              <p className="text-sm text-faint">No public key saved with this one.</p>
            )}
          </>
        )}
      </Surface>
    </li>
  );
}

function CopyLine({ label, value, prefix, onCopy }: { label: string; value: string; prefix?: string; onCopy: (label: string, value: string) => Promise<void> }) {
  return (
    <button type="button" aria-label={`Copy ${label}: ${value}`} onClick={() => void onCopy(label, value)} className="flex items-center gap-3 rounded-2xl bg-black/35 px-4 py-3 text-left font-mono text-[13px] text-accent-200 transition-colors hover:bg-black/50">
      {prefix ? <span className="text-faint">{prefix}</span> : null}
      <span className="min-w-0 flex-1 truncate">{value}</span>
      <Icon name="copy" className="h-4 w-4 text-mute" />
    </button>
  );
}
