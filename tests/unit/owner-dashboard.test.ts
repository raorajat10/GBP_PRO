import { describe, expect, it } from "vitest";
import {
  breakdownRows,
  ownerTasks,
  periodStart,
  PHOTOS_PER_MONTH,
  scoreChange,
  taskForChangeArea,
  taskPeriod,
  tasksForListingEdit,
  teamWorkItems,
  type OwnerAuditItem,
} from "@/lib/owner/dashboard";

const item = (
  key: string,
  status: OwnerAuditItem["status"],
  rank: number,
  points = 0,
  pointsMax = 10,
): OwnerAuditItem => ({ key, title: key, status, rank, points, pointsMax });

describe("ownerTasks (team runs the profile)", () => {
  const base = { managedBy: "team" as const, pendingApprovals: 0, reviewPageSlug: "x" };

  it("asks for approvals, reviews and photos when those need the owner", () => {
    const { open } = ownerTasks({
      ...base,
      items: [item("reviews", "fail", 1), item("photos", "warn", 2), item("hours", "fail", 3)],
      pendingApprovals: 2,
      reviewPageSlug: "sarvatra",
    });
    expect(open.map((t) => t.id)).toEqual(["approvals", "reviews", "photos"]);
    expect(open[0].title).toBe("Approve the 2 posts waiting for you");
    expect(open[1].action).toEqual({ kind: "share-review-page", slug: "sarvatra" });
    expect(open[2].title).toBe("Send us 3–5 new photos of your work");
  });

  it("uses the singular for one waiting post", () => {
    const [t] = ownerTasks({ ...base, items: [], pendingApprovals: 1, reviewPageSlug: null }).open;
    expect(t.title).toBe("Approve the post waiting for you");
  });

  it("asks nothing when reviews and photos pass and nothing waits", () => {
    expect(
      ownerTasks({
        ...base,
        items: [item("reviews", "pass", 9, 10), item("photos", "pass", 10, 10)],
      }),
    ).toEqual({ open: [], completed: [] });
  });

  it("still suggests reviews before the first audit, but only with a review page", () => {
    expect(ownerTasks({ ...base, items: [] }).open.map((t) => t.id)).toEqual(["reviews"]);
    expect(ownerTasks({ ...base, items: [], reviewPageSlug: null }).open).toEqual([]);
  });
});

describe("ownerTasks (business runs its own profile)", () => {
  const base = { managedBy: "owner" as const, pendingApprovals: 0, reviewPageSlug: "x" };

  it("turns every failing check into a task, biggest win first", () => {
    const { open } = ownerTasks({
      ...base,
      items: [
        item("photos", "warn", 2),
        item("description", "fail", 1),
        item("contact", "pass", 5, 10),
        item("replies", "fail", 3),
      ],
    });
    expect(open.map((t) => t.id)).toEqual(["description", "photos", "replies"]);
    expect(open[1].title).toBe("Add 3–5 new photos to Google");
    expect(open[0].action).toEqual({
      kind: "link",
      href: "/home/listing/edit",
      label: "Edit description",
    });
  });

  it("uses the audit's own advice when it has some", () => {
    const [t] = ownerTasks({
      ...base,
      items: [{ ...item("services", "fail", 1), fixText: "Add battery repair." }],
    }).open;
    expect(t.why).toBe("Add battery repair.");
  });

  it("shows photo progress and lets only non-counted tasks be ticked by hand", () => {
    const { open } = ownerTasks({
      ...base,
      items: [item("photos", "fail", 1), item("reviews", "fail", 2)],
      photosThisMonth: 2,
    });
    expect(open[0].progress).toEqual({ done: 2, target: PHOTOS_PER_MONTH });
    expect(open[0].canMarkDone).toBe(false);
    expect(open[1].canMarkDone).toBe(true);
  });

  it("moves tasks done this month to the completed list, newest first", () => {
    const { open, completed } = ownerTasks({
      ...base,
      items: [item("photos", "fail", 1), item("posts", "fail", 2), item("hours", "fail", 3)],
      done: [
        { key: "photos", doneAt: "2026-12-02T10:00:00Z" },
        { key: "posts", doneAt: "2026-12-05T10:00:00Z" },
      ],
    });
    expect(open.map((t) => t.id)).toEqual(["hours"]);
    expect(completed).toEqual([
      {
        id: "posts",
        title: "Publish a post on Google",
        tag: "Posts",
        doneAt: "2026-12-05T10:00:00Z",
      },
      {
        id: "photos",
        title: "Add 3–5 new photos to Google",
        tag: "Photos",
        doneAt: "2026-12-02T10:00:00Z",
      },
    ]);
  });

  it("keeps approvals open while posts still wait, even if some were approved", () => {
    const { open, completed } = ownerTasks({
      ...base,
      items: [],
      pendingApprovals: 1,
      done: [{ key: "approvals", doneAt: "2026-12-05T10:00:00Z" }],
    });
    expect(open[0].id).toBe("approvals");
    expect(completed).toEqual([]);
  });
});

describe("task periods and triggers", () => {
  it("uses the India month", () => {
    expect(taskPeriod(new Date("2026-11-30T19:00:00Z"))).toBe("2026-12");
    expect(taskPeriod(new Date("2026-11-30T18:00:00Z"))).toBe("2026-11");
    expect(periodStart("2026-12")).toBe("2026-11-30T18:30:00.000Z");
  });

  it("maps profile edits and change requests to tasks", () => {
    expect(tasksForListingEdit({ phone: "+91", hours: [] })).toEqual(["hours", "contact"]);
    expect(tasksForListingEdit({ description: null })).toEqual(["description"]);
    expect(taskForChangeArea("services")).toBe("services");
    expect(taskForChangeArea("other")).toBeNull();
  });
});

describe("teamWorkItems", () => {
  it("keeps failing non-owner checks, best rank first, up to the limit", () => {
    const rows = teamWorkItems(
      [
        item("hours", "warn", 3),
        item("reviews", "fail", 1),
        item("description", "fail", 2),
        item("contact", "pass", 8, 10),
        item("services", "fail", 4),
      ],
      2,
    );
    expect(rows.map((r) => r.key)).toEqual(["description", "hours"]);
  });
});

describe("breakdownRows", () => {
  it("orders rows like the audit's check list, unknown keys last", () => {
    const rows = breakdownRows([
      item("zzz", "pass", 1),
      item("replies", "pass", 2),
      item("description", "fail", 3),
    ]);
    expect(rows.map((r) => r.key)).toEqual(["description", "replies", "zzz"]);
  });
});

describe("scoreChange", () => {
  it("describes the move since the previous audit", () => {
    expect(scoreChange(83, 85)).toEqual({ delta: -2, label: "Down 2 pts since last check" });
    expect(scoreChange(80, 79)).toEqual({ delta: 1, label: "Up 1 pt since last check" });
    expect(scoreChange(70, 70)?.label).toBe("No change since last check");
    expect(scoreChange(70, null)).toBeNull();
  });
});
