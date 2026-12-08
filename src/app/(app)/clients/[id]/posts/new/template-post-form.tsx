"use client";

import { useActionState, useEffect, useState } from "react";
import { Field, inputClass } from "@/components/form-field";
import { LANGUAGES, type Language } from "@/lib/clients/schema";
import { ISSUE_TEXT, postIssues } from "@/lib/posts/rules";
import {
  fillTemplate,
  TEMPLATE_FIELD_MAX,
  TEMPLATE_FIELDS,
  type PostTemplate,
  type TemplateField,
} from "@/lib/posts/templates";
import type { FormState } from "../../../actions";
import { shrink } from "./new-post-form";

/** Pick a ready-made template, fill the blanks, see the post, make it a draft. No AI. */
export function TemplatePostForm({
  action,
  templates,
  defaultLanguage,
  defaults,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  templates: readonly PostTemplate[];
  defaultLanguage: string;
  defaults: Partial<Record<TemplateField, string>>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [key, setKey] = useState(templates[0].key);
  const [language, setLanguage] = useState<Language>(
    (LANGUAGES.some((l) => l.value === defaultLanguage) ? defaultLanguage : "en") as Language,
  );
  const [values, setValues] = useState<Partial<Record<TemplateField, string>>>(defaults);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const e = state.fieldErrors ?? {};

  const template = templates.find((t) => t.key === key) ?? templates[0];
  const { body, missing } = fillTemplate(template, language, values);
  const issues = missing.length ? [] : postIssues(body);

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );

  async function onPhoto(file: File | undefined) {
    setPhoto(null);
    setPhotoNote(null);
    if (!file) return;
    const blob = (await shrink(file)) ?? file;
    if (blob.size > 4 * 1024 * 1024) {
      setPhotoNote("That photo is too large. Use one under 4 MB.");
      return;
    }
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  }

  return (
    <form
      action={(fd) => {
        fd.delete("templatePhotoPicker");
        if (photo) fd.set("photo", new File([photo.blob], "photo.jpg", { type: photo.blob.type }));
        formAction(fd);
      }}
      className="border-line bg-surface flex flex-col gap-5 rounded-2xl border p-5"
      noValidate
    >
      <div>
        <h2 className="text-lg font-bold">Start from a template</h2>
        <p className="text-ink-muted text-sm">
          Pick a ready-made post, fill in the blanks and check the text below. You can still change
          anything in the editor.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Template" name="templateKey">
          <select
            id="templateKey"
            name="templateKey"
            value={key}
            onChange={(ev) => setKey(ev.target.value)}
            className={inputClass}
          >
            {templates.map((t) => (
              <option key={t.key} value={t.key}>
                {t.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Language" name="templateLanguage">
          <select
            id="templateLanguage"
            name="language"
            value={language}
            onChange={(ev) => setLanguage(ev.target.value as Language)}
            className={inputClass}
          >
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {template.fields.map((f) => (
          <Field
            key={f}
            label={TEMPLATE_FIELDS[f].label}
            name={`field_${f}`}
            errors={e[`field_${f}`]}
          >
            <input
              id={`field_${f}`}
              name={`field_${f}`}
              value={values[f] ?? ""}
              onChange={(ev) => setValues((v) => ({ ...v, [f]: ev.target.value }))}
              placeholder={TEMPLATE_FIELDS[f].placeholder}
              maxLength={TEMPLATE_FIELD_MAX}
              className={inputClass}
              aria-invalid={Boolean(e[`field_${f}`])}
            />
          </Field>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">Post preview</p>
        <p className="border-line bg-paper rounded-lg border p-3 text-sm whitespace-pre-line">
          {body}
        </p>
        {missing.length > 0 && (
          <p className="text-ink-muted text-xs">
            Fill in: {missing.map((f) => TEMPLATE_FIELDS[f].label).join(", ")}.
          </p>
        )}
        {issues.map((i) => (
          <p key={i} className="text-danger text-sm">
            {ISSUE_TEXT[i]}
          </p>
        ))}
      </div>

      <Field
        label="Photo (optional, recommended)"
        name="templatePhotoPicker"
        hint="A photo of the product or your shop gets more views on Google."
        errors={e.photo ?? (photoNote ? [photoNote] : undefined)}
      >
        <input
          id="templatePhotoPicker"
          name="templatePhotoPicker"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(ev) => onPhoto(ev.target.files?.[0])}
          className={inputClass}
        />
      </Field>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- local preview
        <img
          src={photo.url}
          alt="Selected photo"
          className="border-line max-h-64 w-fit max-w-full rounded-lg border object-contain"
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || missing.length > 0 || issues.length > 0}
          className="bg-primary text-primary-ink rounded-lg px-4 py-2 font-semibold disabled:opacity-60"
        >
          {pending ? "Making the draft…" : "Make a draft from this"}
        </button>
        {state.message && (
          <p role="status" className={state.ok ? "text-success text-sm" : "text-danger text-sm"}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
