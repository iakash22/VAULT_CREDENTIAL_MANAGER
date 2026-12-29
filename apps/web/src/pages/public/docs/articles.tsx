import { KEPT_VERSIONS, MASTER_PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN } from "@vault/types";
import type { ReactNode } from "react";
import { plural } from "../../../lib/format";
import { CLIPBOARD_CLEAR_MS, IDLE_LOCK_MINUTES, STALE_DAYS } from "../../../lib/securityConfig";
import { CREATE } from "../../../navigation/path";
import { A, B, Bullets, Code, H2, Key, Mono, Note, P, Steps, Table } from "../prose";

export interface Article {
  slug: string;
  title: string;
  group: "Using Vault" | "Running a server";
  summary: string;
  /** Extra words people may search for. */
  words: string;
  sections: Array<{ id: string; title: string }>;
  Body: () => ReactNode;
}

const COMPOSE = "docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile production";

function GettingStarted() {
  return (
    <>
      <H2 id="create">Create your vault</H2>
      <P>You need the address of a running Vault server. If you don’t have one, start with <A href="/docs/install">Install on a server</A>.</P>
      <Steps
        items={[
          <>Open <A href={CREATE}>Create a vault</A> on your server.</>,
          <>Pick a username of {USERNAME_MIN} to {USERNAME_MAX} characters. Letters, numbers, dots, underscores and hyphens are allowed.</>,
          <>Choose a master password of at least {MASTER_PASSWORD_MIN} characters. Four or more random words works well.</>,
          <>Write the master password down and store it somewhere physically safe.</>,
          <>Name your first workspace, such as Personal or Work.</>,
        ]}
      />
      <Note tone="warn">A forgotten master password can’t be reset, and the secrets can’t be recovered. Nobody else holds a key, including the person who runs the server.</Note>
      <P>A server accepts one account by default. After the first sign-up, it says the vault already has an owner.</P>

      <H2 id="first-secret">Save your first secret</H2>
      <Steps
        items={[
          <>Select <B>Add secret</B>, or press <Key>N</Key>. On a phone, tap <B>+</B>.</>,
          <>Choose what it is: a login, an SSH key, a database and so on.</>,
          <>Give it a name you’d search for. The server can read names, so keep the secret itself out of them.</>,
          <>Fill in what you have, then save with <Key>Ctrl Enter</Key> or the button.</>,
        ]}
      />

      <H2 id="lock">Lock it when you leave</H2>
      <P>Select <B>Lock</B> in the sidebar, or the padlock at the top on a phone. Vault also locks by itself after {plural(IDLE_LOCK_MINUTES, "idle minute")}, and whenever you reload or close the tab.</P>

      <H2 id="password">Change the master password</H2>
      <Steps
        items={[
          <>Open <B>Settings</B> and select <B>Change master password</B>.</>,
          <>Enter the current password, then the new one twice.</>,
          <>If anyone may have learned the old one, turn on <B>Someone may know my old password</B>.</>,
          <>Write the new password down and store it somewhere physically safe.</>,
        ]}
      />
      <P>This device stays unlocked and every other device is locked. If something goes wrong halfway, nothing changes and the old password still works.</P>
      <P>Turning on that choice also makes a new vault key and encrypts every secret and older version again. A large vault can take a few minutes, so keep the tab open until it finishes. The server needs about as much free space as your secrets already use.</P>
      <Note tone="warn">Neither way reaches what someone has already copied. If they may have opened your vault, change the passwords you keep in it too.</Note>
      <P>Database backups open with the password you had when they were made. Keep the old one for as long as you keep those backups.</P>
    </>
  );
}

