"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface State {
  ok?: boolean;
  message?: string;
}

/** Admin: choose who runs a client's Google profile, our team or the business itself. */
export async function saveManagedBy(clientId: string, _prev: State, fd: FormData): Promise<State> {
  await requireUser(["admin"]);
  if (!z.uuid().safeParse(clientId).success) return { message: "You can't change this client." };
  const value = z.enum(["team", "owner"]).safeParse(fd.get("managedBy"));
  if (!value.success) return { message: "Choose who manages the profile." };
  // As the admin: the database also refuses this change from anyone else.
  const { error } = await (
    await createSupabaseServerClient()
  )
    .from("clients")
    .update({ managed_by: value.data })
    .eq("id", clientId);
  if (error) return { message: "Couldn't save. Try again." };
  refresh();
  return {
    ok: true,
    message:
      value.data === "owner"
        ? "Saved. The owner's dashboard now lists every improvement their profile needs."
        : "Saved. The owner's dashboard now asks only for photos, reviews and approvals.",
  };
}
