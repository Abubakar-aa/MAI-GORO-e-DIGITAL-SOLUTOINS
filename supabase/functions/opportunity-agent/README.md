# AI Opportunity Agent

This Edge Function keeps the **Ongoing Opportunities & Online Applications** section fresh.

It checks official sources, asks an AI model to extract real opportunities, validates the
links, and either:

- puts the item in the **AI Review Queue** (default), or
- auto-publishes it when the source is marked **Trusted**, AI confidence is **85% or higher**,
  the item is open, and it has a deadline.

It can also post approved and auto-published opportunities to a **Facebook Page** and
**Telegram channel/group**. It closes expired opportunities and archives old closed ones.
It never hard-deletes a record, and it never invents a deadline or application link.

---

## 1. Run the database migrations

In Supabase **SQL Editor**, run these once, in order:

1. `sql/phase19-opportunities.sql` (if you have not already run it)
2. `sql/phase20-ai-opportunities.sql` (AI/review/source migration)
3. `sql/phase21-fix-opportunity-sources.sql` (corrects three official source URLs)
4. `sql/phase23-opportunity-social.sql` (social posting log and duplicate protection)
5. `sql/phase22-enable-opportunity-cron.sql` (only if you use the 6-hour pg_cron schedule;
   replace `PASTE_YOUR_CRON_SECRET_HERE` first)

The phase20 file creates:

- review and verification columns on `slides`
- `opportunity_sources` (the official-source allowlist)
- `opportunity_runs` (what the AI checked and changed)
- `close_expired_opportunities()` (close/archive, no hard delete)
- the starting source list (review-first, so `trusted = false`)

The phase23 file creates `opportunity_social_posts`, which records every post so the same
opportunity is never sent twice to the same destination.

---

## 2. Add Supabase secrets

Go to **Supabase Dashboard -> Project Settings -> Edge Functions -> Secrets** (or use the
CLI) and add:

| Secret | Required | Example | Notes |
|---|---|---|---|
| `AI_API_KEY` | Yes | `sk-...` | Your AI provider key. |
| `CRON_SECRET` | Yes for scheduled runs | a long random string | Sent as the `x-cron-secret` header. |
| `AI_BASE_URL` | No | `https://api.openai.com/v1` | OpenAI-compatible base URL. |
| `AI_MODEL` | No | `gpt-4o-mini` | Model name. |
| `AI_JSON_MODE` | No | `off` | Set to `off` only if your provider rejects JSON mode. |
| `TELEGRAM_BOT_TOKEN` | No | `123456:ABC...` | Telegram bot token for admin alerts and public posts. |
| `TELEGRAM_CHAT_ID` | No | `123456789` | Private admin alert chat ID. |
| `TELEGRAM_CHANNEL_ID` | No | `-1001234567890` or `@yourchannel` | Public Telegram channel for opportunity posts. |
| `TELEGRAM_GROUP_ID` | No | `-1001234567890` | Optional Telegram group for opportunity posts. |
| `FACEBOOK_PAGE_ID` | No | `123456789012345` | Facebook Page numeric ID. |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | No | `EAAG...` | Long-lived Page access token with posting permission. |
| `FACEBOOK_GRAPH_VERSION` | No | `v27.0` | Facebook Graph API version. Defaults to `v27.0`. |
| `ADMIN_PANEL_URL` | No | `https://maigoro.com.ng/...` | Link included in admin alerts. |

Examples:

- **OpenAI:** `AI_BASE_URL=https://api.openai.com/v1`, `AI_MODEL=gpt-4o-mini`
- **Google Gemini (OpenAI-compatible):** `AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `AI_MODEL=gemini-3.5-flash-lite`
- **OpenRouter:** `AI_BASE_URL=https://openrouter.ai/api/v1`, `AI_MODEL=openai/gpt-4o-mini`

Keep keys and tokens in Supabase secrets. Do not put them in the website files.

---

## 3. Deploy the function

### Option A - Supabase Dashboard

1. **Edge Functions -> Deploy a new function**
2. Name it `opportunity-agent`
3. Paste `supabase/functions/opportunity-agent/index.ts`
4. Turn **Verify JWT** off (the function checks the cron secret or an admin session itself)
5. Deploy

Redeploy `opportunity-agent` every time you change its code or add/change secrets used by it.

### Option B - Supabase CLI

```bash
supabase functions deploy opportunity-agent --no-verify-jwt
```

The `--no-verify-jwt` flag is needed for the scheduled call, which uses the
`x-cron-secret` header instead of a user JWT. The function still rejects requests that do
not have either the cron secret or a signed-in admin.

---

## 4. Schedule it every 6 hours

### Option A - Supabase Dashboard

**Integrations -> Cron -> New job**, every 6 hours, and send a `POST` to:

```
https://<your-project-ref>.supabase.co/functions/v1/opportunity-agent
```

Add the header:

```
x-cron-secret: <the same CRON_SECRET value>
```

### Option B - pg_cron + pg_net

