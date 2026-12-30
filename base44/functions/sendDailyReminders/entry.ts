import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const ONESIGNAL_APP_ID = '44cb7eb8-7aca-44c1-b180-40e871493808';

// Reading logs are dated in each reader's own time zone. This runs at midnight UTC
// (evening in the Americas), when a reader's "today" is still the previous UTC date,
// so a reading on either the UTC date or the day before counts as read.
function dateKeysToCheck(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return [keyOf(now), keyOf(yesterday)];
}

const PAGE_SIZE = 500;
const MAX_PAGES = 400; // safety stop: 200,000 records
const ONESIGNAL_BATCH = 2000; // OneSignal's limit on external user ids per request

// Reads every matching record, page by page (a plain list only returns one page).
async function readAll(fetchPage) {
  const all = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const rows = await fetchPage(page * PAGE_SIZE);
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

const REMINDER_MESSAGES = [
  "The Word is waiting. One chapter keeps your streak alive. 📖",
  "Track what matters. Have you read today? 🔥",
  "Faithfulness is built one chapter at a time. Keep going. 📖",
  "Don't let today be the day the streak ends. Open Bible Built. 🔥",
  "Your streak is counting on you. Just one chapter. ✝️",
  "Small steps. Daily faithfulness. Open Bible Built. 📖",
  "The habit you're building matters. Read one chapter today. 🔥",
];

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let user;
  try { user = await base44.auth.me(); } catch { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user?.role !== 'admin') return Response.json({ error: 'Forbidden — admin only' }, { status: 403 });

  const apiKey = Deno.env.get('ONESIGNAL_API_KEY');
  if (!apiKey) return Response.json({ error: 'OneSignal API key not configured' }, { status: 500 });

  const dateKeys = dateKeysToCheck();

  // Every user, and every reading log on the dates that count as "today".
  const [allUsers, recentLogs] = await Promise.all([
    readAll((skip) => base44.asServiceRole.entities.User.list('created_date', PAGE_SIZE, skip)),
    readAll((skip) => base44.asServiceRole.entities.ReadingLog.filter({ dateKey: { $in: dateKeys } }, 'created_date', PAGE_SIZE, skip)),
  ]);

  // Only notify users who have NOT read today
  const readTodayIds = new Set(recentLogs.map((l) => l.userId));
  const userIds = allUsers.filter((u) => u.id && !readTodayIds.has(u.id)).map((u) => u.id);

  if (userIds.length === 0) {
    return Response.json({ success: true, sent: 0, message: 'All users have read today — no reminders needed.' });
  }

  // Pick a random message so it doesn't feel repetitive
  const message = REMINDER_MESSAGES[Math.floor(Math.random() * REMINDER_MESSAGES.length)];

  // OneSignal takes at most 2,000 people per request, so send in batches; one failed
  // batch doesn't stop the others.
  let sent = 0;
  const failures = [];
  for (let i = 0; i < userIds.length; i += ONESIGNAL_BATCH) {
    const batch = userIds.slice(i, i + ONESIGNAL_BATCH);
    try {
      const response = await fetch('https://onesignal.com/api/v1/notifications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${apiKey}`,
        },
        body: JSON.stringify({
          app_id: ONESIGNAL_APP_ID,
          include_external_user_ids: batch,
          channel_for_external_user_ids: 'push',
          headings: { en: 'Bible Built' },
          contents: { en: message },
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) sent += batch.length;
      else failures.push({ batch: i / ONESIGNAL_BATCH + 1, status: response.status, details: result });
    } catch (e) {
      failures.push({ batch: i / ONESIGNAL_BATCH + 1, error: String(e?.message || e) });
    }
  }

  if (failures.length) console.error('[sendDailyReminders] OneSignal errors:', JSON.stringify(failures).slice(0, 2000));
  console.log(`[sendDailyReminders] Sent to ${sent} of ${userIds.length} users who had not read (${dateKeys.join(' / ')})`);
  if (sent === 0) {
    return Response.json({ error: 'OneSignal error', details: failures }, { status: 500 });
  }
  return Response.json({ success: true, sent, notReadToday: userIds.length, users: allUsers.length, dateKeys, failures });
});
