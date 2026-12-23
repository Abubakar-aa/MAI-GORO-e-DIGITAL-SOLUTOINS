# MAI GORO — Payment Automation Runbook (Paystack virtual accounts → auto wallet credit)

**Status: NOT deployed. Nothing in this runbook is live.** The customer site remains
on the honest manual flow (fund-wallet.html request → admin review) until every step
below is completed. The portal and the funding page both show **"Not assigned yet"**
plus a WhatsApp route to the support desk until then. No account number is ever
invented.

Paystack replaced Monnify as the payment provider (Oct 2026): customers now get a
**Paystack dedicated virtual account (NUBAN)** and **no BVN or NIN is ever
collected** — Paystack issues the account against the customer's email.

## What already exists in the repo (prepared, waiting for your credentials)

| File | Role |
|---|---|
| `sql/RUN-ALL-PENDING-MIGRATIONS.sql` | **The only SQL file you need to run** (phase8+9+10, idempotent). Closes the anonymous wallet-crediting hole, seeds the `admins` allowlist, adds the missing `verify_requests`/`verify_services` columns, widens the status CHECK constraints, seeds the full service catalog, creates `payment_accounts` (RLS: owner-read, service-role-write only), adds `provider`/`provider_reference` + `credited` columns on `wallet_transactions`, and creates the `credit_wallet_verified` atomic credit function (service-role only). |
| `supabase/functions/create-reserved-account/index.ts` | Creates a Paystack customer + dedicated virtual account for the signed-in customer; idempotent; stores only the real returned account in `payment_accounts`. |
| `supabase/functions/fund-webhook/index.ts` | `x-paystack-signature` (HMAC-SHA512) verified webhook; credits the wallet exactly once via `credit_wallet_verified` (double-credit protected at DB level). Paystack amounts arrive in kobo and are converted to naira once, here. |
| `portal.html` / `fund-wallet.html` | Already read `payment_accounts` and render the real bank / account number / account name with a Copy button the moment a row exists. Until then they keep the honest empty state. |
| `js/shop-config.js` | `PAYSTACK_ACCOUNT_SETUP_ENABLED` flag gates the "Create My Funding Account" button on the funding page. Keep `false` until the functions are deployed with real keys. |

## Gate 1 — Paystack business account (unblocks everything)

1. Register at paystack.com → complete business verification (CAC + bank details).
2. Dashboard → Settings → API Keys & Webhooks: copy the **Test secret key**
   (`sk_test_...`) now; the **Live secret key** (`sk_live_...`) unlocks after
   go-live approval.
3. Dedicated virtual accounts are available to **registered businesses that have
   completed go-live** for live mode. Test mode works immediately with test keys.

## Gate 2 — Deploy the backend pieces

```bash
# Run FIRST, in Supabase → SQL Editor (one file, order inside it matters):
#   sql/RUN-ALL-PENDING-MIGRATIONS.sql
#
# Then (Supabase CLI, you need: supabase login + project ojulosctgnieeepaiomz):
supabase functions deploy create-reserved-account
supabase functions deploy fund-webhook --no-verify-jwt
supabase secrets set PAYSTACK_SECRET_KEY=*** \
  PAYSTACK_PREFERRED_BANK=test-bank
  # ^ test mode only, where Paystack requires the literal slug "test-bank".
  #   In live mode DELETE this secret and Paystack assigns its default bank
  #   (or set a real slug such as wema-bank / titan-paystack).
```

> **Status-code trap:** supabase-js v2.118+ **discards the response body of any
> non-2xx reply** (`error.context` is always `{}`), so a 4xx/5xx message never
> reaches the browser. `create-reserved-account` therefore reports failures as
> **HTTP 200 with `{ ok:false, error:"…" }`** — the client checks `data.error`
> first. Do not "fix" these back to 4xx/5xx; customers would only ever see the
> generic fallback message.

In the Paystack dashboard → Settings → Webhooks, set the URL:
`https://ojulosctgnieeepaiomz.supabase.co/functions/v1/fund-webhook`

Finally set `PAYSTACK_ACCOUNT_SETUP_ENABLED = true` in `js/shop-config.js` so
customers see the "Create My Funding Account" button (the activation gate works
regardless of this flag).

## Gate 3 — Testing checklist (test mode, then live)

**Troubleshooting — "Dedicated NUBAN is not available for your business":**
this Paystack message means the **business itself is not yet enabled for
dedicated accounts** — and it appears both with a live key on an unactivated
business AND (confirmed 2026-10-29) in test mode with a perfectly configured
`sk_test_` key + `PAYSTACK_PREFERRED_BANK=test-bank`. Fix is on Paystack's
side: complete 2FA + business profile in the dashboard, then ask Paystack
support to *enable Dedicated Virtual Accounts (NUBAN)* for the business.
The function appends a harmless `(setup: key=…, preferred_bank=…)` suffix to
every error so misconfigured secrets are distinguishable from this account
gate at a glance.

- [ ] Sign in as a real test user → activation gate (or the funding page button)
      creates the account → returns a REAL test bank account; the portal and the
      funding page show those exact details (replacing the "Not assigned yet"
      state — both pages are already wired to read `payment_accounts`).
