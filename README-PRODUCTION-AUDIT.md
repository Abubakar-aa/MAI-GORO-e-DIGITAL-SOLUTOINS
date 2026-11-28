# MAI GORO production audit and upgrade status

## Confirmed architecture

- Public pages are static HTML/CSS/JavaScript. Customer pages load Supabase JS directly; `js/shop-config.js` and `js/slider-config.js` hold the public Supabase client configuration.
- A separate Express 5 API in `server/index.js` uses SQLite (`server/maigoro.db`), bcrypt, and JWT. It also stores private-vault uploads on disk.
- Supabase SQL files define the customer wallet, funding transactions, service catalogs, verification requests, and admin review policies. The Node SQLite users are a separate identity store from Supabase Auth users.
- The retired standalone `verify.html` originally called a browser-accessible `charge_wallet` RPC. `fund-wallet.html` submits manual transfer references for admin review. The admin panel reviews `verify_requests` and wallet funding records.

## Confirmed issues addressed in this upgrade

- Open API registration assigned every new account the `admin` role. New signups now receive `customer`; privileged contact, activity, and vault routes require an admin JWT.
- The API used a hard-coded fallback JWT secret, and seeded a public, known default admin credential. The fallback and default credential are removed. An API now requires a configured 32+ character JWT secret; a first administrator can be provisioned with environment settings.
- A verification provider key was embedded in source as a fallback and exposed in a public status response. The source fallback and key disclosure are removed. Rotate/revoke the previously exposed key before production use; removing it from the current file does not invalidate copies or Git history.
- The NIN route returned invented “verified” data on provider errors and was unauthenticated. It now requires a server JWT and returns an unavailable/error response unless the configured upstream returns structured success.
- The virtual-account endpoint and customer portal generated a Wema-style account number locally from a phone number/BVN, then represented it as bank-issued and payment-enabled. The fabricated flow is removed; the page reports that no account is assigned, and the old API route returns 503.
- The verification page showed a fallback success when the wallet RPC was missing, and submitted browser-provided prices/results to a function that marked requests completed. It now submits pending requests to the existing review workflow, loads prices/names from the active Supabase service catalog, confirms the quote, and states that submission does not charge the wallet.
- Funding page copy claimed instant credit and no admin approval despite manual review. It now explains the current manual review behavior and disables the request form when no real bank details are configured.

## Admin panel on the hosted site (Netlify)

The admin panel is a static site, but two pages still spoke to the local
Express backend on `http://localhost:5000`, which only runs on the computer
that started it:

- `mai-goro-admin-panel/admin/login.html` tried `POST /api/auth/login` first.
  On Netlify that request could never be answered, and the page reported
  "Could not connect to backend server" for every sign-in attempt.
- `mai-goro-admin-panel/admin/index.html` read the contact-message list from
  `GET /api/contact`, and the contact form on every public page posted to
  `POST /api/contact`. On the hosted site those messages were simply lost.

The panel now works the same way everywhere:

- Sign-in runs against **Supabase Auth** (`sb.auth.signInWithPassword`), the
  same identity store the customer portal uses. The local Node backend is
  only used as a fallback when it is running locally.
- Access is decided by the **`public.admins` allowlist** through the
  `is_admin()` function, the same check the verification, PIN-order and
  wallet-funding pages already used. A signed-in account that is not on the
  list is signed out again and told exactly which SQL line to run.
- `admin/index.html` reads and deletes messages in **`public.contact_messages`**
  (Supabase) instead of SQLite.
- `js/contact.js` saves each message into `public.contact_messages`. If that
  table has not been created yet, the form falls back to the native Netlify
  Forms submission, so a message is never lost. The honeypot field is
  honoured on the Supabase path too.
- `admin/reset-password.html` (new) sends a reset link and sets a new
  password. For the link to arrive, add
  `https://<your-site>/mai-goro-admin-panel/admin/reset-password.html` to
  **Supabase → Authentication → URL Configuration → Redirect URLs** (the
  customer page `/reset-password.html` needs to be on that list as well).
