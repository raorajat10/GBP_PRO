"use server";

import { refresh } from "next/cache";
import { photoCategorySchema } from "@/lib/gbp/listing-edit";
import { addOwnerPhotoToGoogle } from "@/lib/gbp/listing-service";
import { GbpError, type MediaCategory } from "@/lib/gbp/types";
import { requireOwnerBusiness } from "@/lib/owner/context";
import type { OwnerFormState } from "@/lib/owner/forms";
import { managedBy, notePhotoAdded } from "@/lib/owner/tasks";
import { PhotoError, PHOTO_RULES } from "@/lib/posts/photo";
import { PostError, storeClientPhoto } from "@/lib/posts/service";

/** An owner who runs their own profile adds a photo straight to Google. */
export async function addPhotoToOwnGoogle(
  _prev: OwnerFormState,
  fd: FormData,
): Promise<OwnerFormState> {
  const category = photoCategorySchema.safeParse(fd.get("category"));
  if (!category.success) return { errors: { category: ["Choose where the photo goes."] } };
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { errors: { photo: ["Choose a photo first."] } };
  }
  if (file.size > PHOTO_RULES.maxUploadBytes) {
    return { errors: { photo: ["That photo is too large. Use one under 4 MB."] } };
  }

  const { user, business } = await requireOwnerBusiness();
  if ((await managedBy(business.id)) !== "owner") {
    return { message: "Our team adds photos to your profile. Send them to us instead." };
  }
  try {
    const { mediaId, storagePath } = await storeClientPhoto({
      clientId: business.id,
      userId: user.id,
      photo: Buffer.from(await file.arrayBuffer()),
    });
    await addOwnerPhotoToGoogle({
      clientId: business.id,
      userId: user.id,
      mediaId,
      storagePath,
      category: category.data as MediaCategory,
    });
  } catch (e) {
    if (e instanceof PhotoError) return { errors: { photo: [e.message] } };
    if (e instanceof PostError || e instanceof GbpError) return { message: e.message };
    console.error(e);
    return { message: "Couldn't add the photo to Google. Try again." };
  }
  await notePhotoAdded(business.id, user.id);
  refresh();
  return {
    ok: true,
    message: "Added to Google. It can take a little while to appear on your profile.",
  };
}
