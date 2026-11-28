# Habit Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A personal habit tracker (N-day goals in user-made categories, Today checklist, daily to-dos, reminders, percentages) that runs as an installable web app on iPhone and Windows with cloud sync.

**Architecture:** Local-first PWA. The UI reads and writes IndexedDB (Dexie); a sync step pushes and pulls rows against Supabase (last write wins per row, soft deletes). Pure logic (dates, progress, rollover, reminder selection) lives in small tested modules. Reminders are Web Push sent by a scheduled Supabase Edge Function.

**Tech Stack:** Vite + React + TypeScript, Vitest + Testing Library + fake-indexeddb, Dexie + dexie-react-hooks, vite-plugin-pwa (injectManifest), Supabase (Postgres, Auth, RLS, Edge Functions, pg_cron/pg_net), `web-push`, Cloudflare Pages. No date library, no UI framework.

**Spec:** `docs/superpowers/specs/2026-11-28-habit-tracker-design.md`

## Global Constraints

- Free tiers only; no paid service. No Mac, so no native iOS build.
- iPhone runs it as a home-screen PWA; the cloud copy is the source of truth because iOS can evict local storage. Sync runs on app open, on `online`, and after writes (no background sync).
- Dates are local-date strings `YYYY-MM-DD` stored at tick time (device time zone); never store a UTC instant for a tick.
- A missed day is logged and the goal keeps going; the count never restarts.
- Goal percentage = ticked days ÷ N, rounded to an integer. Category/overall = total ticks ÷ total N over non-archived, non-deleted goals.
- A goal is a yes/no tick per day. No counts, timers, rewards or social features.
- Every synced row has `updated_at` (ISO UTC string); deletes are soft (`deleted_at`); last write wins.
- Style: neobrutalism (cream background, thick black outlines, hard offset shadows, flat bright colours, heavy uppercase headings; per-category accent colour). Phone: bottom tabs Today / Goals / Progress. Windows: left sidebar, to-dos beside goals.
- Open sign-ups must be turned off after the account exists. Supabase free projects pause after about a week idle; note this in the README.

## Review Focus

Inputs the spec implies that no feature task would otherwise test, most likely first:

1. Zero goals (or a category with none): percentages must be 0, not `NaN`. Tested in Task 2.
2. Ticks dated outside a goal's range (before start or after day N): ignored by percent and streak. Tested in Task 2.
3. `target_days = 1`: day number, completion and percent behave on the single day. Tested in Task 2.
4. Same row edited on two devices, and edit vs delete: later `updated_at` wins and a soft-deleted row is never resurrected by an older copy. Tested in Task 6.
5. Extending a goal to a value not above its current N: rejected, since it would silently lower the percentage. Tested in Task 4.

## File Structure

```
package.json, vite.config.ts, tsconfig*.json, index.html, .env.example
src/
  main.tsx, App.tsx              shell, routing, auth gate, sync triggers
  styles.css                     neobrutalism tokens + components
  sw.ts                          service worker (precache, push)
  lib/dates.ts                   local date helpers
  lib/progress.ts                day number, percent, streak, missed, groups
  lib/rollover.ts                to-dos shown today
  db/schema.ts                   row types
  db/local.ts                    Dexie instance (HabitDb)
  db/repo.ts                     all writes (stamp updated_at, soft delete)
  sync/sync.ts                   syncNow(db, remote)
  sync/remote.ts                 Supabase adapter implementing Remote
  push/subscribe.ts              notification permission + subscription
  ui/Today.tsx, GoalDetail.tsx, Goals.tsx, Progress.tsx, Settings.tsx, AuthGate.tsx
supabase/
  migrations/0001_init.sql
  functions/_shared/due.ts       pure reminder selection (tested by Vitest)
  functions/send-reminders/index.ts
tests/                           mirrors src/ and supabase/functions/_shared
```

---

### Task 1: Scaffold and date helpers

**Files:**
- Create: project scaffold (Vite react-ts template into this folder; accept "ignore files and continue" so `docs/` and `.gitignore` stay), `src/lib/dates.ts`, `tests/lib/dates.test.ts`
- Modify: `package.json` (add `"test": "vitest run"`), `.gitignore` (add `node_modules`, `dist`, `.env`)

**Interfaces:**
- Produces: `type ISODate = string`; `localDate(d?: Date): ISODate`; `addDays(d: ISODate, n: number): ISODate`; `daysBetween(a: ISODate, b: ISODate): number` (= b − a)