- `admin/wallet-fundings.html` had a broken HTML-escape helper
  (`"&":'"'` / `"'":''`) that was a JavaScript syntax error, so the whole
  page script failed to parse and the page never ran. Fixed.

`sql/phase8-run-this-migration.sql` now also creates `public.contact_messages`
with its RLS policies and grants the admin write policies on `slides` and
`activities`. Until that file is run in the Supabase SQL editor the message
tab reports exactly what is missing, and the seeded `public.admins` row is
what lets the owner sign in.

## Verification request fields

The BVN by-phone request form asked for the **mobile network** (MTN, Airtel,
Glo, 9mobile). A phone-number lookup does not need it, and the NIN by-phone
forms never asked for it, so the field was removed: `bvn_by_phone` now
requests only the registered phone number, exactly like `nin_by_phone` and
`nin_by_phone_v3`.

## New-customer activation gate

A customer who has just created an account cannot use a signed-in page until
they do **one** of two things:

1. **Generate their virtual account.** The gate asks for the account name
   (with an explicit consent tick), saves the name on their Supabase user
   (`full_name`, `virtual_account_status = pending`), and calls the
   `create-reserved-account` Edge Function — no BVN or NIN is collected.
   When the function succeeds the bank, account number and name are shown
   with copy buttons. When Paystack is still not deployed the customer is
   told plainly that the account is being generated and the portal opens —
   nothing is invented or faked.
2. **Use a service through the team.** "Use the contact page" or "Chat on
   WhatsApp" (the number comes from `js/shop-config.js`) unlocks the account
   and takes them there.

The dialog is built by `js/account-gate.js` (new, shared) and is shown on all
seven portal pages plus `fund-wallet.html`. PIN products are ordered from the
Exam PINs category inside `portal-services.html`.

How it behaves:

- The choice is remembered in `user_metadata.portal_unlock`
  (`account` / `contact`) **and** in `localStorage` scoped to that account id,
  so the dialog does not come back on another page or another device, and one
  customer's unlock never carries over to the next person using the same
  browser.
- The dialog is a full-screen `role="dialog" aria-modal="true"` overlay. The
  page behind it is made `inert`, body scrolling is locked, and a **Sign out**
  link is always available so nobody is trapped. The closing button reads
  "Enter my dashboard" on the portal and "Continue to funding" on
  `fund-wallet.html`.
- **Existing customers are never blocked.** A customer with a
  `payment_accounts` row, any wallet balance, any verification request or any
  wallet transaction skips the gate; if those checks cannot run the gate
  fails open. Only a brand-new, unused account is gated.
- Until `sql/phase8-run-this-migration.sql` is run there is no
  `payment_accounts` table, so every brand-new customer sees the gate (the
  activity check still protects existing customers).
- The Paystack function is still not deployed, so today the first branch ends
  in the "being generated" state. Only the account name is saved on the user
  (`user_metadata`); no BVN or NIN is ever stored.
- This is a user-interface gate, not a server-side one: a signed-in customer
  can still read their own rows. Enforcing it in RLS would need a column
  (for example `payment_accounts.customer_bvn`) plus policies keyed on it.

## Expired or invalid email links

GoTrue returns a failed link either in the query string or in the hash,
depending on whether the redirect URL already carried a query string, and all
four landing pages now read **both**: `login.html`,
`reset-password.html`, `mai-goro-admin-panel/admin/login.html` and
`mai-goro-admin-panel/admin/reset-password.html`.

A dead confirmation or recovery link now says, for example, "That email link
has expired or was already used. Use “Forgot password?” to send yourself a
fresh one, or log in with your password below." instead of the page looking
broken. The two reset pages keep the "send a fresh link" form open and never
switch to the set-password view off a dead link. The `?confirmed=1`
confirmation messages are unchanged.

## PIN shop merged + Modification Menu & C.A.C services

> **Shortcut — one paste runs everything:** `sql/RUN-ALL-PENDING-MIGRATIONS.sql`
> is phase8 + phase9 + phase10 joined in order. Paste that single file into
> the Supabase SQL Editor and run it; every statement is idempotent. Until it
> has been run, the database has no `category` column and none of the new
> services, so the Modification Menu and C.A.C pages correctly show
> "No … services are listed yet" with the same instruction.

