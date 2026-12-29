import { useState } from "react";
import { Icon } from "./ui/Icon";

const LETTERS = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*?-_";

/** Rejection sampling keeps every character equally likely. */
function randomPassword(length: number, symbols: boolean): string {
  const alphabet = LETTERS + DIGITS + (symbols ? SYMBOLS : "");
  const limit = 256 - (256 % alphabet.length);
  let password = "";
  while (password.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && password.length < length) {
        password += alphabet[byte % alphabet.length];
      }
    }
  }
  return password;
}

export function PasswordGenerator({ onGenerate }: { onGenerate: (password: string) => void }) {
  const [length, setLength] = useState(20);
  const [symbols, setSymbols] = useState(true);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-mute">
      <button type="button" onClick={() => onGenerate(randomPassword(length, symbols))} className="btn btn-glass btn-sm">
        <Icon name="dice" className="h-4 w-4" />
        Generate
      </button>
      <label className="flex min-w-40 flex-1 items-center gap-3">
        <span className="shrink-0 tabular-nums">{length} characters</span>
        <input type="range" min={12} max={48} value={length} onChange={(event) => setLength(Number(event.target.value))} className="min-w-0 flex-1 accent-accent-400" />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={symbols} onChange={(event) => setSymbols(event.target.checked)} className="h-4 w-4 accent-accent-400" />
        Symbols
      </label>
    </div>
  );
}
