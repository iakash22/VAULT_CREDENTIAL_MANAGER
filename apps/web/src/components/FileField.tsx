import { useRef, useState, type DragEvent } from "react";
import { Icon } from "./ui/Icon";

/** Base64 and encryption grow a file by about 80%, and the server accepts 64 KB. */
const MAX_FILE_KB = 32;

interface FileFieldProps {
  id: string;
  label: string;
  value: string;
  filename: string;
  onChange: (body: string, filename: string) => void;
}

/** Paste text, or pick a small file that is read in the browser and stored as base64. */
export function FileField({ id, label, value, filename, onChange }: FileFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function read(file: File | undefined) {
    if (!file) {
      return;
    }
    if (file.size > MAX_FILE_KB * 1024) {
      setError(`Files can be up to ${MAX_FILE_KB} KB.`);
      return;
    }
    setError(null);
    const bytes = new Uint8Array(await file.arrayBuffer());
    onChange(btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")), file.name);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    void read(event.dataTransfer.files[0]);
  }

  return (
    <div onDragOver={() => setDragging(true)} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-mute">{label}</label>
        <button type="button" onClick={() => inputRef.current?.click()} className="btn btn-glass btn-sm">
          <Icon name="upload" className="h-4 w-4" />
          Choose a file
        </button>
      </div>
      {filename ? (
        <div className="field flex items-center gap-3 !py-2 !pr-2">
          <Icon name="document" className="text-accent-300" />
          <span className="min-w-0 flex-1 truncate text-sm">{filename}</span>
          <button type="button" aria-label="Remove file" onClick={() => onChange("", "")} className="icon-btn !h-8 !w-8">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <textarea id={id} value={value} rows={5} spellCheck={false} placeholder={`Paste text here, or drop a file up to ${MAX_FILE_KB} KB`} onChange={(event) => onChange(event.target.value, "")} className={`field resize-y font-mono !text-[13px] leading-6 ${dragging ? "!bg-accent-400/10" : ""}`} />
      )}
      {error ? <p role="alert" className="mt-2 text-sm text-coral-300">{error}</p> : null}
      <input ref={inputRef} type="file" tabIndex={-1} aria-hidden="true" className="hidden" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }} />
    </div>
  );
}
