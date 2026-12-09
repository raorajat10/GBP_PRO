"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireOwnerBusiness } from "@/lib/owner/context";
import { noteReviewReplied } from "@/lib/owner/tasks";
import { postReviewReply, replyProblem } from "@/lib/reviews/reply";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ReplyState {
  ok?: boolean;
  message?: string;
}

/** The business's own login replies to a review (or replaces its reply) on Google. */
export async function ownerReplyAction(
  reviewId: string,
  _prev: ReplyState,
  fd: FormData,
): Promise<ReplyState> {
  const { user, business } = await requireOwnerBusiness();
  if (!z.uuid().safeParse(reviewId).success) return { message: "Review not found." };
  // Read as the owner: row-level security already limits it to their businesses.
  const { data: review } = await (
    await createSupabaseServerClient()
  )
    .from("reviews")
    .select("id, client_id, location_id, gbp_review_name")
    .eq("id", reviewId)
    .eq("client_id", business.id)
    .maybeSingle();
  if (!review) return { message: "Review not found." };

  const text = String(fd.get("reply") ?? "").trim();
  const problem = replyProblem(text);
  if (problem) return { message: problem };
  const error = await postReviewReply(review, text, "owner");
  if (error) return { message: error };
  await noteReviewReplied(business.id, user.id);
  refresh();
  return { ok: true, message: "Reply posted on Google." };
}
