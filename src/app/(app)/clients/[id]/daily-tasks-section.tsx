import { DAILY_KEYS, DAILY_LABELS, plannedKeys, weekdayOf, WEEKDAY_NAMES } from "@/lib/owner/daily";
import { dailyRows, lastDays } from "@/lib/owner/tasks";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Team view of the owner's daily tasks for the last 7 days, for profiles the business runs
 * itself. Caller checked access.
 */
export async function DailyTasksSection({ clientId }: { clientId: string }) {
  const supabase = await createSupabaseServerClient();
  const { data: client } = await supabase
    .from("clients")
    .select("owner_name, managed_by")
    .eq("id", clientId)
    .single();
  if (client?.managed_by !== "owner") return null;

  const days = lastDays(7);
  const rows = await dailyRows(clientId, days[0]!, days[6]!);
  const done = new Set(rows.map((r) => `${r.period}|${r.key}`));
  const owner = client.owner_name || "The owner";

  return (
    <section
      aria-labelledby="daily-tasks-h"
      className="border-line bg-surface flex flex-col gap-3 rounded-2xl border p-5"
    >
      <div>
        <h2 id="daily-tasks-h" className="text-lg font-bold">
          Daily tasks, last 7 days
        </h2>
        <p className="text-ink-muted text-sm">
          What {owner} finished from their dashboard each day. ✓ done, ✗ missed, … still open today,
          blank = not planned that day.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th scope="col" className="py-1.5 pr-3 text-left font-medium">
                Task
              </th>
              {days.map((d) => (
                <th scope="col" key={d} className="px-1 py-1.5 text-center font-medium">
                  {WEEKDAY_NAMES[weekdayOf(d) - 1].slice(0, 3)}
                  <span className="text-ink-muted block text-xs font-normal">{d.slice(8)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {DAILY_KEYS.map((key) => (
              <tr key={key}>
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  {DAILY_LABELS[key]}
                </th>
                {days.map((d) => {
                  const ticked = done.has(`${d}|${key}`);
                  const planned = plannedKeys(weekdayOf(d), true).includes(key);
                  return (
                    <td key={d} className="px-1 py-1.5 text-center">
                      {ticked ? (
                        <span className="text-success font-bold">
                          ✓<span className="sr-only"> done</span>
                        </span>
                      ) : planned && d === days[6] ? (
                        <span className="text-ink-muted">
                          …<span className="sr-only"> not done yet today</span>
                        </span>
                      ) : planned ? (
                        <span className="text-danger">
                          ✗<span className="sr-only"> not done</span>
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