- [ ] **Step 1: Scaffold and install** — run `npm create vite@latest . -- --template react-ts`, then `npm i` and `npm i -D vitest jsdom @testing-library/react @testing-library/user-event fake-indexeddb`. Configure Vitest with `environment: "jsdom"` in `vite.config.ts`.
- [ ] **Step 2: Write the failing test**

```ts
expect(addDays("2026-11-28", 3)).toBe("2026-12-01");
expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
expect(daysBetween("2026-11-09", "2026-11-28")).toBe(19);
expect(localDate(new Date(2026, 10, 28, 23, 59))).toBe("2026-11-28"); // local, not UTC
```

- [ ] **Step 3: Run `npm test`.** Expected: FAIL (module missing).
- [ ] **Step 4: Implement `dates.ts`.** Do day arithmetic through `Date.UTC` so DST never shifts a result; `localDate` reads local getters.
- [ ] **Step 5: Run `npm test`.** Expected: PASS.
- [ ] **Step 6: Commit** `git add -A && git commit -m "chore: scaffold app and date helpers"`

### Task 2: Progress logic

**Files:**
- Create: `src/db/schema.ts`, `src/lib/progress.ts`, `tests/lib/progress.test.ts`

**Interfaces:**
- Produces (`schema.ts`):
  - `Category {id; name; sort: number; updated_at: string; deleted_at: string|null}`
  - `Goal {id; category_id; name; start_date: ISODate; target_days: number; reminder_time: string|null /* "HH:mm" */; status: "active"|"archived"; run_of: string|null; sort: number; updated_at; deleted_at}`
  - `Checkin {goal_id; date: ISODate; done: boolean; updated_at}`
  - `Todo {id; title; date: ISODate; done: boolean; updated_at; deleted_at}`
- Produces (`progress.ts`; "range" = `start_date` … `start_date + target_days − 1`):
  - `dayNumber(g, today): number` — 0 before start, capped at `target_days`
  - `isCompleted(g, today): boolean` — today is after the range
  - `activeOn(g, today): boolean` — status `active`, not deleted, today ≥ start, not completed
  - `tickedCount(g, checkins): number` — `done` check-ins inside the range only
  - `missedDates(g, checkins, today): ISODate[]` — range days before today with no done check-in (today is never missed)
  - `goalPercent(g, checkins): number`
  - `streak(g, checkins, today): number` — consecutive done days ending today, or yesterday if today is unticked
  - `groupPercent(goals, checkins): number` — total ticks ÷ total N, excluding archived/deleted; 0 for no goals

- [ ] **Step 1: Write the failing tests** (goal `G = {start_date:"2026-11-09", target_days:90}`):

```ts
expect(dayNumber(G, "2026-11-28")).toBe(20);
expect(dayNumber(G, "2026-11-08")).toBe(0);
expect(dayNumber(G, "2027-06-01")).toBe(90);
const ONE = { ...G, target_days: 1 };
expect(dayNumber(ONE, "2026-11-09")).toBe(1);
expect(isCompleted(ONE, "2026-11-10")).toBe(true);
expect(goalPercent({ ...G, target_days: 30 }, twelveTicksInRange)).toBe(40);
expect(goalPercent(G, [tick("2026-11-01"), tick("2027-03-01"), notDone("2026-11-10")])).toBe(0); // outside range / not done
expect(missedDates(G, [tick("2026-11-09"), tick("2026-11-11")], "2026-11-12")).toEqual(["2026-11-10"]);
expect(streak(G, ticksThrough("2026-11-27"), "2026-11-28")).toBe(19); // today unticked still counts
expect(streak(G, gapAt("2026-11-25"), "2026-11-28")).toBe(2);
expect(groupPercent([], [])).toBe(0);
expect(groupPercent([g30With15, g60With15], all)).toBe(33); // 30/90
expect(groupPercent([g30With15, archivedGoal], all)).toBe(50);
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `schema.ts` and `progress.ts`** with the signatures above. Round percentages with `Math.round`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: progress logic`

### Task 3: To-do rollover

**Files:**
- Create: `src/lib/rollover.ts`, `tests/lib/rollover.test.ts`

**Interfaces:**
- Consumes: `Todo`, `ISODate`
- Produces: `todosForToday(todos: Todo[], today: ISODate): { todo: Todo; fromDate: ISODate | null }[]` — today's to-dos (`fromDate: null`) plus earlier unfinished ones (`fromDate` = their date); excludes deleted and earlier done ones; earlier items first, oldest first.

