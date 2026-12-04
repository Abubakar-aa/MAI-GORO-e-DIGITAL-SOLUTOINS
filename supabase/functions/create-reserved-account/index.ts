// ══════════════════════════════════════════════════════════════════════════
// MAI GORO — Supabase Edge Function: create-reserved-account
// Creates a Paystack customer + dedicated virtual bank account (DVA) for a
// signed-in customer and stores it in public.payment_accounts. Idempotent:
// re-running returns the customer's existing account instead of a second one.
//
// Unlike the old Monnify flow, NO BVN or NIN is collected from the customer.
// Paystack issues the dedicated account against the customer's email; any
// identity requirements are handled on Paystack's side (business KYC).
//
// Deploy:
//   supabase functions deploy create-reserved-account
//   supabase secrets set PAYSTACK_SECRET_KEY=sk_... \
//                       PAYSTACK_PREFERRED_BANK=test-bank
//   (PAYSTACK_PREFERRED_BANK is only needed in test mode, where Paystack
//    requires the literal bank slug "test-bank". Omit the secret entirely in
//    live mode and Paystack assigns its default bank.)
//
// The function authenticates the caller's Supabase JWT and uses ONLY the
// service role inside — customers never see provider credentials.
//
// NOTE ON STATUS CODES: supabase-js (v2.118+) DISCARDS the response body of
// any non-2xx response — error.context is always an empty object — so a
// 4xx/5xx message never reaches the browser. Failures are therefore returned
// as HTTP 200 with { ok:false, error:"..." }; the client checks data.error
// first. Do not "fix" these back to 4xx/5xx — the customer would only ever
// see the generic fallback message.
// ══════════════════════════════════════════════════════════════════════════
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const PAYSTACK_SECRET_KEY = Deno.env.get("PAYSTACK_SECRET_KEY")!;
const PAYSTACK_BASE_URL = "https://api.paystack.co";
const PAYSTACK_PREFERRED_BANK = Deno.env.get("PAYSTACK_PREFERRED_BANK") ?? "";

// Thin wrapper over the Paystack REST API. Throws Paystack's own message so
// the customer sees the real reason (e.g. business not activated yet).
async function paystack(path: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  let body: any = null;
  try { body = await res.json(); } catch { /* non-JSON error body */ }
  if (!res.ok || body?.status === false) {
    throw new Error(body?.message || `Paystack request failed (${res.status})`);
  }
  return body;
}

// Find an existing Paystack customer by email (used when a previous attempt
// created the customer but crashed before we stored our row).
async function findCustomer(email: string): Promise<string | null> {
  try {
    const body = await paystack(`/customer/${encodeURIComponent(email)}`);
    return body?.data?.customer_code ?? null;
  } catch {
    return null;
  }
}

// Paystack refuses to create a customer/dedicated account without a phone
// number. Google sign-ups (and older accounts) have no phone in their
// metadata, so accept 080…, 23480… and +23480… and normalise to 080….
function normalizePhone(raw: unknown): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("234")) return "0" + digits.slice(3);
  if (digits.length === 11 && digits.startsWith("0")) return digits;
  return "";
}