function Secrets() {
  return (
    <>
      <H2 id="types">Types of secret</H2>
      <Table
        caption="Types of secret"
        head={["Type", "Use it for", "Copy button gives you"]}
        rows={[
          ["Login", "Website accounts, recovery codes, authenticator secrets", "The password"],
          ["SSH key", "Key pairs and the servers they open", "The private key"],
          ["Database", "Host, port, user, password, connection string", "The password"],
          ["Token", "API keys, signing secrets, webhook and CI tokens", "The token"],
          ["Environment", "A set of KEY=value variables", "The whole .env file"],
          ["Cloud", "Access keys for AWS, GCP, Azure and others", "The secret key"],
          ["Document", "Licences, certificates, recovery kits, small files", "The contents"],
        ]}
      />
      <P>If that field is empty, the button copies the next hidden value instead. An authenticator secret is stored as text, and Vault doesn’t generate the six-digit codes.</P>
      <P>To get an uploaded file back, open the document and select <B>Download</B>. Files that aren’t text, such as PDFs, can’t be copied.</P>

      <H2 id="generate">Generate a password</H2>
      <P>In the password field of a new login, set a length from 12 to 48 characters, choose whether to include symbols, then select <B>Generate</B>. Characters that look alike, such as l and 1, are left out.</P>

      <H2 id="copy">Copy or reveal</H2>
      <Bullets
        items={[
          <><B>Copy without looking.</B> Use the copy button on any row. The value never appears on screen.</>,
          <><B>Reveal.</B> Open the secret and select the eye. The value hides again after 30 seconds.</>,
          <><B>Clipboard.</B> Vault clears what it copied after {plural(Math.round(CLIPBOARD_CLEAR_MS / 1000), "second")}, or as soon as you lock. Keep the tab open until then. If you come back to it more than a minute late, Vault asks first, because you may have copied something else.</>,
        ]}
      />

      <H2 id="env">Environment variables</H2>
      <P>Enter one <Mono>KEY=value</Mono> per line. Blank lines and lines starting with <Mono>#</Mono> are skipped. <B>Copy as .env</B> gives you the set back, ready to paste into a file.</P>

      <H2 id="change">Edit or delete</H2>
      <P>Open the secret and select <B>Edit</B>. You can change everything except its type and workspace. If it was changed on another device after you opened it, Vault refuses the save and keeps what you typed on screen, so nothing is overwritten.</P>
      <P>Deleting a secret also deletes its history, permanently.</P>

      <H2 id="history">Go back to an older version</H2>
      <P>When you change what is inside a secret, the old contents go into <B>History</B> at the bottom of its page. You can reveal, copy, restore or delete each version. Restoring puts the current contents into History first. Changing only the name, tags or folder doesn’t add a version.</P>
      <P>Vault keeps the last {KEPT_VERSIONS} versions of each secret, encrypted like the rest. An old password stays there until you delete that version or it passes the limit.</P>

      <H2 id="rotate">Rotate a password, key or token</H2>
      <Steps
        items={[
          <>Open the secret, select <B>Rotate</B>, and enter or generate the new value. It’s saved next to the current one, so locking the vault halfway doesn’t lose it.</>,
          <>Change it at the service. The secret’s page has both values ready to copy. Vault can’t do this step for you.</>,
          <>Check that the new value works, then select <B>Finish rotation</B>. The old one goes into History. <B>Cancel rotation</B> removes the new value instead.</>,
        ]}
      />
      <P>If a database’s saved connection string contains the old password, Vault fills in the new one. For SSH, make the new key pair on your own computer. Environment files and documents have no single value to rotate, so use <B>Edit</B>.</P>

      <H2 id="stale">Find old credentials</H2>
      <P>The Security page inside the vault lists every secret whose password, key, token or contents last changed {STALE_DAYS} or more days ago, oldest first, with a button to change it. Unfinished rotations are at the top. Editing a name, tag or note doesn’t reset the date. It doesn’t check for leaked or reused passwords.</P>

      <H2 id="size">Size limits</H2>
      <P>One secret holds about 46 KB of text. Files can be up to 32 KB, because encoding and encryption make them larger.</P>
    </>
  );
}

