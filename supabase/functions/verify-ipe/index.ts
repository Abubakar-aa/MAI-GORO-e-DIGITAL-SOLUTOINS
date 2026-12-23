// ══════════════════════════════════════════════════════════════════════════
// MAI GORO — Supabase Edge Function: verify-ipe
// Submits an IPE clearance request to Arewa Smart and charges the customer's
// wallet only after the provider accepts the request.
//
// Arewa Smart processes IPE asynchronously: the POST returns a reference and
// "pending". The request is saved in verify_requests so the customer/admin can
// track it. Nothing is charged if the provider rejects or cannot be reached.
//
// Deploy: Supabase Dashboard → Edge Functions → verify-ipe → paste this file.
// Secrets required:
//   AREWASMART_API_KEY
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (built in)
//
// Provider endpoints:
//   POST /api/v1/nin/ipe   field_code 002 (standard IPE only)
//   GET  /api/v1/nin/ipe?tracking_id=...  (status check, admin use)
// ══════════════════════════════════════════════════════════════════════════
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const AREWASMART_API_KEY = Deno.env.get("AREWASMART_API_KEY") ?? "";
const AREWASMART_BASE_URL = "https://api.arewasmart.com.ng/api/v1";
const TIMEOUT_MS = 25000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

/** Standard IPE clearance only. MOD IPE has been retired. */
const FIELD_CODES: Record<string, string> = {
  ipe_clearance: "002",   // standard IPE — instant IPE on failed enrolment
};

