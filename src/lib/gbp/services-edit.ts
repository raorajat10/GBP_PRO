/**
 * Services on a Google profile: what an owner or our team types, cleaned up before it goes
 * to Google. Pure, so forms, the provider and tests share it.
 */

/** Google's limit for a service name. */
export const SERVICE_MAX_LENGTH = 140;
/** A sane cap; real profiles list a few dozen at most. */
export const SERVICES_MAX = 100;

/**
 * One service per line (or comma-free bullets like "- Battery repair"). Trims, drops
 * blanks and repeats (ignoring case), keeps the order typed.
 */
export function parseServiceLines(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const name = line
      .replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export type ServicesCheck = { ok: true; services: string[] } | { ok: false; error: string };

export function checkServices(text: string): ServicesCheck {
  const services = parseServiceLines(text);
  const long = services.find((s) => s.length > SERVICE_MAX_LENGTH);
  if (long) {
    return {
      ok: false,
      error: `“${long.slice(0, 40)}…” is too long. Keep each service under ${SERVICE_MAX_LENGTH} characters.`,
    };
  }
  if (services.length > SERVICES_MAX) {
    return { ok: false, error: `List at most ${SERVICES_MAX} services.` };
  }
  return { ok: true, services };
}

/** What changed, in words: "3 added, 1 removed". Empty when nothing changed. */
export function describeServiceChange(before: string[], after: string[]): string {
  const b = new Set(before.map((s) => s.toLowerCase()));
  const a = new Set(after.map((s) => s.toLowerCase()));
  const added = after.filter((s) => !b.has(s.toLowerCase())).length;
  const removed = before.filter((s) => !a.has(s.toLowerCase())).length;
  const parts = [];
  if (added) parts.push(`${added} service${added === 1 ? "" : "s"} added`);
  if (removed) parts.push(`${removed} removed`);
  return parts.join(", ");
}
