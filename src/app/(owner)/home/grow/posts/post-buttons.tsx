"use client";

import { useActionState } from "react";
import type { OwnerFormState } from "@/lib/owner/forms";

/** One-button form for a post (approve a team post, or try a failed one again). */
export function PostButton({
  action,
  label,
  pendingLabel,
}: {
  action: (prev: OwnerFormState, fd: FormData) => Promise<OwnerFormState>;
  label: string;
  pendingLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="mt-auto flex flex-col gap-1">
      <button
        type="submit"
        disabled={pending}
        className="bg-primary text-primary-ink w-fit rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-60"
      >
        {pending ? pendingLabel : label}
      </button>
      {state.message && (
        <p role="status" className={state.ok ? "text-success text-xs" : "text-danger text-xs"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
