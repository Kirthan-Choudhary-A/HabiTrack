# HabiTrack

A personal habit tracker: goals that run for N days, grouped into your own categories, a Today checklist, a daily to-do list, an automatic end-of-day reminder and progress percentages. Neobrutalist style. Works offline and runs on Windows as an installable web app (Edge or Chrome).


## Run it

```
npm install
npm run dev        # http://localhost:5173
npm test           # unit + component tests
npm run build      # production build into dist/
```

With no `.env`, the app runs **local-only**: everything is stored in the browser (IndexedDB) and nothing syncs. Copy `.env.example` to `.env` and fill it in to turn on sync and sign-in.

## How it behaves

- **Percentage** = ticked days ÷ N (rounded). Category and overall = total ticks ÷ total N over non-archived goals.
- **Missed day**: logged and shown red; the goal keeps going. Nothing ever restarts.
- **Only today can be changed.** A finished day is view-only: you can look at it (ticks, notes, to-dos) from Today with ◀, but nothing on it can be ticked, unticked or edited. Future days accept to-dos and notes only.
- **At day N** a goal moves to Completed. Restart it (new run, history kept), or archive it. Extend while it is running (the new target must be larger).
- **To-dos** belong to the day they were made for. An unfinished one stays on its own day and is not carried into the next one.
- **Category views and delete**: on Goals, the **All / Health / Studies…** tabs show one category's goals at a time (new goals start in the open category). Every goal can be edited (opens its page) or deleted from the list or its own page; a whole category can be deleted together with its goals. Deleting asks first and syncs like any other change.
- **Notes**: every goal has a note for each day. On Today tap the 📝 Note button on a goal to write that day's note (it saves when you click away and stays shown under the goal). Notes don't affect ticks or percentages.
- **Day note**: Today (and any other day you switch to) has a "Notes" box at the bottom for anything important about that day, separate from the per-goal notes. It saves when you click away.
- **Planning ahead**: on Today, the ◀ ▶ buttons and the date box switch to another day. Tomorrow shows the goals that start or run then; you can add to-dos (they belong to that day) and write notes for it. Ticking is disabled for future days and opens on the day. Goals opened from a link with `?start=YYYY-MM-DD` start on that day.
- **Mini view** (Windows, wide screens): the "Mini view" button on Today opens a small always-on-top window (Edge/Chrome floating window, or a plain popup if the browser refuses) showing today's goals and to-dos. Ticks there and in the main window update each other live. Press the button again, or close the window, to dismiss it. The main app tab must stay open.

## Install on Windows

Open the hosted site in **Edge** (or Chrome) and choose **Settings and more (…) → Apps → Install this site as an app** (Chrome: the install icon in the address bar). It then opens in its own window, works offline, and you can pin it to the taskbar. In the app open **Settings → Enable notifications** and allow them; the end-of-day reminder arrives as a Windows notification. The browser must be running (Edge keeps running in the background by default) and Windows Focus assist / Do not disturb can hold notifications back.

This project targets Windows only; there is no iPhone setup.

## Cloud sync and reminders (Supabase)

Not wired up yet. Setup, in order:

1. Create a free Supabase project. Put the project URL and anon key in `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
2. Run `supabase/migrations/0001_init.sql` in the dashboard SQL editor. Create your user (email + password) under Authentication, then **turn off public sign-ups**.
3. Reminders: `npx web-push generate-vapid-keys`, put the public key in `.env` as `VITE_VAPID_PUBLIC_KEY`; log in once with `npx supabase login`, then `npx supabase link --project-ref <ref>`; set the function secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (an `https://` URL or `mailto:`) and `CRON_SECRET` with `npx supabase secrets set ...`; deploy with `npx supabase functions deploy send-reminders --use-api --no-verify-jwt`; then fill in and run `supabase/reminder-cron.sql.example` in the SQL editor (do not commit the filled-in copy). Send a test notification to every registered device with `POST <function-url>?test` and the `x-cron-secret` header.
4. Host the `dist/` build on any free HTTPS static host (e.g. Cloudflare Pages: build `npm run build`, output `dist`, with the three `VITE_` variables).

Docker is not needed for any of this.

**Free-tier note:** Supabase pauses free projects after about a week of inactivity. Daily use and the reminder job should keep it awake; if the app ever stops syncing, check the dashboard and resume the project.

## Acceptance checklist (run once the hosted site has its keys)

- Sign in on the hosted site; a goal, tick, note and to-do show up in Supabase's Table Editor after "Sync now".
- Turn the network off in the installed app: it still opens and today's goals can be ticked; they sync when back online.
- Skipping a day changes nothing about the count; percentage equals ticks ÷ N.
- After enabling notifications, a test request to the reminder function (`?test`) shows a Windows notification; at 21:00 an unticked goal is listed in one notification and a fully ticked day sends none.
- Cold start feels instant.

Verified so far (local-only, in Edge): all screens at phone and desktop widths, ticking, to-dos, notes, planning ahead, view-only past days, offline load of the production build with a persisted tick and a deep link.
