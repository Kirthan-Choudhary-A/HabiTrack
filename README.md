# Habits

A personal habit tracker: goals that run for N days, grouped into your own categories, a Today checklist, a daily to-do list, an automatic end-of-day reminder and progress percentages. Neobrutalist style. Works offline and runs on iPhone and Windows as an installable web app.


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
- **To-dos** that are not done roll over to the next day, tagged "from <weekday>".
- **Category views and delete**: on Goals, the **All / Health / Studies…** tabs show one category's goals at a time (new goals start in the open category). Every goal can be edited (opens its page) or deleted from the list or its own page; a whole category can be deleted together with its goals. Deleting asks first and syncs like any other change.
- **Notes**: every goal has a note for each day. On Today tap the 📝 Note button on a goal to write that day's note (it saves when you click away and stays shown under the goal). Notes don't affect ticks or percentages.
- **Day note**: Today (and any other day you switch to) has a "Notes" box at the bottom for anything important about that day, separate from the per-goal notes. It saves when you click away.
- **Planning ahead**: on Today, the ◀ ▶ buttons and the date box switch to another day. Tomorrow shows the goals that start or run then; you can add to-dos and write notes for it. Ticking is disabled for future days and opens on the day. Goals opened from a link with `?start=YYYY-MM-DD` start on that day.
- **Mini view** (Windows, wide screens): the "Mini view" button on Today opens a small always-on-top window (Edge/Chrome floating window, or a plain popup if the browser refuses) showing today's goals and to-dos. Ticks there and in the main window update each other live. Press the button again, or close the window, to dismiss it. The main app tab must stay open.

## Install on your devices

- **Windows**: open the site in Edge or Chrome and use "Install app".
- **iPhone**: open the site in Safari, Share → **Add to Home Screen**, then open it from the home screen. Allow notifications inside the installed app (Settings → Enable notifications).

iOS can clear a web app's offline storage when the phone is low on space, and does no background sync, so the app syncs when you open it. The cloud copy is the source of truth.

## Cloud sync and reminders (Supabase)

Not wired up yet. Setup, in order:

1. Create a free Supabase project. Put the project URL and anon key in `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
2. Run `supabase/migrations/0001_init.sql` in the dashboard SQL editor. Create your user (email + password) under Authentication, then **turn off public sign-ups**.
3. Reminders: `npx web-push generate-vapid-keys`, put the public key in `.env` as `VITE_VAPID_PUBLIC_KEY`; log in once with `npx supabase login`, then `npx supabase link --project-ref <ref>`; set the function secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (an `https://` URL or `mailto:`) and `CRON_SECRET` with `npx supabase secrets set ...`; deploy with `npx supabase functions deploy send-reminders --use-api --no-verify-jwt`; then fill in and run `supabase/reminder-cron.sql.example` in the SQL editor (do not commit the filled-in copy). Send a test notification to every registered device with `POST <function-url>?test` and the `x-cron-secret` header.
4. Host the `dist/` build on any free HTTPS static host (e.g. Cloudflare Pages: build `npm run build`, output `dist`, with the three `VITE_` variables).

Docker is not needed for any of this.

**Free-tier note:** Supabase pauses free projects after about a week of inactivity. Daily use and the reminder job should keep it awake; if the app ever stops syncing, check the dashboard and resume the project.

## Acceptance checklist (run once sync is live)

- 10+ goals in 3+ categories ticked on iPhone appear on Windows after sync, and the reverse.
- Phone in airplane mode opens the app and ticks a goal; it syncs when back online.
- Skipping a day changes nothing about the count; percentage equals ticks ÷ N.
- An evening reminder arrives on the iPhone for an unticked goal and not for a ticked one.
- Cold start feels instant.

Verified so far (local-only, in Edge): all screens at phone and desktop widths, ticking, to-dos, goal grid editing, offline load of the production build with a persisted tick and a deep link.
