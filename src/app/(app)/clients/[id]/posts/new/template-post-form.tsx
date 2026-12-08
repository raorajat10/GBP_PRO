"use client";

import { useActionState, useState } from "react";
import { PhotoPicker, usePhoto } from "@/components/photo-picker";
import {
  PostTemplatePicker,
  startLanguage,
  templateReady,
  type TemplateChoice,
} from "@/components/post-template-picker";
import type { PostTemplate, TemplateField } from "@/lib/posts/templates";
import type { FormState } from "../../../actions";

/** Team: pick a ready-made template, fill the blanks, see the post, make it a draft. No AI. */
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
  const [choice, setChoice] = useState<TemplateChoice>({
    key: templates[0].key,
    language: startLanguage(defaultLanguage),
    values: defaults,
  });
  const photo = usePhoto();
  const { missing, issues } = templateReady(templates, choice);
  const e = state.fieldErrors ?? {};

  return (
    <form
      action={(fd) => {
        photo.attach(fd);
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

      <PostTemplatePicker templates={templates} choice={choice} onChange={setChoice} errors={e} />
      <PhotoPicker photo={photo} errors={e.photo} />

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
