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
import { addDays, istDate, weekOf, type DailyKey } from "./daily";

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

/**
 * Record today's daily tasks (India date) as done. Server code only, after it has checked
 * the login belongs to this business. Never throws.
 */
export async function markDailyDone(
  clientId: string,
  keys: DailyKey[],
  userId: string,
  how: "auto" | "manual" = "auto",
): Promise<void> {
  if (!keys.length) return;
  const period = istDate();
  const { error } = await createSupabaseAdminClient()
    .from("owner_task_done")
    .upsert(
      keys.map((key) => ({ client_id: clientId, task_key: key, period, how, done_by: userId })),
      { onConflict: "client_id,task_key,period", ignoreDuplicates: true },
    );
  if (error) console.error("Recording a finished daily task failed", error);
}

/** Daily tasks ticked today: key → when. Read as the signed-in user. */
export async function doneToday(clientId: string): Promise<Map<string, string>> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("owner_task_done")
    .select("task_key, done_at")
    .eq("client_id", clientId)
    .eq("period", istDate());
  return new Map((data ?? []).map((d) => [d.task_key, d.done_at]));
}

/** Daily rows from `from` to `to` (India dates, inclusive). Read as the signed-in user. */
export async function dailyRows(
  clientId: string,
  from: string,
  to: string,
): Promise<{ period: string; key: string }[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("owner_task_done")
    .select("task_key, period")
    .eq("client_id", clientId)
    .like("task_key", "day:%")
    .gte("period", from)
    .lte("period", to);
  return (data ?? []).map((d) => ({ period: d.period, key: d.task_key }));
}

/** This week's daily rows (Monday to Sunday, India time). */
export async function dailyRowsThisWeek(clientId: string) {
  const week = weekOf(istDate());
  return dailyRows(clientId, week[0]!, week[6]!);
}

/** The last `days` India dates, oldest first, ending today. */
export function lastDays(days: number): string[] {
  const today = istDate();
  return Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
}

/** Reviews on the profile still without a reply. Read as the signed-in user. */
export async function unansweredReviews(clientId: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("reviews")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .is("reply_comment", null);
  return count ?? 0;
}

/** After the owner adds a photo: tick today's photo, and the month's once its target is reached. */
export async function notePhotoAdded(clientId: string, userId: string): Promise<void> {
  await markDailyDone(clientId, ["day:photo"], userId);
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
  if ((count ?? 0) === 0) {
    await markTaskDone({ clientId, key: "replies", userId, how: "auto" });
    await markDailyDone(clientId, ["day:replies"], userId);
  }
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
