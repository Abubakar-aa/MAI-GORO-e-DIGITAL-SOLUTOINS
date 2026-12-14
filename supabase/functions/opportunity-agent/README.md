# AI Opportunity Agent

This Edge Function keeps the **Ongoing Opportunities & Online Applications** section fresh.

It checks official sources, asks an AI model to extract real opportunities, validates the
links, and either:

- puts the item in the **AI Review Queue** (default), or
- auto-publishes it when the source is marked **Trusted** and AI confidence is **85% or higher**.

It also closes expired opportunities and archives old closed ones. It never hard-deletes a
record, and it never invents a deadline or application link.

---

## 1. Run the database migrations

In Supabase **SQL Editor**, run these once, in order:

1. `sql/phase19-opportunities.sql` (if you have not already run it)
2. `sql/phase20-ai-opportunities.sql` (this is the AI/review/source migration)
3. `sql/phase21-fix-opportunity-sources.sql` (corrects three official source URLs)

The second file creates:

- review and verification columns on `slides`
- `opportunity_sources` (the official-source allowlist)
- `opportunity_runs` (what the AI checked and changed)
- `close_expired_opportunities()` (close/archive, no hard delete)
- the starting source list (review-first, so `trusted = false`)

---

## 2. Add Supabase secrets

Go to **Supabase Dashboard → Project Settings → Edge Functions → Secrets** (or use the CLI)
and add:

| Secret | Required | Example | Notes |
|---|---|---|---|
| `AI_API_KEY` | Yes | `sk-...` | Your AI provider key. |
| `CRON_SECRET` | Yes for scheduled runs | a long random string | Sent as the `x-cron-secret` header. |
| `AI_BASE_URL` | No | `https://api.openai.com/v1` | OpenAI-compatible base URL. |
| `AI_MODEL` | No | `gpt-4o-mini` | Model name. |
| `AI_JSON_MODE` | No | `off` | Set to `off` only if your provider rejects JSON mode. |
| `TELEGRAM_BOT_TOKEN` | No | `123456:ABC...` | Telegram bot token for new-opportunity alerts. |
| `TELEGRAM_CHAT_ID` | No | `123456789` | Your Telegram chat ID. |
| `ADMIN_PANEL_URL` | No | `https://maigoro.com.ng/...` | Link included in alerts. |

Examples:

- **OpenAI:** `AI_BASE_URL=https://api.openai.com/v1`, `AI_MODEL=gpt-4o-mini`
- **Google Gemini (OpenAI-compatible):** `AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `AI_MODEL=gemini-3.5-flash-lite`
- **OpenRouter:** `AI_BASE_URL=https://openrouter.ai/api/v1`, `AI_MODEL=openai/gpt-4o-mini`

Keep the key in Supabase secrets. Do not put it in the website files.

---

## 3. Deploy the function

### Option A — Supabase Dashboard

1. **Edge Functions → Deploy a new function**
2. Name it `opportunity-agent`
3. Paste `supabase/functions/opportunity-agent/index.ts`
4. Turn **Verify JWT** off (the function checks the cron secret or an admin session itself)
5. Deploy

### Option B — Supabase CLI

```bash
supabase functions deploy opportunity-agent --no-verify-jwt
```

The `--no-verify-jwt` flag is needed for the scheduled call, which uses the
`x-cron-secret` header instead of a user JWT. The function still rejects requests
that do not have either the cron secret or a signed-in admin.

---

## 4. Schedule it every 6 hours

### Option A — Supabase Dashboard

**Integrations → Cron → New job**, every 6 hours, and send a `POST` to:

```
https://<your-project-ref>.supabase.co/functions/v1/opportunity-agent
```

Add the header:

```
x-cron-secret: <the same CRON_SECRET value>
```

### Option B — pg_cron + pg_net

Run `sql/phase22-enable-opportunity-cron.sql` in the SQL Editor. Replace
`PASTE_YOUR_CRON_SECRET_HERE` with the exact `CRON_SECRET` value first. That file
creates the Vault secret and schedules the function at `0 */6 * * *`.

You can change the interval in the cron expression. For example, every 12 hours is
`0 */12 * * *`.

---

## 5. Manage sources and review items

Open **Admin → Opportunities**.

- **AI Sources** — the official sites the AI checks. Pause a source, add an RSS feed, or
  mark a source **Trusted**. Keep trusted sources limited to official pages you know well.
- **Run AI check now** — checks every active source immediately, even if it was checked recently, so you do not have to wait for the schedule.
- **AI Review Queue** — new items wait here. Open the official source, check the deadline and
  link, then **Approve** or **Reject**.
- **Published Opportunities** — approved items appear on the homepage. Pending and rejected
  items are hidden from the public website.

Recommended first two weeks: keep every source on **Review only**. After you see consistent
results, mark only the safest official sources as trusted.

---

## 6. Optional — Telegram alerts

The worker can send you a Telegram message whenever it inserts a new opportunity. The alert
includes the title, source, deadline and a link to the admin review queue.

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

In **Supabase → Project Settings → Edge Functions → Secrets**, add:

```text
TELEGRAM_BOT_TOKEN = your bot token
TELEGRAM_CHAT_ID   = your chat ID
```

Redeploy the `opportunity-agent` function after adding them.

### Test it

You can test Telegram directly in PowerShell:

```powershell
$token = "YOUR_BOT_TOKEN"
$chat = "YOUR_CHAT_ID"
Invoke-RestMethod -Method Post `
  -Uri "https://api.telegram.org/bot$token/sendMessage" `
  -Body @{ chat_id = $chat; text = "MAI GORO test alert" }
```

Then run the agent with `force` and at least one new item. The JSON response will include:

```json
"notification": "sent"
```

If it says `"skipped"`, the secrets are missing. If it says `"failed"`, the token or chat ID
is wrong, or you have not started a chat with the bot.

---

## How the safety rules work

- AI-found items are `pending` by default and hidden by the public policy.
- A source must be marked `trusted`, the item must have confidence ≥ 0.85, and it must
  be open with a future deadline to auto-publish.
- The AI must return a link that actually appears on the source page. Otherwise the card
  falls back to the official source page.
- Deadlines are only accepted from the source text. Missing deadline = `null`.
- Expired deadlines become `closed`.
- Closed items older than 30 days get `archived_at`. They stay in the database.
- Rejected items stay hidden and are not re-added by the AI.
- There is no hard delete in the AI worker.

---

## Cost and limits

- The function checks at most **12 sources per run**, and at most **5 opportunities per source**.
- Every source costs one AI request. Four runs per day is normally a small monthly cost.
- If a source returns very little readable text, add a more specific page or an RSS feed.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `AI_API_KEY is not configured` | Add the secret in Supabase. |
| `Unauthorized` when the schedule runs | Make sure the `x-cron-secret` header and `CRON_SECRET` match. |
| `Could not create a run log` | Run `sql/phase20-ai-opportunities.sql`. |
| `Could not read opportunity_sources` | Run `sql/phase20-ai-opportunities.sql`. |
| `404` when clicking **Run AI check now** | Deploy the `opportunity-agent` function. |
| `Source page had too little readable text` | Use a specific opportunities/news page or an RSS feed. |
| `null value in column "image_url"` | The worker now uses the site's neutral opportunity image when a source has no image. Redeploy the function. |
| `Signal timed out` for one source | The worker retries once with a longer timeout. If it keeps happening, replace the source with a lighter news or RSS page. |
| `"notification":"skipped"` | Add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Supabase Secrets, then redeploy. |
| `"notification":"failed"` | Check the bot token, the chat ID, and that you sent the bot a message first. |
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
found, added, updated, skipped and errored.