- [ ] Simulate an incoming transfer to the assigned account (test mode: Paystack
      demo bank / test bank app).
- [ ] Webhook arrives → wallet balance increases by exactly the transferred
      amount → one `wallet_transactions` row with `provider='paystack'` and
      `credited=true`.
- [ ] **Replay the webhook** (same body) → response "duplicate", balance unchanged.
- [ ] Transfer again → second credit. Send a wrong-signature request via curl →
      401, no ledger row.
- [ ] Admin panel ledger shows the funding; customer portal "All My Recent
      Transactions" shows: +₦100 · ₦0 → ₦100 · Verified.

## Gate 4 — Live switch of the customer flow (I do this with you)

1. Secrets → live key (`PAYSTACK_SECRET_KEY=sk_live_...`); remove
   `PAYSTACK_PREFERRED_BANK` (or set a real bank slug).
2. Portal: the honest "Not assigned yet" card automatically turns into the real
   account card + Copy button as soon as the first `payment_accounts` row is
   written — nothing to replace by hand.
3. Keep the manual fund-wallet form active for a week as fallback, then retire it.

## Verify-before-go-live items (before spending live money)

- [ ] Confirm one test transfer end-to-end so the webhook field names
      (`authorization.receiver_bank_account_number`, `amount` in kobo,
      `reference`) match what your account actually receives — the function
      logs and ignores anything it does not recognise.
- [ ] Paystack classifies some Nigerian business categories (betting, financial
      services, general services) as requiring **customer validation** before a
      dedicated account can be created. If your category triggers this, the
      customer sees Paystack's exact message on the funding page/gate and we add
      the optional validation field back then.
- [ ] Confirm Paystack's current DVA collection fee from your dashboard. Fees are
      an operator cost — customers are always credited in full.
- [ ] Resend behaviour/retry policy so our 500-on-credit-failure path is safe
      (it is — DB idempotency holds across retries).

## Why this is safe to keep un-deployed

Every CTA customers can reach today says automated funding is being set up.
No fabricated account numbers, no credits without a verified webhook. The admin
review path keeps working exactly as now.

## Slip verification provider (instant slips)

The erify-slip edge function supports two providers, switched by one secret:

- SLIP_PROVIDER=naijaverify (default): official slip PDFs, key NAIJAVERIFY_API_KEY.
- SLIP_PROVIDER=ninslip: documented JSON-only API (https://api.ninslip.com/{nin,phone,bvn,demography}/), key NINSLIP_API_KEY; the PDF is generated locally and clearly labelled a verification record, NOT an official NIMC slip.
- SLIP_PROVIDER=arewa: Arewa Smart JSON API (https://api.arewasmart.com.ng/api/v1), key AREWASMART_API_KEY; same locally-generated record PDF. Live prices via GET /api/v1/prices: NIN ₦100, BVN ₦50, NIN phone ₦150, demography ₦150.

After changing either secret, redeploy: supabase functions deploy verify-slip.
The customer wallet is pre-checked before the provider call and charged only after success, before any PDF is delivered. Never remove that ordering.

## S8V IPE / Personalization provider

- **IPE Clearance (`ipe_clearance`)** submits through `supabase/functions/verify-s8v` and is charged at the live `verify_services` price (₦500 after `sql/phase25-remove-demographics-mod-ipe.sql`).
- **Personalization (`nin_ipe_clearance`, ₦200)** and **Express Personalization (`nin_personalization_express`, ₦350)** also submit through `verify-s8v` after `sql/phase26-s8v-personalization.sql`.
- S8V's live API expects **`application/x-www-form-urlencoded`** fields (`token`, `tracking_id`, and `id` for personalization check). The dashboard docs showed JSON, but JSON was ignored by the clearance endpoint.
- Personalization responses are **JSON, not PDF**. When S8V returns `status: Successful`, the function saves the key fields (name, NIN, DOB, gender, photo present) in `verify_requests.result_text` and stores the full `data` object in `extra_details.provider_result_data`.
- Pending requests show **Check status** in Verification History. Clearance uses `/api/clearance/status`; Personalization/Express use `/api/personalization/check` with the saved S8V `id` (or tracking ID fallback).
- If S8V later reports `Failed`, the request is marked `failed` and `refund_review_required` is added to `extra_details` for manual review — no automatic refund is made because S8V's refund policy was not provided.
- Deploy steps:
  ```bash
  supabase secrets set S8V_API_TOKEN=***
  supabase functions deploy verify-s8v
  ```
  Rotate the S8V token in the dashboard before setting the secret if it was shared in chat, then update the Supabase secret.

## Exact sample slip templates (Phase 11)

verify-slip prints the business's exact sample layouts from the private
slip-templates Storage bucket (run sql/phase11-slip-templates.sql).
Files: sample_1.jpg=NIN Standard (QR card), sample_2.jpg=NIN Premium,
sample_3.jpg=BVN Standard, sample_4.jpg=VNIN, sample_5.jpg=NIN Regular (NINS paper),
bvn_premium.jpg=BVN Premium. Field coordinates are in the TEMPLATES map
in the function — measured directly from the sample PDFs.