function Organise() {
  return (
    <>
      <H2 id="workspaces">Workspaces</H2>
      <P>A workspace separates one part of your life from another. Switch between them, or make a new one, from the menu at the top of the sidebar. Each has its own folders and secrets.</P>

      <H2 id="folders">Folders</H2>
      <P>Folders can sit inside other folders. Open <B>Folders</B> and select <B>New folder</B>. <B>Add here</B> saves a secret straight into the open folder.</P>
      <Note tone="warn">Deleting a folder also deletes every folder and secret inside it, permanently. Vault shows the count before you confirm.</Note>

      <H2 id="tags">Tags</H2>
      <P>Tags cut across folders. Tag things by client, environment or project, then search for the tag. The server can read tags.</P>

      <H2 id="search">Search</H2>
      <P>Press <Key>Ctrl K</Key> or <Key>/</Key> anywhere. Search matches the names, tags and types of secrets in every workspace, plus folders in the open one and actions such as locking. It can’t look inside secrets, because their contents are sealed.</P>

      <H2 id="shortcuts">Keyboard shortcuts</H2>
      <Table
        caption="Keyboard shortcuts"
        head={["Keys", "What it does"]}
        rows={[
          [<Key key="k">Ctrl K</Key>, "Open search. On a Mac, use Command."],
          [<Key key="s">/</Key>, "Open search"],
          [<Key key="n">N</Key>, "Add a secret"],
          [<Key key="c">Ctrl Enter</Key>, "Save the form, or copy the selected search result"],
          [<Key key="e">Esc</Key>, "Close what’s open"],
        ]}
      />
    </>
  );
}

function SshKeys() {
  return (
    <>
      <H2 id="add">Add a key</H2>
      <Steps
        items={[
          <>Add a secret and choose <B>SSH key</B>.</>,
          <>Enter the host and username.</>,
          <>Drop your key files onto the private key box, or paste the text. You can drop the private and public files together, and Vault puts each in the right place.</>,
          <>Add the passphrase if the key has one. Port, expiry date and other servers are under <B>More details</B>.</>,
        ]}
      />
      <P>Key files must be text, such as OpenSSH or PEM. Vault stores keys you already have. To make a new one, run this on your computer:</P>
      <Code>ssh-keygen -t ed25519 -f ./my-server-key</Code>

      <H2 id="connect">Connect to a server</H2>
      <P>The SSH keys page shows a ready-made command for each key, such as <Mono>ssh -p 2222 deploy@203.0.113.10</Mono>. Copy it and run it in your terminal. Vault doesn’t open the connection itself, so your terminal still needs access to the private key.</P>

      <H2 id="fingerprint">Check a fingerprint</H2>
      <P>If you saved the public key in the one-line OpenSSH format, as in a .pub file, its card shows a fingerprint worked out on your device. Compare it with your key file:</P>
      <Code>ssh-keygen -lf ./my-server-key.pub</Code>

      <H2 id="expiry">Expiry</H2>
      <P>Set an expiry date and the card shows when the key has passed it. This is a reminder only. It doesn’t remove the key from your servers.</P>
    </>
  );
}

function Appearance() {
  return (
    <>
      <H2 id="where">Where to find it</H2>
      <P>Open <B>Settings</B> inside your vault. Changes apply straight away.</P>
      <Table
        caption="Appearance settings"
        head={["Setting", "Choices"]}
        rows={[
          ["Colour theme", "Eight ready-made themes, or any colour you pick"],
          ["Mode", "Dark, Light, or Match device"],
          ["Icon style", "Line, Fine, Bold or Duotone"],
          ["Icon colours", "By type, Theme colour, Plain, or any colour you pick"],
        ]}
      />
      <H2 id="saved">Where it’s saved</H2>
      <P>Your choices are kept in this browser, so another device starts with the standard look. Select <B>Reset</B> to go back to it here.</P>
    </>
  );
}

