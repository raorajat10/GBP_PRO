"use client";

import { useActionState, useState } from "react";

interface State {
  ok?: boolean;
  message?: string;
}

const CHOICES = [
  {
    value: "team",
    label: "Our team",
    hint: "The owner only sends photos, approves posts and asks for reviews.",
  },
  {
    value: "owner",
    label: "The business itself",
    hint: "The owner's dashboard lists every improvement the profile needs, and they add photos to Google themselves.",
  },
] as const;

/** Admin choice: who runs this client's Google profile. */
export function ManagedByForm({
  action,
  current,
}: {
  action: (prev: State, fd: FormData) => Promise<State>;
  current: "team" | "owner";
}) {
  const [choice, setChoice] = useState(current);
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Who manages the Google profile</legend>
        {CHOICES.map((c) => (
          <label
            key={c.value}
            className="border-line has-checked:border-primary flex cursor-pointer gap-3 rounded-xl border p-3"
          >
            <input
              type="radio"
              name="managedBy"
              value={c.value}
              checked={choice === c.value}
              onChange={() => setChoice(c.value)}
              className="mt-1"
            />
            <span>
              <span className="block font-semibold">{c.label}</span>
              <span className="text-ink-muted block text-sm">{c.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending || choice === current}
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