- [ ] **Step 1: Write the failing test:** items `done@Fri`, `open@Fri`, `deleted@Fri`, `open@Sat(today)`, `done@Sat`, `open@Sun(future)` → result is `[open@Fri(from Fri), open@Sat, done@Sat]`.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `todosForToday`.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: to-do rollover`

### Task 4: Local database and writes

**Files:**
- Create: `src/db/local.ts`, `src/db/repo.ts`, `tests/db/repo.test.ts`
- Install: `npm i dexie dexie-react-hooks`

**Interfaces:**
- Consumes: schema types, `localDate`
- Produces:
  - `class HabitDb extends Dexie` with tables `categories`, `goals`, `checkins` (primary key `[goal_id+date]`), `todos`; `export const db = new HabitDb()`; constructor takes an optional name so tests use a fresh DB.
  - `repo.ts` (all take the `HabitDb` as first argument and stamp `updated_at = new Date().toISOString()`):
    `addCategory(db, name): Promise<Category>`, `addGoal(db, input: {category_id; name; start_date; target_days; reminder_time?: string|null}): Promise<Goal>`, `setCheckin(db, goal_id, date, done): Promise<void>` (upsert), `addTodo(db, title, date): Promise<Todo>`, `setTodoDone(db, id, done)`, `softDelete(db, table: "categories"|"goals"|"todos", id)`, `extendGoal(db, id, newTarget): Promise<void>` (throws if `newTarget <= current`), `archiveGoal(db, id)`, `restartGoal(db, id, today): Promise<Goal>` (new goal, same name/category/target/reminder, `start_date = today`, `run_of = id`; old goal kept)

- [ ] **Step 1: Write the failing tests** (`import "fake-indexeddb/auto"`, new `HabitDb` per test):

```ts
const g = await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
expect(g.updated_at).toMatch(/^\d{4}-\d\d-\d\dT/);
await setCheckin(db, g.id, "2026-11-26", true); await setCheckin(db, g.id, "2026-11-26", false);
expect(await db.checkins.count()).toBe(1);              // upsert, not duplicate
await softDelete(db, "goals", g.id);
expect((await db.goals.get(g.id))!.deleted_at).not.toBeNull(); // row kept for sync
await expect(extendGoal(db, g.id, 60)).rejects.toThrow();      // Review Focus 5
await extendGoal(db, g.id, 90); expect((await db.goals.get(g.id))!.target_days).toBe(90);
const r = await restartGoal(db, g.id, "2026-12-01");
expect(r.run_of).toBe(g.id); expect(r.start_date).toBe("2026-12-01");
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `local.ts` and `repo.ts`.** IDs via `crypto.randomUUID()`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: local database and write functions`

### Task 5: Supabase project and schema

**Files:**
- Create: `supabase/migrations/0001_init.sql`

**Interfaces:**
- Produces: tables `categories`, `goals`, `checkins` (PK `(goal_id, date)`), `todos`, `push_subscriptions(id, endpoint unique, p256dh, auth, device_label, time_zone)`, each with `user_id uuid not null default auth.uid()` and row-level security `user_id = auth.uid()` for all operations. Column names match the local types exactly.

- [ ] **Step 1: Create a free Supabase project** (dashboard), note the project URL and anon key into `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and a committed `.env.example` with empty values. Create the one user account (email + password).
- [ ] **Step 2: Write `0001_init.sql`** (tables, RLS policies, `enable row level security`). Docker is not used: apply it by pasting into the dashboard SQL editor.
- [ ] **Step 3: Verify RLS blocks anonymous access:** `curl "$URL/rest/v1/goals?select=*" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"` — Expected: `[]` (or a 401), never rows.
- [ ] **Step 4: Turn off open sign-ups** in Auth settings.
- [ ] **Step 5: Commit** `feat: supabase schema with RLS`

### Task 6: Sync engine

**Files:**
- Create: `src/sync/sync.ts`, `tests/sync/sync.test.ts`

**Interfaces:**
- Consumes: `HabitDb`, schema types
- Produces: `interface Snapshot { categories: Category[]; goals: Goal[]; checkins: Checkin[]; todos: Todo[] }`; `interface Remote { pull(): Promise<Snapshot>; push(s: Snapshot): Promise<void> }`; `syncNow(db: HabitDb, remote: Remote): Promise<void>` — pulls everything, merges per row by key (`id`, or `goal_id+date` for check-ins) with the later `updated_at` winning, writes remote-newer rows locally, pushes local-newer or missing rows. A newer soft-deleted copy is just a row with `deleted_at`, so it wins like any other.
- `// ponytail: full pull each sync; personal data is tiny. Switch to an updated_at cursor if a pull gets slow.`

- [ ] **Step 1: Write the failing tests** with an in-memory fake `Remote`:

