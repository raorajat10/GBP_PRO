"use client";

import { useActionState } from "react";
import type { OwnerFormState } from "@/lib/owner/forms";

/** "Done" button for a dashboard task the owner finished outside the app. */
export function TaskDoneButton({
  action,
}: {
  action: (prev: OwnerFormState, fd: FormData) => Promise<OwnerFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex items-center gap-2">
      <button
        type="submit"
        disabled={pending}
        className="border-line bg-surface hover:border-primary rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-60"
      >
        {pending ? "Saving…" : "Mark as done"}
      </button>
      {state.message && !state.ok && (
        <p role="status" className="text-danger text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}
