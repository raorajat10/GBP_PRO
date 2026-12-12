import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getLatestAudit } from "@/lib/audit/service";
import { serverEnv } from "@/lib/env";
import type { LocationSnapshot } from "@/lib/gbp/snapshot";
import { getOwnerContext } from "@/lib/owner/context";
import {
  breakdownRows,
  ownerTasks,
  scoreChange,
  teamWorkItems,
  type OwnerAuditItem,
  type OwnerTask,
} from "@/lib/owner/dashboard";
import {
  dailyTasks,
  fullDays,
  istDate,
  topFix,
  weekdayOf,
  WEEKDAY_NAMES,
  weekProgress,
} from "@/lib/owner/daily";
import {
  dailyRowsThisWeek,
  doneThisMonth,
  doneToday,
  managedBy,
  photosThisMonth,
  unansweredReviews,
} from "@/lib/owner/tasks";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ListSkeleton } from "@/components/skeleton";
import { scoreBand } from "@/components/score-badge";
import { ScoreGauge } from "@/components/score-gauge";
import { BreakdownRow } from "@/components/owner/breakdown-row";
import { PostStatusChip } from "@/components/post-status-chip";
import { Empty, fmtDate, NoBusiness, nf, Panel, Pill, Stars } from "@/components/owner/ui";
import { TopCompetitors } from "@/components/owner/top-competitors";
import { ShareReviewLink } from "./share-review-link";
import { markDailyDoneAction, markTaskDoneAction } from "./task-actions";
import { TaskDoneButton } from "./task-done-button";

export const metadata: Metadata = { title: "Home" };

/** The business owner's home: score, what to do, reviews, numbers and posts. */
export default function ClientHomePage() {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <ClientHome />
    </Suspense>
  );
}

const SHOWN_POST_STATUSES = ["pending_approval", "scheduled", "publishing", "published"];