function Install() {
  return (
    <>
      <H2 id="need">What you need</H2>
      <Bullets
        items={[
          "A Linux server. Ubuntu 22.04 or newer, with 1 CPU and 1 GB of memory, is enough to start.",
          "A domain name with a DNS A record pointing at the server",
          "Docker Engine 24 or newer, and Compose 2.24.4 or newer",
          "Ports 80 and 443 open to the internet",
        ]}
      />

      <H2 id="prepare">1. Prepare the server</H2>
      <Code label="server setup commands">{"sudo apt update && sudo apt install -y git docker.io docker-compose-v2\nsudo usermod -aG docker $USER"}</Code>
      <P>Sign out and back in, then check that the version is at least 2.24.4:</P>
      <Code>docker compose version</Code>

      <H2 id="configure">2. Get the code and configure it</H2>
      <Code label="download commands">{"git clone <your-repo-url> vault\ncd vault\ncp .env.example .env"}</Code>
      <P>Edit <Mono>.env</Mono> and set these. Use your own domain and two different random values:</P>
      <Code label="environment settings">{"NODE_ENV=production\nVAULT_DOMAIN=vault.example.com\nCORS_ORIGIN=https://vault.example.com\nPOSTGRES_PASSWORD=<first random value>\nJWT_SECRET=<second random value>"}</Code>
      <P>Run this twice to make the two values:</P>
      <Code>openssl rand -hex 32</Code>
      <Note tone="warn">Never commit <Mono>.env</Mono>, and don’t keep the example passwords.</Note>

      <H2 id="certificate">3. Get a certificate and start</H2>
      <P>Use your own domain and email address. The email goes to Let’s Encrypt, which issues the certificate.</P>
      <Code label="first start commands">{"chmod +x infra/scripts/init-letsencrypt.sh\n./infra/scripts/init-letsencrypt.sh vault.example.com you@example.com"}</Code>
      <P>This builds Vault, starts it, gets the certificate and turns on HTTPS. Certificates then renew by themselves. While you’re still testing, put <Mono>STAGING=1</Mono> in front of the second command to avoid Let’s Encrypt’s limits.</P>

      <H2 id="check">4. Check it works</H2>
      <Code>curl https://vault.example.com/api/v1/ready</Code>
      <P>A working server answers with a status of <Mono>ready</Mono>. Open your domain in a browser and <A href="/docs/getting-started">create your vault</A> right away, because the first person to sign up becomes its owner.</P>

      <H2 id="private">Keep it off the public internet</H2>
      <P>You can reach Vault over a private Tailscale network instead. The steps are in <Mono>docs/DEPLOYMENT.md</Mono> in the project.</P>
    </>
  );
}

function Maintain() {
  return (
    <>
      <P>Run these from the project folder on your server.</P>
      <H2 id="backup">Back up</H2>
      <Code>{`${COMPOSE} exec -T postgres pg_dump -U vault vault > backup.sql`}</Code>
      <P>The contents of your secrets stay encrypted in this file, but names, tags and folders are readable. Keep copies somewhere other than the server, and protect them.</P>
      <Note>A backup is only useful with the master password you had when it was made. Try restoring one on a spare server before you depend on it.</Note>

      <H2 id="update">Update</H2>
      <P>Back up first, then:</P>
      <Code label="update commands">{`git pull\n${COMPOSE} up -d --build`}</Code>

      <H2 id="logs">Read the logs</H2>
      <Code>{`${COMPOSE} logs -f`}</Code>
      <P>Add <Mono>api</Mono>, <Mono>nginx</Mono> or <Mono>certbot</Mono> to the end to see one part.</P>

      <H2 id="restart">Restart the API</H2>
      <Code>{`${COMPOSE} restart api`}</Code>
    </>
  );
}

