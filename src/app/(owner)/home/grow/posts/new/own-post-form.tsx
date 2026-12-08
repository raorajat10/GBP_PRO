"use client";

import { useActionState, useState } from "react";
import { Field, inputClass } from "@/components/form-field";
import { PhotoPicker, usePhoto } from "@/components/photo-picker";
import {
  PostTemplatePicker,
  startLanguage,
  templateReady,
  type TemplateChoice,
} from "@/components/post-template-picker";
import { LANGUAGES, type Language } from "@/lib/clients/schema";
import type { OwnerFormState } from "@/lib/owner/forms";
import { charCount, ISSUE_TEXT, POST_MAX_CHARS, postIssues } from "@/lib/posts/rules";
import type { PostTemplate, TemplateField } from "@/lib/posts/templates";

/**
 * The business writes its own post, from a template or in its own words, and publishes it
 * now or at a set time. No approval step.
 */
export function OwnPostForm({
  action,
  templates,
  defaultLanguage,
  defaults,
  minTime,
}: {
  action: (prev: OwnerFormState, fd: FormData) => Promise<OwnerFormState>;
  templates: readonly PostTemplate[];
  defaultLanguage: string;
  defaults: Partial<Record<TemplateField, string>>;
  minTime: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [mode, setMode] = useState<"template" | "own">(templates.length ? "template" : "own");
  const [choice, setChoice] = useState<TemplateChoice>({
    key: templates[0]?.key ?? "",
    language: startLanguage(defaultLanguage),
    values: defaults,
  });
  const [body, setBody] = useState("");
  const [language, setLanguage] = useState<Language>(startLanguage(defaultLanguage));
  const [when, setWhen] = useState<"now" | "later">("now");
  const [scheduledFor, setScheduledFor] = useState("");
  const photo = usePhoto();
  const e = state.errors ?? {};

  const ready =
    mode === "template"
      ? (() => {
          const r = templateReady(templates, choice);
          return r.missing.length === 0 && r.issues.length === 0;
        })()
      : body.trim().length > 0 && postIssues(body).length === 0;
  const ownIssues = mode === "own" && body.trim() ? postIssues(body) : [];

  return (
    <form
      action={(fd) => {
        photo.attach(fd);
        if (when === "now") fd.delete("scheduledFor");
        formAction(fd);
      }}
      className="border-line bg-surface flex flex-col gap-5 rounded-2xl border p-5"
      noValidate
    >
      <input type="hidden" name="mode" value={mode} />
      {templates.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="How to write the post">
          {(
            [
              ["template", "Use a template"],
              ["own", "Write my own"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={
                mode === m
                  ? "bg-primary text-primary-ink rounded-full px-4 py-1.5 text-sm font-semibold"
                  : "border-line hover:border-primary rounded-full border px-4 py-1.5 text-sm"
              }
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {mode === "template" ? (
        <>
          <PostTemplatePicker
            templates={templates}
            choice={choice}
            onChange={setChoice}
            errors={e}
          />
          {e.templateKey?.map((m) => (
            <p key={m} className="text-danger text-sm">
              {m}
            </p>
          ))}
        </>
      ) : (
        <>
          <Field
            label="Post text"
            name="body"
            hint={`${charCount(body).toLocaleString("en-IN")} / ${POST_MAX_CHARS.toLocaleString("en-IN")} characters. Customers can call you with the Call button under the post.`}
            errors={e.body}
          >
            <textarea
              id="body"
              name="body"
              rows={6}
              value={body}
              onChange={(ev) => setBody(ev.target.value)}
              className={inputClass}
              aria-invalid={Boolean(e.body)}
            />
          </Field>
          {ownIssues.map((i) => (
            <p key={i} className="text-danger text-sm">
              {ISSUE_TEXT[i]}
            </p>
          ))}
          <Field label="Language" name="ownLanguage">
            <select
              id="ownLanguage"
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
        </>
      )}

      <PhotoPicker photo={photo} errors={e.photo} />

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">When should it go live?</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="when"
            checked={when === "now"}
            onChange={() => setWhen("now")}
          />
          Publish now
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="when"
            checked={when === "later"}
            onChange={() => setWhen("later")}
          />
          At a time I choose (India time)
        </label>
        {when === "later" && (
          <Field label="Date and time" name="scheduledFor" errors={e.scheduledFor}>
            <input
              id="scheduledFor"
              name="scheduledFor"
              type="datetime-local"
              min={minTime}
              value={scheduledFor}
              onChange={(ev) => setScheduledFor(ev.target.value)}
              className={inputClass}
            />
          </Field>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || !ready || (when === "later" && !scheduledFor)}
          className="bg-primary text-primary-ink rounded-lg px-4 py-2 font-semibold disabled:opacity-60"
        >
          {pending ? "Saving…" : when === "now" ? "Publish on Google" : "Schedule post"}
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
