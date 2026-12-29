import { SECRET_TYPE_LABELS, type SecretType } from "@vault/types";
import { useState } from "react";
import { FORMS, TYPE_HINTS } from "../../components/secretForm";
import { TypeMark } from "../../components/ui/Icon";
import { Surface } from "../../components/ui/Surface";

const USE: Record<SecretType, string> = {
  password: "Website logins, with room for recovery codes. Vault can generate the password.",
  ssh: "Drop in a key file and Vault sorts private from public, then builds the connect command.",
  database: "Connection details by engine and environment, with the full connection string.",
  token: "API keys, signing secrets, webhook secrets and CI tokens, with who issued them.",
  env: "A whole set of variables. Copy it back out as a ready-made .env file.",
  cloud: "Access keys for AWS, GCP, Azure, Cloudflare, registries and Kubernetes.",
  document: "Licence keys, certificates and recovery kits, pasted or as a file up to 32 KB.",
};

/** Reads the app's own form definitions, so this always matches the product. */
export function TypeExplorer() {
  const types = Object.keys(FORMS) as SecretType[];
  const [type, setType] = useState<SecretType>("ssh");

  return (
    <Surface label="Kinds of secret" className="grid p-3 md:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="no-bar flex gap-1 overflow-x-auto md:grid md:content-start">
        {types.map((item) => (
          <button key={item} type="button" aria-pressed={item === type} onClick={() => setType(item)} className={`row !w-auto shrink-0 whitespace-nowrap !pr-4 text-[15px] font-medium md:!w-full ${item === type ? "row-active" : "text-mute"}`}>
            <TypeMark type={item} size="sm" />
            {SECRET_TYPE_LABELS[item]}
          </button>
        ))}
      </div>
      <div key={type} aria-live="polite" className="fade min-w-0 p-4 md:min-h-[27rem] md:p-7">
        <h3 className="text-2xl font-semibold tracking-[-0.02em]">{TYPE_HINTS[type]}</h3>
        <p className="mt-2 max-w-[52ch] leading-7 text-mute">{USE[type]}</p>
        <ul aria-label="Fields" className="mt-6 grid gap-2 sm:grid-cols-2">
          {FORMS[type].map((field) => (
            <li key={field.key} className="rounded-2xl bg-white/[0.06] px-4 py-3 text-[15px]">{field.label.split(",")[0]}</li>
          ))}
          <li className="rounded-2xl bg-white/[0.06] px-4 py-3 text-[15px]">Notes</li>
        </ul>
        <p className="mt-4 text-sm text-faint">Every field here is encrypted before it is saved.</p>
      </div>
    </Surface>
  );
}
