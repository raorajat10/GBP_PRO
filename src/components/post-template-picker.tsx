"use client";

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

export interface TemplateChoice {
  key: string;
  language: Language;
  values: Partial<Record<TemplateField, string>>;
}

/** Is the filled template ready to become a post? */
export function templateReady(templates: readonly PostTemplate[], choice: TemplateChoice) {
  const template = templates.find((t) => t.key === choice.key) ?? templates[0];
  const { body, missing } = fillTemplate(template, choice.language, choice.values);
  return { template, body, missing, issues: missing.length ? [] : postIssues(body) };
}

export const startLanguage = (lang: string): Language =>
  (LANGUAGES.some((l) => l.value === lang) ? lang : "en") as Language;

/**
 * Template + language + blanks + live preview. Sends templateKey, language and
 * field_<name> with the surrounding form. Used by the team and by owners.
 */
export function PostTemplatePicker({
  templates,
  choice,
  onChange,
  errors = {},
}: {
  templates: readonly PostTemplate[];
  choice: TemplateChoice;
  onChange: (next: TemplateChoice) => void;
  errors?: Record<string, string[] | undefined>;
}) {
  const { template, body, missing, issues } = templateReady(templates, choice);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Template" name="templateKey">
          <select
            id="templateKey"
            name="templateKey"
            value={template.key}
            onChange={(ev) => onChange({ ...choice, key: ev.target.value })}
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
            value={choice.language}
            onChange={(ev) => onChange({ ...choice, language: ev.target.value as Language })}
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
            errors={errors[`field_${f}`]}
          >
            <input
              id={`field_${f}`}
              name={`field_${f}`}
              value={choice.values[f] ?? ""}
              onChange={(ev) =>
                onChange({ ...choice, values: { ...choice.values, [f]: ev.target.value } })
              }
              placeholder={TEMPLATE_FIELDS[f].placeholder}
              maxLength={TEMPLATE_FIELD_MAX}
              className={inputClass}
              aria-invalid={Boolean(errors[`field_${f}`])}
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
    </>
  );
}
