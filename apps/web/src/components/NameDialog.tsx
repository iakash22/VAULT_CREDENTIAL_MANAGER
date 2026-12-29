import { useState, type FormEvent } from "react";
import { ActionButton } from "./ui/ActionButton";
import { Dialog } from "./ui/Dialog";
import { Select, type SelectOption } from "./ui/Select";
import { TextField } from "./ui/TextField";

interface NameDialogProps {
  title: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  /** Adds an "Inside" picker, for folders. */
  parents?: { options: SelectOption[]; initial: string };
  onSubmit: (name: string, parentId: string) => Promise<unknown>;
  onClose: () => void;
}

export function NameDialog({ title, label, placeholder, submitLabel, parents, onSubmit, onClose }: NameDialogProps) {
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState(parents?.initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter a name.");
      return;
    }
    setBusy(true);
    try {
      await onSubmit(name.trim(), parentId);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save. Try again.");
      setBusy(false);
    }
  }

  return (
    <Dialog labelledBy="name-dialog-title" onClose={onClose} className="sm:max-w-md">
      <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-5 p-6">
        <h2 id="name-dialog-title" className="text-xl font-semibold tracking-tight">{title}</h2>
        <TextField id="name-dialog-input" label={label} value={name} placeholder={placeholder} maxLength={120} autoComplete="off" error={error} onChange={(value) => { setName(value); setError(null); }} />
        {parents ? <Select label="Inside" value={parentId} onChange={setParentId} options={parents.options} /> : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-glass">Cancel</button>
          <ActionButton type="submit" pending={busy} pendingLabel="Creating…" className="btn btn-primary">{submitLabel}</ActionButton>
        </div>
      </form>
    </Dialog>
  );
}
