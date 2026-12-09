import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveManagedBy } from "../managed-by-actions";
import { ManagedByForm } from "./managed-by-form";

/** Team view of who runs the client's profile; only an admin can change it. Caller checked access. */
export async function ManagedBySection({
  clientId,
  isAdmin,
}: {
  clientId: string;
  isAdmin: boolean;
}) {
  const supabase = await createSupabaseServerClient();
  const { data: client } = await supabase
    .from("clients")
    .select("owner_name, managed_by")
    .eq("id", clientId)
    .single();
  const current = client?.managed_by === "owner" ? "owner" : "team";
  const owner = client?.owner_name || "The owner";

  return (
    <section
      aria-labelledby="managed-by-h"
      className="border-line bg-surface flex flex-col gap-3 rounded-2xl border p-5"
    >
      <div>
        <h2 id="managed-by-h" className="text-lg font-bold">
          Who manages the Google profile
        </h2>
        <p className="text-ink-muted text-sm">
          {current === "owner"
            ? `${owner} runs the profile. Their dashboard tasks come from everything the audit says needs work.`
            : `Our team runs the profile. ${owner}'s dashboard asks only for photos, reviews and approvals.`}
        </p>
      </div>
      {isAdmin ? (
        <ManagedByForm action={saveManagedBy.bind(null, clientId)} current={current} />
      ) : (
        <p className="text-ink-muted text-xs">Only an admin can change this.</p>
      )}
    </section>
  );
}