Deno.serve(async (req) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") {
    // 200 by design — see NOTE ON STATUS CODES in the header.
    return Response.json({ ok: false, error: "POST only" }, { headers: cors });
  }

  try {
    // 1. Authenticate the caller with THEIR Supabase JWT.
    const supabaseAuthed = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: authRes } = await supabaseAuthed.auth.getUser();
    const user = authRes?.user;
    if (!user) {
      // 200 by design — see NOTE ON STATUS CODES in the header.
      return Response.json({ ok: false, error: "Your session has expired — please sign in again." }, { headers: cors });
    }

    // The activation dialog can pass the phone explicitly, which covers Google
    // sign-ups (they have no phone in their auth metadata).
    const payload = await req.json().catch(() => ({})) as Record<string, unknown>;

    // 2. Already has a funding account? Return it (idempotent).
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);
    const { data: existing } = await admin
      .from("payment_accounts")
      .select("bank_name, account_number, account_name, account_reference, provider, assigned_at")
      .eq("user_id", user.id)
      .eq("provider", "paystack")
      .eq("status", "active")
      .maybeSingle();
    if (existing) {
      return Response.json({ assigned: true, reuse: true, account: existing }, { headers: cors });
    }

    // 3. Customer profile info from auth metadata — first/last name split so
    //    the DVA account name reads like a real bank account name.
    const meta = (user.user_metadata ?? {}) as Record<string, string>;
    const fullName = String(meta.full_name || (user.email ?? "Mai Goro Customer").split("@")[0]).trim();
    const nameParts = fullName.split(/\s+/);
    const firstName = nameParts[0] || "Mai";
    const lastName = nameParts.slice(1).join(" ") || "Customer";
    const phone = normalizePhone(payload.phone ?? meta.phone ?? meta.phone_number);
    if (!phone) {
      return Response.json(
        { ok: false, error: "A phone number is required to create your virtual account. Please add your phone number and try again." },
        { headers: cors },
      );
    }

    // 4. Ensure a Paystack customer exists (idempotent by email).
    let customerCode = "";
    let reusedCustomer = false;
    try {
      const created = await paystack("/customer", {
        method: "POST",
        body: JSON.stringify({
          email: user.email,
          first_name: firstName,
          last_name: lastName,
          phone,
        }),
      });
      customerCode = created?.data?.customer_code ?? "";
    } catch (createErr) {
      // A previous attempt may already have created this customer — look it up.
      customerCode = user.email ? await findCustomer(user.email) : null;
      reusedCustomer = Boolean(customerCode);
      if (!customerCode) throw createErr;
    }
    if (!customerCode) throw new Error("Paystack did not return a customer code");

    // Older customers may exist in Paystack without a phone (for example a
    // Google sign-up). Add it before asking for the dedicated account.
    if (reusedCustomer) {
      try {
        await paystack(`/customer/${encodeURIComponent(customerCode)}`, {
          method: "PUT",
          body: JSON.stringify({ first_name: firstName, last_name: lastName, phone }),
        });
      } catch (updateErr) {
        console.error("create-reserved-account: customer phone update failed:", (updateErr as Error)?.message);
      }
    }

    // 5. Create the dedicated virtual account (NUBAN) for that customer.
    const preferred: Record<string, string> = {};
    if (PAYSTACK_PREFERRED_BANK) preferred.preferred_bank = PAYSTACK_PREFERRED_BANK;
    const nuban = await paystack("/dedicated_account", {
      method: "POST",
      body: JSON.stringify({
        customer: customerCode,
        first_name: firstName,
        last_name: lastName,
        phone,
        ...preferred,
      }),
    });
    const accountNumber = String(nuban?.data?.account_number ?? "");
    if (!accountNumber) throw new Error("Paystack did not return an account number");

    // 6. Persist (service role only).
    const row = {
      user_id: user.id,
      provider: "paystack",
      account_reference: customerCode,
      contract_code: null, // Monnify-only concept; kept for schema compatibility.
      bank_name: nuban?.data?.bank?.name ?? "Paystack Bank",
      account_number: accountNumber,
      account_name: nuban?.data?.account_name || fullName,
      status: "active",
    };
    const { data: stored, error: storeErr } = await admin
      .from("payment_accounts")
      .upsert(row, { onConflict: "user_id,provider" })
      .select()
      .single();
    if (storeErr) throw storeErr;

    return Response.json({ assigned: true, account: stored }, { headers: cors });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    // A missing phone is a user-fixable issue, not a setup problem — show a
    // plain message without the diagnostic suffix.
    if (/phone number is required/i.test(message)) {
      return Response.json(
        { ok: false, error: "Your account has no phone number yet. Please add your phone number and try again." },
        { headers: cors },
      );
    }
    // Harmless setup diagnostics appended to the visible error: which key
    // TYPE is configured (never the key itself) and whether the test-bank
    // secret is set. Turns "Dedicated NUBAN is not available…" into an
    // instantly diagnosable report.
    const setup =
      `key=${PAYSTACK_SECRET_KEY.startsWith("sk_test_") ? "test" : PAYSTACK_SECRET_KEY.startsWith("sk_live_") ? "live" : "empty/unknown"}, ` +
      `preferred_bank=${PAYSTACK_PREFERRED_BANK || "not set"}`;
    console.error("create-reserved-account:", message || err, `[${setup}]`);
    // Paystack's own messages (business not activated, validation required…)
    // are written for end users — pass them through so the customer knows
    // exactly what is needed instead of a vague failure. HTTP 200 by design —
    // see NOTE ON STATUS CODES in the header.
    return Response.json(
      { ok: false, error: `${message || "Could not assign a funding account right now — try again shortly."} (setup: ${setup})` },
      { headers: cors },
    );
  }
});
