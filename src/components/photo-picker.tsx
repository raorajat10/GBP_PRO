"use client";

import { useEffect, useId, useState } from "react";
import { Field, inputClass } from "@/components/form-field";
import { shrink } from "@/lib/posts/shrink-photo";

const MAX_BYTES = 4 * 1024 * 1024;

/** A post photo chosen in the browser, shrunk before upload. */
export function usePhoto() {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );

  return {
    photo,
    note,
    async pick(file: File | undefined) {
      setPhoto(null);
      setNote(null);
      if (!file) return;
      const blob = (await shrink(file)) ?? file;
      if (blob.size > MAX_BYTES) {
        setNote("That photo is too large. Use one under 4 MB.");
        return;
      }
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    },
    /** Put the shrunk photo in the form data as "photo" (and drop the raw picker file). */
    attach(fd: FormData) {
      for (const [k, v] of [...fd.entries()]) if (v instanceof File && k !== "photo") fd.delete(k);
      if (photo) fd.set("photo", new File([photo.blob], "photo.jpg", { type: photo.blob.type }));
    },
  };
}

export function PhotoPicker({
  photo,
  errors,
  hint = "A photo of the product or your shop gets more views on Google.",
}: {
  photo: ReturnType<typeof usePhoto>;
  errors?: string[];
  hint?: string;
}) {
  const id = useId();
  return (
    <>
      <Field
        label="Photo (optional, recommended)"
        name={id}
        hint={hint}
        errors={errors ?? (photo.note ? [photo.note] : undefined)}
      >
        <input
          id={id}
          name="photoPicker"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(ev) => photo.pick(ev.target.files?.[0])}
          className={inputClass}
        />
      </Field>
      {photo.photo && (
        // eslint-disable-next-line @next/next/no-img-element -- local preview
        <img
          src={photo.photo.url}
          alt="Selected photo"
          className="border-line max-h-64 w-fit max-w-full rounded-lg border object-contain"
        />
      )}
    </>
  );
}
