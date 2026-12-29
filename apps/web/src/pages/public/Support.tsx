import { useState, type ReactNode } from "react";
import { ActionButton } from "../../components/ui/ActionButton";
import { Icon } from "../../components/ui/Icon";
import { Surface } from "../../components/ui/Surface";
import { fetchReady } from "../../lib/api";
import { plural } from "../../lib/format";
import { CLIPBOARD_CLEAR_MS, IDLE_LOCK_MINUTES } from "../../lib/securityConfig";
import { SUPPORT_EMAIL, SUPPORT_URL } from "../../lib/supportContact";
import { A, B, Mono, PublicTitle } from "./prose";

const PROBLEMS: Array<{ group: string; items: Array<{ q: string; a: ReactNode }> }> = [
  {
    group: "Signing in",
    items: [
      { q: "I forgot my master password", a: <>It can’t be reset, and the secrets can’t be recovered. Check anywhere you may have written it down, then check Caps Lock and your keyboard language. If it’s gone, whoever runs the server has to start a new, empty vault.</> },
      { q: "Someone may know my master password", a: <>Change it in Settings and turn on <B>Someone may know my old password</B>. Then change the passwords you keep in the vault, because they may already have been copied. See <A href="/docs/getting-started#password">Change the master password</A>.</> },
      { q: "The connection dropped while I was changing it", a: <>Either everything changed or nothing did. Try the new password first. If it doesn’t work, the old one still does.</> },
      { q: "“That username and master password don’t match”", a: <>Check the username too, because the message is the same when that is wrong. After 8 wrong passwords the account locks for 15 minutes.</> },
      { q: "“This account is locked for a while”", a: <>Wait 15 minutes, then sign in with the right password. If the wrong attempts weren’t yours, someone may be guessing, so consider putting the server on a private network.</> },
      { q: "“Too many attempts”", a: <>The server limits how often you can try to sign in or sign up. Wait 15 minutes.</> },
      { q: "“This vault already has an owner”", a: <>Each server accepts one account by default, and that account exists. Unlock it with your existing username, or <A href="/docs/install">set up your own server</A>.</> },
    ],
  },
  {
    group: "Using the vault",
    items: [
      { q: "It keeps locking", a: <>Vault locks after {plural(IDLE_LOCK_MINUTES, "idle minute")} and every time the page reloads, because the keys are only held in memory. It also asks for the master password again after 12 hours. The person who runs the server can <A href="/docs/configuration">change the idle time</A>.</> },
      { q: "What I copied won’t paste", a: <>The clipboard is cleared after {plural(Math.round(CLIPBOARD_CLEAR_MS / 1000), "second")}. Copy again and paste sooner. If copying fails straight away, allow clipboard access for this site in your browser.</> },
      { q: "I changed a secret and want the old value back", a: <>Open the secret, then <B>History</B> at the bottom. Open a version and select <B>Restore</B>. See <A href="/docs/secrets#history">older versions</A>.</> },
      { q: "“This secret was changed somewhere else”", a: <>It was saved on another device or tab after you opened it. Nothing was overwritten. Copy what you typed if you need it, close the form, then edit the latest version.</> },
      { q: "I deleted something by mistake", a: <>Deleted secrets can’t be restored in the app. If the server has an earlier database backup, the person who runs it may be able to restore that.</> },
      { q: "My file or key is refused", a: <>Files can be up to 32 KB. SSH keys must be text files, such as OpenSSH or PEM.</> },
    ],
  },
  {
    group: "Running the server",
    items: [
      { q: "“Can’t reach the server”", a: <>Use the server check on this page. If it fails, look at the API logs as described in <A href="/docs/maintain">Updates and backups</A>.</> },
      { q: "Encryption doesn’t work on my network address", a: <>Browsers only allow encryption on secure pages. Open Vault over <Mono>https://</Mono>, or on <Mono>localhost</Mono> while testing. A plain address such as http://192.168.1.10 won’t work.</> },
      { q: "Getting a certificate fails", a: <>Check that your domain points at this server and that port 80 can be reached from the internet. Try with <Mono>STAGING=1</Mono> first, so failed attempts don’t use up your Let’s Encrypt limit.</> },
      { q: "The site shows “502 Bad Gateway”", a: <>The API is still starting, or it stopped. Wait a minute, then check its logs.</> },
      { q: "The API stops with a CORS_ORIGIN error", a: <>Set <Mono>CORS_ORIGIN</Mono> to your full address, such as https://vault.example.com, with no slash at the end. It can’t be localhost in production.</> },
    ],
  },
];

export function SupportPage() {
  return (
    <>
      <PublicTitle title="Support">Most problems have a short answer here. If yours doesn’t, find out who to ask and what to tell them.</PublicTitle>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
        <div className="grid min-w-0 gap-4">
          {PROBLEMS.map((group) => (
            <Surface key={group.group} label={group.group} className="p-3 md:p-5">
              <h2 className="px-3 pb-2 pt-3 text-2xl font-semibold tracking-[-0.025em]">{group.group}</h2>
              <div className="divide-y divide-white/10">
                {group.items.map((item) => (
                  <details key={item.q} className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-4 rounded-xl px-3 py-4 font-medium hover:text-accent-200 [&::-webkit-details-marker]:hidden">
                      <span className="flex-1">{item.q}</span>
                      <Icon name="chevron" className="h-4 w-4 rotate-90 text-faint transition-transform group-open:-rotate-90" />
                    </summary>
                    <p className="max-w-[65ch] px-3 pb-5 leading-7 text-mute">{item.a}</p>
                  </details>
                ))}
              </div>
            </Surface>
          ))}
        </div>
        <div className="grid gap-4 lg:sticky lg:top-28">
          <ServerCheck />
          <Contact />
        </div>
      </div>
    </>
  );
}

function ServerCheck() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function check() {
    setBusy(true);
    setResult(null);
    try {
      const ready = await fetchReady();
      setResult(ready.status === "ready" ? { ok: true, text: "The server and its database are working." } : { ok: false, text: "The server answered, but its database isn’t ready." });
    } catch {
      setResult({ ok: false, text: "The server didn’t answer, or its database isn’t ready." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Surface label="Server check" className="p-6">
      <h2 className="text-xl font-semibold tracking-[-0.02em]">Is the server working?</h2>
      <p role="status" className={`mt-2 min-h-12 leading-6 ${result ? (result.ok ? "text-accent-300" : "text-coral-300") : "text-mute"}`}>
        {result?.text ?? "Checks that this server and its database respond."}
      </p>
      <ActionButton pending={busy} pendingLabel="Checking…" onClick={() => void check()} className="btn btn-glass mt-4 w-full">Check now</ActionButton>
    </Surface>
  );
}

function Contact() {
  return (
    <Surface label="Contact" className="p-6">
      <h2 className="text-xl font-semibold tracking-[-0.02em]">Still stuck?</h2>
      <p className="mt-2 leading-7 text-mute">{SUPPORT_EMAIL || SUPPORT_URL ? "Get in touch, and include:" : "Ask the person who runs this server. Tell them:"}</p>
      <ul className="mt-3 grid list-disc gap-1.5 pl-5 leading-6 text-mute">
        <li>What you were doing, and the exact message</li>
        <li>When it happened</li>
        <li>Your browser and device</li>
      </ul>
      <p className="mt-4 rounded-2xl bg-amber-300/10 px-4 py-3 text-[15px] leading-6 text-amber-300">
        Never send your master password or a secret, even to support. Hide them in screenshots.
      </p>
      {SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}`} className="btn btn-primary mt-5 w-full">Email support</a> : null}
      {SUPPORT_URL ? (
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="btn btn-glass mt-3 w-full">
          Open the help desk
          <Icon name="external" className="h-4 w-4" />
        </a>
      ) : null}
    </Surface>
  );
}
