import { formatIst } from "@/lib/approvals/service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveStandingApproval } from "../standing-approval-actions";
import { StandingApprovalForm } from "./standing-approval-form";

/** Team view of standing approval; only an admin can change it. Caller checked access. */
export async function StandingApprovalSection({
  clientId,
  isAdmin,
}: {
  clientId: string;
  isAdmin: boolean;
}) {
  const supabase = await createSupabaseServerClient();
  const { data: client } = await supabase
    .from("clients")
    .select("owner_name, posts_preapproved_at")
    .eq("id", clientId)
    .single();
  const since = client?.posts_preapproved_at ?? null;
  const owner = client?.owner_name || "the owner";

  return (
    <section
      aria-labelledby="standing-approval-h"
      className="border-line bg-surface flex flex-col gap-3 rounded-2xl border p-5"
    >
      <div>
        <h2 id="standing-approval-h" className="text-lg font-bold">
          Post approval
        </h2>
        <p className="text-ink-muted text-sm">
          {since
            ? `${owner} has given standing permission (recorded ${formatIst(new Date(since))}). The team approves and schedules posts itself; each one is logged with who approved it.`
            : `Every post goes to ${owner} for approval before it is published.`}
        </p>
      </div>
      {isAdmin ? (
        <StandingApprovalForm
          action={saveStandingApproval.bind(null, clientId)}
          enabled={Boolean(since)}
        />
      ) : (
        <p className="text-ink-muted text-xs">Only an admin can change this.</p>
      )}
    </section>
  );
}