The standalone PIN shop (`buy-pins.html`) is **deleted**; PIN ordering now lives
on its own page: **side panel → Exam PIN Orders** (`portal-exam-pins.html`).
That page shows the `pin_products` cards ("Order PIN" → quantity form →
`pin_orders` row, no payment collected up front) next to the exam service
cards, with the customer's order history underneath. The Verification Services
page (`portal-services.html`) now lists **only NIN and BVN** services — no
Exam PINs and nothing C.A.C-related. A `_redirects` file (Netlify) sends the
old `/buy-pins.html` and `/buy-pins` URLs to `/portal-exam-pins.html`; it
applies when the publish directory is the repository root — otherwise copy it
into the folder Netlify publishes. Old `portal-services.html?category=exam`
links redirect to the PIN page automatically.

The **Modification Menu** is a new service group with six corrections, split by
how they are delivered:

- **NIN corrections need a branch visit** — they require **live face capture**
  and cannot be done remotely (Correction of Name NIN, Correction of DOB NIN,
  Change of Phone Number NIN).
- **BVN corrections are completed online** — the customer submits their BVN
  plus the correct details and the team processes the correction remotely.

| Service | Price | How it is delivered |
| --- | --- | --- |
| Correction of Name NIN | ₦5,000 | Branch visit (live face capture) |
| Correction of Name BVN | ₦7,000 | Online |
| Correction of DOB NIN | ₦60,000 | Branch visit (live face capture) |
| Correction of DOB BVN | ₦5,000 | Online |
| Change of Phone Number NIN | ₦5,000 | Branch visit (live face capture) |
| Change of Phone Number BVN | ₦7,000 | Online |

Prices are stored in `verify_services` and applied by
`sql/phase9-modification-services.sql` (run it **after**
`phase8-run-this-migration.sql`; it also retires the old generic
`nin_modification` / `bvn_modification` rows and updates the C.A.C prices
below). Until it is run the group does not appear in the portal.

The **Modification Menu** and **C.A.C Registration** are independent
side-panel destinations with their own pages — `portal-modification.html` and
`portal-cac.html` — the same way Verification Services and Exam PIN Orders
are. `portal-services.html` keeps NIN, BVN and the Exam PINs group; each page
renders only its own slice of the `verify_services` catalogue, and request
links stay on whichever page the customer is browsing. Both new pages load the
activation gate and appear in the side panel under **Services**.

**NIN corrections — branch visit flow:**

- The customer opens the service and sees why it must be done in person. **No
  NIN or BVN is collected online** for these services.
- They choose a preferred branch visit date, tick that they understand a branch
  visit is required, and submit. A confirmation dialog repeats the listed price
  and states that no wallet charge is made; the wallet is never debited.
- The request is stored in `verify_requests` with
  `lookup_value = 'BRANCH VISIT'`, `status = 'pending'` and
  `extra_details = {"request_type":"branch_visit","preferred_visit_date":"…","branch_visit_confirmed":true}`.
  The database trigger still fills the service name and listed price.
- In **Admin → Verify Requests** the team sees the service, the price, the
  preferred date in the Extra Information box and a *Copy customer contact*
  button: confirm the appointment and payment with the customer, do the live
  face capture at the branch, then approve and paste the outcome so it shows in
  the customer's history (or reject with a reason).

**BVN corrections — online flow:**

- The form collects the **BVN (11 digits, validated)** and the correct value
  (correct full name / correct date of birth / new phone number).
- The request lands in `verify_requests` with `lookup_value = <the BVN>` and
  the correction values in `extra_details`; it follows the normal
  pending → review → deliver path in the admin panel. No wallet debit.

