"use server";

import { refresh } from "next/cache";
import type { ListingEditState } from "@/components/listing-edit-form";
import { editServices } from "@/lib/gbp/listing-service";
import { checkServices } from "@/lib/gbp/services-edit";
import { GbpError } from "@/lib/gbp/types";
import { requireOwnerBusiness } from "@/lib/owner/context";
import { dailyForListingEdit } from "@/lib/owner/daily";
import { markDailyDone, markTaskDone } from "@/lib/owner/tasks";

/** Owner changes the services on their own live Google profile. */
export async function editOwnServicesAction(
  _prev: ListingEditState,
  fd: FormData,
): Promise<ListingEditState> {
  const checked = checkServices(String(fd.get("services") ?? ""));
  if (!checked.ok) return { message: checked.error };
  const { user, business } = await requireOwnerBusiness();
  try {
    const { changed } = await editServices({
      clientId: business.id,
      services: checked.services,
      userId: user.id,
      by: "owner",
    });
    if (!changed) return { ok: true, message: "Nothing changed." };
    if (checked.services.length) {
      await markTaskDone({ clientId: business.id, key: "services", userId: user.id, how: "auto" });
      await markDailyDone(business.id, dailyForListingEdit(["services"]), user.id);
    }
    refresh();
    return { ok: true, message: `Saved to Google: ${changed}.` };
  } catch (e) {
    if (e instanceof GbpError) return { message: e.message };
    console.error(e);
    return { message: "Couldn't reach Google. Try again." };
  }
}
