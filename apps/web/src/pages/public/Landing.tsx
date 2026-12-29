import { Icon } from "../../components/ui/Icon";
import { Surface } from "../../components/ui/Surface";
import { plural } from "../../lib/format";
import { CLIPBOARD_CLEAR_MS, IDLE_LOCK_MINUTES, STALE_DAYS } from "../../lib/securityConfig";
import { CREATE, Link, UNLOCK } from "../../navigation/path";
import { A, Key } from "./prose";
import { SealDemo } from "./SealDemo";
import { TypeExplorer } from "./TypeExplorer";

const SEALED = ["Passwords, tokens and private keys", "Usernames, hosts and websites inside a secret", "Notes, files and file names", "Your master password, which is never sent"];
const VISIBLE = ["The name and tags you give a secret", "Its type, such as SSH key or database", "Workspace and folder names", "Your username, and when things changed"];

export function LandingPage({ unlocked }: { unlocked: boolean }) {
  return (
    <>
      <div className="grid items-center gap-10 pb-16 pt-12 md:pt-16 lg:min-h-[calc(100dvh-6rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] lg:gap-14 lg:pt-6">
        <div className="rise">
          <h1 className="text-[2.9rem] font-semibold leading-[0.98] tracking-[-0.045em] sm:text-6xl xl:text-7xl">
            Your server keeps it.
            <br />
            <span className="iridescent">Only you can read it.</span>
          </h1>
          <p className="mt-6 max-w-[46ch] text-lg leading-8 text-fg/85">
            Vault stores passwords, SSH keys, API tokens and .env files on a server you run. They are encrypted on your device before they get there.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={unlocked ? UNLOCK : CREATE} className="btn btn-primary !h-12 !px-6 text-[15px]">{unlocked ? "Open your vault" : "Create your vault"}</Link>
            <Link href="/how-it-works" className="btn btn-glass !h-12 !px-6 text-[15px]">See how it works</Link>
          </div>
        </div>
        <SealDemo />
      </div>

      <section aria-labelledby="sees" className="pt-12">
        <h2 id="sees" className="max-w-2xl text-3xl font-semibold tracking-[-0.035em] md:text-5xl">What the server can and can’t see</h2>
        <p className="mt-4 max-w-[60ch] text-lg leading-8 text-fg/85">Names stay readable so lists and search work. Everything inside a secret is sealed.</p>
        <Surface className="mt-8 grid md:grid-cols-[1.25fr_1fr]">
          <div className="p-6 md:p-9">
            <h3 className="flex items-center gap-3 text-xl font-semibold"><Icon name="lock" className="theme-icon h-6 w-6" />Sealed</h3>
            <ul className="mt-5 grid gap-3.5 text-[17px] leading-7">
              {SEALED.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
          <div className="border-t border-white/10 p-6 md:border-l md:border-t-0 md:p-9">
            <h3 className="flex items-center gap-3 text-xl font-semibold text-mute"><Icon name="eye" className="h-6 w-6" />Readable by the server</h3>
            <ul className="mt-5 grid gap-3.5 text-[17px] leading-7 text-mute">
              {VISIBLE.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </Surface>
        <p className="mt-5 text-[15px] text-fg/85">So name a secret “Payroll database”, not “Payroll database, password hunter2”. <A href="/security">Read the full security model</A></p>
      </section>

      <section aria-labelledby="types" className="pt-28">
        <h2 id="types" className="max-w-2xl text-3xl font-semibold tracking-[-0.035em] md:text-5xl">A proper place for each kind of secret</h2>
        <p className="mb-8 mt-4 max-w-[60ch] text-lg leading-8 text-fg/85">Pick a type to see what it holds.</p>
        <TypeExplorer />
      </section>

      <section aria-labelledby="day" className="pt-28">
        <h2 id="day" className="max-w-2xl text-3xl font-semibold tracking-[-0.035em] md:text-5xl">Get it, use it, walk away</h2>
        <dl className="mt-8 divide-y divide-white/15 border-y border-white/15">
          {[
            ["Find", <>Press <Key>Ctrl K</Key> and type part of a name or tag. It searches every workspace.</>],
            ["Copy", <>Copy a value without showing it on screen. Your clipboard is cleared after {plural(Math.round(CLIPBOARD_CLEAR_MS / 1000), "second")}.</>],
            ["Leave", <>The vault locks after {plural(IDLE_LOCK_MINUTES, "idle minute")}, and closing or reloading the tab locks it at once.</>],
            ["Renew", <>Anything unchanged for {STALE_DAYS} days is listed, oldest first. Rotate it with the old and new values side by side, and go back to an earlier version if you need to.</>],
          ].map(([term, text]) => (
            <div key={String(term)} className="grid gap-1 py-6 md:grid-cols-[14rem_minmax(0,1fr)]">
              <dt className="text-xl font-semibold tracking-[-0.02em]">{term}</dt>
              <dd className="max-w-[60ch] text-[17px] leading-8 text-fg/85">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="fit" className="pt-28">
        <Surface className="grid gap-10 p-6 md:grid-cols-2 md:p-10">
          <div>
            <h2 id="fit" className="text-3xl font-semibold tracking-[-0.035em]">Built for one person and their own server</h2>
            <p className="mt-4 max-w-[48ch] leading-7 text-mute">You need a small Linux server, a domain and Docker. The install guide covers the rest, including HTTPS certificates that renew themselves.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/docs/install" className="btn btn-primary">Read the install guide</Link>
              <Link href="/docs/getting-started" className="btn btn-glass">First steps</Link>
            </div>
          </div>
          <div>
            <h3 className="text-lg font-semibold">What Vault doesn’t do yet</h3>
            <p className="mt-2 max-w-[48ch] leading-7 text-mute">There is no second factor at sign-in, no sharing, and no way to change or recover the master password. If you need those today, pick another tool.</p>
            <Link href="/docs/limits" className="mt-4 inline-block font-semibold underline decoration-white/30 underline-offset-4 hover:decoration-accent-300">See every limit</Link>
          </div>
        </Surface>
      </section>
    </>
  );
}