Run `sql/phase22-enable-opportunity-cron.sql` in the SQL Editor. Replace
`PASTE_YOUR_CRON_SECRET_HERE` with the exact `CRON_SECRET` value first. That file creates
the Vault secret and schedules the function at `0 */6 * * *`.

You can change the interval in the cron expression. For example, every 12 hours is
`0 */12 * * *`.

---

## 5. Manage sources and review items

Open **Admin -> Opportunities**.

- **AI Sources** - the official sites the AI checks. Pause a source, add an RSS feed, or
  mark a source **Trusted**. Keep trusted sources limited to official pages you know well.
- **Run AI check now** - checks every active source immediately, even if it was checked
  recently, so you do not have to wait for the schedule.
- **AI Review Queue** - new items wait here. Open the official source, check the deadline
  and link, then **Approve** or **Reject**. Approving also posts to Facebook and Telegram
  when those destinations are configured.
- **All Opportunities** - approved items appear on the homepage. Pending and rejected
  items are hidden from the public website. Approved, active items have a
  **Post to Facebook / Telegram** button so you can retry or post an item manually.

Recommended first two weeks: keep every source on **Review only**. After you see
consistent results, mark only the safest official sources as trusted.

---

## 6. Telegram admin alerts (optional)

The worker can send you a private Telegram message whenever it inserts a new opportunity.
The alert includes the title, source, deadline, whether it was auto-approved, and a link
to the admin review queue.

### Create the bot

1. Open Telegram and search for **@BotFather**.
2. Send `/newbot`.
3. Choose a name and a username (for example `MaiGoroOpportunityBot`).
4. Copy the **bot token** BotFather gives you.
5. Open your new bot's chat and send it any message, such as `hello`.

### Get your chat ID

Open this URL in a browser, replacing `<TOKEN>` with your bot token:

```text
https://api.telegram.org/bot<TOKEN>/getUpdates
```

Find `"chat":{"id":...}`. That number is your **chat ID**. If the result is empty, send
another message to the bot and refresh the page.

### Add the Supabase secrets

```text
TELEGRAM_BOT_TOKEN = your bot token
TELEGRAM_CHAT_ID   = your admin chat ID
```

Redeploy the `opportunity-agent` function after adding them.

---

## 7. Automatic posting to Facebook and Telegram

When configured, the agent posts new opportunities automatically in two cases:

1. **Auto-approved AI item:** when the source is trusted and the item passes the
   auto-publish rules, it is posted to the connected Facebook Page and Telegram
   channel/group at the end of the AI run.
2. **Admin-approved item:** when you click **Approve** in the AI Review Queue, the item is
   posted to the connected Facebook Page and Telegram channel/group right after approval.

Only approved, non-archived, non-closed, non-expired opportunities with an application
link are posted. Pending, rejected, closed, expired and archived items are never posted.

Existing approved items are not bulk-posted after deployment. Use the
**Post to Facebook / Telegram** button on an item in **All Opportunities** if you want to
share it.

### Post content

Posts include the title, organization, category, deadline, location, short summary, the
official application/source link, and a short MAI GORO footer.

### Telegram public channel / group setup

Use the same bot from section 6, or create a separate bot for posting.

1. Add the bot as an **administrator** of your public channel (allow **Post messages**)
   and/or your group.
2. For a public channel, you can usually use its username as the ID:
   `TELEGRAM_CHANNEL_ID = @yourchannel`.
3. For a numeric ID (private channels, groups, or if the username does not work), send a
   test post in the channel/group, then open
   `https://api.telegram.org/bot<TOKEN>/getUpdates` and look for `"chat":{"id":...}`.
   Channel/group IDs usually start with `-100`.
4. Add these Supabase secrets:
   - `TELEGRAM_CHANNEL_ID` for the public channel
   - `TELEGRAM_GROUP_ID` for an optional group
5. Redeploy `opportunity-agent`.

`TELEGRAM_CHAT_ID` is only for your private admin alerts. Do not replace it with the
public channel ID if you still want admin alerts in your own chat.

### Facebook Page setup

1. Open **Meta for Developers** (developers.facebook.com) and create/select an app.
2. Add a product that lets you manage a Page (for example **Facebook Login for Business**
   / **Pages API**).
3. Open **Graph API Explorer** (developers.facebook.com/tools/explorer), select your app,
   and generate a User Access Token with these permissions:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
4. In Graph API Explorer, run `GET me/accounts`. Find your Page and copy its numeric `id`
   and its `access_token`. If the token is short-lived, exchange it for a long-lived token
   using the Access Token Debugger (developers.facebook.com/tools/debug/accesstoken), then
   request the Page token again.
5. Make sure your Facebook user has permission to create content on the Page (Page admin
   or an assigned Page task with content/posting permission).
6. Add these Supabase secrets:
   - `FACEBOOK_PAGE_ID` = your Page numeric ID
   - `FACEBOOK_PAGE_ACCESS_TOKEN` = your long-lived Page access token
