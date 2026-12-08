"use client";

import { useActionState, useState } from "react";

interface State {
  ok?: boolean;
  message?: string;
}

/** Admin switch: the owner lets the team post without approving each post. */
export function StandingApprovalForm({
  action,
  enabled,
}: {
  action: (prev: State, fd: FormData) => Promise<State>;
  enabled: boolean;
}) {
  const [on, setOn] = useState(enabled);
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (
          on &&
          !enabled &&
          !window.confirm(
            "Only switch this on if the owner has agreed that the team may post without asking each time. Continue?",
          )
        ) {
          e.preventDefault();
        }
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="enabled" value={on ? "on" : "off"} />
      <div className="flex items-center justify-between gap-4">
        <p className="font-semibold">Posts don&apos;t need the owner&apos;s approval</p>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Posts don't need the owner's approval"
          onClick={() => setOn((v) => !v)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-primary" : "bg-line"}`}
        >
          <span
            className={`bg-surface absolute top-0.5 size-6 rounded-full shadow transition-transform ${on ? "translate-x-5.5" : "translate-x-0.5"}`}
          />
        </button>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending || on === enabled}
          className="bg-primary text-primary-ink w-fit rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save"}
        </button>
        {state.message && (
          <p role="status" className={state.ok ? "text-success text-sm" : "text-danger text-sm"}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
