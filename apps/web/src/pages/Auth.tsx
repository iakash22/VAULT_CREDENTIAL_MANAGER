import { deriveMasterKeySet, encodeAuthVerifier } from "@vault/crypto";
import { validateMasterPassword, validateUsername, type AuthSessionResponse } from "@vault/types";
import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/useAuth";
import { Brand } from "../components/Brand";
import { PasswordField } from "../components/PasswordField";
import { ActionButton } from "../components/ui/ActionButton";
import { LiquidGlass } from "../components/ui/LiquidGlass";
import { ErrorNote } from "../components/ui/Surface";
import { TextField } from "../components/ui/TextField";
import { ApiError } from "../lib/api";
import { fetchKdfParams, loginAccount, registerAccount } from "../lib/authApi";
import { fetchVaultKey, storeVaultKey } from "../lib/vaultApi";
import { CREATE, goTo, Link, UNLOCK } from "../navigation/path";
import { createWrappedVaultKey, unlockVaultKey } from "../lib/vaultCrypto";

type Mode = "login" | "register";
type Errors = { username?: string | null; password?: string | null; confirm?: string | null };

function failureMessage(error: unknown, mode: Mode): string {
  if (!(error instanceof ApiError)) {
    return error instanceof TypeError ? "Can't reach the server. Check that it is running, then try again." : error instanceof Error ? error.message : "Something went wrong. Try again.";
  }
  switch (error.status) {
    case 401:
      return "That username and master password don't match.";
    case 409:
      return mode === "register" ? "This vault already has an owner. Unlock it instead." : error.message;
    case 423:
      return "Too many wrong attempts, so this account is locked for a while. Try again later.";
    case 429:
      return "Too many attempts. Wait a few minutes and try again.";
    default:
      return error.status >= 500 ? "The server isn't ready. Try again in a moment." : error.message;
  }
}