async function ClientHome() {
  const { user, business, location, snapshot } = await getOwnerContext();
  const greeting = (
    <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">
      Namaste{user.fullName ? `, ${user.fullName}` : ""}
    </h1>
  );
  if (!business) {
    return (
      <>
        {greeting}
        <NoBusiness />
      </>
    );
  }

  const reviewSlug = business.status === "active" ? business.slug : null;
  const supabase = await createSupabaseServerClient();
  const [audit, postsResult, mode, done, photosAdded] = await Promise.all([
    location ? getLatestAudit(location.id) : Promise.resolve(null),
    supabase
      .from("posts")
      .select("id, status, body, scheduled_for, published_at, updated_at")
      .eq("client_id", business.id)
      .in("status", SHOWN_POST_STATUSES)
      .order("updated_at", { ascending: false })
      .limit(20),
    managedBy(business.id),
    doneThisMonth(business.id),
    photosThisMonth(business.id),
  ]);
  const posts = postsResult.data ?? [];
  const pendingApprovals = posts.filter((p) => p.status === "pending_approval").length;
  const items: OwnerAuditItem[] = (audit?.items ?? []).map((i) => ({
    key: i.key,
    title: i.title,
    status: i.status,
    points: i.points,
    pointsMax: i.pointsMax,
    rank: i.rank,
    fixText: i.fixText,
  }));
  const tasks = ownerTasks({
    managedBy: mode,
    items,
    pendingApprovals,
    reviewPageSlug: reviewSlug,
    done,
    photosThisMonth: photosAdded,
  });
  const teamWork = mode === "team" ? teamWorkItems(items) : [];

  return (
    <>
      <div>
        {greeting}
        <p className="text-ink-muted">
          {business.name}
          {snapshot?.syncedAt && <>, Google data from {fmtDate(snapshot.syncedAt)}</>}
        </p>
      </div>

      {mode === "owner" && (
        <DailyPanel
          businessId={business.id}
          businessName={business.name}
          reviewSlug={reviewSlug}
          items={items}
        />
      )}

      <section aria-label="Overview" className="grid gap-4 md:grid-cols-3">
        <Panel
          title="Profile score"
          description="Health of your Google profile"
          actions={
            audit ? (
              <Link
                href="/home/insights/score"
                className="text-primary text-sm font-medium hover:underline"
              >
                Full report
              </Link>
            ) : undefined
          }
        >
          {audit ? (
            <div className="flex flex-col items-center gap-2 pt-1">
              <ScoreGauge score={audit.score} />
              <p className={`text-sm font-semibold ${scoreBand(audit.score).text}`}>
                {scoreBand(audit.score).label}
              </p>
              <ScoreTrend score={audit.score} previous={audit.previousScore} />
            </div>
          ) : (
            <Empty>
              {location
                ? "Our team will check your profile soon. Your score will appear here."
                : "Your Google profile score will appear here once our team links your profile."}
            </Empty>
          )}
        </Panel>

        <Panel
          title="Reviews"
          description="What customers say on Google"
          actions={
            snapshot ? (
              <Link
                href="/home/reviews"
                className="text-primary text-sm font-medium hover:underline"
              >
                All reviews
              </Link>
            ) : undefined
          }
        >
          {snapshot ? (
            <dl className="divide-line flex flex-col divide-y">
              <Stat
                label="Average rating"
                value={snapshot.reviews.average != null ? `${snapshot.reviews.average} ★` : "–"}
              />
              <Stat label="Total reviews" value={nf.format(snapshot.reviews.total)} />
              <Stat label="New in last 90 days" value={nf.format(snapshot.reviews.last90Days)} />
              <Stat label="Waiting for a reply" value={nf.format(snapshot.reviews.unanswered)} />
            </dl>
          ) : (
            <Empty>Review numbers appear once your Google profile is linked.</Empty>
          )}
        </Panel>

        <Panel
          title="Customers reached"
          description={
            snapshot?.metrics.days
              ? `Last ${snapshot.metrics.days} days on Google`
              : "From Google Search and Maps"
          }
          actions={
            snapshot?.metrics.days ? (
              <Link
                href="/home/insights/analytics"
                className="text-primary text-sm font-medium hover:underline"
              >
                Analytics
              </Link>
            ) : undefined
          }
        >
          {snapshot?.metrics.days ? (
            <dl className="divide-line flex flex-col divide-y">
              <Stat label="Profile views" value={nf.format(snapshot.metrics.impressions)} />
              <Stat label="Calls" value={nf.format(snapshot.metrics.calls)} />
              <Stat
                label="Direction requests"
                value={nf.format(snapshot.metrics.directionRequests)}
              />
              <Stat label="Website clicks" value={nf.format(snapshot.metrics.websiteClicks)} />
            </dl>
          ) : (
            <Empty>Visit numbers appear once Google has data for your profile.</Empty>
          )}
        </Panel>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel
          id="focus"
          title={mode === "owner" ? "Profile fixes this month" : "Your tasks"}
          description={
            mode === "owner"
              ? "What your profile needs this month, biggest win first"
              : "Small things only you can do"
          }
        >
          {tasks.open.length ? (
            <ul className="flex flex-col gap-3">
              {tasks.open.map((t) => (
                <TaskCard
                  key={t.id}
                  task={t}
                  businessName={business.name}
                  progressNote="this month"
                  done={
                    t.canMarkDone ? (
                      <TaskDoneButton action={markTaskDoneAction.bind(null, t.id)} />
                    ) : null
                  }
                />
              ))}
            </ul>
          ) : (
            <Empty>
              {tasks.completed.length
                ? "All done for this month. Well done!"
                : mode === "owner"
                  ? "Nothing needs fixing right now."
                  : "Nothing needs you right now. We'll message you on WhatsApp."}
            </Empty>
          )}

          {tasks.completed.length > 0 && (
            <div className="border-line border-t pt-4">
              <p className="text-ink-muted text-sm font-medium">Completed this month:</p>
              <ul className="mt-2 flex flex-col gap-2 text-sm">
                {tasks.completed.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2">
                    <span
                      className="bg-success/10 text-success inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                      aria-hidden="true"
                    >
                      ✓
                    </span>
                    <span className="text-ink-muted line-through">{c.title}</span>
                    <Pill tone="success">Completed {fmtDate(c.doneAt)}</Pill>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {teamWork.length > 0 && (
            <div className="border-line border-t pt-4">
              <p className="text-ink-muted text-sm font-medium">Our team is working on:</p>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                {teamWork.map((i) => (
                  <li key={i.key} className="flex items-center gap-2">
                    <span className="bg-accent size-1.5 shrink-0 rounded-full" aria-hidden="true" />
                    {i.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel id="score" title="Score breakdown" description="Points in each area">
          {items.length ? (
            <ul className="flex flex-col gap-3">
              {breakdownRows(items).map((i) => (
                <BreakdownRow key={i.key} item={i} />
              ))}
            </ul>
          ) : (
            <Empty>The breakdown appears after our first check of your profile.</Empty>
          )}
        </Panel>
      </div>

      {location && <TopCompetitors locationId={location.id} businessName={business.name} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel id="reviews" title="Recent reviews" description="Newest on your Google profile">
          <RecentReviews snapshot={snapshot} />
        </Panel>

        <Panel
          id="posts"
          title="Posts"
          description="Updates we publish on your profile"
          actions={
            <Link
              href="/home/grow/posts"
              className="text-primary text-sm font-medium hover:underline"
            >
              All posts
            </Link>
          }
        >
          {posts.length ? (
            <ul className="divide-line flex flex-col divide-y">
              {posts.slice(0, 5).map((p) => (
                <li key={p.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <PostStatusChip status={p.status} />
                    <span className="text-ink-muted text-xs">{postDate(p)}</span>
                  </div>
                  <p className="line-clamp-2 text-sm">{p.body || "(no text)"}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Posts our team prepares for you will show up here.</Empty>
          )}
        </Panel>
      </div>
    </>
  );
}

function postDate(p: {
  status: string;
  scheduled_for: string | null;
  published_at: string | null;
  updated_at: string;
}) {
  if (p.status === "published" && p.published_at) return `Live since ${fmtDate(p.published_at)}`;
  if (p.scheduled_for) return `Goes live ${fmtDate(p.scheduled_for)}`;
  return `Sent ${fmtDate(p.updated_at)}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-sm">{label}</dt>
      <dd className="text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function ScoreTrend({ score, previous }: { score: number; previous: number | null }) {
  const change = scoreChange(score, previous);
  if (!change) return <p className="text-ink-muted text-xs">First check of your profile</p>;
  const style =
    change.delta > 0
      ? "bg-success/10 text-success"
      : change.delta < 0
        ? "bg-danger/10 text-danger"
        : "bg-paper text-ink-muted";
  return (
    <p className={`rounded-full px-3 py-1 text-xs font-semibold ${style}`}>
      <span aria-hidden="true">{change.delta > 0 ? "▲ " : change.delta < 0 ? "▼ " : ""}</span>
      {change.label}
    </p>
  );
}

function RecentReviews({ snapshot }: { snapshot: LocationSnapshot | null }) {
  if (!snapshot) return <Empty>Your latest Google reviews will appear here.</Empty>;
  const recent = snapshot.reviews.recent;
  if (!recent) {
    return <Empty>Your latest reviews will appear after our next update of your profile.</Empty>;
  }
  if (!recent.length) {
    return <Empty>No reviews yet. Share your review page to get the first one.</Empty>;
  }
  return (
    <ul className="divide-line flex flex-col divide-y">
      {recent.map((r) => (
        <li
          key={`${r.createTime}-${r.reviewer}`}
          className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              <span className="font-semibold">{r.reviewer}</span>
              <span className="text-ink-muted">, {fmtDate(r.createTime)}</span>
            </p>
            <Stars rating={r.starRating} />
          </div>
          {r.comment && <p className="text-ink-muted line-clamp-2 text-sm">{r.comment}</p>}
          <p className={`text-xs font-semibold ${r.replied ? "text-success" : "text-ink-muted"}`}>
            {r.replied ? "Replied" : "Reply on the way"}
          </p>
        </li>
      ))}
    </ul>
  );
}

function TaskCard({
  task: t,
  businessName,
  progressNote,
  done,
}: {
  task: OwnerTask;
  businessName: string;
  progressNote: string;
  done: React.ReactNode;
}) {
  return (
    <li className="border-line rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{t.title}</p>
        <Pill tone="primary">{t.tag}</Pill>
      </div>
      <p className="text-ink-muted mt-1 text-sm">{t.why}</p>
      {t.progress && (
        <div className="mt-3 flex items-center gap-3">
          <div
            className="bg-paper h-2 flex-1 overflow-hidden rounded-full"
            role="progressbar"
            aria-label={`${t.progress.done} of ${t.progress.target} done ${progressNote}`}
            aria-valuemin={0}
            aria-valuemax={t.progress.target}
            aria-valuenow={t.progress.done}
          >
            <div
              className="bg-primary h-full rounded-full"
              style={{ width: `${(t.progress.done / t.progress.target) * 100}%` }}
            />
          </div>
          <span className="text-ink-muted text-xs tabular-nums">
            {t.progress.done} of {t.progress.target} {progressNote}
          </span>
        </div>
      )}
      {t.action?.kind === "share-review-page" && (
        <div className="mt-3">
          <ShareReviewLink
            slug={t.action.slug}
            businessName={businessName}
            appUrl={serverEnv().APP_URL}
          />
        </div>
      )}
      {(t.action?.kind === "link" || done) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {t.action?.kind === "link" && (
            <Link
              href={t.action.href}
              className="bg-primary text-primary-ink rounded-lg px-3 py-1.5 text-sm font-semibold"
            >
              {t.action.label}
            </Link>
          )}
          {done}
        </div>
      )}
    </li>
  );
}

function DoneTick() {
  return (
    <span
      className="bg-success/10 text-success inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold"
      aria-hidden="true"
    >
      ✓
    </span>
  );
}

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
});

/** Today's tasks for a business that runs its own profile, with how the week is going. */
async function DailyPanel({
  businessId,
  businessName,
  reviewSlug,
  items,
}: {
  businessId: string;
  businessName: string;
  reviewSlug: string | null;
  items: OwnerAuditItem[];
}) {
  const today = istDate();
  const [done, unanswered, rows] = await Promise.all([
    doneToday(businessId),
    unansweredReviews(businessId),
    dailyRowsThisWeek(businessId),
  ]);
  const daily = dailyTasks({ date: today, done, unanswered, reviewPageSlug: reviewSlug, items });
  const week = weekProgress({
    date: today,
    rows,
    hasFix: topFix(items) != null,
    reviewPage: reviewSlug != null,
  });
  const { full, sofar } = fullDays(week, today);
  const dayName = WEEKDAY_NAMES[weekdayOf(today) - 1];

  return (
    <Panel
      id="today"
      title={`Today's tasks · ${dayName}`}
      description="About 10 minutes a day keeps your Google profile active"
      actions={
        <Pill tone={full === sofar ? "success" : "muted"}>
          This week: {full} of {sofar} {sofar === 1 ? "day" : "days"} done
        </Pill>
      }
    >
      <ol className="flex gap-1.5" aria-label="This week, Monday to Sunday">
        {week.map((d) => {
          const complete = d.planned > 0 && d.done >= d.planned;
          const future = d.date > today;
          const style = complete
            ? "bg-success text-white"
            : future
              ? "bg-paper text-ink-muted"
              : d.done > 0
                ? "bg-accent/15 text-ink"
                : "bg-paper text-ink";
          return (
            <li
              key={d.date}
              className={`flex flex-1 flex-col items-center rounded-lg px-1 py-1.5 text-xs ${style} ${d.date === today ? "ring-primary ring-2" : ""}`}
            >
              <span className="font-semibold">{WEEKDAY_NAMES[d.weekday - 1].slice(0, 3)}</span>
              <span className="tabular-nums">
                {future ? "–" : `${d.done}/${d.planned}`}
                <span className="sr-only">
                  {future ? " not yet" : ` tasks done${complete ? ", complete" : ""}`}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      {daily.open.length ? (
        <ul className="flex flex-col gap-3">
          {daily.open.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              businessName={businessName}
              progressNote="today"
              done={
                t.canMarkDone ? (
                  <TaskDoneButton action={markDailyDoneAction.bind(null, t.id)} />
                ) : null
              }
            />
          ))}
        </ul>
      ) : (
        <Empty>All of today&apos;s tasks are done. See you tomorrow!</Empty>
      )}

      {daily.completed.length > 0 && (
        <div className="border-line border-t pt-4">
          <p className="text-ink-muted text-sm font-medium">Done today:</p>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {daily.completed.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2">
                <DoneTick />
                <span className="text-ink-muted line-through">{c.title}</span>
                {c.doneAt && <Pill tone="success">{timeFmt.format(new Date(c.doneAt))}</Pill>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
