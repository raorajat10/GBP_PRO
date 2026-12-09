/**
 * Pure rules for the business owner's dashboard (/home): what to ask the owner to do,
 * what our team is working on, and how the score moved. No Next/Supabase imports.
 */
import { CHECK_TITLES } from "@/lib/audit/checks";
import type { AuditCheckKey } from "@/config/audit";

export interface OwnerAuditItem {
  key: string;
  title: string;
  status: "pass" | "warn" | "fail";
  points: number;
  pointsMax: number;
  rank: number;
  /** The audit's advice for fixing this check, when it has one. */
  fixText?: string;
}

/** Who looks after the Google profile: our team, or the business itself. */
export type ManagedBy = "team" | "owner";

export type OwnerTaskAction =
  { kind: "share-review-page"; slug: string } | { kind: "link"; href: string; label: string };

export interface OwnerTask {
  id: string;
  title: string;
  why: string;
  tag: string;
  /** Present when the owner can act straight from the dashboard. */
  action?: OwnerTaskAction;
  /** For counted tasks, e.g. photos added this month out of the target. */
  progress?: { done: number; target: number };
  /** Whether the owner may tick it off by hand (we can't always tell it was done). */
  canMarkDone: boolean;
}

export interface CompletedTask {
  id: string;
  title: string;
  tag: string;
  doneAt: string;
}

export interface DoneTask {
  key: string;
  doneAt: string;
}

/** Photos an owner should add each month for the photos task to count as done. */
export const PHOTOS_PER_MONTH = 3;

/** Every task key the owner can tick off; anything else is refused. */
export const TASK_KEYS = [
  "approvals",
  "description",
  "categories",
  "hours",
  "contact",
  "photos",
  "posts",
  "reviews",
  "replies",
  "services",
  "attributes",
] as const;
export type TaskKey = (typeof TASK_KEYS)[number];
export const isTaskKey = (k: string): k is TaskKey => (TASK_KEYS as readonly string[]).includes(k);

interface TaskText {
  title: string;
  tag: string;
  why: string;
  action?: { href: string; label: string };
}

/** What each failing audit check asks of an owner who runs their own profile. */
const SELF_TASKS: Record<Exclude<TaskKey, "approvals">, TaskText> = {
  description: {
    title: "Write a fuller business description",
    tag: "Profile",
    why: "Say what you sell, where you are and why customers choose you, in 250 to 750 characters.",
    action: { href: "/home/listing/edit", label: "Edit description" },
  },
  categories: {
    title: "Add more business categories",
    tag: "Profile",
    why: "Extra categories help Google show you for more searches.",
    action: { href: "/home/listing", label: "Ask for the change" },
  },
  hours: {
    title: "Check your opening and holiday hours",
    tag: "Profile",
    why: "Correct hours, including holidays, stop customers arriving to a closed shop.",
    action: { href: "/home/listing/edit", label: "Edit hours" },
  },
  contact: {
    title: "Add your phone number and website",
    tag: "Profile",
    why: "Customers should be able to call you or visit your site in one tap.",
    action: { href: "/home/listing/edit", label: "Edit contact details" },
  },
  photos: {
    title: "Add 3–5 new photos to Google",
    tag: "Photos",
    why: "Recent photos of your shop, team and finished work help customers trust you.",
    action: { href: "/home/listing/photos", label: "Add photos" },
  },
  posts: {
    title: "Publish a post on Google",
    tag: "Posts",
    why: "Profiles that post every week look active and show up more often.",
    action: { href: "/home/grow/posts/new", label: "Write a post" },
  },
  reviews: {
    title: "Ask one happy customer for a Google review",
    tag: "Reviews",
    why: "Fresh reviews are one of the strongest signals for showing up in local searches.",
  },
  replies: {
    title: "Reply to reviews waiting for an answer",
    tag: "Reviews",
    why: "A quick thank-you shows customers you care. Ready-made replies are on the reviews page.",
    action: { href: "/home/reviews", label: "Reply to reviews" },
  },
  services: {
    title: "List all the services you offer",
    tag: "Profile",
    why: "Customers search for services by name, so list everything you do.",
    action: { href: "/home/listing/services", label: "Add services" },
  },
  attributes: {
    title: "Add details like payment options",
    tag: "Profile",
    why: "Details such as UPI, parking or wheelchair access help customers decide.",
    action: { href: "/home/listing/attributes", label: "Add details" },
  },
};

/** The photos task when our team runs the profile: the owner sends, we upload. */
const TEAM_PHOTOS: TaskText = {
  title: "Send us 3–5 new photos of your work",
  tag: "Photos",
  why: "Recent photos of your shop, team and finished work help customers trust you. Send them here and our team adds the best ones to Google.",
  action: { href: "/home/listing/photos", label: "Send photos" },
};

/** Checks only the owner can really move when our team runs the profile. */
const OWNER_CHECKS = new Set(["reviews", "photos"]);

function approvalsTitle(n: number): string {
  return n === 1 ? "Approve the post waiting for you" : `Approve the ${n} posts waiting for you`;
}

function taskText(key: TaskKey, managedBy: ManagedBy): TaskText {
  if (key === "approvals") {
    return {
      title: "Approve the posts our team sent",
      tag: "Posts",
      why: "Nothing goes live without your OK.",
      action: { href: "/home/grow/posts?show=waiting", label: "See posts" },
    };
  }
  return key === "photos" && managedBy === "team" ? TEAM_PHOTOS : SELF_TASKS[key];
}

