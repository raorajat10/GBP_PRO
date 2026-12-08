"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import {
  ApprovalError,
  approveUnderStandingPermission,
  setStandingApproval,
} from "@/lib/approvals/service";
import { requireUser } from "@/lib/auth/dal";
import { canManageClient } from "@/lib/gbp/service";
import { publishDuePosts } from "@/lib/posts/publish";
import { postClientId } from "@/lib/posts/service";

interface State {
  ok?: boolean;
  message?: string;
}

/** Admin: switch standing approval (no owner OK needed per post) on or off for a client. */
export async function saveStandingApproval(
  clientId: string,
  _prev: State,
  fd: FormData,
): Promise<State> {
  const user = await requireUser(["admin"]);
  if (!z.uuid().safeParse(clientId).success) return { message: "You can't change this client." };
  const on = fd.get("enabled") === "on";
  try {
    await setStandingApproval(clientId, on, user.id);
  } catch (e) {
    return { message: e instanceof ApprovalError ? e.message : "Couldn't save. Try again." };
  }
  refresh();
  return {
    ok: true,
    message: on
      ? "Saved. The team can now schedule this client's posts without asking the owner."
      : "Saved. Every post needs the owner's approval again.",
  };
}

/** Team: approve and schedule a post under the client's standing approval. */
export async function approveAndScheduleAction(
  clientId: string,
  postId: string,
  _prev: State,
  _fd: FormData,
): Promise<State> {
  const user = await requireUser(["admin", "manager"]);
  if (
    !z.uuid().safeParse(clientId).success ||
    !z.uuid().safeParse(postId).success ||
    !(await canManageClient(clientId, user.role)) ||
    (await postClientId(postId)) !== clientId
  ) {
    return { message: "You don't have access to this post." };
  }
  let dueNow: boolean;
  try {
    ({ dueNow } = await approveUnderStandingPermission({ postId, userId: user.id }));
  } catch (e) {
    if (e instanceof ApprovalError) return { message: e.message };
    console.error(e);
    return { message: "Something went wrong. Please try again." };
  }
  // A post with no future time goes to Google right away, after the response is sent.
  if (dueNow) {
    after(async () => {
      try {
        await publishDuePosts();
      } catch (e) {
        console.error("Publishing after standing approval failed", e);
      }
    });
  }
  refresh();
  return {
    ok: true,
    message: dueNow ? "Approved. Sending it to Google now." : "Approved and scheduled.",
  };
}
