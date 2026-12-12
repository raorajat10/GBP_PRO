"use client";

import { useActionState, useState } from "react";
import { parseServiceLines, SERVICE_MAX_LENGTH } from "@/lib/gbp/services-edit";
import type { ListingEditState } from "./listing-edit-form";

/** Edit the services on the Google profile, one per line; saved straight to Google. */
export function ServicesEditForm({
  action,
  services,
}: {
  action: (prev: ListingEditState, fd: FormData) => Promise<ListingEditState>;
  services: string[];
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [text, setText] = useState(services.join("\n"));
  const count = parseServiceLines(text).length;

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label htmlFor="services" className="text-sm font-medium">
        Your services, one per line
      </label>
      <textarea
        id="services"
        name="services"
        rows={Math.min(16, Math.max(6, services.length + 2))}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-describedby="services-help"
        className="border-line bg-surface rounded-lg border px-3 py-2"
        placeholder={"Car battery replacement\nInverter installation\nBattery health check"}
      />
      <p id="services-help" className="text-ink-muted text-xs">
        {count === 1 ? "1 service" : `${count} services`}. Add a line to add a service, delete a
        line to remove it. Up to {SERVICE_MAX_LENGTH} characters each. Google may take a few minutes
        to show changes.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-primary-ink rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {pending ? "Saving to Google…" : "Save services to Google"}
        </button>
        {state.message && (
          <p role="status" className={`text-sm ${state.ok ? "text-success" : "text-danger"}`}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
