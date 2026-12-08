import { describe, expect, it } from "vitest";
import { LANGUAGES } from "@/lib/clients/schema";
import { matchesLanguageScript, POST_MAX_CHARS, postIssues } from "@/lib/posts/rules";
import {
  blanksIn,
  fillTemplate,
  findTemplate,
  POST_TEMPLATES,
  TEMPLATE_FIELD_MAX,
  TEMPLATE_FIELDS,
  templatesFor,
} from "@/lib/posts/templates";

const sample = {
  business: "Rajasthan Battery House",
  area: "Sitapura, Jaipur",
  product: "Exide Inva Tubular 150Ah",
  offer: "₹1,500 off",
  till: "31 December",
  brands: "Exide, Amaron, Luminous",
};
// The longest values a blank may take, to check the post still fits Google's limit.
const longest = Object.fromEntries(
  Object.keys(TEMPLATE_FIELDS).map((k) => [k, "x".repeat(TEMPLATE_FIELD_MAX)]),
);

describe("post templates", () => {
  it("have unique keys", () => {
    const keys = POST_TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  for (const t of POST_TEMPLATES) {
    for (const { value: lang } of LANGUAGES) {
      describe(`${t.key} (${lang})`, () => {
        it("uses exactly the blanks it lists", () => {
          expect(blanksIn(t.text[lang]).sort()).toEqual([...t.fields].sort());
        });

        it("filled with real values passes the post rules", () => {
          const { body, missing } = fillTemplate(t, lang, sample);
          expect(missing).toEqual([]);
          expect(body).not.toMatch(/\{\w+\}/);
          expect(postIssues(body)).toEqual([]);
        });

        it("is in the right script", () => {
          expect(matchesLanguageScript(t.text[lang], lang)).toBe(true);
        });

        it("fits Google's limit even with the longest values", () => {
          const { body } = fillTemplate(t, lang, longest);
          expect([...body].length).toBeLessThanOrEqual(POST_MAX_CHARS);
        });
      });
    }
  }

  it("lists empty fields and keeps their blanks visible", () => {
    const t = findTemplate("battery-offer")!;
    const { body, missing } = fillTemplate(t, "en", { business: "RBH", area: "  " });
    expect(missing).toEqual(["area", "product", "offer", "till"]);
    expect(body).toContain("{product}");
    expect(body).toContain("RBH");
  });

  it("are offered only for battery dealers so far", () => {
    expect(templatesFor("battery").length).toBe(7);
    expect(templatesFor("solar")).toEqual([]);
    expect(templatesFor(null)).toEqual([]);
  });
});
