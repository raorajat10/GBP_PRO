/**
 * Pure rules for the daily tasks of a business that runs its own Google profile: three small
 * jobs every day plus one job for the day of the week (the "GBP week"). Days are India days.
 * No Next/Supabase imports.
 */
import type { OwnerAuditItem, OwnerTask, TaskKey } from "./dashboard";

/** Every daily task key; stored in owner_task_done with a YYYY-MM-DD period. */
export const DAILY_KEYS = [
  "day:replies",
  "day:review-ask",
  "day:photo",
  "day:post",
  "day:profile-check",
  "day:fix",
  "day:insights",
] as const;
export type DailyKey = (typeof DAILY_KEYS)[number];
export const isDailyKey = (k: string): k is DailyKey =>
  (DAILY_KEYS as readonly string[]).includes(k);

/** Daily tasks the owner may tick by hand: we can't see them being done. */
export const MANUAL_DAILY_KEYS: readonly DailyKey[] = [
  "day:review-ask",
  "day:profile-check",
  "day:fix",
  "day:insights",
];

/** Profile checks the Thursday "fix one thing" task can pick from. */
const FIX_KEYS = new Set<string>([
  "description",
  "categories",
  "hours",
  "contact",
  "services",
  "attributes",
]);

/** Where each profile check is fixed. */
const FIX_LINKS: Record<string, { href: string; label: string }> = {
  description: { href: "/home/listing/edit", label: "Edit description" },
  categories: { href: "/home/listing", label: "Ask for the change" },
  hours: { href: "/home/listing/edit", label: "Edit hours" },
  contact: { href: "/home/listing/edit", label: "Edit contact details" },
  services: { href: "/home/listing/services", label: "Add services" },
  attributes: { href: "/home/listing/attributes", label: "Add details" },
};

