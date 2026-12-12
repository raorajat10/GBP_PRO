"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { attributeLabel } from "@/config/attributes";
import { getOwnerContext, requireOwnerBusiness } from "@/lib/owner/context";
import { taskForChangeArea } from "@/lib/owner/dashboard";
import { dailyForListingEdit } from "@/lib/owner/daily";
import { markDailyDone, markTaskDone } from "@/lib/owner/tasks";
import { attributeChangeLines, CHANGE_AREAS, type OwnerFormState } from "@/lib/owner/forms";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { editAttributes } from "@/lib/gbp/listing-service";
import { GbpError } from "@/lib/gbp/types";

const areas = CHANGE_AREAS.map((a) => a.value) as [string, ...string[]];

const schema = z.object({
  area: z.enum(areas, { error: "Choose what to change." }),
  message: z
    .string()
    .trim()
    .min(3, "Tell us what should change.")
    .max(2000, "Keep it under 2,000 characters."),
});

async function saveRequest(area: string, message: string): Promise<OwnerFormState> {
  const { user, business } = await requireOwnerBusiness();
  const { error } = await createSupabaseAdminClient()
    .from("change_requests")
    .insert({ client_id: business.id, area, message, created_by: user.id });
  if (error) return { message: "Couldn't send your request. Try again." };
  const key = taskForChangeArea(area);
  if (key) {
    await markTaskDone({ clientId: business.id, key, userId: user.id, how: "auto" });
    await markDailyDone(business.id, dailyForListingEdit([key]), user.id);
  }
  refresh();
  return { ok: true, message: "Sent to our team. We'll update Google and let you know." };
}

/** Owner asks our team to change something on their Google profile. */
export async function requestChange(_: OwnerFormState, fd: FormData): Promise<OwnerFormState> {
  const parsed = schema.safeParse({ area: fd.get("area"), message: fd.get("message") });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  return saveRequest(parsed.data.area, parsed.data.message);
}

/**
 * Attribute switches go straight to Google. Anything Google doesn't offer this profile is
 * sent to our team as a change request.
 */
export async function requestAttributeChange(
  _: OwnerFormState,
  fd: FormData,
): Promise<OwnerFormState> {
  const { user, business, snapshot } = await getOwnerContext();
  if (!business || !snapshot) return { message: "Your Google profile isn't linked yet." };
  const wanted = fd.getAll("attr").filter((v): v is string => typeof v === "string");
  const lines = attributeChangeLines(snapshot.profile.attributes, wanted, attributeLabel);
  if (!lines.length) return { message: "Nothing changed. Flip a switch first." };
  try {
    const { applied, unsupported } = await editAttributes({
      clientId: business.id,
      wanted,
      userId: user.id,
      by: "owner",
      label: attributeLabel,
    });
    if (applied.length) {
      await markTaskDone({
        clientId: business.id,
        key: "attributes",
        userId: user.id,
        how: "auto",
      });
      await markDailyDone(business.id, dailyForListingEdit(["attributes"]), user.id);
    }
    refresh();
    const sent = applied.length
      ? `Saved to Google: ${applied.map(attributeLabel).join(", ")}.`
      : "";
    const team = unsupported.length
      ? `Google doesn't offer ${unsupported.map(attributeLabel).join(", ")} here, so we sent ${unsupported.length === 1 ? "it" : "them"} to our team.`
      : "";
    return { ok: true, message: [sent, team].filter(Boolean).join(" ") };
  } catch (e) {
    if (e instanceof GbpError) return { message: e.message };
    console.error(e);
    return { message: "Couldn't reach Google. Try again." };
  }
}
