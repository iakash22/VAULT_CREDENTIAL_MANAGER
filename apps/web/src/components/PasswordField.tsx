import { MASTER_PASSWORD_MIN } from "@vault/types";
import { useState } from "react";
import { Icon } from "./ui/Icon";

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  error?: string | null;
  /** Shows how strong a new master password is. Leave off when signing in. */
  meter?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}

const LEVELS = [
  { from: 0, label: `Use at least ${MASTER_PASSWORD_MIN} characters`, color: "rgb(var(--coral-400))" },
  { from: MASTER_PASSWORD_MIN, label: "Fair. A longer phrase is stronger.", color: "rgb(var(--amber-300))" },
  { from: 16, label: "Good", color: "rgb(var(--accent-300))" },
  { from: 20, label: "Strong", color: "rgb(var(--accent-400))" },
];

export function PasswordField({ id, label, value, onChange, autoComplete, error, meter = false, placeholder, autoFocus }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const level = LEVELS.reduce((best, item, index) => (value.length >= item.from ? index : best), 0);
  const look = LEVELS[level]!;

  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div data-invalid={Boolean(error)} className="field flex items-center gap-1 !py-0 !pr-1.5">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          spellCheck={false}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error || meter ? `${id}-note` : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={`min-w-0 flex-1 bg-transparent py-3 outline-none placeholder:text-faint ${visible && value ? "font-mono text-sm" : ""}`}
        />
        <button type="button" aria-pressed={visible} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} onClick={() => setVisible((current) => !current)} className="icon-btn !h-9 !w-9">
          <Icon name={visible ? "eyeOff" : "eye"} />
        </button>
      </div>
      {meter && value ? (
        <div className="mt-2.5 grid grid-cols-4 gap-1" aria-hidden="true">
          {LEVELS.map((item, index) => (
            <span key={item.from} className="h-1 rounded-full transition-colors duration-300" style={{ background: index <= level ? look.color : "rgb(var(--line) / 0.12)" }} />
          ))}
        </div>
      ) : null}
      {error ? (
        <p id={`${id}-note`} className="mt-2 text-sm text-coral-300">{error}</p>
      ) : meter ? (
        <p id={`${id}-note`} className="mt-2 text-sm text-mute">{value ? look.label : "A phrase of four or more words works well."}</p>
      ) : null}
    </div>
  );
}