**C.A.C services** (own page, `portal-cac.html`) use the agreed prices —
Business Name **₦25,000**, Limited Company **₦45,000**, Organisation
**price on request** — applied by phase9. Each form collects its requirements:
two proposed names plus proprietor/director/trustee full name, **NIN (11
digits, validated)**, phone number, and nature/object of business or
registered address. The **passport photograph and signature are uploaded in
the form** (JPG/PNG/WEBP, ≤5MB each) to the private `cac-documents` Storage
bucket created by `sql/phase10-cac-documents-storage.sql`; the storage paths
are saved in `extra_details`, and **Admin → Verify Requests** shows them as
one-hour *Passport photo* / *Signature* links. Uploads happen before the
request row is inserted, and a failed upload aborts the submit so no request
is recorded without its documents.

`portal-services.html?category=exam` (an old deep link) now redirects to
`portal-exam-pins.html`; the Exam PINs group on that page still scrolls into
view after the page finishes loading — the smooth scroll used to be dropped
when it fired during page load.

## Files changed

- `server/index.js` — JWT configuration, customer registration, admin-only routes, provider failure handling, and disabled fabricated account generation.
- `server/db.js` — safe customer role defaults for new SQLite records.
- `portal-services.html` and `js/portal-pages.js` — portal-based catalog, service request forms, and pending status.
- `portal.html` — removed browser-generated bank details and unsupported security/verification claims.
- `fund-wallet.html` — corrected funding instructions and unconfigured-state handling.
- `server/.env.example` — documents required secret/admin configuration without a provider key placeholder.
- `sql/phase4-disable-unverified-checkout.sql` — optional Supabase ACL migration disabling the unsafe browser-callable checkout RPC until a trusted provider backend exists.

This round (hosted-site admin panel):

- `mai-goro-admin-panel/admin/login.html` — Supabase sign-in + `is_admin()` allowlist check, friendly error messages, working sign-up and password-reset links.
- `mai-goro-admin-panel/admin/index.html` — Supabase session guard, "access restricted" notice with the exact SQL to run, contact messages read/deleted in Supabase.
- `mai-goro-admin-panel/admin/reset-password.html` — new page to request a reset link and set a new admin password.
- `mai-goro-admin-panel/admin/wallet-fundings.html` — fixed the broken `esc()` helper (JavaScript syntax error that stopped the page from running).
- `js/contact.js` — messages are stored in `public.contact_messages`, with a Netlify Forms fallback when that table is missing; the honeypot is honoured.
- `contact.html` — loads the Supabase client so the contact form can save.
- `js/portal-pages.js` — removed the mobile-network field from the BVN by-phone request form.
- `sql/phase8-run-this-migration.sql` — section 6 creates `public.contact_messages` with its RLS policies and adds the admin write policies for `slides` and `activities`.

This round (activation gate + dead email links):

- `js/account-gate.js` — **new shared module**: the activation dialog itself (BVN form that requests a virtual account, contact/WhatsApp alternative, remembered unlock, existing-customer exemption, sign-out).
- `js/portal-pages.js` — now delegates to `js/account-gate.js` instead of carrying its own copy of the dialog.
- `portal.html`, `portal-wallet.html`, `portal-transactions.html`, `portal-settings.html`, `portal-services.html`, `portal-history.html`, `portal-exam-pins.html`, `fund-wallet.html` — load the gate module. The former `buy-pins.html` shop has been removed; PIN requests now start in `portal-exam-pins.html`.
- `portal-layout.css` — gate styling for light/dark mode with 700px and 420px breakpoints.
- `register.html` — sign-up hint explaining the activation step that follows.
- `login.html`, `reset-password.html` — expired/invalid link notices read from both the query string and the hash.
- `mai-goro-admin-panel/admin/login.html`, `mai-goro-admin-panel/admin/reset-password.html` — same dead-link handling on the admin side.

This round (PIN shop merge + Modification Menu):

