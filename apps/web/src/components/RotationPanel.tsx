import type { SecretPayload } from "@vault/types";
import { useState } from "react";
import { useLibrary } from "../lib/libraryContext";
import { fieldsFor } from "../lib/secretFields";
import type { OpenedSecret } from "../lib/useOpenSecret";
import { useSecretCopy } from "../lib/useSecretCopy";
import { cancelRotationConfirm } from "../navigation/sensitiveActions";
import { FieldRow } from "./FieldRow";
import { mergePending } from "./rotation";
import { ActionButton } from "./ui/ActionButton";
import { useConfirm } from "./ui/ConfirmDialog";
import { useToast } from "./ui/Toast";

/** The last two steps of a rotation: change it at the service, then finish or cancel. */
export function RotationPanel({ opened: { detail, payload }, pending }: { opened: OpenedSecret; pending: SecretPayload }) {
  const { finishRotation, cancelRotation } = useLibrary();
  const { copyValue } = useSecretCopy();
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<"finish" | "cancel" | null>(null);

  async function run(step: "finish" | "cancel") {
    if (step === "cancel" && !(await confirm(cancelRotationConfirm))) {
      return;
    }
    setBusy(step);
    try {
      await (step === "finish" ? finishRotation(detail, mergePending(payload, pending)) : cancelRotation(detail));
      pushToast(step === "finish" ? `${detail.title} now uses the new value. The old one is in History.` : "Rotation cancelled. The current value stays.", "success");
    } catch (cause) {
      setBusy(null);
      pushToast(cause instanceof Error ? cause.message : "That didn't work. Try again.");
    }
  }

  return (
    <section aria-label="Rotation in progress" className="mt-6 rounded-3xl bg-amber-300/10 p-4">
      <h3 className="font-semibold">Rotation in progress</h3>
      <p className="mt-1 text-sm leading-6 text-mute">Change it at the service using the new value below. The current value is still further down if you need it to sign in. When the new one works, finish.</p>
      <dl className="mt-3 grid grid-cols-1 gap-2">
        {fieldsFor(pending).map((field) => {
          const label = `New ${field.label.charAt(0).toLowerCase()}${field.label.slice(1)}`;
          return <FieldRow key={label} field={{ ...field, label }} onCopy={() => void copyValue(label, field.value)} />;
        })}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <ActionButton pending={busy === "finish"} pendingLabel="Finishing…" disabled={busy !== null} onClick={() => void run("finish")} className="btn btn-primary btn-sm">Finish rotation</ActionButton>
        <ActionButton pending={busy === "cancel"} pendingLabel="Cancelling…" disabled={busy !== null} onClick={() => void run("cancel")} className="btn btn-glass btn-sm">Cancel rotation</ActionButton>
      </div>
    </section>
  );
}
