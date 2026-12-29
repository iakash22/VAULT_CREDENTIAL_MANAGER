import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { Spinner } from "./ui/ActionButton";
import { Icon } from "./ui/Icon";
import {
  classifySshKey,
  normalizeKeyText,
  readKeyFile,
  repeatsKeyKind,
  SSH_KEY_FILE_ACCEPT,
  SSH_KEY_FILE_LABELS,
  type SshKeyKind,
} from "../lib/sshKeyMaterial";

interface KeyMaterialFieldProps {
  id: string;
  label: string;
  value: string;
  expected: "private" | "public";
  onChange: (value: string) => void;
  onMaterials: (materials: Array<{ kind: SshKeyKind; text: string }>) => void;
}

const READ_VISIBLE_MS = 520;
const ONE_OF_EACH = "Drop one private key and one public key.";

export function KeyMaterialField({ id, label, value, expected, onChange, onMaterials }: KeyMaterialFieldProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const readGeneration = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);
  const [readingName, setReadingName] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hintId = `${id}-hint`;
  const reading = readingName !== null;
  const showIdleHint = !value && !reading && !dragging && !focused;

  async function ingestFiles(files: File[]) {
    setError(null);
    if (files.length === 0) {
      return;
    }
    if (files.length > 2) {
      setError(ONE_OF_EACH);
      return;
    }
    const generation = readGeneration.current + 1;
    readGeneration.current = generation;
    const started = performance.now();
    setReadingName(files.length === 1 ? files[0]?.name ?? "key file" : `${files.length} key files`);
    try {
      const materials: Array<{ kind: SshKeyKind; text: string }> = [];
      for (const file of files) {
        const text = await readKeyFile(file);
        materials.push({ kind: classifySshKey(text), text });
      }
      if (repeatsKeyKind(materials.map(({ kind }) => kind), expected)) {
        throw new Error(ONE_OF_EACH);
      }
      const kept = files.filter((file, index) => {
        const kind = materials[index]?.kind;
        return kind === "unknown" || kind === expected;
      });
      setSourceName(kept.length > 0 ? kept.map((file) => file.name).join(", ") : null);
      onMaterials(materials);
    } catch (cause) {
      setSourceName(null);
      setError(cause instanceof Error ? cause.message : "Could not read that key file.");
    } finally {
      const remaining = READ_VISIBLE_MS - (performance.now() - started);
      if (remaining > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remaining));
      }
      if (readGeneration.current === generation) {
        setReadingName(null);
      }
    }
  }

  function ingestText(text: string) {
    const kind = classifySshKey(text);
    if (kind === "unknown") {
      return false;
    }
    setError(null);
    setSourceName(null);
    onMaterials([{ kind, text: normalizeKeyText(text) }]);
    return true;
  }

  function onDragEnter(event: DragEvent<HTMLDivElement>) {
    if (reading) {
      return;
    }
    event.preventDefault();
    dragDepth.current += 1;
    setDragging(true);
  }

  function onDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) {
      setDragging(false);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current = 0;
    setDragging(false);
    if (reading) {
      return;
    }
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) {
      void ingestFiles(files);
      return;
    }
    const text = event.dataTransfer.getData("text/plain");
    if (text && !ingestText(text)) {
      onChange(text.replace(/\r\n/g, "\n"));
    }
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (reading) {
      event.preventDefault();
      return;
    }
    const files = Array.from(event.clipboardData.files);
    if (files.length > 0) {
      event.preventDefault();
      void ingestFiles(files);
      return;
    }
    const text = event.clipboardData.getData("text/plain");
    if (text && ingestText(text)) {
      event.preventDefault();
    }
  }

  return (
    <div onDragEnter={onDragEnter} onDragOver={(event) => event.preventDefault()} onDragLeave={onDragLeave} onDrop={onDrop}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-mute">{label}</label>
        <button type="button" aria-label={`Choose ${label.toLowerCase()} file`} disabled={reading} onClick={() => fileRef.current?.click()} className="btn btn-glass btn-sm">
          <Icon name="upload" className="h-4 w-4" />
          Choose a file
        </button>
      </div>
      <div className="relative">
        <textarea
          id={id}
          value={value}
          rows={4}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          disabled={reading}
          aria-describedby={hintId}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => {
            setError(null);
            setSourceName(null);
            onChange(event.target.value);
          }}
          onPaste={onPaste}
          className="field block min-h-28 resize-y font-mono !text-xs leading-5"
        />
        {showIdleHint || dragging || reading ? (
          <div
            role={reading ? "status" : undefined}
            className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-2xl px-6 text-center text-sm text-mute ${
              dragging ? "bg-pane text-accent-200 ring-2 ring-inset ring-accent-400" : reading ? "bg-pane" : ""
            }`}
          >
            {reading ? <Spinner className="mb-1 h-5 w-5 text-accent-300" /> : <Icon name={dragging ? "upload" : "key"} className="mb-1 h-5 w-5 text-accent-300" />}
            <p className="max-w-full truncate">{reading ? `Reading ${readingName}` : dragging ? "Release to read the key" : `Drop or paste the ${expected} key`}</p>
            {!reading && !dragging ? <p className="text-xs text-faint">{SSH_KEY_FILE_LABELS[expected]}</p> : null}
          </div>
        ) : null}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={SSH_KEY_FILE_ACCEPT[expected]}
        multiple
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void ingestFiles(files);
        }}
      />
      <p id={hintId} className="sr-only">The key is read in this browser and encrypted before it is saved.</p>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-coral-300">{error}</p>
      ) : sourceName ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-mute">
          <Icon name="check" className="h-4 w-4 text-accent-300" />
          <span className="truncate">Read {sourceName} on this device</span>
        </p>
      ) : null}
    </div>
  );
}