/**
 * The owner's to-do list for this month, and what they already finished.
 *
 * Team-run profiles ask the owner only for what our team can't do (approve posts, photos,
 * reviews). Owner-run profiles turn every check the audit marks as needing work into a
 * task, biggest win first. A task done this month moves to the completed list.
 */
export function ownerTasks(input: {
  managedBy: ManagedBy;
  items: OwnerAuditItem[];
  pendingApprovals: number;
  reviewPageSlug: string | null;
  /** Tasks finished in the current month. */
  done?: DoneTask[];
  /** Photos the owner sent or added in the current month. */
  photosThisMonth?: number;
}): { open: OwnerTask[]; completed: CompletedTask[] } {
  const done = new Map((input.done ?? []).map((d) => [d.key, d.doneAt]));
  const open: OwnerTask[] = [];

  if (input.pendingApprovals > 0) {
    open.push({
      id: "approvals",
      tag: "Posts",
      title: approvalsTitle(input.pendingApprovals),
      why: "Approve them on the posts page, or open the WhatsApp message our team sent you. Nothing goes live without your OK.",
      action: { kind: "link", href: "/home/grow/posts?show=waiting", label: "See posts" },
      canMarkDone: false,
    });
  }

  const failing = input.items
    .filter((i) => i.status !== "pass" && isTaskKey(i.key))
    .sort((a, b) => a.rank - b.rank);
  let keys: TaskKey[] =
    input.managedBy === "owner"
      ? failing.map((i) => i.key as TaskKey)
      : (["reviews", "photos"] as const).filter((k) => failing.some((i) => i.key === k));
  // With no audit yet, asking for reviews is still the best thing an owner can do.
  if (!input.items.length) keys = ["reviews"];
  if (input.managedBy === "team")
    keys.sort((a, b) => (a === "reviews" ? -1 : b === "reviews" ? 1 : 0));

  for (const key of keys) {
    if (done.has(key)) continue;
    if (key === "reviews" && !input.reviewPageSlug) continue;
    const text = taskText(key, input.managedBy);
    const fix = input.items.find((i) => i.key === key)?.fixText?.trim();
    const task: OwnerTask = {
      id: key,
      title: text.title,
      tag: text.tag,
      // The audit's own advice is more specific; the team-run photos task keeps its ask.
      why: fix && !(key === "photos" && input.managedBy === "team") ? fix : text.why,
      canMarkDone: key !== "photos",
    };
    if (key === "reviews" && input.reviewPageSlug) {
      task.action = { kind: "share-review-page", slug: input.reviewPageSlug };
    } else if (text.action) {
      task.action = { kind: "link", ...text.action };
    }
    if (key === "photos") {
      task.progress = {
        done: Math.min(input.photosThisMonth ?? 0, PHOTOS_PER_MONTH),
        target: PHOTOS_PER_MONTH,
      };
    }
    open.push(task);
  }

  const completed: CompletedTask[] = [...done]
    .filter(([key]) => isTaskKey(key) && !(key === "approvals" && input.pendingApprovals > 0))
    .map(([key, doneAt]) => {
      const text = taskText(key as TaskKey, input.managedBy);
      return { id: key, title: text.title, tag: text.tag, doneAt };
    })
    .sort((a, b) => b.doneAt.localeCompare(a.doneAt));

  return { open, completed };
}

/** Month (in India time) a task counts towards, e.g. "2026-12". */
export function taskPeriod(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  })
    .format(at)
    .slice(0, 7);
}

/** Start of a task period as an instant, for "this month" queries. */
export function periodStart(period: string): string {
  return new Date(`${period}-01T00:00:00+05:30`).toISOString();
}

/** Which tasks an owner's profile edit finishes. */
export function tasksForListingEdit(edit: {
  phone?: unknown;
  website?: unknown;
  description?: unknown;
  hours?: unknown;
}): TaskKey[] {
  const keys: TaskKey[] = [];
  if (edit.description !== undefined) keys.push("description");
  if (edit.hours !== undefined) keys.push("hours");
  if (edit.phone !== undefined || edit.website !== undefined) keys.push("contact");
  return keys;
}

/** Which task an owner's change request to our team finishes, if any. */
export function taskForChangeArea(area: string): TaskKey | null {
  return area === "categories" || area === "services" || area === "attributes" || area === "hours"
    ? area
    : null;
}

/** Failing checks our team handles, most points to win back first. */
export function teamWorkItems(items: OwnerAuditItem[], limit = 4): OwnerAuditItem[] {
  return items
    .filter((i) => i.status !== "pass" && !OWNER_CHECKS.has(i.key))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit);
}

/** Breakdown rows in a fixed, familiar order (the order of CHECK_TITLES). */
export function breakdownRows(items: OwnerAuditItem[]): OwnerAuditItem[] {
  const order = Object.keys(CHECK_TITLES) as AuditCheckKey[];
  const pos = (k: string) => {
    const i = order.indexOf(k as AuditCheckKey);
    return i === -1 ? order.length : i;
  };
  return [...items].sort((a, b) => pos(a.key) - pos(b.key));
}

export function scoreChange(
  score: number,
  previous: number | null,
): { delta: number; label: string } | null {
  if (previous == null) return null;
  const delta = score - previous;
  if (delta === 0) return { delta, label: "No change since last check" };
  const pts = Math.abs(delta) === 1 ? "pt" : "pts";
  return {
    delta,
    label: `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta)} ${pts} since last check`,
  };
}
