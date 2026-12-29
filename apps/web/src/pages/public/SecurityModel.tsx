import { AES_GCM_IV_BYTES, AES_GCM_TAG_BITS, KDF_DEFAULTS, KDF_SALT_BYTES } from "@vault/crypto";
import { MASTER_PASSWORD_MIN } from "@vault/types";
import { Surface } from "../../components/ui/Surface";
import { plural } from "../../lib/format";
import { CLIPBOARD_CLEAR_MS, IDLE_LOCK_MINUTES } from "../../lib/securityConfig";
import { A, B, Bullets, H2, P, PublicTitle, Table } from "./prose";

export function SecurityModelPage() {
  return (
    <>
      <PublicTitle title="What Vault protects, and what it can’t">The server, its database and its backups are treated as places an attacker might reach. Your own device has to be trustworthy.</PublicTitle>
      <Surface className="p-5 md:p-10">
        <H2 id="situations">If this happens</H2>
        <Table
          caption="What happens in each situation"
          head={["Situation", "What they get", "Protected?"]}
          rows={[
            ["Someone steals the database or a backup", "Names, tags, types and folders, plus sealed contents. To open them they must guess your master password, and Argon2id makes each guess costly.", "Yes, with a strong master password"],
            ["Someone records your network traffic", "HTTPS hides it. Even without HTTPS, secrets are sealed before they are sent.", "Yes, over HTTPS"],
            ["Someone guesses at the sign-in page", "After 8 wrong passwords the account locks for 15 minutes.", "Slowed down"],
            ["You leave the vault open on your desk", `It locks after ${plural(IDLE_LOCK_MINUTES, "idle minute")}. Until then, anyone at your screen can use it.`, "Partly"],
            ["Malware or a bad browser extension runs on your device", "Whatever you can see. It can read the page and your keystrokes.", "No"],
            ["Someone takes over the server and changes the web app", "They could serve a page that captures your password the next time you sign in.", "No"],
            ["Someone learns your master password", "Everything, because there is no second factor yet. Changing the password with a new vault key shuts them out of what you save from then on, but not out of anything they copied.", "No"],
          ]}
        />
        <P>Two of those are true of every web-based vault: you trust your own device, and you trust the server to deliver honest code. Running the server yourself is how you control the second one.</P>

        <H2 id="readable">What the server can read</H2>
        <P>Some details are stored unencrypted so the vault can list and sort your secrets:</P>
        <Bullets items={["Your username and when the account was made", "Workspace and folder names", "Each secret’s name, tags, type, and created and updated dates", "How many older versions a secret has, when each was replaced, and whether a rotation is under way"]} />
        <P><B>Never put a secret in a name or a tag.</B> Use the notes field, which is encrypted.</P>

        <H2 id="algorithms">The cryptography</H2>
        <Table
          caption="Algorithms and settings"
          head={["Job", "Method", "Settings"]}
          rows={[
            ["Stretch the master password", "Argon2id", `${Math.round(KDF_DEFAULTS.memoryKiB / 1024)} MB memory, ${KDF_DEFAULTS.iterations} passes, ${KDF_SALT_BYTES * 8}-bit random salt`],
            ["Split it into two keys", "HKDF with SHA-256", "Separate labels for encryption and sign-in"],
            ["Lock the vault key and secrets", "AES-256-GCM", `${AES_GCM_IV_BYTES * 8}-bit random value per encryption, ${AES_GCM_TAG_BITS}-bit tamper check`],
            ["Store the sign-in proof", "Argon2id again", "Run on the server with a second salt"],
            ["Keep you signed in", "Signed session token", "Lasts 15 minutes, renewed for up to 12 hours, cancelled when you lock. Can’t decrypt anything"],
          ]}
        />
        <P>AES and HKDF come from the browser’s own Web Crypto. Argon2id runs as WebAssembly from the hash-wasm library. This code has not had an independent security audit.</P>

        <H2 id="device">On your device</H2>
        <Bullets
          items={[
            "Keys stay in the tab’s memory. They are never written to disk, cookies or browser storage.",
            `Copied values are cleared from the clipboard after ${plural(Math.round(CLIPBOARD_CLEAR_MS / 1000), "second")}. A clipboard history app may still keep its own copy.`,
            "A revealed value hides itself again after 30 seconds.",
            "Page addresses never contain a secret’s name or ID, so nothing leaks into browser history.",
            "Browsers give no reliable way to wipe memory, so lock the vault when you step away.",
          ]}
        />

        <H2 id="your-part">Your part</H2>
        <Bullets
          items={[
            <><B>Use a long master password.</B> The minimum is {MASTER_PASSWORD_MIN} characters. Four or more random words is easier to remember and harder to guess.</>,
            <><B>Don’t reuse it.</B> If another site leaks it, your vault is open too.</>,
            <><B>Change it if someone may know it.</B> See <A href="/docs/getting-started#password">Change the master password</A>.</>,
            <><B>Keep the server updated</B> and back up its database. See <A href="/docs/maintain">Updates and backups</A>.</>,
          ]}
        />
      </Surface>
    </>
  );
}
