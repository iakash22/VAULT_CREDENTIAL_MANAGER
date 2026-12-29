import { validateMasterPassword } from "@vault/types";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "../auth/authContext";
import { tokenTimes } from "../auth/tokenTimes";
import { useAuth } from "../auth/useAuth";
import { ApiError } from "../lib/api";
import { endSession } from "../lib/authApi";
import { changeMasterPassword, type ChangeProgress } from "../lib/masterPassword";
import { PasswordField } from "./PasswordField";
import { ActionButton } from "./ui/ActionButton";
import { Dialog } from "./ui/Dialog";
import { Icon } from "./ui/Icon";
import { ErrorNote } from "./ui/Surface";
import { useToast } from "./ui/Toast";

type Errors = { current?: string | null; next?: string | null; confirm?: string | null };

function failureMessage(cause: unknown): string {
  if (cause instanceof ApiError && cause.status === 423) {
    return "Too many wrong attempts, so this account is locked for a while. Try again later.";
  }
  if (cause instanceof ApiError && cause.status === 429) {
    return "Too many attempts. Wait a few minutes and try again.";
  }
  if (cause instanceof TypeError) {
    return "Can't reach the server, so nothing was changed. Check that it is running, then try again.";
  }
  return cause instanceof Error ? cause.message : "Something went wrong, and nothing was changed. Try again.";
}

const LOCKED_MEANWHILE = "The vault was locked before your master password was changed. The old one still works.";

export function ChangePasswordDialog({ session, onClose }: { session: Session; onClose: () => void }) {
  const { setSession, keepOpen } = useAuth();
  const { pushToast } = useToast();
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const lockedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [leaked, setLeaked] = useState(false);
  const [progress, setProgress] = useState<ChangeProgress | null>(null);
  const busy = progress !== null;

  // This only goes away by itself when the vault locks.
  useEffect(() => {
    lockedRef.current = false;
    return () => {
      lockedRef.current = true;
      abortRef.current?.abort();
    };
  }, []);

  // Closing the tab is safe, but it throws away the work so far.
  useEffect(() => {
    if (!busy) {
      return undefined;
    }
    const release = keepOpen();
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      release();
      window.removeEventListener("beforeunload", warn);
    };
  }, [busy, keepOpen]);

  const close = () => !busy && onClose();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {
      current: current ? null : "Enter your current master password.",
      next: validateMasterPassword(next) ?? (next === current ? "Choose a different password." : null),
      confirm: next === confirm ? null : "The passwords don't match.",
    };
    setErrors(found);
    setFailure(null);
    const firstInvalid = (["current", "next", "confirm"] as const).find((field) => found[field]);
    if (firstInvalid) {
      document.getElementById(`master-${firstInvalid}`)?.focus();
      return;
    }
    const abort = new AbortController();
    abortRef.current = abort;
    setProgress({ step: "keys" });
    try {
      const { response, encryptionKey, vaultKey } = await changeMasterPassword({
        session: () => sessionRef.current,
        current,
        next,
        newVaultKey: leaked,
        signal: abort.signal,
        onProgress: setProgress,
      });
      if (lockedRef.current) {
        // Locked while the change was on its way. It worked, but the vault has to stay locked.
        endSession(response.token).catch(() => undefined);
        pushToast("Your master password was changed. Unlock with the new one.", "success", { durationMs: 20_000 });
        return;
      }
      setSession({ ...tokenTimes(response), user: response.user, encryptionKey, vaultKey });
      onClose();
      pushToast(`Your master password was changed${leaked ? ", and everything is encrypted with a new key" : ""}. Every other device is locked.`, "success");
    } catch (cause) {
      if (lockedRef.current) {
        pushToast(abort.signal.aborted && cause === abort.signal.reason ? LOCKED_MEANWHILE : failureMessage(cause), "info", { durationMs: 20_000 });
        return;
      }
      setProgress(null);
      if (abort.signal.aborted) {
        setFailure("Stopped. Nothing was changed, and your current password still works.");
      } else if (cause instanceof ApiError && cause.status === 403) {
        setErrors({ current: cause.message });
        // After the next render, because the fields are still disabled now.
        window.setTimeout(() => document.getElementById("master-current")?.focus());
      } else {
        setFailure(failureMessage(cause));
      }
    }
  }

  return (
    <Dialog labelledBy="change-password-title" onClose={close} className="sm:max-w-lg">
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
          <h2 id="change-password-title" className="text-xl font-semibold tracking-tight">Change master password</h2>
          <button type="button" aria-label="Close" disabled={busy} onClick={close} className="icon-btn -mr-2">
            <Icon name="close" />
          </button>
        </div>
        <div className="scroll grid flex-1 content-start gap-5 border-t border-white/10 px-6 py-5">
          {/* Lets a password manager in the browser update the right entry. */}
          <input type="text" name="username" autoComplete="username" value={session.user.username} readOnly hidden />
          <fieldset disabled={busy} className="grid min-w-0 gap-5">
            <PasswordField id="master-current" label="Current master password" value={current} onChange={setCurrent} autoComplete="current-password" error={errors.current} />
            <PasswordField id="master-next" label="New master password" value={next} onChange={setNext} autoComplete="new-password" error={errors.next} meter />
            <PasswordField id="master-confirm" label="New master password again" value={confirm} onChange={setConfirm} autoComplete="new-password" error={errors.confirm} />
            <label className="flex items-start gap-3 rounded-3xl bg-white/[0.04] p-4">
              <input type="checkbox" checked={leaked} onChange={(event) => setLeaked(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-accent-400" />
              <span>
                <span className="block font-medium">Someone may know my old password</span>
                <span className="mt-1 block text-sm leading-6 text-mute">
                  Also makes a new vault key and encrypts everything again, so the old password and key open nothing saved from now on. It takes longer. Anything they already copied stays readable to them, so change those passwords too.
                </span>
              </span>
            </label>
          </fieldset>
          <div className="rounded-3xl bg-white/[0.04] p-4 text-sm leading-6 text-mute">
            <p>Every other device is locked and needs the new password. A forgotten master password can't be reset, so make sure you can find the new one.</p>
            <p className="mt-2">Database backups made before now still open only with the old password. Keep it for as long as you keep them.</p>
          </div>
          {failure ? <ErrorNote message={failure} /> : null}
        </div>
        {progress && leaked ? <Progress progress={progress} /> : null}
        <div className="flex shrink-0 justify-end gap-2 border-t border-white/10 px-6 py-4">
          <button type="button" disabled={busy && (!leaked || progress.step === "switch")} onClick={() => (busy ? abortRef.current?.abort() : onClose())} className="btn btn-glass">
            {busy && leaked ? "Stop" : "Cancel"}
          </button>
          <ActionButton type="submit" pending={busy} pendingLabel="Changing…" className="btn btn-primary">Change password</ActionButton>
        </div>
      </form>
    </Dialog>
  );
}

function Progress({ progress }: { progress: ChangeProgress }) {
  const share = progress.step === "keys" ? 0 : progress.step === "switch" ? 1 : progress.total > 0 ? progress.done / progress.total : 1;
  const label =
    progress.step === "keys"
      ? "Making the new keys…"
      : progress.step === "switch"
        ? "Switching over. Don't close this tab."
        : `Encrypting again: ${progress.done} of ${progress.total}. Keep this tab open.`;
  return (
    <div className="shrink-0 border-t border-white/10 px-6 py-4">
      <p className="text-sm text-mute">{label}</p>
      <div role="progressbar" aria-label="Encrypting everything again" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-gradient-to-r from-accent-500 to-accent-200 transition-[width] duration-300" style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}
