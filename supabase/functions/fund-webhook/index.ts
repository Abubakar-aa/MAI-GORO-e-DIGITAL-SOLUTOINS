// ══════════════════════════════════════════════════════════════════════════
// MAI GORO — Supabase Edge Function: fund-webhook
// Receives Paystack dedicated-virtual-account deposit notifications, verifies
// the HMAC-SHA512 signature, and credits the customer wallet exactly once.
//
// Deploy:
//   supabase functions deploy fund-webhook --no-verify-jwt   (webhooks are unauthenticated by design)
//   supabase secrets set PAYSTACK_SECRET_KEY=...
// In the Paystack dashboard → Settings → Webhooks set the URL:
//   https://<project-ref>.supabase.co/functions/v1/fund-webhook
//
// SAFETY MODEL
//   1. Signature check: x-paystack-signature = HMAC-SHA512(raw body, secret key).
//      Paystack signs test-mode and live webhooks alike, so there is NO
//      unsigned exception anywhere. Missing or mismatched → 401, no ledger write.
//   2. Only "money received" events on our dedicated accounts are processed;
//      every other event type is acknowledged and ignored.
//   3. Double-credit protection is enforced in the database itself
//      (credit_wallet_verified + unique index on provider_reference) — a replayed
//      webhook returns "duplicate" and does NOT credit twice.
//   4. The credited amount is Paystack's data.amount — the money that actually
//      arrived. Paystack's fees are settled on their side, never client-side.
//   5. Paystack amounts arrive in KOBO (₦100 = 10000); we divide by 100 once,
//      here, and the ledger stores naira.
//
// VERIFY BEFORE GO-LIVE: confirm the field names below against
// paystack.com/docs once a test transfer has been simulated with the test key
// (the function logs and ignores anything it does not recognise).
// ══════════════════════════════════════════════════════════════════════════
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAYSTACK_SECRET_KEY = Deno.env.get("PAYSTACK_SECRET_KEY")!;

async function hmacSha512Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return Response.json({ error: "POST only" }, { status: 405 });

  const rawBody = await req.text();
  const provided = req.headers.get("x-paystack-signature") ?? "";

  // Paystack signs every webhook (test and live) with the secret key.
  if (!provided) {
    return Response.json({ error: "missing signature" }, { status: 401 });
  }
  const expected = await hmacSha512Hex(PAYSTACK_SECRET_KEY, rawBody);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    console.error("fund-webhook: signature mismatch");
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  // Paystack sends { event, data: {...} }. Money landing in a dedicated
  // virtual account arrives as charge.success with the DVA as receiver.
  const eventType = String(payload?.event ?? "");
  const data = payload?.data ?? {};
  const auth = data?.authorization ?? {};
  const txStatus = String(data?.status ?? "").toUpperCase();
  const channel = String(auth?.channel ?? "").toLowerCase();
  const receiverAccount =
    String(auth?.receiver_bank_account_number ?? "") ||
    String(auth?.receiver_account_number ?? "") ||
    "";
  if (eventType !== "charge.success" || txStatus !== "SUCCESS" || (!receiverAccount && channel !== "dedicated_nuban")) {
    console.log(`fund-webhook: ignored event ${eventType || "(none)"} status=${txStatus} channel=${channel}`);
    return Response.json({ ok: true, ignored: true });
  }

  const provider = "paystack";
  // Paystack's amounts are in kobo; the ledger is in naira.
  const amountNaira = Number(data?.amount ?? 0) / 100;
  const providerReference = String(data?.reference ?? data?.id ?? "");
  const customerCode = String(data?.customer?.customer_code ?? "");

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

  // 1. Resolve the customer from OUR stored account mapping — never trust the
  //    webhook to say who should be credited beyond these identifiers.
  let userId: string | null = null;
  if (receiverAccount) {
    const { data: acct } = await admin
      .from("payment_accounts")
      .select("user_id")
      .eq("provider", provider)
      .eq("account_number", receiverAccount)
      .eq("status", "active")
      .maybeSingle();
    userId = acct?.user_id ?? null;
  }
  if (!userId && customerCode) {
    // Fallback: match on the Paystack customer code we stored at account creation.
    const { data: acct } = await admin
      .from("payment_accounts")
      .select("user_id")
      .eq("provider", provider)
      .eq("account_reference", customerCode)
      .eq("status", "active")
      .maybeSingle();
    userId = acct?.user_id ?? null;
  }
  if (!userId) {
    console.error(`fund-webhook: no customer for account=${receiverAccount || "(none)"} customer=${customerCode || "(none)"}`);
    return Response.json({ ok: true, unresolved: true });
  }

  // 2. Credit exactly this amount — the money that actually arrived.
  if (!(amountNaira > 0)) {
    console.error(`fund-webhook: non-positive amount kobo=${data?.amount}`);
    return Response.json({ ok: true, ignored: true });
  }
  if (!providerReference) {
    console.error("fund-webhook: event carried no transaction reference — cannot deduplicate, ignoring");
    return Response.json({ ok: true, ignored: true });
  }

  const { data: credited, error: creditErr } = await admin.rpc("credit_wallet_verified", {
    p_user_id: userId,
    p_amount: amountNaira,
    p_reference: `VF-${providerReference.slice(0, 16)}`,
    p_description: "Wallet funding via transfer to your dedicated account",
    p_provider: provider,
    p_provider_reference: providerReference,
  });

  if (creditErr) {
    console.error("fund-webhook: credit error", creditErr.message);
    // Return 500 so Paystack retries; the DB uniqueness guard keeps retries safe.
    return Response.json({ error: "credit failed" }, { status: 500 });
  }

  console.log(`fund-webhook: ${credited?.status} user=${userId} amount=${amountNaira}`);
  return Response.json({ ok: true, result: credited?.status ?? "processed" });
});

// Constant-time comparison to avoid leaking signature bytes via timing.
function timingSafeEqual(a: string, b: string): boolean {
  let mismatch = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  for (let i = len; i < b.length; i++) mismatch |= b.charCodeAt(i);
  return mismatch === 0;
}
