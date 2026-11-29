// Runs every 5 minutes (pg_cron -> pg_net). At the end of the day (21:00 in each device's time zone) it sends ONE
// Web Push per device listing the goals that are not ticked yet today. Deploy: supabase functions deploy send-reminders --use-api
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";
import { dueReminders } from "../_shared/due.ts";

const WINDOW_MINUTES = 5;

webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!, Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("forbidden", { status: 403 });
  const test = new URL(req.url).searchParams.has("test"); // ?test sends one test notification to every device, at any time

  const since = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10); // covers any time zone's "today"
  const [goals, subs, checkins] = await Promise.all([
    db.from("goals").select("*").eq("status", "active").is("deleted_at", null),
    db.from("push_subscriptions").select("*"),
    db.from("checkins").select("user_id, goal_id, date, done").gte("date", since),
  ]);
  if (goals.error || subs.error || checkins.error) {
    return new Response(JSON.stringify(goals.error ?? subs.error ?? checkins.error), { status: 500 });
  }

  const now = new Date();
  let sent = 0;
  for (const sub of subs.data) {
    const mine = goals.data.filter((g) => g.user_id === sub.user_id);
    const due = dueReminders({
      goals: mine,
      checkins: checkins.data.filter((c) => c.user_id === sub.user_id),
      now,
      timeZone: sub.time_zone,
      windowMinutes: WINDOW_MINUTES,
    });
    if (!test && !due.length) continue;
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(
          test
            ? { title: "HabiTrack", body: "Test reminder: notifications work.", url: "/" }
            : {
                title: due.length === 1 ? due[0].name : `${due.length} goals not done yet`,
                body: due.length === 1 ? "Not ticked yet today" : due.map((g) => g.name).join(", "),
                url: "/",
              },
        ),
      );
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", sub.id); // device unsubscribed
      else console.error("push failed", status);
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { "content-type": "application/json" } });
});
