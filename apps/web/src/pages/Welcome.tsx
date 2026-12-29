import { useState, type FormEvent } from "react";
import { ActionButton } from "../components/ui/ActionButton";
import { Surface } from "../components/ui/Surface";
import { TextField } from "../components/ui/TextField";
import { useLibrary } from "../lib/libraryContext";

const IDEAS = ["Personal", "Work", "Client projects"];

/** First run: a vault needs one workspace before it can hold anything. */
export function Welcome({ username }: { username: string }) {
  const { addWorkspace } = useLibrary();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter a name, or pick one above.");
      return;
    }
    setBusy(true);
    try {
      await addWorkspace(name.trim());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the workspace. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="grid flex-1 place-items-center">
      <Surface label="Set up your vault" className="w-full max-w-lg p-7 md:p-9">
        <h1 className="text-3xl font-semibold tracking-[-0.03em]">Your vault is ready, {username}</h1>
        <p className="mt-3 leading-7 text-mute">Name your first workspace. It keeps one part of your life separate from another, and you can add more later.</p>
        <form onSubmit={(event) => void submit(event)} noValidate className="mt-6 grid gap-5">
          <div className="flex flex-wrap gap-2">
            {IDEAS.map((idea) => (
              <button key={idea} type="button" aria-pressed={name === idea} onClick={() => { setName(idea); setError(null); }} className="chip">{idea}</button>
            ))}
          </div>
          <TextField id="workspace-name" label="Workspace name" value={name} maxLength={120} autoComplete="off" error={error} onChange={(value) => { setName(value); setError(null); }} />
          <ActionButton type="submit" pending={busy} pendingLabel="Creating…" className="btn btn-primary">Create workspace</ActionButton>
        </form>
      </Surface>
    </div>
  );
}