```ts
// local-only row is pushed; remote-only row is pulled
// same goal on both sides: later updated_at wins in both places
// remote copy deleted_at set and newer than local edit -> local becomes deleted
// local copy deleted and newer than remote edit -> remote becomes deleted; older remote copy never resurrects it   (Review Focus 4)
// second syncNow with nothing changed -> fake.push called with empty snapshot
// remote.pull rejects (offline) -> syncNow rejects, local rows untouched
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `syncNow`.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: sync engine`

### Task 7: App shell, auth, theme, sync wiring

**Files:**
- Create: `src/sync/remote.ts`, `src/ui/AuthGate.tsx`, `src/ui/Settings.tsx`, `src/styles.css`
- Modify: `src/App.tsx`, `src/main.tsx`
- Install: `npm i @supabase/supabase-js react-router-dom`

**Interfaces:**
- Consumes: `Remote`, `syncNow`, `db`
- Produces: `createSupabaseRemote(client): Remote` (adds nothing client-side for `user_id`; the column default and RLS handle it); `<AuthGate>` (email + password sign-in; shows children when a session exists — password, not magic link, because a magic link opens Safari instead of the installed iPhone app and the session would land in the wrong place); routes `/` Today, `/goals`, `/goals/:id`, `/progress`, `/settings`; layout switches at `min-width: 800px` from bottom tabs to a left sidebar; `useSync()` triggers `syncNow` on mount, on `online`, and 2 s after local writes; CSS custom properties for ink/cream/yellow/green/blue/pink/red, 3px borders, 6px hard shadows.

- [ ] **Step 1: Implement the shell, AuthGate, remote adapter and sync triggers.** Settings shows signed-in email, the device time zone (read-only), "Sync now", sign out.
- [ ] **Step 2: Verify** `npm run dev`: signing in works, wrong password shows an error, signed out shows only the sign-in form, and resizing across 800 px swaps tabs for the sidebar.
- [ ] **Step 3: Commit** `feat: app shell, auth and sync wiring`

### Task 8: Today screen

**Files:**
- Create: `src/ui/Today.tsx`, `tests/ui/Today.test.tsx`

**Interfaces:**
- Consumes: `activeOn`, `dayNumber`, `goalPercent`, `streak`, `groupPercent`, `todosForToday`, `setCheckin`, `addTodo`, `setTodoDone`, `useLiveQuery`
- Produces: `<Today today={ISODate} />` — goals grouped under category headings (collapsible, "done/total" count, category accent colour); each row has a tick box, "Day X of N · P% · 🔥 streak" and a 🔔 time when a reminder is set; header shows done count and overall percent; to-do list below (beside on wide screens) with an add field and "from <weekday>" tags.

- [ ] **Step 1: Write the failing test:** seed one category with two active goals (and one not yet started); render `<Today today="2026-11-28" />`; assert the future goal is absent, clicking the first box writes a `done: true` check-in for `2026-11-28`, and the header reads "1 / 2 done".
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `Today.tsx`.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Verify visually** against the neobrutalist mockup in the browser at phone and desktop widths.
- [ ] **Step 6: Commit** `feat: today screen`

### Task 9: Goals, categories and goal detail

**Files:**
- Create: `src/ui/Goals.tsx`, `src/ui/GoalDetail.tsx`

**Interfaces:**
- Consumes: repo functions from Task 4, progress functions from Task 2
- Produces: `<Goals />` (lists goals by category, Completed and Archived sections, create/rename/delete categories, "New goal" form with name, category, start date default today, N, optional reminder time); `<GoalDetail />` (percent, "Day X of N · ticked · missed · streak", a grid of N cells coloured ticked/missed/today/upcoming where past and today cells toggle a check-in; edit name/reminder; Extend, Restart and Archive buttons; Restart and Extend appear once the goal is completed or active respectively)

- [ ] **Step 1: Implement both screens.**
- [ ] **Step 2: Verify in the browser:** create 3 categories and a 30-day goal started 5 days ago; the grid shows 4 red/green past cells, today highlighted, the rest upcoming; tapping a past red cell turns it green and the percent rises; Extend to 30 shows an error, to 45 works; Restart after completion creates a new goal and keeps the old one under Completed.
- [ ] **Step 3: Commit** `feat: goals, categories and goal detail`

### Task 10: Progress screen

**Files:**
- Create: `src/ui/Progress.tsx`

**Interfaces:**
- Consumes: `groupPercent`, `goalPercent`
- Produces: `<Progress />` — overall percent, one bar per category (accent colour), one row per goal, finished goals marked "DONE" at their final percent.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** with the Task 9 data: with no goals the screen shows 0%, not `NaN`; numbers match a hand calculation of ticks ÷ N.
- [ ] **Step 3: Commit** `feat: progress screen`