function Configuration() {
  return (
    <>
      <P>Settings live in <Mono>.env</Mono> on the server. Apply a change by starting Vault again:</P>
      <Code>{`${COMPOSE} up -d --build`}</Code>
      <H2 id="required">Required in production</H2>
      <Table
        caption="Required settings"
        head={["Setting", "What it does"]}
        rows={[
          [<Mono key="1">VAULT_DOMAIN</Mono>, "The domain people open, without https://"],
          [<Mono key="2">CORS_ORIGIN</Mono>, "The full address, such as https://vault.example.com, with no slash at the end"],
          [<Mono key="3">POSTGRES_PASSWORD</Mono>, "Database password. Letters and digits only. Set it before the first start."],
          [<Mono key="4">JWT_SECRET</Mono>, "Signs sessions. At least 32 random characters."],
        ]}
      />
      <H2 id="security">Sign-in and locking</H2>
      <Table
        caption="Sign-in and locking settings"
        head={["Setting", "Default", "What it does"]}
        rows={[
          [<Mono key="1">SINGLE_USER_MODE</Mono>, "true", "Closes sign-up after the first account"],
          [<Mono key="2">AUTH_LOCKOUT_THRESHOLD</Mono>, "8", "Wrong passwords before the account locks"],
          [<Mono key="3">AUTH_LOCKOUT_MINUTES</Mono>, "15", "How long that lock lasts"],
          [<Mono key="4">JWT_EXPIRES_SEC</Mono>, "900", "How long a session token lasts, in seconds"],
          [<Mono key="7">SESSION_MAX_HOURS</Mono>, "12", "Hours until the master password is needed again, even while in use"],
          [<Mono key="5">VITE_IDLE_LOCK_MINUTES</Mono>, "15", "Idle time before the vault locks"],
          [<Mono key="6">VITE_CLIPBOARD_CLEAR_MS</Mono>, "30000", "Delay before a copied value is cleared, in milliseconds"],
        ]}
      />
      <H2 id="support">Support page</H2>
      <Table
        caption="Support page settings"
        head={["Setting", "What it does"]}
        rows={[
          [<Mono key="1">VITE_SUPPORT_EMAIL</Mono>, "Email address shown on the Support page"],
          [<Mono key="2">VITE_SUPPORT_URL</Mono>, "Link to a help desk or issue tracker"],
        ]}
      />
      <P>Both are visible to anyone who opens the site. Leave them empty to hide them.</P>
    </>
  );
}

function Limits() {
  return (
    <>
      <H2 id="missing">Not available yet</H2>
      <Table
        caption="Missing features"
        head={["Feature", "What to do meanwhile"]}
        rows={[
          ["Second factor at sign-in", "Use a long, unique master password. Consider keeping the server on a private network."],
          ["Moving a secret to another workspace", "Add it there, then delete the old one"],
          ["Changing a password at the service for you", <>Change it there yourself during a <A key="r" href="/docs/secrets#rotate">rotation</A></>],
          ["Sharing with other people", "Vault is for one person at the moment"],
          ["Export and backup in the app", <>Back up the database. See <A key="b" href="/docs/maintain">Updates and backups</A>.</>],
          ["Importing from another manager", "Add secrets by hand"],
          ["Browser extension, mobile app or command line", "Use the website, which works on phones"],
          ["Six-digit authenticator codes", "Keep using your authenticator app"],
        ]}
      />
      <H2 id="never">Not possible by design</H2>
      <Bullets
        items={[
          <><B>Recovering a forgotten master password.</B> The server has no key to recover with.</>,
          <><B>Searching inside secrets on the server.</B> It only sees sealed contents.</>,
        ]}
      />
    </>
  );
}

const section = (id: string, title: string) => ({ id, title });