7. Redeploy `opportunity-agent`.

If Meta says the app needs review for `pages_manage_posts`, complete Meta's App Review
prompts or use a token generated while your app has access for your own Page. Page tokens
can expire or be invalidated if you change your password or permissions; if posting
starts failing, generate a new Page token and update the secret.

### Test and check the result

1. Approve a pending item in **Admin -> Opportunities -> AI Review Queue**, or click
   **Post to Facebook / Telegram** on an approved item.
2. A message appears with the result for each destination, for example:
   `Approved. Facebook Page: posted; Telegram channel: posted`.
3. In Supabase **Table Editor**, open `opportunity_social_posts`. Each row shows the
   platform, destination, status (`posted` / `failed`), post link, error message and number
   of attempts.
4. To retry a failed post, fix the secret/permission and click
   **Post to Facebook / Telegram** again. Destinations that already succeeded are skipped.

### Limits and safety

- Automatic posts happen only for new auto-approved items and admin approvals.
- Each destination gets at most one post per opportunity (checked with
  `opportunity_social_posts`).
- The AI run posts at most 10 auto-approved items and stops posting after about 20 seconds
  so the function finishes in time. Anything skipped is available via the manual
  **Post to Facebook / Telegram** button.
- A failed post is logged and does not undo the website approval.

---

## How the safety rules work

- AI-found items are `pending` by default and hidden by the public policy.
- A source must be marked `trusted`, the item must have confidence >= 0.85, and it must
  be open with a future deadline to auto-publish.
- The AI must return a link that actually appears on the source page. Otherwise the card
  falls back to the official source page.
- Deadlines are only accepted from the source text. Missing deadline = `null`.
- Expired deadlines become `closed`.
- Closed items older than 30 days get `archived_at`. They stay in the database.
- Rejected items stay hidden and are not re-added by the AI.
- There is no hard delete in the AI worker.
- Social posts only go out for approved, active, unexpired opportunities with a link.
- Social posts are logged per destination and never duplicated.

---

## Cost and limits

- The function checks at most **12 sources per run**, and at most **5 opportunities per source**.
- Every source costs one AI request. Four runs per day is normally a small monthly cost.
- If a source returns very little readable text, add a more specific page or an RSS feed.
- Social posting uses the official Facebook Graph API and Telegram Bot API directly.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `AI_API_KEY is not configured` | Add the secret in Supabase. |
| `Unauthorized` when the schedule runs | Make sure the `x-cron-secret` header and `CRON_SECRET` match. |
| `Could not create a run log` | Run `sql/phase20-ai-opportunities.sql`. |
| `Could not read opportunity_sources` | Run `sql/phase20-ai-opportunities.sql`. |
| `Could not read opportunity_social_posts` | Run `sql/phase23-opportunity-social.sql` in Supabase SQL Editor. |
| `404` when clicking **Run AI check now** | Deploy the `opportunity-agent` function. |
| `Source page had too little readable text` | Use a specific opportunities/news page or an RSS feed. |
| `null value in column "image_url"` | The worker now uses the site's neutral opportunity image when a source has no image. Redeploy the function. |
| `Signal timed out` for one source | The worker retries once with a longer timeout. If it keeps happening, replace the source with a lighter news or RSS page. |
| `"notification":"skipped"` | Add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Supabase Secrets, then redeploy. |
| `"notification":"failed"` | Check the bot token, the chat ID, and that you sent the bot a message first. |
| Social posting says `not-configured` | Add `FACEBOOK_PAGE_ID` + `FACEBOOK_PAGE_ACCESS_TOKEN`, or `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHANNEL_ID`/`TELEGRAM_GROUP_ID`, then redeploy. |
| Facebook Page post failed | Check the Page ID, Page access token, `pages_manage_posts` permission, Page admin/content task, and whether the token expired. Regenerate the token and update the secret. |
| Telegram channel/group post failed | Make sure the bot is an admin in the channel/group, the chat ID is correct, and `TELEGRAM_CHANNEL_ID` / `TELEGRAM_GROUP_ID` are set. For public channels try `@channelusername`. |
| Social post says `already posted` | That destination already received this opportunity; this is intentional duplicate protection. |
| An approved item has no social post yet | Click **Post to Facebook / Telegram** on the item in **All Opportunities**. Items approved before the social feature was deployed are not posted automatically. |
| The AI finds nothing | Try a source page that lists current opportunities, not just a homepage. |
| An item looks wrong | Reject it in the review queue. The AI will not re-add a rejected item. |

---

## Manual test with curl

```bash
curl -X POST "https://<project-ref>.supabase.co/functions/v1/opportunity-agent" \
  -H "Content-Type: application/json" \
  -H "x-cron-secret: <CRON_SECRET>" \
  -d '{"force":true}'
```

Use `{"force":true}` when testing so every active source is checked, even if it was
checked recently. The response shows how many sources were checked, how many items were
found, added, updated, skipped and errored, plus a `social` array for auto-approved items.
