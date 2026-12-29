import { KDF_DEFAULTS } from "@vault/crypto";
import { Surface } from "../../components/ui/Surface";
import { plural } from "../../lib/format";
import { IDLE_LOCK_MINUTES } from "../../lib/securityConfig";
import { KeyDemo } from "./KeyDemo";
import { A, PublicTitle } from "./prose";

const STEPS = [
  {
    title: "You choose a master password",
    device: `Your browser puts it through Argon2id, which deliberately uses ${Math.round(KDF_DEFAULTS.memoryKiB / 1024)} MB of memory for every guess. That makes guessing at scale slow and expensive.`,
    server: "Receives your username and a random salt. It never receives the password.",
  },
  {
    title: "One password becomes two keys",
    device: "HKDF splits the result into an encryption key and a sign-in proof. Knowing one doesn’t help you work out the other.",
    server: "Receives the sign-in proof, hashes it again with Argon2id and stores only that hash.",
  },
  {
    title: "Your vault gets its own key",
    device: "The browser makes a random 256-bit vault key and locks it with your encryption key.",
    server: "Stores the locked vault key. It has nothing that can unlock it.",
  },
  {
    title: "Each secret is sealed as you save it",
    device: "The contents are encrypted with the vault key using AES-256-GCM and a fresh random starting value every time.",
    server: "Stores the sealed contents, plus the name, tags, type and folder in readable form.",
  },
  {
    title: "Unlocking runs it in reverse",
    device: "You type the password, the same keys are made again, and the vault key is unlocked in memory. A secret is decrypted when you open or copy it.",
    server: "Checks the sign-in proof, then hands back the locked vault key and sealed secrets.",
  },
  {
    title: "Locking forgets everything",
    device: `The keys exist only in this tab’s memory. Locking, reloading, closing the tab or ${plural(IDLE_LOCK_MINUTES, "idle minute")} drops them.`,
    server: "Keeps the sealed data and cancels the session when you lock. If the tab just closes, the session runs out within 15 minutes.",
  },
];

export function HowItWorksPage() {
  return (
    <>
      <PublicTitle title="How Vault works">Encryption and decryption happen in your browser. The server is a locked storage room that never gets the key.</PublicTitle>
      <KeyDemo />
      <section aria-labelledby="steps" className="pt-20">
        <h2 id="steps" className="text-3xl font-semibold tracking-[-0.035em] md:text-4xl">From password to sealed secret</h2>
        <Surface className="mt-8 px-5 md:px-9">
          <ol className="divide-y divide-white/10">
            {STEPS.map((step, index) => (
              <li key={step.title} className="py-8 md:py-10">
                <h3 className="text-xl font-semibold tracking-[-0.02em] md:text-2xl">{index + 1}. {step.title}</h3>
                <dl className="mt-4 grid gap-5 leading-7 md:grid-cols-[1.35fr_1fr] md:gap-10">
                  <div>
                    <dt className="text-sm font-semibold text-accent-300">On your device</dt>
                    <dd className="mt-1">{step.device}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-semibold text-faint">On the server</dt>
                    <dd className="mt-1 text-mute">{step.server}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </Surface>
      </section>
      <section aria-labelledby="forgot" className="grid gap-x-12 gap-y-4 pt-20 md:grid-cols-[1fr_1.3fr]">
        <h2 id="forgot" className="text-3xl font-semibold tracking-[-0.035em] md:text-4xl">If you forget the master password</h2>
        <div className="max-w-[60ch] text-lg leading-8 text-fg/85">
          <p>Nobody can open the vault, including whoever runs the server. There is no reset link and no recovery key. That is the price of a server that can’t read your data.</p>
          <p className="mt-4">Write the password down and keep it somewhere physically safe. Then read <A href="/security">what Vault protects against, and what it doesn’t</A>.</p>
        </div>
      </section>
    </>
  );
}