export const ARTICLES: Article[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    group: "Using Vault",
    Body: GettingStarted,
    summary: "Create your vault, save a first secret and lock it.",
    words: "sign up register account master password username begin first login forgot change new leaked stolen",
    sections: [section("create", "Create your vault"), section("first-secret", "Save your first secret"), section("lock", "Lock it when you leave"), section("password", "Change the master password")],
  },
  {
    slug: "secrets",
    title: "Working with secrets",
    group: "Using Vault",
    Body: Secrets,
    summary: "Types, copying, editing, older versions and rotation.",
    words: "password token api key env database cloud document file generator clipboard reveal edit change delete history version restore undo rotate rotation renew totp size limit",
    sections: [section("types", "Types of secret"), section("generate", "Generate a password"), section("copy", "Copy or reveal"), section("env", "Environment variables"), section("change", "Edit or delete"), section("history", "Go back to an older version"), section("rotate", "Rotate a password, key or token"), section("stale", "Find old credentials"), section("size", "Size limits")],
  },
  {
    slug: "organise",
    title: "Organise and search",
    group: "Using Vault",
    Body: Organise,
    summary: "Workspaces, folders, tags and keyboard shortcuts.",
    words: "organize workspace folder tag collection search find keyboard shortcuts ctrl k",
    sections: [section("workspaces", "Workspaces"), section("folders", "Folders"), section("tags", "Tags"), section("search", "Search"), section("shortcuts", "Keyboard shortcuts")],
  },
  {
    slug: "ssh-keys",
    title: "SSH keys",
    group: "Using Vault",
    Body: SshKeys,
    summary: "Import keys, copy connect commands and check fingerprints.",
    words: "server terminal private public pem openssh ed25519 rsa fingerprint expiry passphrase",
    sections: [section("add", "Add a key"), section("connect", "Connect to a server"), section("fingerprint", "Check a fingerprint"), section("expiry", "Expiry")],
  },
  {
    slug: "appearance",
    title: "Themes and icons",
    group: "Using Vault",
    Body: Appearance,
    summary: "Change colours, icons and light or dark mode.",
    words: "appearance theme color colour dark light mode icon profile settings",
    sections: [section("where", "Where to find it"), section("saved", "Where it’s saved")],
  },
  {
    slug: "limits",
    title: "What Vault can’t do yet",
    group: "Using Vault",
    Body: Limits,
    summary: "Missing features, and what to do meanwhile.",
    words: "missing features roadmap two factor 2fa mfa share team export import mobile extension cli recovery",
    sections: [section("missing", "Not available yet"), section("never", "Not possible by design")],
  },
  {
    slug: "install",
    title: "Install on a server",
    group: "Running a server",
    Body: Install,
    summary: "Set up Vault with Docker, a domain and HTTPS.",
    words: "deploy docker compose linux ubuntu vps domain dns certificate lets encrypt https tailscale self host",
    sections: [section("need", "What you need"), section("prepare", "Prepare the server"), section("configure", "Configure it"), section("certificate", "Certificate and start"), section("check", "Check it works"), section("private", "Keep it private")],
  },
  {
    slug: "maintain",
    title: "Updates and backups",
    group: "Running a server",
    Body: Maintain,
    summary: "Back up, update, read logs and restart.",
    words: "backup restore update upgrade logs restart database pg_dump postgres maintenance",
    sections: [section("backup", "Back up"), section("update", "Update"), section("logs", "Read the logs"), section("restart", "Restart the API")],
  },
  {
    slug: "configuration",
    title: "Server settings",
    group: "Running a server",
    Body: Configuration,
    summary: "The settings worth knowing in the .env file.",
    words: "configuration env environment variables jwt secret cors lockout idle timeout single user mode support email",
    sections: [section("required", "Required in production"), section("security", "Sign-in and locking"), section("support", "Support page")],
  },
];

export function findArticle(slug: string): Article | undefined {
  return ARTICLES.find((article) => article.slug === slug);
}

export function searchArticles(query: string): Article[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return ARTICLES.filter((article) => {
    const text = `${article.title} ${article.summary} ${article.words} ${article.sections.map((item) => item.title).join(" ")}`.toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}
