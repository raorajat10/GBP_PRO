"use server";

import { refresh } from "next/cache";
import { isTaskKey } from "@/lib/owner/dashboard";
import { requireOwnerBusiness } from "@/lib/owner/context";
import type { OwnerFormState } from "@/lib/owner/forms";
import { markTaskDone } from "@/lib/owner/tasks";

/** Owner ticks off a dashboard task we can't see being done (e.g. asking for a review). */
export async function markTaskDoneAction(
  key: string,
  _prev: OwnerFormState,
  _fd: FormData,
): Promise<OwnerFormState> {
  // Photos count themselves as they are added; approvals clear when the posts are approved.
  if (!isTaskKey(key) || key === "photos" || key === "approvals") {
    return { message: "This task can't be ticked off by hand." };
  }
  const { user, business } = await requireOwnerBusiness();
  await markTaskDone({ clientId: business.id, key, userId: user.id, how: "manual" });
  refresh();
  return { ok: true, message: "Marked as done." };
}
