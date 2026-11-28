# Mai Goro — Admin Panel Setup Guide

## Login + Slides Manager + Daily Activities Log

This package gives your website a secure admin area:

|Page|Address|Who can see it|
|-|-|-|
|Admin login|`your-site.netlify.app/mai-goro-admin-panel/admin/login.html`|Nobody until you create their account|
|Admin dashboard|`your-site.netlify.app/mai-goro-admin-panel/admin/index.html`|Logged-in admins only|
|Password reset|`your-site.netlify.app/mai-goro-admin-panel/admin/reset-password.html`|Anyone with the emailed link|
|Live slides|Loaded automatically on your homepage slider|Everyone (public can only READ)|

---

## How sign-in works now (important)

The panel is a **static site** — it is hosted by Netlify, so there is no
server process behind it. Sign-in therefore runs against **Supabase Auth**,
the same sign-in the customer portal uses, and access is granted by the
**`public.admins` allowlist**:

1. You sign in with your email and password (Supabase Auth).
2. The panel calls `is_admin()`, which checks whether your email is in
   `public.admins`.
3. If it is → the dashboard opens. If it is not → you are signed out again
   and the page tells you the exact SQL line to run.

The old Express backend on `http://localhost:5000` is only used as a
fallback when you are running it on your own computer.

**To give someone admin access**, run this in Supabase → SQL Editor:

```sql
insert into public.admins (email) values ('their@email.com');
```

To remove it again:

```sql
delete from public.admins where email = 'their@email.com';
```

The `sql/phase8-run-this-migration.sql` file in the project root creates the
`admins` table, seeds it with the owner email, and creates the
`contact_messages` table used by the contact form and the message tab.

**Password reset links** need the redirect URL allow-listed in
Supabase → Authentication → URL Configuration → Redirect URLs:

```
https://your-site.netlify.app/mai-goro-admin-panel/admin/reset-password.html
https://your-site.netlify.app/reset-password.html
```

\---

## STEP 1 — Create your free database (Supabase)

1. Go to **https://supabase.com** → sign up (free, works with Google login).
2. Click **"New project"**.

   * Name: `maigoro-website`
   * Database password: click *Generate* and **save it somewhere safe**
   * Region: choose the closest to you
3. Wait \~2 minutes for the project to finish setting up.

## STEP 2 — Create the tables (copy-paste SQL)

1. In Supabase, click the **SQL Editor** icon in the left sidebar → **+ New query**.
2. Delete anything in the box, paste ALL of the code below, then click **RUN**:

```sql
-- Slides table (homepage opportunities)
create table slides (
  id uuid primary key default gen\\\\\\\_random\\\\\\\_uuid(),
  title text not null,
  image\\\\\\\_url text not null,
  link text,
  created\\\\\\\_at timestamptz default now()
);

-- Daily activities log
create table activities (
  id uuid primary key default gen\\\\\\\_random\\\\\\\_uuid(),
  entry\\\\\\\_date date not null default current\\\\\\\_date,
  title text not null,
  notes text,
  created\\\\\\\_at timestamptz default now()
);

-- Security rules: public can READ slides, only logged-in admins can change anything
alter table slides enable row level security;
alter table activities enable row level security;

create policy "public can view slides"   on slides for select using (true);
create policy "admins can add slides"    on slides for insert to authenticated with check (true);
create policy "admins can delete slides" on slides for delete to authenticated using (true);

create policy "admins can view activities"   on activities for select to authenticated using (true);
create policy "admins can add activities"    on activities for insert to authenticated with check (true);
create policy "admins can delete activities" on activities for delete to authenticated using (true);

-- Image storage bucket for slide flyers
insert into storage.buckets (id, name, public) values ('slide-images', 'slide-images', true);

create policy "public can view images"  on storage.objects for select using (bucket\\\\\\\_id = 'slide-images');
create policy "admins can upload images" on storage.objects for insert to authenticated with check (bucket\\\\\\\_id = 'slide-images');
create policy "admins can delete images" on storage.objects for delete to authenticated using (bucket\\\\\\\_id = 'slide-images');
```

You should see "Success. No rows returned" — that's correct.

## STEP 3 — Create YOUR admin account

1. In Supabase left sidebar → **Authentication** → **Users** → **Add user** → **Create new user**.
2. Enter YOUR email and a strong password. **Uncheck** "Auto Confirm User" is NOT needed — just create; then click the user in the list and press **"Send confirmation email"** OR toggle email confirmed ON so you can log in immediately.
3. **Add yourself to the admins list** (Supabase → SQL Editor):

   ```sql
   insert into public.admins (email) values ('your@email.com');
   ```

   Without this row the sign-in works but the dashboard says
   "Access restricted — your account is not on the admins list".
4. **Optional — keep registration private:** go to **Authentication → Sign In / Providers** and turn **OFF** "Allow new users to sign up". The admin sign-in page can also create the account for you, but a hand-made account is the simplest route.

## STEP 4 — Connect the website to the database

1. In Supabase → **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key.
3. Open `admin/js/config.js` in this package and paste them over the two placeholder lines.
4. Open `public/slider-config.js` and paste the SAME two values there.

## STEP 5 — Upload to your Netlify site

1. Copy the **`admin/`** folder into your website's project folder (next to your `index.html`).
2. Copy **`public/mg-slider.js`** and **`public/slider-config.js`** into your website's folder (e.g. into a `js/` folder).
3. Commit/push (or drag-and-drop the folder into Netlify) to redeploy.

## STEP 6 — Connect the homepage slider

In your homepage `index.html`, find the whole "What is Currently Going" section.
Replace the old hardcoded slider code (the 6 slides markup + its script) with:

```html
<div id="mg-slides"></div>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="js/slider-config.js"></script>
<script src="js/mg-slider.js"></script>
```

(Adjust the paths if you put the files somewhere else.)

## STEP 7 — Test

1. Go to `your-site.netlify.app/mai-goro-admin-panel/admin/login.html` and log in with your admin email/password.
2. Add a test slide with a flyer image → check it appears on the homepage.
3. Record a test activity → it stays private inside the admin dashboard.
4. Delete the test slide/activity to clean up.

\---

## Adding more admins later

1. Supabase → Authentication → Users → Add user → create their account.
2. Supabase → SQL Editor → `insert into public.admins (email) values ('their@email.com');`
3. Send them `your-site.netlify.app/mai-goro-admin-panel/admin/login.html` to sign in.

## Adding public user registration (LATER, when ready)

When you want students/customers to create their own accounts, turn sign-ups back ON
in Authentication settings and build a register page using `sb.auth.signUp({email, password})`.
Do this only when you actually need public accounts.

## Folder contents

```
admin/
  login.html          → admin sign-in page (Supabase Auth + admins allowlist)
  index.html          → dashboard (slides + daily activities + contact messages)
  reset-password.html → request a reset link and set a new password
  verify-requests.html, wallet-fundings.html, pin-orders.html
  js/config.js        → paste your Supabase keys here
public/
  mg-slider.js      → homepage slider that reads slides from the database
  slider-config.js  → paste the same Supabase keys here
```

