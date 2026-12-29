import { useState } from "react";
import type { Session } from "../auth/authContext";
import { AppearancePanel } from "../components/AppearancePanel";
import { ActionButton } from "../components/ui/ActionButton";
import { Icon } from "../components/ui/Icon";
import { PageTitle, Surface } from "../components/ui/Surface";
import { fetchReady } from "../lib/api";
import { endAllSessions, fetchMe } from "../lib/authApi";
import { runCryptoSelfTest } from "../lib/cryptoSelfTest";
import { plural } from "../lib/format";
import { CLIPBOARD_CLEAR_MS, IDLE_LOCK_MINUTES } from "../lib/securityConfig";
import { useApp } from "../navigation/appContext";

const MISSING = ["Second factor at sign-in", "Sharing with other people", "Export and backup from the app", "Command line and integrations"];

interface CheckResult {
  ok: boolean;
  message: string;
}

export function SettingsPage({ session }: { session: Session }) {
  const { lock, openChangePassword } = useApp();

  async function lockEverywhere(): Promise<CheckResult> {
    try {
      await endAllSessions(session.token);
      lock();
      return { ok: true, message: "Locked everywhere." };
    } catch {
      return { ok: false, message: "That didn't go through. Check the server, then try again." };
    }
  }

  async function checkEncryption(): Promise<CheckResult> {
    const result = await runCryptoSelfTest();
    return { ok: result.ok, message: result.ok ? `Working. Sealed and opened a test secret in ${(result.elapsedMs / 1000).toFixed(1)}s.` : result.message };
  }

  async function checkServer(): Promise<CheckResult> {
    try {
      const [ready] = await Promise.all([fetchReady(), fetchMe(session.token)]);
      return ready.status === "ready"
        ? { ok: true, message: "Connected. The database is answering and your session is valid." }
        : { ok: false, message: "The server answered, but its database isn't ready." };
    } catch (cause) {
      return { ok: false, message: cause instanceof Error ? cause.message : "The server did not answer." };
    }
  }

  return (
    <>
      <PageTitle title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Surface label="Profile" className="flex flex-wrap items-center gap-x-8 gap-y-5 p-5 md:p-6 lg:col-span-2">
          <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-4">
            <span aria-hidden="true" className="rim grid h-16 w-16 shrink-0 place-items-center rounded-full bg-accent-400/20 text-2xl font-semibold text-accent-200">
              {session.user.username.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-semibold tracking-[-0.02em]">{session.user.username}</h2>
              <p className="mt-1 text-sm leading-6 text-mute">
                Locks after {plural(IDLE_LOCK_MINUTES, "idle minute")}. Copied values clear after {plural(Math.round(CLIPBOARD_CLEAR_MS / 1000), "second")}.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={openChangePassword} className="btn btn-glass">
              <Icon name="key" />
              Change master password
            </button>
            <button type="button" onClick={lock} className="btn btn-primary">
              <Icon name="lock" />
              Lock now
            </button>
          </div>
        </Surface>
        <AppearancePanel />
        <Surface label="Checks and sessions" className="p-5 md:p-6">
          <h2 className="text-lg font-semibold tracking-tight">Checks and sessions</h2>
          <div className="mt-3 divide-y divide-white/10">
            <Check title="Encryption" detail="Seals and opens a throwaway secret in this browser." run={checkEncryption} />
            <Check title="Server" detail="Confirms the server, its database and your session." run={checkServer} />
            <Check title="Lock every device" detail="Ends every open session, including this one. You sign in again with your master password." run={lockEverywhere} action="Lock all" pending="Locking" />
          </div>
        </Surface>
        <Surface label="Shortcuts" className="hidden p-5 md:block md:p-6">
          <h2 className="text-lg font-semibold tracking-tight">Shortcuts</h2>
          <dl className="mt-3 divide-y divide-white/10 text-[15px]">
            {[["Search everything", "Ctrl K"], ["Add a secret", "N"], ["Save the form you are in", "Ctrl Enter"]].map(([label, keys]) => (
              <div key={label} className="flex items-center justify-between gap-4 py-3">
                <dt className="text-mute">{label}</dt>
                <dd><kbd className="kbd">{keys}</kbd></dd>
              </div>
            ))}
          </dl>
        </Surface>
        <Surface label="Not available yet" className="p-5 md:p-6">
          <h2 className="text-lg font-semibold tracking-tight">Not in this vault yet</h2>
          <ul className="mt-4 grid gap-2.5 text-[15px] text-mute">
            {MISSING.map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white/30" />
                {item}
              </li>
            ))}
          </ul>
        </Surface>
      </div>
    </>
  );
}

function Check({ title, detail, run, action = "Check", pending = "Checking" }: { title: string; detail: string; run: () => Promise<CheckResult>; action?: string; pending?: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);

  async function onRun() {
    setBusy(true);
    setResult(null);
    setResult(await run());
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-4 py-4">
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="font-medium">{title}</p>
        <p className={`mt-0.5 text-sm leading-6 ${result ? (result.ok ? "text-accent-300" : "text-coral-300") : "text-mute"}`}>{result?.message ?? detail}</p>
      </div>
      <ActionButton pending={busy} pendingLabel={pending} onClick={() => void onRun()} className="btn btn-glass btn-sm">{action}</ActionButton>
    </div>
  );
}
