// Self-contained on purpose: `supabase functions deploy` bundles only the functions folder,
// so nothing here may import from src/.

/** Everyone gets the same automatic reminder at this local time: the end of the day. */
export const END_OF_DAY = "21:00";

export interface DueGoal {
  id: string;
  name: string;
  start_date: string; // YYYY-MM-DD
  target_days: number;
  status: string;
  deleted_at: string | null;
}
export interface DueCheckin { goal_id: string; date: string; done: boolean }

const DAY_MS = 86_400_000;
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const addDays = (d: string, n: number) => new Date(utc(d) + n * DAY_MS).toISOString().slice(0, 10);

/** The wall-clock date and minutes-since-midnight at `now` in `timeZone`. */
function localParts(now: Date, timeZone: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}

/**
 * The goals to remind about right now: if the end of the day (END_OF_DAY, local time) passed within the last
 * `windowMinutes`, every goal that is running today and not yet ticked today. Otherwise none.
 */
export function dueReminders<G extends DueGoal>(input: {
  goals: G[]; checkins: DueCheckin[]; now: Date; timeZone: string; windowMinutes: number;
}): G[] {
  const { date: today, minutes } = localParts(input.now, input.timeZone);
  const [h, m] = END_OF_DAY.split(":").map(Number);
  const since = (minutes - (h * 60 + m) + 1440) % 1440; // minutes since the end of the day, wrapping midnight
  if (since >= input.windowMinutes) return [];
  return input.goals.filter((g) => {
    if (g.status !== "active" || g.deleted_at) return false;
    if (today < g.start_date || today > addDays(g.start_date, g.target_days - 1)) return false;
    return !input.checkins.some((c) => c.goal_id === g.id && c.date === today && c.done);
  });
}
