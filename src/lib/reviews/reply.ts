import "server-only";
import { locationTarget } from "@/lib/gbp/service";
import { GbpError } from "@/lib/gbp/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { MAX_REPLY_LENGTH } from "./language";

/** Why a reply can't be posted as written, or null when it's fine. */
export function replyProblem(text: string): string | null {
  if (text.length < 2) return "Write a reply first.";
  if (text.length > MAX_REPLY_LENGTH) {
    return `Keep the reply under ${MAX_REPLY_LENGTH.toLocaleString("en-IN")} characters.`;
  }
  return null;
}

/**
 * Post (or replace) a reply on Google and store it. Caller has checked the user may act on
 * this review. Returns an error message for the user, or null on success.
 */
export async function postReviewReply(
  review: { id: string; location_id: string; gbp_review_name: string },
  text: string,
  by: "team" | "owner",
): Promise<string | null> {
  try {
    const target = await locationTarget(review.location_id);
    let saved;
    try {
      saved = await target.provider.replyToReview(target.creds, review.gbp_review_name, text);
    } catch (e) {
      await target.onAuthError(e);
      throw e;
    }
    await createSupabaseAdminClient()
      .from("reviews")
      .update({ reply_comment: saved.comment, replied_at: saved.updateTime, replied_by: by })
      .eq("id", review.id);
    return null;
  } catch (e) {
    if (e instanceof GbpError) return e.message;
    console.error("Posting reply failed", e);
    return "Couldn't reach Google. Try again.";
  }
}