### Task 11: Installable and offline

**Files:**
- Create: `src/sw.ts`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`
- Modify: `vite.config.ts` (vite-plugin-pwa, `strategies: "injectManifest"`, manifest name "Habits", `display: "standalone"`, cream theme colour), `index.html` (apple meta tags)
- Install: `npm i -D vite-plugin-pwa workbox-precaching`

**Interfaces:**
- Produces: a service worker that precaches the build; the app loads and works with the network off.

- [ ] **Step 1: Configure the plugin and write `sw.ts`** (`precacheAndRoute(self.__WB_MANIFEST)`).
- [ ] **Step 2: Verify** `npm run build && npm run preview`: in Chrome DevTools set Offline, reload — the app still loads, ticks save and show; the install prompt/icon appears in Edge or Chrome.
- [ ] **Step 3: Commit** `feat: installable offline PWA`

### Task 12: Reminders

**Files:**
- Create: `supabase/functions/_shared/due.ts`, `tests/functions/due.test.ts`, `supabase/functions/send-reminders/index.ts`, `src/push/subscribe.ts`
- Modify: `src/sw.ts` (push + click handlers), `src/ui/Settings.tsx` (Enable notifications button)

**Interfaces:**
- Consumes: `Goal`, `Checkin`, `activeOn`, `localDate`
- Produces: `dueReminders(input: { goals: Goal[]; checkins: Checkin[]; now: Date; timeZone: string; windowMinutes: number }): Goal[]` — goals active on the user's local date whose `reminder_time` is in `(now − windowMinutes, now]` in `timeZone` and that have no done check-in for that local date. `subscribeToPush(): Promise<void>` asks permission, subscribes with `VITE_VAPID_PUBLIC_KEY`, and upserts into `push_subscriptions` with the device time zone. The Edge Function (every 5 min) loads goals, check-ins and subscriptions with the service role, calls `dueReminders` with `windowMinutes: 5`, and sends a Web Push per due goal; it rejects requests lacking the `x-cron-secret` header and deletes subscriptions that return 404/410.

- [ ] **Step 1: Write the failing test** for `dueReminders` (goal with reminder `21:00`, time zone `Asia/Kolkata`):

```ts
expect(due({ now: utc("2026-11-28T15:31:00Z"), ...unticked })).toHaveLength(1); // 21:01 IST, inside window
expect(due({ now: utc("2026-11-28T15:40:00Z"), ...unticked })).toHaveLength(0); // outside window
expect(due({ now: utc("2026-11-28T15:31:00Z"), ...tickedToday })).toHaveLength(0); // already ticked
expect(due({ now: utc("2026-11-28T15:31:00Z"), goals: [completedGoal] })).toHaveLength(0);
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `due.ts`** with `Intl.DateTimeFormat` for local time and date in the given zone.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Implement the Edge Function, `subscribe.ts`, the SW handlers and the Settings button.** Generate keys with `npx web-push generate-vapid-keys`; put the public key in `.env`, and the private key plus a random `CRON_SECRET` in function secrets. Deploy with `supabase functions deploy send-reminders --use-api` (no Docker). Schedule with `pg_cron` + `pg_net` every 5 minutes calling the function URL with the secret header.
- [ ] **Step 6: Verify end to end:** enable notifications on Windows, set a reminder 3 minutes ahead on an unticked goal — a notification arrives; tick the goal and repeat — none arrives. The iPhone check waits for Task 13.
- [ ] **Step 7: Commit** `feat: push reminders`

### Task 13: Deploy and acceptance

**Files:**
- Create: `README.md`

- [ ] **Step 1: Deploy** to Cloudflare Pages from the git repo (this needs the repo pushed to GitHub, which the user must approve first) (build `npm run build`, output `dist`) with the three `VITE_` env vars.
- [ ] **Step 2: Write the README:** setup, env vars, how to add to the iPhone home screen (Safari → Share → Add to Home Screen, then allow notifications inside the installed app), and the Supabase 7-day inactivity pause.
- [ ] **Step 3: Run the spec's acceptance checks and record results in the README:**
  - 10+ goals in at least 3 categories ticked on iPhone appear on Windows after sync, and the reverse.
  - Phone in airplane mode opens the app and ticks a goal; it syncs when back online.
  - Skipping a day changes nothing about the count; percentage equals ticks ÷ N.
  - An evening reminder arrives on the iPhone for an unticked goal and not for a ticked one.
  - Cold start feels instant.
- [ ] **Step 4: Commit** `docs: readme and acceptance results`