function isProviderBalanceFailure(body: any, statusCode: number): boolean {
  const detail = [body?.message, body?.error, body?.code, body?.description]
    .filter((value) => value !== undefined && value !== null)
    .map((value) => String(value))
    .join(" ")
    .toLowerCase();
  return statusCode === 402 ||
    /(insufficient|not enough|low|empty|depleted).{0,35}(balance|credit|fund|wallet|account)|(balance|credit|fund|wallet|account).{0,35}(insufficient|not enough|low|empty|depleted)/i.test(detail);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" });

  try {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ ok: false, error: "invalid_request" });

    // IPE Clearance has moved to verify-s8v. Keep this function deployed only
    // as legacy reference; no new request should be submitted through Arewa.
    return json({
      ok: false,
      error: "service_moved",
      message: "IPE Clearance now uses S8V. Please submit it from Verification Services.",
    });

    // Legacy Arewa implementation kept below for reference only.
    const serviceCode = String(body.service_code ?? "").trim();
    const trackingId = String(body.tracking_id ?? "").replace(/\s+/g, "").toUpperCase();
    const fieldCode = FIELD_CODES[serviceCode];
    if (!fieldCode) {
      return json({ ok: false, error: "unsupported_service", message: "This IPE service is not available." });
    }
    // Arewa Smart requires at least 8 alphanumeric characters.
    if (!/^[A-Z0-9]{8,25}$/.test(trackingId)) {
      return json({
        ok: false,
        error: "invalid_tracking_id",
        message: "Enter a valid enrolment tracking ID (at least 8 letters or numbers).",
      });
    }

    // Identify the signed-in customer. The function never trusts a user_id
    // from the request body.
    const authed = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: authData } = await authed.auth.getUser();
    const user = authData?.user;
    if (!user) return json({ ok: false, error: "not_authenticated", message: "Please sign in again." });

    const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

    const { data: service } = await db
      .from("verify_services")
      .select("id,code,name,price,active")
      .eq("code", serviceCode)
      .maybeSingle();
    if (!service || !service.active) {
      return json({ ok: false, error: "service_unavailable", message: "This IPE service is not available right now." });
    }

    const price = Number(service.price) || 0;
    if (price <= 0) {
      return json({ ok: false, error: "invalid_price", message: "This IPE service price is not set. Please contact support." });
    }

    // Do not submit the same tracking ID twice. This protects the customer
    // from a duplicate provider charge if they retry after a slow response.
    const { data: existing } = await db
      .from("verify_requests")
      .select("request_code,status")
      .eq("user_id", user.id)
      .eq("service_id", service.id)
      .eq("lookup_value", trackingId)
      .in("status", ["pending", "approved"])
      .limit(1)
      .maybeSingle();
    if (existing) {
      return json({
        ok: false,
        error: "duplicate_request",
        message: `This tracking ID already has a ${existing.status} request (${existing.request_code}). Check your verification history before submitting again.`,
      });
    }

    // Pre-check the wallet so we can give a useful message before calling the
    // provider. The final, atomic balance check is inside service_charge().
    const { data: wallet } = await db.from("wallets").select("balance").eq("user_id", user.id).maybeSingle();
    const balance = Number(wallet?.balance ?? 0);
    if (balance < price) {
      return json({
        ok: false,
        error: "insufficient_balance",
        balance,
        required: price,
        message: "Your wallet balance is not enough. Fund your wallet, then try again.",
      });
    }

    if (!AREWASMART_API_KEY) {
      return json({ ok: false, error: "server_not_configured", message: "The IPE service is not configured. Please contact support." });
    }

    const requestCode = "VR-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let providerStatus = 0;
    let providerBody: any = null;
    try {
      // Do not retry: a retried POST could create a duplicate IPE request and
      // charge the provider twice.
      const response = await fetch(`${AREWASMART_BASE_URL}/nin/ipe`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${AREWASMART_API_KEY}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          field_code: fieldCode,
          tracking_id: trackingId,
          description: `${service.name} - Mai Goro ${requestCode}`,
        }),
        signal: controller.signal,
      });
      providerStatus = response.status;
      providerBody = await response.json().catch(() => null);
    } catch (_) {
      return json({
        ok: false,
        error: "provider_unreachable",
        message: "The IPE provider could not be reached. Nothing was charged. Please try again.",
      });
    } finally {
      clearTimeout(timer);
    }

    if (String(providerBody?.status ?? "").toLowerCase() !== "success" && providerBody?.status !== true) {
      if (isProviderBalanceFailure(providerBody, providerStatus)) {
        return json({
          ok: false,
          error: "provider_unavailable",
          message: "The IPE service is temporarily unavailable. Nothing was charged. Please try again later.",
        });
      }
      return json({
        ok: false,
        error: "provider_error",
        message: String(
          providerBody?.message ??
          providerBody?.error ??
          "The provider rejected this request. Nothing was charged. Check the tracking ID and try again.",
        ),
      });
    }

    const providerData = providerBody?.data ?? {};
    const providerReference = String(
      providerData.reference ?? providerData.trx_ref ?? providerData.request_id ?? providerData.id ??
      providerBody?.reference ?? providerBody?.trx_ref ?? providerBody?.request_id ?? providerBody?.id ?? "",
    ).trim();
    const providerState = String(providerData.status ?? "pending").toLowerCase();
    const providerComment = String(
      providerData.comment ?? providerData.response ?? providerBody?.message ?? "",
    ).trim();
    const completed = providerState === "completed" || providerState === "success";
    if (providerState === "failed" || providerState === "rejected") {
      return json({
        ok: false,
        error: "provider_rejected",
        message: providerComment || "The provider rejected this IPE request. Nothing was charged.",
      });
    }

    const metadata = (user.user_metadata ?? {}) as Record<string, string>;
    const customerName = metadata.full_name || metadata.name || null;
    const customerPhone = metadata.phone || metadata.phone_number || null;
    const resultText = [
      `Provider reference: ${providerReference || "—"}`,
      `Status: ${providerState || "pending"}`,
      providerComment,
      completed ? "" : "The provider is still processing this clearance. Check your history for updates.",
    ].filter(Boolean).join("\n");
    const extraDetails = {
      provider: "arewasmart",
      provider_reference: providerReference || undefined,
      tracking_id: trackingId,
      field_code: fieldCode,
      provider_status: providerState || "pending",
      provider_comment: providerComment || undefined,
    };

    // Charge only after the provider accepted the request.
    const { data: newBalance, error: chargeError } = await db.rpc("service_charge", {
      p_user_id: user.id,
      p_amount: price,
      p_service_code: service.code,
      p_description: `Paid for ${service.name}`,
    });

    if (chargeError) {
      // The provider accepted the request but the wallet could not be charged.
      // Record it so the admin can collect payment / follow up.
      await db.from("verify_requests").insert({
        request_code: requestCode,
        user_id: user.id,
        user_email: user.email,
        service_id: service.id,
        lookup_value: trackingId,
        customer_name: customerName,
        customer_phone: customerPhone,
        status: "pending",
        result_text: resultText,
        extra_details: JSON.stringify({ ...extraDetails, payment_failed: true }),
      });
      return json({
        ok: false,
        error: "charge_failed",
        message: `The provider accepted the request, but your wallet could not be charged. Contact support with reference ${providerReference || requestCode}.`,
      });
    }

    const { error: insertError } = await db.from("verify_requests").insert({
      request_code: requestCode,
      user_id: user.id,
      user_email: user.email,
      service_id: service.id,
      lookup_value: trackingId,
      customer_name: customerName,
      customer_phone: customerPhone,
      status: completed ? "approved" : "pending",
      result_text: resultText,
      extra_details: JSON.stringify(extraDetails),
    });
    if (insertError) console.error("IPE request insert failed:", insertError.message);

    return json({
      ok: true,
      amount: price,
      balance: Number(newBalance),
      request_code: requestCode,
      provider_reference: providerReference,
      status: providerState || "pending",
      message: completed
        ? "IPE clearance completed."
        : "IPE request submitted. The provider is processing it.",
    });
  } catch (error) {
    console.error("verify-ipe error:", (error as Error)?.message);
    return json({ ok: false, error: "unexpected", message: "Something went wrong. Please try again." });
  }
});