/** 1 = Monday … 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const POST_THEMES: Partial<Record<Weekday, { title: string; why: string }>> = {
  1: {
    title: "Post about one product",
    why: "Show one battery or product with its photo, price range and who it suits.",
  },
  3: {
    title: "Post a useful tip or update",
    why: "A battery care tip or shop news keeps the profile fresh and helpful.",
  },
  5: {
    title: "Post this week's offer",
    why: "An offer gives searchers a reason to call you today rather than a competitor.",
  },
};

/** Today's India date, e.g. "2026-12-12". */
export function istDate(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Day of the week of an India date ("YYYY-MM-DD"). */
export function weekdayOf(date: string): Weekday {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return (d === 0 ? 7 : d) as Weekday;
}

/** Add days to an India date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday … Sunday of the week holding this date. */
export function weekOf(date: string): string[] {
  const monday = addDays(date, 1 - weekdayOf(date));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Start of an India date as an instant, for "today" queries. */
export function dayStart(date: string): string {
  return new Date(`${date}T00:00:00+05:30`).toISOString();
}

/**
 * The tasks planned for a day. Replies are left out: they only appear when reviews are
 * waiting, so they don't count towards a full day. The Thursday fix appears only while the
 * audit still finds something to fix.
 */
export function plannedKeys(weekday: Weekday, hasFix: boolean): DailyKey[] {
  const keys: DailyKey[] = ["day:review-ask", "day:photo"];
  if (weekday === 1 || weekday === 3 || weekday === 5) keys.push("day:post");
  if (weekday === 2) keys.push("day:profile-check");
  if (weekday === 4 && hasFix) keys.push("day:fix");
  if (weekday === 6) keys.push("day:insights");
  return keys;
}

/** The profile check the Thursday task asks to fix: biggest win first. */
export function topFix(items: OwnerAuditItem[]): OwnerAuditItem | null {
  return (
    [...items]
      .filter((i) => i.status !== "pass" && FIX_KEYS.has(i.key))
      .sort((a, b) => a.rank - b.rank)[0] ?? null
  );
}

export interface DailyCompleted {
  id: DailyKey;
  title: string;
  tag: string;
  /** When it was ticked; null when nothing was needed (e.g. no reviews waiting). */
  doneAt: string | null;
}

/** Today's tasks for an owner-run profile, and the ones already done today. */
export function dailyTasks(input: {
  date: string;
  /** Daily tasks ticked today: key → when. */
  done: Map<string, string>;
  /** Reviews on the profile still without a reply. */
  unanswered: number;
  reviewPageSlug: string | null;
  items: OwnerAuditItem[];
}): { open: OwnerTask[]; completed: DailyCompleted[] } {
  const weekday = weekdayOf(input.date);
  const fix = topFix(input.items);
  const tasks: OwnerTask[] = [];

  if (input.unanswered > 0 || input.done.has("day:replies")) {
    tasks.push({
      id: "day:replies",
      tag: "Reviews",
      title:
        input.unanswered === 1
          ? "Reply to the review waiting for you"
          : `Reply to the ${input.unanswered} reviews waiting for you`,
      why: "Reply the same day. Ready-made thank-you replies are on the reviews page.",
      action: { kind: "link", href: "/home/reviews", label: "Reply to reviews" },
      canMarkDone: false,
    });
  }

  for (const key of plannedKeys(weekday, fix != null)) {
    if (key === "day:review-ask") {
      if (!input.reviewPageSlug) continue;
      tasks.push({
        id: key,
        tag: "Reviews",
        title: "Ask one happy customer for a Google review",
        why: "Send your review page on WhatsApp to a customer you served today.",
        action: { kind: "share-review-page", slug: input.reviewPageSlug },
        canMarkDone: true,
      });
    } else if (key === "day:photo") {
      tasks.push({
        id: key,
        tag: "Photos",
        title: "Add one new photo to Google",
        why: "A product, your shop, your team or a finished job. New photos every day show the business is active.",
        action: { kind: "link", href: "/home/listing/photos", label: "Add a photo" },
        canMarkDone: false,
      });
    } else if (key === "day:post") {
      const theme = POST_THEMES[weekday]!;
      tasks.push({
        id: key,
        tag: "Posts",
        title: theme.title,
        why: `${theme.why} Pick a ready template or write your own.`,
        action: { kind: "link", href: "/home/grow/posts/new", label: "Write a post" },
        canMarkDone: false,
      });
    } else if (key === "day:profile-check") {
      tasks.push({
        id: key,
        tag: "Profile",
        title: "Check your hours, phone number and holiday hours",
        why: "Make sure they are right for the coming week, including any holiday or festival.",
        action: { kind: "link", href: "/home/listing/edit", label: "Check details" },
        canMarkDone: true,
      });
    } else if (key === "day:fix" && fix) {
      tasks.push({
        id: key,
        tag: "Profile",
        title: `Fix one thing: ${fix.title}`,
        why: fix.fixText?.trim() || "This is the biggest win left on your profile.",
        action: { kind: "link", ...FIX_LINKS[fix.key]! },
        canMarkDone: true,
      });
    } else if (key === "day:insights") {
      tasks.push({
        id: key,
        tag: "Insights",
        title: "Look at this week's calls and direction requests",
        why: "See what brought customers in, and do more of what worked.",
        action: { kind: "link", href: "/home/insights/analytics", label: "Open analytics" },
        canMarkDone: true,
      });
    }
  }

  const open: OwnerTask[] = [];
  const completed: DailyCompleted[] = [];
  for (const t of tasks) {
    const doneAt = input.done.get(t.id);
    if (doneAt) {
      completed.push({ id: t.id as DailyKey, title: t.title, tag: t.tag, doneAt });
    } else {
      open.push(t);
    }
  }
  if (input.unanswered === 0 && !input.done.has("day:replies")) {
    completed.unshift({
      id: "day:replies",
      title: "No reviews waiting for a reply",
      tag: "Reviews",
      doneAt: null,
    });
  }
  return { open, completed };
}

export interface DayProgress {
  date: string;
  weekday: Weekday;
  done: number;
  planned: number;
}

/** How each day of the week went: planned tasks against the ones ticked. */
export function weekProgress(input: {
  date: string;
  /** Daily rows for the week: period (date) + key. */
  rows: { period: string; key: string }[];
  hasFix: boolean;
  reviewPage: boolean;
}): DayProgress[] {
  return weekOf(input.date).map((date) => {
    const weekday = weekdayOf(date);
    const planned = plannedKeys(weekday, input.hasFix).filter(
      (k) => k !== "day:review-ask" || input.reviewPage,
    );
    const ticked = new Set(input.rows.filter((r) => r.period === date).map((r) => r.key));
    return {
      date,
      weekday,
      planned: planned.length,
      done: planned.filter((k) => ticked.has(k)).length,
    };
  });
}

/** Days so far this week (up to and including today) with every planned task done. */
export function fullDays(progress: DayProgress[], today: string): { full: number; sofar: number } {
  const sofar = progress.filter((p) => p.date <= today);
  return {
    full: sofar.filter((p) => p.planned > 0 && p.done >= p.planned).length,
    sofar: sofar.length,
  };
}

/** Short labels for the team's 7-day grid. */
export const DAILY_LABELS: Record<DailyKey, string> = {
  "day:replies": "Replied to reviews",
  "day:review-ask": "Asked for a review",
  "day:photo": "Added a photo",
  "day:post": "Published a post",
  "day:profile-check": "Checked hours & phone",
  "day:fix": "Fixed one profile item",
  "day:insights": "Looked at insights",
};

/** Daily tasks an owner's profile edit finishes. */
export function dailyForListingEdit(monthly: TaskKey[]): DailyKey[] {
  const keys: DailyKey[] = [];
  if (monthly.includes("hours") || monthly.includes("contact")) keys.push("day:profile-check");
  if (monthly.some((k) => FIX_KEYS.has(k))) keys.push("day:fix");
  return keys;
}