export function AuthPage({ mode }: { mode: Mode }) {
  const { setSession } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const registering = mode === "register";

  async function register() {
    setStep("Making your key…");
    const keys = await deriveMasterKeySet(password);
    setStep("Sealing the vault…");
    const { vaultKey, wrappedKey } = await createWrappedVaultKey(keys.encryptionKey);
    const response = await registerAccount({ username: username.trim(), authVerifier: encodeAuthVerifier(keys.authVerifier), kdf: keys.kdf, wrappedKey });
    open(response, keys.encryptionKey, vaultKey);
  }

  async function login() {
    setStep("Making your key…");
    const { kdf } = await fetchKdfParams(username.trim());
    const keys = await deriveMasterKeySet(password, kdf);
    setStep("Unlocking…");
    const response = await loginAccount(username.trim(), encodeAuthVerifier(keys.authVerifier));
    open(response, keys.encryptionKey, await loadVaultKey(response.token, keys.encryptionKey));
  }

  async function loadVaultKey(token: string, encryptionKey: Uint8Array): Promise<Uint8Array> {
    try {
      const { wrappedKey } = await fetchVaultKey(token);
      return await unlockVaultKey(encryptionKey, wrappedKey);
    } catch (cause) {
      if (!(cause instanceof ApiError && cause.status === 404)) {
        throw cause;
      }
      // An older sign-up was cut off before its key was saved. The server refuses this if any secrets exist.
      const { vaultKey, wrappedKey } = await createWrappedVaultKey(encryptionKey);
      await storeVaultKey(token, wrappedKey);
      return vaultKey;
    }
  }

  function open(response: AuthSessionResponse, encryptionKey: Uint8Array, vaultKey: Uint8Array) {
    setSession({
      token: response.token,
      expiresAt: Date.now() + response.expiresIn * 1000,
      user: response.user,
      encryptionKey,
      vaultKey,
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {
      username: validateUsername(username),
      password: registering ? validateMasterPassword(password) : password ? null : "Enter your master password.",
      confirm: registering && password !== confirm ? "The passwords don't match." : null,
    };
    setErrors(next);
    setFailure(null);
    const firstInvalid = (["username", "password", "confirm"] as const).find((field) => next[field]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }
    try {
      await (registering ? register() : login());
    } catch (cause) {
      setFailure(failureMessage(cause, mode));
      setStep(null);
    }
  }

  function switchMode() {
    goTo(registering ? UNLOCK : CREATE, { replace: true });
    setErrors({});
    setFailure(null);
    setConfirm("");
  }

  return (
    <div className="scroll relative h-dvh">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-8 px-5 py-6 md:px-10 md:py-8">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="Vault home" className="rounded-full"><Brand /></Link>
          <nav aria-label="Help" className="flex text-[15px] font-medium text-fg/85">
            <Link href="/how-it-works" className="hidden rounded-full px-3 py-2 hover:text-fg sm:block">How it works</Link>
            <Link href="/docs" className="rounded-full px-3 py-2 hover:text-fg">Docs</Link>
            <Link href="/support" className="rounded-full px-3 py-2 hover:text-fg">Support</Link>
          </nav>
        </div>
        <div className="grid flex-1 items-center gap-10 lg:grid-cols-[1.15fr_26rem] lg:gap-16">
          <div className="rise max-w-xl">
            <h1 className="text-[2.75rem] font-semibold leading-[0.98] tracking-[-0.045em] sm:text-6xl lg:text-7xl">
              Your keys.
              <br />
              <span className="iridescent">Nobody else’s.</span>
            </h1>
            <p className="mt-5 hidden max-w-md text-lg leading-7 text-fg/85 sm:block">
              Secrets are encrypted on this device before they leave it. The server only ever holds sealed data.
            </p>
          </div>

          <form onSubmit={(event) => void onSubmit(event)} noValidate aria-labelledby="auth-title" className="glide isolate relative rounded-[2.25rem] p-6 sm:p-8">
            <LiquidGlass radius={36} bend={130} blur={7} tint="rgb(var(--glass) / 0.62)" />
            <h2 id="auth-title" className="text-2xl font-semibold tracking-[-0.02em]">{registering ? "Create your vault" : "Unlock your vault"}</h2>
            <div className="mt-6 grid gap-5">
              <TextField
                id="username"
                label="Username"
                value={username}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                error={errors.username}
                onChange={(value) => {
                  setUsername(value);
                  setErrors((current) => ({ ...current, username: null }));
                }}
              />
              <PasswordField
                id="password"
                label="Master password"
                value={password}
                meter={registering}
                autoComplete={registering ? "new-password" : "current-password"}
                error={errors.password}
                onChange={(value) => {
                  setPassword(value);
                  setErrors((current) => ({ ...current, password: null }));
                }}
              />
              {registering ? (
                <>
                  <PasswordField
                    id="confirm"
                    label="Repeat master password"
                    value={confirm}
                    autoComplete="new-password"
                    error={errors.confirm}
                    onChange={(value) => {
                      setConfirm(value);
                      setErrors((current) => ({ ...current, confirm: null }));
                    }}
                  />
                  <p className="rounded-2xl bg-amber-300/10 px-4 py-3 text-sm leading-6 text-amber-300">
                    Keep this password safe. If you forget it, nobody can recover your secrets.
                  </p>
                </>
              ) : null}
              {failure ? <ErrorNote message={failure} /> : null}
              <ActionButton type="submit" pending={step !== null} pendingLabel={step ?? undefined} className="btn btn-primary !h-12 w-full text-[15px]">
                {registering ? "Create vault" : "Unlock"}
              </ActionButton>
            </div>
            <p className="mt-5 text-center text-sm text-mute">
              {registering ? "Already have a vault?" : "First time here?"}{" "}
              <button type="button" onClick={switchMode} disabled={step !== null} className="rounded font-semibold text-fg underline decoration-white/30 underline-offset-4 hover:decoration-accent-300">
                {registering ? "Unlock it" : "Create a vault"}
              </button>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
