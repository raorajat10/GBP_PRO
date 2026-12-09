import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  PHOTOS_PER_MONTH,
  periodStart,
  taskPeriod,
  type DoneTask,
  type ManagedBy,
  type TaskKey,
} from "./dashboard";

/**
 * Record that the owner finished a dashboard task this month. Server code only, after it
 * has checked the login belongs to this business. Never throws: a missed tick must not
 * break the action the owner just took.
 */
export async function markTaskDone(input: {
  clientId: string;
  key: TaskKey;
  userId: string;
  how: "auto" | "manual";
}): Promise<void> {
  const { error } = await createSupabaseAdminClient().from("owner_task_done").upsert(
    {
      client_id: input.clientId,
      task_key: input.key,
      period: taskPeriod(),
      how: input.how,
      done_by: input.userId,
    },
    { onConflict: "client_id,task_key,period", ignoreDuplicates: true },
  );
  if (error) console.error("Recording a finished task failed", error);
}

export async function markTasksDone(
  clientId: string,
  keys: TaskKey[],
  userId: string,
): Promise<void> {
  await Promise.all(keys.map((key) => markTaskDone({ clientId, key, userId, how: "auto" })));
}

/** Photos the owner sent to our team or added to Google this month. */
export async function photosThisMonth(clientId: string): Promise<number> {
  const { count } = await createSupabaseAdminClient()
    .from("post_bank_items")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .gte("created_at", periodStart(taskPeriod()));
  return count ?? 0;
}

/** After the owner adds a photo: tick the photos task once the month's target is reached. */
export async function notePhotoAdded(clientId: string, userId: string): Promise<void> {
  if ((await photosThisMonth(clientId)) >= PHOTOS_PER_MONTH) {
    await markTaskDone({ clientId, key: "photos", userId, how: "auto" });
  }
}

/** After the owner replies: tick the replies task once nothing is left unanswered. */
export async function noteReviewReplied(clientId: string, userId: string): Promise<void> {
  const { count } = await createSupabaseAdminClient()
    .from("reviews")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .is("reply_comment", null);
  if ((count ?? 0) === 0) await markTaskDone({ clientId, key: "replies", userId, how: "auto" });
}

/** This month's finished tasks, read as the signed-in user (row-level security applies). */
export async function doneThisMonth(clientId: string): Promise<DoneTask[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("owner_task_done")
    .select("task_key, done_at")
    .eq("client_id", clientId)
    .eq("period", taskPeriod());
  return (data ?? []).map((d) => ({ key: d.task_key, doneAt: d.done_at }));
}

/** Who runs this client's Google profile. */
export async function managedBy(clientId: string): Promise<ManagedBy> {
  const { data } = await createSupabaseAdminClient()
    .from("clients")
    .select("managed_by")
    .eq("id", clientId)
    .maybeSingle();
  return data?.managed_by === "owner" ? "owner" : "team";
}
