import { describe, expect, it } from "vitest";
import {
  addDays,
  dailyForListingEdit,
  dailyTasks,
  fullDays,
  istDate,
  plannedKeys,
  topFix,
  weekdayOf,
  weekOf,
  weekProgress,
} from "@/lib/owner/daily";
import type { OwnerAuditItem } from "@/lib/owner/dashboard";

const item = (key: string, status: OwnerAuditItem["status"], rank: number): OwnerAuditItem => ({
  key,
  title: `Title ${key}`,
  status,
  points: 0,
  pointsMax: 10,
  rank,
});

// 2026-12-14 is a Monday.
const MON = "2026-12-14";

describe("India dates", () => {
  it("uses the India day, not UTC", () => {
    expect(istDate(new Date("2026-12-13T19:00:00Z"))).toBe("2026-12-14"); // 00:30 IST
    expect(istDate(new Date("2026-12-13T18:00:00Z"))).toBe("2026-12-13"); // 23:30 IST
  });
  it("knows the weekday and the week", () => {
    expect(weekdayOf(MON)).toBe(1);
    expect(weekdayOf("2026-12-20")).toBe(7);
    expect(weekOf("2026-12-17")).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("plannedKeys", () => {
  it("follows the GBP week", () => {
    expect(plannedKeys(1, true)).toEqual(["day:review-ask", "day:photo", "day:post"]);
    expect(plannedKeys(2, true)).toContain("day:profile-check");
    expect(plannedKeys(3, true)).toContain("day:post");
    expect(plannedKeys(4, true)).toContain("day:fix");
    expect(plannedKeys(4, false)).not.toContain("day:fix");
    expect(plannedKeys(5, true)).toContain("day:post");
    expect(plannedKeys(6, true)).toContain("day:insights");
    expect(plannedKeys(7, true)).toEqual(["day:review-ask", "day:photo"]);
  });
});

describe("dailyTasks", () => {
  const base = { done: new Map<string, string>(), unanswered: 0, reviewPageSlug: "rbh", items: [] };

  it("lists Monday's tasks and treats no waiting reviews as done", () => {
    const r = dailyTasks({ ...base, date: MON });
    expect(r.open.map((t) => t.id)).toEqual(["day:review-ask", "day:photo", "day:post"]);
    expect(r.open[2]!.title).toBe("Post about one product");
    expect(r.completed).toEqual([expect.objectContaining({ id: "day:replies", doneAt: null })]);
  });

  it("asks for replies first when reviews are waiting", () => {
    const r = dailyTasks({ ...base, date: MON, unanswered: 3 });
    expect(r.open[0]).toMatchObject({ id: "day:replies", canMarkDone: false });
    expect(r.open[0]!.title).toContain("3 reviews");
  });

  it("moves ticked tasks to done", () => {
    const done = new Map([["day:photo", "2026-12-14T05:00:00Z"]]);
    const r = dailyTasks({ ...base, date: MON, done });
    expect(r.open.map((t) => t.id)).not.toContain("day:photo");
    expect(r.completed.map((t) => t.id)).toContain("day:photo");
  });

  it("skips asking for a review without a review page", () => {
    const r = dailyTasks({ ...base, date: MON, reviewPageSlug: null });
    expect(r.open.map((t) => t.id)).not.toContain("day:review-ask");
  });

  it("picks the biggest profile fix on Thursday", () => {
    const items = [
      item("photos", "fail", 1),
      item("hours", "warn", 3),
      item("services", "fail", 2),
    ];
    expect(topFix(items)?.key).toBe("services");
    const r = dailyTasks({ ...base, date: "2026-12-17", items });
    const fix = r.open.find((t) => t.id === "day:fix")!;
    expect(fix.title).toBe("Fix one thing: Title services");
    expect(fix.action).toMatchObject({ href: "/home/listing/services" });
    expect(dailyTasks({ ...base, date: "2026-12-17" }).open.map((t) => t.id)).not.toContain(
      "day:fix",
    );
  });

  it("only lets the owner tick what we can't see", () => {
    const r = dailyTasks({ ...base, date: "2026-12-19", unanswered: 1 });
    const can = Object.fromEntries(r.open.map((t) => [t.id, t.canMarkDone]));
    expect(can).toEqual({
      "day:replies": false,
      "day:review-ask": true,
      "day:photo": false,
      "day:insights": true,
    });
  });
});

describe("weekProgress", () => {
  it("counts full days so far", () => {
    const rows = [
      { period: MON, key: "day:review-ask" },
      { period: MON, key: "day:photo" },
      { period: MON, key: "day:post" },
      { period: "2026-12-15", key: "day:photo" },
      { period: "2026-12-15", key: "day:replies" }, // not planned, doesn't count
    ];
    const week = weekProgress({ date: "2026-12-16", rows, hasFix: true, reviewPage: true });
    expect(week[0]).toMatchObject({ done: 3, planned: 3 });
    expect(week[1]).toMatchObject({ done: 1, planned: 3 });
    expect(fullDays(week, "2026-12-16")).toEqual({ full: 1, sofar: 3 });
  });
});

describe("dailyForListingEdit", () => {
  it("ticks the profile check and the fix", () => {
    expect(dailyForListingEdit(["hours"])).toEqual(["day:profile-check", "day:fix"]);
    expect(dailyForListingEdit(["description"])).toEqual(["day:fix"]);
    expect(dailyForListingEdit([])).toEqual([]);
  });
});
