# Habit Tracker — Design

Status: draft for approval. Date: 2026-11-28.

## Intent

A personal habit and goal tracker for one person. They set goals that run for a chosen number of days (N), group them into their own categories, and tick off each day's goals on a Today screen. It also has a plain daily to-do list, per-goal reminders and a percentage-achieved view.

**Why build it:** free apps either cap habits (TickTick free: 5, Habitify free: 3) or wrap them in game features (Habitica), and no free app covers iPhone + Windows with cross-device sync for ~10+ goals. Existing free options were checked first and rejected.

## Goals

- Unlimited goals, each with a name, category, start date, target length N (days) and optional reminder time.
- User-created categories (e.g. Health, Studies, Habits). Not a fixed list.
- Today screen: active goals grouped by category (collapsible), one-tap tick per goal, "Day X of N" and streak.
- Percentage achieved: per goal, per category, and overall.
- Daily to-do list, separate from goals, with rollover.
- Reminders per goal.
- Works on iPhone and Windows, same data on both, usable offline.
- Fast and simple. Opens instantly; no feature that makes it lag.

## Non-goals

- Social features, sharing, multiple users, teams.
- Gamification: avatars, points, rewards, levels.
- Counts, timers, minutes or any measurement. A goal is tick / not tick per day.
- A native iOS app, App Store release, Apple Health.
- Recurring to-dos (that is what goals are for).

## Anti-goals (a failure even if it technically works)

- Laggy or bloated, i.e. recreating what drove the user away from Notion and Habitica.
- Resetting a goal's progress to zero on a missed day.
- Losing data if the phone clears the app's local storage.

## Constraints

- Free to run (free tiers only). The user is on Windows with no Mac, so no native iOS builds.
- iPhone: installed as a home-screen web app (PWA). iOS can evict a web app's local storage when space is low and does no background sync, so the cloud copy is the source of truth and sync happens on app open.
- Web push on iPhone works only after "Add to Home Screen" (iOS 16.4+) and timing is best-effort.
- Free-tier hosting must serve HTTPS (required for PWA install and push).
- Supabase free projects pause after about a week of inactivity. Daily use and the reminder job should prevent this, but the builder should confirm and note it in the README.

## Approaches considered

1. **PWA with a free cloud backend (chosen).** One codebase for iPhone and Windows, free, fastest to build. Reminders via web push, which on iPhone is best-effort.
2. **React Native / Expo app plus web build.** Most reliable reminders (scheduled on the device). Needs Apple's $99/year developer account and cloud builds because there is no Mac. Heavier setup.
3. **Windows-only app.** Simplest but ignores the phone, so it fails the requirement.

The user chose option 1. If push reminders prove unreliable on the iPhone, option 2 is the fallback, and the same backend would carry over.

## Behaviour (decided with the user unless marked "my call")

**Goals and days**
- Day number = calendar days since the start date + 1, capped at N. A goal is active from its start date through day N, then moves to Completed.
- A tick is one yes/no per goal per day.
- **Missed day:** logged and shown as missed; the goal keeps going to day N. The count never restarts. (User approved this default.)
- **Percentage achieved (per goal)** = ticked days ÷ N. Example: 12 ticks on a 30-day goal = 40%.
- **Category and overall percentage** = total ticks ÷ total N across the goals included (active and completed goals in that category, or in all categories). My call: archived goals are excluded.
- **Streak** = consecutive ticked days ending today, or ending yesterday if today is not ticked yet. My call.
- **Past days:** the user may tick or untick any past day of an active goal, so forgetting does not lose data. My call.
- **At day N:** the goal is marked complete with its final percentage. The user can restart it (new run, history kept), extend N, or archive it. My call on the three options.
- **Future start date:** a goal appears on Today only from its start date. My call.
- **Day boundary:** the user's local date, using the device time zone at tick time. Store the local date string with each tick, not a UTC timestamp. My call.

**Daily to-dos**
- Title, date, done flag. They are one-off and not tied to goals.
- Unfinished to-dos roll over to today with a "from <weekday>" label. My call.

**Reminders**
- Optional time per goal. The reminder is sent only if the goal is not yet ticked for that day.
- Each device must grant notification permission and register a push subscription.

**Screens**
- Today: goals grouped by category with collapsible headings and "2 of 4 done" counts, then the to-do list.
- Goal detail: Day X/N, streak, percentage, and a grid of N dots (done / missed / upcoming) where past dots are tappable.
- Goals and categories: create, edit, reorder, archive.
- Progress: percentage per goal, per category and overall.
- Settings: sign-in, notification permission, time zone.

## Architecture (my calls; the builder may swap equivalents)

- **Client:** React + TypeScript on Vite, installable PWA (service worker for offline), simple CSS. No UI framework unless needed.
- **Local storage:** IndexedDB (e.g. Dexie). The UI reads and writes locally first.
- **Cloud:** Supabase (Postgres, auth, row-level security so each row belongs to the signed-in user).
- **Sync:** every row has `updated_at`. On open and on reconnect, push local changes and pull remote ones. Last write wins per row. Deletes are soft (a `deleted_at` column) so they sync. With one person on two devices, conflicts are rare.
- **Auth:** email sign-in via Supabase (magic link or password), single user. Turn off open sign-ups after creating the account, so nobody else can register against the public URL.
- **Reminders:** a scheduled job (Supabase `pg_cron` calling an Edge Function) runs every few minutes, finds goals whose reminder time has passed and which have no tick for the user's local date, and sends Web Push to that user's registered devices. Subscriptions are stored per device.
- **Hosting:** a free static host with HTTPS (e.g. Cloudflare Pages).

## Data model (sketch)

- `categories(id, name, sort, updated_at, deleted_at)`
- `goals(id, category_id, name, start_date, target_days, reminder_time, status, run_of, sort, updated_at, deleted_at)`
- `checkins(goal_id, date, done, updated_at)`, with a unique key on (goal_id, date)
- `todos(id, title, date, done, updated_at, deleted_at)`
- `push_subscriptions(id, device_label, endpoint, keys, time_zone)`

## Success looks like

- Add 10+ goals in at least 3 categories and tick them off on both iPhone and Windows. Changes appear on the other device after sync.
- A phone in airplane mode can still open the app and tick goals; they sync when back online.
- Skipping a day does not reset anything, and the percentage matches ticks ÷ N.
- An evening reminder arrives on the iPhone for an unticked goal and does not arrive for a ticked one.
- Cold start feels instant.

## Visual style (decided by the user)

Neobrutalism: cream background, thick black outlines, hard offset shadows, flat bright colours, heavy uppercase headings. Each category gets its own accent colour (mockup used green, blue, pink; yellow for to-dos and today). Phone: single column with a bottom tab bar (Today / Goals / Progress). Windows: left sidebar, with the to-do list beside the goals. Exact colours, outline thickness and corner radius are the builder's to tune.

## Left to the builder

- Fine-tuning the style above, and whether to add a dark mode.
- Exact library choices within the architecture above.
- Reminder job frequency and retry behaviour.
- Test setup (keep it small: logic for day number, percentage, streak and rollover is the part worth testing).
