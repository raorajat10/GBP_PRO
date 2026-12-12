"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { LANGUAGES } from "@/lib/clients/schema";
import { requireOwnerBusiness } from "@/lib/owner/context";
import { markDailyDone, markTaskDone } from "@/lib/owner/tasks";
import type { OwnerFormState } from "@/lib/owner/forms";
import { PhotoError, PHOTO_RULES } from "@/lib/posts/photo";
import { publishDuePosts, publishNow } from "@/lib/posts/publish";
import {
  ISSUE_TEXT,
  parseIstLocal,
  postIssues,
  SCHEDULE_MAX_DAYS,
  SCHEDULE_MIN_MINUTES,
} from "@/lib/posts/rules";
import { createOwnerPost, ownerApprovePending, PostError, postClientId } from "@/lib/posts/service";
import {
  fillTemplate,
  findTemplate,
  TEMPLATE_FIELD_MAX,
  templatesFor,
  type TemplateField,
} from "@/lib/posts/templates";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const language = z.enum(LANGUAGES.map((l) => l.value) as ["en", "hi", "hinglish"]);

/** Publish whatever is due, after the response has been sent. */
function publishSoon() {
  after(async () => {
    try {
      await publishDuePosts();
    } catch (e) {
      console.error("Publishing an owner's post failed", e);
    }
  });
}

/** When to publish: null = now. Owners schedule their own posts, so no approval margin. */
function parseWhen(raw: FormDataEntryValue | null): { when: Date | null } | { error: string } {
  const v = String(raw ?? "").trim();
  if (!v) return { when: null };
  const when = parseIstLocal(v);
  if (!when) return { error: "Pick a valid date and time." };
  const diff = when.getTime() - Date.now();
  if (diff < SCHEDULE_MIN_MINUTES * 60_000) {
    return {
      error: `Pick a time at least ${SCHEDULE_MIN_MINUTES} minutes from now, or choose "Publish now".`,
    };
  }
  if (diff > SCHEDULE_MAX_DAYS * 86_400_000) {
    return { error: `Pick a time within the next ${SCHEDULE_MAX_DAYS} days.` };
  }
  return { when };
}

/**
 * The business's own login writes a post (from a template or in their own words) and
 * publishes it now or at a chosen time. No approval step: they are the business.
 */
export async function createOwnPostAction(
  _prev: OwnerFormState,
  fd: FormData,
): Promise<OwnerFormState> {
  const { user, business } = await requireOwnerBusiness();
  const { data: client } = await createSupabaseAdminClient()
    .from("clients")
    .select("industry")
    .eq("id", business.id)
    .single();

  const lang = language.safeParse(fd.get("language"));
  if (!lang.success) return { message: "Choose a language." };

  let body: string;
  let template: { key: string; title: string } | null = null;
  let topicType: "STANDARD" | "OFFER" | "EVENT" = "STANDARD";
  const errors: Record<string, string[]> = {};

  if (fd.get("mode") === "template") {
    const t = findTemplate(String(fd.get("templateKey") ?? ""));
    if (!t || !templatesFor(client?.industry ?? null).includes(t)) {
      return { message: "Choose a template." };
    }
    const values: Partial<Record<TemplateField, string>> = {};
    for (const f of t.fields) {
      const v = String(fd.get(`field_${f}`) ?? "").trim();
      if (!v) errors[`field_${f}`] = ["Fill this in."];
      else if (v.length > TEMPLATE_FIELD_MAX) errors[`field_${f}`] = ["Keep it shorter."];
      else values[f] = v;
    }
    body = fillTemplate(t, lang.data, values).body;
    template = { key: t.key, title: t.title };
    topicType = t.topicType;
  } else {
    body = String(fd.get("body") ?? "").trim();
  }
  const issues = postIssues(body);
  if (issues.length && !Object.keys(errors).length) {
    errors[template ? "templateKey" : "body"] = issues.map((i) => ISSUE_TEXT[i]);
  }

  const when = parseWhen(fd.get("scheduledFor"));
  if ("error" in when) errors.scheduledFor = [when.error];
  if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors };

  const file = fd.get("photo");
  let photo: Buffer | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > PHOTO_RULES.maxUploadBytes) {
      return { errors: { photo: ["That photo is too large. Use one under 4 MB."] } };
    }
    photo = Buffer.from(await file.arrayBuffer());
  }

  try {
    const { dueNow } = await createOwnerPost({
      clientId: business.id,
      userId: user.id,
      photo,
      language: lang.data,
      topicType,
      body,
      template,
      scheduledFor: "when" in when ? when.when : null,
    });
    if (dueNow) publishSoon();
    await markTaskDone({ clientId: business.id, key: "posts", userId: user.id, how: "auto" });
    await markDailyDone(business.id, ["day:post"], user.id);
  } catch (e) {
    if (e instanceof PhotoError) return { errors: { photo: [e.message] } };
    if (e instanceof PostError) return { message: e.message };
    console.error(e);
    return { message: "Something went wrong. Please try again." };
  }
  redirect("/home/grow/posts?posted=1");
}

async function ownPost(postId: string) {
  const { user, business } = await requireOwnerBusiness();
  if (!z.uuid().safeParse(postId).success) return null;
  if ((await postClientId(postId)) !== business.id) return null;
  return user;
}

/** Approve a post our team sent, right here instead of on WhatsApp. */
export async function approveTeamPostAction(
  postId: string,
  _prev: OwnerFormState,
  _fd: FormData,
): Promise<OwnerFormState> {
  const user = await ownPost(postId);
  if (!user) return { message: "Post not found." };
  let status: string;
  try {
    status = await ownerApprovePending(postId, user.id);
  } catch (e) {
    return { message: e instanceof PostError ? e.message : "Something went wrong." };
  }
  if (status !== "approved") {
    return {
      message:
        status === "expired"
          ? "This request has expired. Ask our team to send it again."
          : "This post is no longer waiting for approval.",
    };
  }
  publishSoon();
  const clientId = await postClientId(postId);
  if (clientId) await markTaskDone({ clientId, key: "approvals", userId: user.id, how: "auto" });
  refresh();
  return { ok: true, message: "Approved. It goes live at its time." };
}

/** Try a failed post again now. */
export async function retryOwnPostAction(
  postId: string,
  _prev: OwnerFormState,
  _fd: FormData,
): Promise<OwnerFormState> {
  if (!(await ownPost(postId))) return { message: "Post not found." };
  const outcome = await publishNow(postId);
  refresh();
  switch (outcome.result) {
    case "published":
      return { ok: true, message: "Published on Google." };
    case "retry":
      return { message: "Google didn't take it yet. We'll try again soon." };
    case "failed":
      return { message: outcome.error };
    default:
      return { message: "This post can't be sent right now." };
  }
}
