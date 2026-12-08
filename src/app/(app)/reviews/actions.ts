"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { canManageClient } from "@/lib/gbp/service";
import { postReviewReply, replyProblem } from "@/lib/reviews/reply";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** A review this team member may act on, read through row-level security. */
async function reviewFor(reviewId: unknown) {
  const user = await requireUser(["admin", "manager"]);
  const id = z.uuid().safeParse(reviewId);
  if (!id.success) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("reviews")
    .select("id, client_id, location_id, gbp_review_name")
    .eq("id", id.data)
    .maybeSingle();
  if (!data || !(await canManageClient(data.client_id, user.role))) return null;
  return data;
}

export interface PostState {
  ok?: boolean;
  message?: string;
}

/** Post the team's final reply to Google (replaces any earlier reply). */
export async function postReplyAction(
  reviewId: string,
  _prev: PostState,
  fd: FormData,
): Promise<PostState> {
  const review = await reviewFor(reviewId);
  if (!review) return { message: "Review not found." };
  const text = String(fd.get("reply") ?? "").trim();
  const problem = replyProblem(text);
  if (problem) return { message: problem };
  const error = await postReviewReply(review, text, "team");
  if (error) return { message: error };
  refresh();
  return { ok: true, message: "Reply posted on Google." };
}