- `buy-pins.html` — **removed**; its job moved to `portal-exam-pins.html` (Exam PIN Orders).
- `portal-modification.html`, `portal-cac.html` — **new** pages for the Modification Menu and C.A.C Services, each with its own side-panel entry.
- `js/portal-pages.js` — side-panel entries for the two new pages; Modification Menu split into NIN branch-visit requests (visit date, understanding tick, `BRANCH VISIT` marker) and online BVN corrections (BVN + correct value), full requirement fields on the C.A.C forms (names, NIN, phone, nature/address) with passport-photo/signature file uploads to `cac-documents`; each portal page renders only its own catalogue slice — **verification = NIN + BVN only** (no Exam PINs, no C.A.C), **Exam PINs on the Exam PIN Orders page**, Modification and C.A.C on their own pages; request links stay on the current page; the `?category=` scroll now waits for page load.
- `services.html` — "Browse Exam PINs" points at `portal-exam-pins.html`.
- `_redirects` — **new** Netlify redirect from the removed PIN shop to `portal-exam-pins.html`.
- `sql/phase9-modification-services.sql` — **new** catalog migration: the six modification services (NIN = branch visit, BVN = online) and the agreed C.A.C prices/requirement descriptions (run after phase8).
- `sql/phase10-cac-documents-storage.sql` — **new** private `cac-documents` Storage bucket + policies for the C.A.C passport-photo/signature uploads (run after phase8; customers may only write inside their own folder, admins can read all).
- `mai-goro-admin-panel/admin/verify-requests.html` — the Extra Information box turns `passport_photo_path` / `signature_path` into one-hour signed *Passport photo* / *Signature* links (private bucket).
- `sql/phase2b-pins.sql` — comment now describes the merged portal flow instead of the deleted shop.

## Responsive audit

The project uses shared `style.css` plus page-specific inline styles; verification, wallet, portal, and admin pages each have their own responsive rules. The main stylesheet has breakpoints at 980px, 760px, and 420px, and the verification/funding pages add narrower breakpoints. This change reduced the verification hero decoration and ensured catalog-hidden cards do not remain visible. Browser checks at 320, 360, 375, 390, 414, 768, 1024, 1280, and 1440px found no document-width overflow on the public homepage, about, services, contact, login, registration, password reset, and admin login pages. Wallet, portal, funding, and verification routes redirected to login without an authenticated customer, so those protected layouts were not visually tested.

## Payment and database status

- Paystack Dedicated Virtual Accounts are the best next provider candidate because its current documentation describes customer-linked Nigerian virtual accounts and `charge.success` notifications. Eligibility requires a Nigerian registered business that has completed Paystack go-live; certain business categories also require customer identity validation. This project has no server-side integration, webhook, provider-customer mapping, or confirmation of merchant eligibility, so no live virtual account or automatic crediting is enabled.
- The existing Supabase wallet remains the source of balance/history. No wallet, user, or transaction data was reset or migrated.
- The SQL migration is a reviewed file only; it has **not** been applied to Supabase. Apply it only after the service-role backend replacement is ready, since it intentionally disables direct `charge_wallet` execution.
- Sensitive identity values remain in the existing Supabase request schema. At-rest encryption, retention limits, and a server-only request intake path still need a coordinated migration and key management plan.

## Remaining blockers / release status

- **Not production-ready.** The local UI/API changes have not been deployed or run against the live website.
- The separate SQLite and Supabase identity systems need an explicit migration/integration design before a customer-specific provider account can be safely assigned to the same authenticated customer.
- Obtain and confirm a Nigerian registered merchant account, Paystack DVA activation, settlement configuration, webhook URL/secret, and the permitted customer data collection flow. Paystack’s docs require explicit customer consent for DVA assignment.
- Implement provider customer/account persistence, raw-body webhook signature verification, event idempotency, transaction reconciliation, and server-only atomic wallet crediting before enabling automated funding.
- Review existing SQLite role assignments before any role migration. The local database has two `admin` records; their identities and intended privileges were not changed.
- Confirm all Supabase scripts/policies currently deployed, then test all auth, wallet, admin, and verification flows against a staging project.
- Responsive browser testing, payment sandbox tests, and end-to-end regression tests remain outstanding.
- A Node process started on October 19 is still serving `localhost:5000`; during smoke testing, its contact and activity endpoints returned records without authentication. The patched API on a separate local test port correctly returned 401 for contact, activity, vault, and sensitive operations. Restart the existing process from the updated source before relying on local smoke results. Avoid exposing port 5000 until it has been restarted.
