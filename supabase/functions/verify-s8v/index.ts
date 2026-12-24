// MAI GORO — Supabase Edge Function: verify-s8v
// Handles S8V IPE Clearance and NIN Personalization (regular + express).
// The customer wallet is charged only after S8V accepts the request.
// S8V is asynchronous, so pending requests are checked from Verification History.
//
// Deploy: Supabase Dashboard → Edge Functions → verify-s8v → paste this file.
// Secret required: S8V_API_TOKEN
//
// S8V endpoints (form-urlencoded body works; token + tracking_id):
//   POST https://www.s8v.ng/api/clearance
//   POST https://www.s8v.ng/api/clearance/status
//   POST https://www.s8v.ng/api/personalization
//   POST https://www.s8v.ng/api/personalization/express
//   POST https://www.s8v.ng/api/personalization/check   (id or tracking_id)

import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const S8V_API_TOKEN = Deno.env.get("S8V_API_TOKEN") ?? "";
const S8V_SUBMIT_URL = "https://www.s8v.ng/api/clearance";
const S8V_STATUS_URL = "https://www.s8v.ng/api/clearance/status";
const S8V_PERSONALIZATION_URL = "https://www.s8v.ng/api/personalization";
const S8V_PERSONALIZATION_EXPRESS_URL = "https://www.s8v.ng/api/personalization/express";
const S8V_PERSONALIZATION_CHECK_URL = "https://www.s8v.ng/api/personalization/check";
const TIMEOUT_MS = 25000;

type ServiceCode = "ipe_clearance" | "nin_ipe_clearance" | "nin_personalization_express";
const SUPPORTED: ServiceCode[] = ["ipe_clearance", "nin_ipe_clearance", "nin_personalization_express"];
const isPersonalization = (code: string) => code === "nin_ipe_clearance" || code === "nin_personalization_express";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS, "Content-Type": "application/json" },
});

type ProviderState = "pending" | "completed" | "failed";

const lower = (value: unknown) => String(value ?? "").trim().toLowerCase();
const dataOf = (body: any) => body?.data && typeof body.data === "object" && !Array.isArray(body.data) ? body.data : body;

function errorText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map(errorText).filter(Boolean).join(" ");
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).map(errorText).filter(Boolean).join(" ");
  }
  return String(value);
}

function messageOf(body: any): string {
  const data = dataOf(body);
  return errorText(body?.message) || errorText(body?.error) || errorText(body?.errors) ||
    errorText(data?.message) || errorText(data?.error) || errorText(data?.errors);
}

function rawStatusOf(body: any): string {
  const data = dataOf(body);
  return lower(data?.status ?? body?.status ?? body?.state ?? "").replace(/[\s-]+/g, "_");
}

function resultOf(body: any): string {
  const data = dataOf(body);
  const value = data?.response ?? body?.response ?? data?.result ?? body?.result ?? (typeof body?.data === "string" ? body.data : "");
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  try { return JSON.stringify(value); } catch { return String(value); }
}

function pickField(obj: any, keys: string[]): string {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
}

function normalizePersonalizationData(data: any): Record<string, string> {
  const d = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  return {
    firstName: pickField(d, ["firstName", "firstname", "first_name", "givenNames", "given_name"]),
    middleName: pickField(d, ["middleName", "middlename", "middle_name", "middleNames"]),
    lastName: pickField(d, ["lastName", "lastname", "last_name", "surname", "surName"]),
    dateOfBirth: pickField(d, ["dateOfBirth", "birthdate", "dob", "date_of_birth", "birth_date"]),
    gender: pickField(d, ["gender", "sex"]),
    idNumber: pickField(d, ["idNumber", "nin", "NIN", "nin_number"]),
    phone: pickField(d, ["phone", "telephoneno", "telephoneNo", "phone_number", "mobile", "msisdn"]),
    tracking_id: pickField(d, ["tracking_id", "trackingId", "trackingID"]),
    photo: pickField(d, ["photo", "photograph", "image", "picture", "passport"]),
    address: pickField(d, ["residenceAddress", "address", "residence_address", "residenceAdressLine1", "residence_address_line1"]),
  };
}

function personalizationResultText(data: any): string {
  const n = normalizePersonalizationData(data);
  const name = [n.firstName, n.middleName, n.lastName].filter(Boolean).join(" ").trim();
  const lines = [
    name ? `Name: ${name}` : "",
    n.idNumber ? `NIN: ${n.idNumber}` : "",
    n.dateOfBirth ? `Date of birth: ${n.dateOfBirth}` : "",
    n.gender ? `Gender: ${n.gender}` : "",
    n.phone ? `Phone: ${n.phone}` : "",
    n.tracking_id ? `Tracking ID: ${n.tracking_id}` : "",
  ].filter(Boolean);
  return lines.join("\n");
}

// IPE clearance responses may carry the issued NIN and/or a new tracking id
// inside `data`. Surface them whenever the provider actually sends them —
// nothing is invented: keys not present in the response are simply skipped.
function clearanceResultText(data: any, submittedTrackingId: string): string {
  const d = data && typeof data === "object" && !Array.isArray(data) ? data : null;
  if (!d) return "";
  const nin = pickField(d, ["nin", "NIN", "new_nin", "newNin", "newNIN", "NEW_NIN", "idNumber", "id_number", "nin_number"]);
  const returnedTracking = pickField(d, [
    "new_tracking_id", "newTrackingId", "newTrackingID", "newTrackingId", "new_trackingId", "NEW_TRACKING_ID",
    "tracking_id", "trackingId", "trackingID", "TRACKING_ID",
  ]);
  const lines: string[] = [];
  if (nin) lines.push(`NIN: ${nin}`);
  if (returnedTracking && returnedTracking.toUpperCase() !== String(submittedTrackingId ?? "").trim().toUpperCase()) {
    lines.push(`New Tracking ID: ${returnedTracking}`);
  }
  return lines.join("\n");
}

const failedWords = ["failed", "failure", "unsuccessful", "rejected", "error", "declined", "cancelled", "canceled"];
const completedWords = ["successful", "completed", "complete", "cleared", "approved"];

function classify(body: any, forStatus: boolean): ProviderState {
  const raw = rawStatusOf(body);
  const result = resultOf(body);
  if (failedWords.includes(raw) || body?.success === false || body?.ok === false || body?.status === false || dataOf(body)?.status === false) {
    return "failed";
  }
  // "success"/"ok" on its own usually means the API accepted the call, not
  // that clearance finished. On submit, even "Successful" without a returned
  // result is treated as accepted/pending; the status check will confirm.
  if (completedWords.includes(raw)) {
    const clearlyDone = ["completed", "complete", "cleared", "approved"].includes(raw);
    if (result || forStatus || clearlyDone) return "completed";
    return "pending";
  }
  if (result) return "completed";
  return "pending";
}

function buildResultText(state: ProviderState, trackingId: string, result: string, message: string, serviceCode: string): string {
  const lines = [
    `Tracking ID: ${trackingId}`,
    `Status: ${state === "completed" ? "Successful" : state === "failed" ? "Failed" : "Pending"}`,
  ];
  if (result) lines.push(`Result: ${result}`);
  if (state === "pending") {
    lines.push("Your request is being processed. Please check back shortly...");
  } else if (message) {
    lines.push(message);
  }
  // A completed IPE clearance whose provider response carries no NIN needs a
  // clear next step instead of a bare "Successful".
  if (state === "completed" && serviceCode === "ipe_clearance" && !result.includes("NIN:")) {
    lines.push("Your NIN is not in this response — contact support with your tracking ID to receive it.");
  }
  return lines.filter(Boolean).join("\n");
}

async function callS8v(url: string, fields: Record<string, string>) {
  const form = new URLSearchParams();
  form.set("token", S8V_API_TOKEN);
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null && String(value) !== "") form.set(key, String(value));
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json",
      },
      body: form.toString(),
      signal: controller.signal,
    });
    const text = await response.text().catch(() => "");
    let body: any = null;
    if (text) {
      try { body = JSON.parse(text); } catch { body = null; }
    }
    return { response, body, text };
  } finally {
    clearTimeout(timer);
  }
}

async function getUser(req: Request) {
  const auth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data } = await auth.auth.getUser();
  return data?.user ?? null;
}

function parseExtra(value: unknown): Record<string, any> {
  try {
    if (typeof value === "string") return JSON.parse(value);
    if (value && typeof value === "object") return value as Record<string, any>;
  } catch { /* ignore malformed history */ }
  return {};
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed", message: "Method not allowed." });

  try {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ ok: false, error: "invalid_request", message: "Invalid request." });

    const user = await getUser(req);
    if (!user) return json({ ok: false, error: "not_authenticated", message: "Please sign in again." });

    const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);
    if (!S8V_API_TOKEN) {
      return json({ ok: false, error: "server_not_configured", message: "S8V is not configured yet. Please contact support." });
    }

    /* ── Check status of a pending S8V request ─────────────────────────── */
    if (body.action === "status" || body.action === "admin_status") {
      const adminAction = body.action === "admin_status";
      const requestCode = String(body.request_code ?? "").trim();
      if (!requestCode) return json({ ok: false, error: "missing_request_code", message: "Missing request reference." });

      if (adminAction) {
        // Only panel admins (public.admins allowlist) may check any customer's
        // request; regular customers still only ever reach their own rows.
        const { data: adminRow } = await db.from("admins")
          .select("email").ilike("email", user.email ?? "").maybeSingle();
        if (!adminRow) return json({ ok: false, error: "forbidden", message: "Admin access required." });
      }

      const requestQuery = db.from("verify_requests")
        .select("request_code,user_id,lookup_value,status,result_text,extra_details")
        .eq("request_code", requestCode);
      if (!adminAction) requestQuery.eq("user_id", user.id);
      const { data: request, error } = await requestQuery.maybeSingle();
      if (error || !request) return json({ ok: false, error: "request_not_found", message: "Request not found." });

      const extra = parseExtra(request.extra_details);
      if (extra.provider !== "s8v") {
        return json({ ok: false, error: "unsupported_request", message: "This request is not an S8V request." });
      }
      // Customers can only refresh while pending. Admins may also re-check a
      // failed request (S8V can still finish or refund it afterwards), but a
      // request that was already delivered is never overwritten.
      if (request.status !== "pending" && (!adminAction || request.status === "approved")) {
        return json({ ok: true, status: request.status, result: request.result_text ?? "", unchanged: true });
      }

      const serviceCode = String(extra.service_code ?? "ipe_clearance");
      const trackingId = String(extra.tracking_id ?? request.lookup_value ?? "").trim().toUpperCase();
      const s8vId = String(extra.s8v_id ?? extra.provider_request_id ?? "").trim();
      const statusUrl = isPersonalization(serviceCode) ? S8V_PERSONALIZATION_CHECK_URL : S8V_STATUS_URL;
      const statusFields: Record<string, string> = isPersonalization(serviceCode) && s8vId
        ? { id: s8vId }
        : { tracking_id: trackingId };

      let response: Response, providerBody: any, text: string;
      try {
        ({ response, body: providerBody, text } = await callS8v(statusUrl, statusFields));
      } catch {
        return json({ ok: false, error: "provider_unreachable", message: "S8V could not be reached. Please try again." });
      }

      const providerMessage = messageOf(providerBody);
      const notFound = response.status === 404 || /not found|no record|does not exist/i.test(providerMessage || text || "");
      if (notFound) {
        return json({
          ok: true,
          status: "pending",
          provider_status: "pending",
          result: request.result_text ?? "",
          message: "Your request is being processed. Please check back shortly...",
        });
      }
      if (response.status === 401 || response.status === 403) {
        return json({ ok: false, error: "provider_auth_error", message: "S8V rejected our API token. Please contact support." });
      }
      if (!response.ok || !providerBody) {
        console.error("S8V status failed:", response.status, providerMessage || text.slice(0, 300));
        return json({
          ok: false,
          error: "provider_status_error",
          message: providerMessage || "S8V could not check this request right now. Please try again shortly.",
        });
      }
      if (providerMessage && (providerBody?.error || providerBody?.success === false || providerBody?.ok === false)) {
        return json({ ok: false, error: "provider_status_error", message: providerMessage });
      }

      const state = classify(providerBody, true);
      // An admin re-check of an already delivered request may refresh the
      // result text (e.g. to pick up a newly issued NIN) but must never
      // downgrade an approved request if the provider now says otherwise.
      if (adminAction && request.status === "approved" && state !== "completed") {
        return json({ ok: true, status: "approved", result: request.result_text ?? "", unchanged: true });
      }
      if (state === "pending") {
        return json({
          ok: true,
          status: "pending",
          provider_status: rawStatusOf(providerBody) || "pending",
          result: request.result_text ?? "",
          message: providerMessage || "Your request is being processed. Please check back shortly...",
        });
      }

      const result = isPersonalization(serviceCode)
        ? (personalizationResultText(providerBody?.data) || resultOf(providerBody))
        : (clearanceResultText(dataOf(providerBody), trackingId) || resultOf(providerBody));
      const resultText = buildResultText(state, trackingId, result, providerMessage, serviceCode);
      const nextStatus = state === "completed" ? "approved" : "failed";
      const customerCharge = Number(extra.customer_charge ?? 0);
      const refundable = !isPersonalization(serviceCode);
      const nextExtra = {
        ...extra,
        provider_status: state === "completed" ? "successful" : "failed",
        provider_response: result || extra.provider_response,
        provider_comment: providerMessage || extra.provider_comment,
        provider_result_data: providerBody?.data && typeof providerBody.data === "object" ? providerBody.data : extra.provider_result_data,
        refund_policy: refundable ? "refundable" : "non_refundable",
        ...(state === "failed" && customerCharge > 0 && refundable ? { refund_review_required: true } : {}),
        ...(state === "completed" ? { refund_review_required: false } : {}),
      };
      const updateQuery = db.from("verify_requests").update({
        status: nextStatus,
        result_text: resultText,
        extra_details: JSON.stringify(nextExtra),
      }).eq("request_code", requestCode);
      if (!adminAction) updateQuery.eq("user_id", user.id);
      const { error: updateError } = await updateQuery;
      if (updateError) {
        return json({ ok: false, error: "request_update_failed", message: "Status was received but could not be saved. Please contact support." });
      }
      return json({
        ok: true,
        status: nextStatus,
        service_code: serviceCode,
        provider_status: state === "completed" ? "successful" : "failed",
        result: resultText,
        message: state === "completed" ? "S8V request completed." : "S8V reported that this request failed.",
      });
    }

    /* ── Submit a new S8V request ──────────────────────────────────────── */
    const serviceCode = String(body.service_code ?? "").trim() as ServiceCode;
    if (!SUPPORTED.includes(serviceCode)) {
      return json({ ok: false, error: "unsupported_service", message: "This service is not available through S8V." });
    }
    const trackingId = String(body.tracking_id ?? "").replace(/\s+/g, "").toUpperCase();
    const trackingPattern = isPersonalization(serviceCode) ? /^[A-Z0-9]{15}$/ : /^[A-Z0-9]{1,20}$/;
    if (!trackingPattern.test(trackingId)) {
      return json({
        ok: false,
        error: "invalid_tracking_id",
        message: isPersonalization(serviceCode)
          ? "Personalization requires exactly 15 letters or numbers in the tracking ID."
          : "Enter a valid tracking ID with 1 to 20 letters or numbers.",
      });
    }

    const { data: service, error: serviceError } = await db.from("verify_services")
      .select("id,code,name,price,active").eq("code", serviceCode).maybeSingle();
    if (serviceError || !service || !service.active) {
      return json({ ok: false, error: "service_unavailable", message: "This service is not available right now." });
    }
    const price = Number(service.price) || 0;
    if (price <= 0) {
      return json({ ok: false, error: "invalid_price", message: "This service price is not set. Please contact support." });
    }

    const { data: duplicate } = await db.from("verify_requests").select("request_code,status")
      .eq("user_id", user.id).eq("service_id", service.id).eq("lookup_value", trackingId)
      .in("status", ["pending", "approved"]).limit(1).maybeSingle();
    if (duplicate) {
      return json({
        ok: false,
        error: "duplicate_request",
        message: `This tracking ID already has a ${duplicate.status} request (${duplicate.request_code}). Check verification history before submitting again.`,
      });
    }

    const { data: wallet } = await db.from("wallets").select("balance").eq("user_id", user.id).maybeSingle();
    const walletBalance = Number(wallet?.balance ?? 0);
    if (walletBalance < price) {
      return json({
        ok: false,
        error: "insufficient_balance",
        balance: walletBalance,
        required: price,
        message: "Your wallet balance is not enough. Fund your wallet, then try again.",
      });
    }

    const requestCode = "VR-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const submitUrl = serviceCode === "nin_personalization_express"
      ? S8V_PERSONALIZATION_EXPRESS_URL
      : isPersonalization(serviceCode)
        ? S8V_PERSONALIZATION_URL
        : S8V_SUBMIT_URL;
    let response: Response, providerBody: any, text: string;
    try {
      // Never retry: a repeated submit could create a duplicate provider charge.
      ({ response, body: providerBody, text } = await callS8v(submitUrl, { tracking_id: trackingId }));
    } catch {
      return json({ ok: false, error: "provider_unreachable", message: "S8V could not be reached. Nothing was charged. Please try again." });
    }

    const providerMessage = messageOf(providerBody);
    if (response.status === 401 || response.status === 403) {
      return json({ ok: false, error: "provider_auth_error", message: "S8V rejected our API token. Nothing was charged. Please contact support." });
    }
    if (!response.ok) {
      console.error("S8V submit failed:", response.status, providerMessage || text.slice(0, 300));
      const fallback = response.status === 422
        ? "S8V rejected this request. Nothing was charged. Check the tracking ID and try again."
        : response.status === 429
          ? "S8V is busy right now. Nothing was charged. Please try again shortly."
          : "S8V could not accept this request. Nothing was charged. Please try again.";
      return json({ ok: false, error: "provider_error", message: providerMessage || fallback });
    }
    if (!providerBody) {
      console.error("S8V submit returned non-JSON:", response.status, text.slice(0, 300));
      return json({ ok: false, error: "provider_error", message: "S8V returned an unexpected response. Nothing was charged. Please try again." });
    }
    if (providerMessage && (providerBody?.error || providerBody?.success === false || providerBody?.ok === false)) {
      return json({ ok: false, error: "provider_error", message: providerMessage });
    }

    const state = classify(providerBody, false);
    if (state === "failed") {
      console.error("S8V submit rejected:", providerMessage || JSON.stringify(providerBody).slice(0, 300));
      return json({ ok: false, error: "provider_rejected", message: providerMessage || "S8V rejected this request. Nothing was charged." });
    }

    const s8vId = providerBody?.id ?? providerBody?.data?.id ?? "";
    const result = isPersonalization(serviceCode)
      ? (personalizationResultText(providerBody?.data) || resultOf(providerBody))
      : (clearanceResultText(dataOf(providerBody), trackingId) || resultOf(providerBody));
    const resultText = buildResultText(state, trackingId, result, providerMessage, serviceCode);
    const metadata = (user.user_metadata ?? {}) as Record<string, string>;
    const customerName = metadata.full_name || metadata.name || null;
    const customerPhone = metadata.phone || metadata.phone_number || null;
    const extra = {
      provider: "s8v",
      service_code: serviceCode,
      service_name: service.name,
      tracking_id: trackingId,
      provider_reference: String(s8vId || trackingId),
      s8v_id: s8vId ? String(s8vId) : undefined,
      provider_status: state === "completed" ? "successful" : "pending",
      provider_comment: providerMessage || undefined,
      provider_response: result || undefined,
      provider_result_data: providerBody?.data && typeof providerBody.data === "object" ? providerBody.data : undefined,
      express: serviceCode === "nin_personalization_express" || undefined,
      refund_policy: isPersonalization(serviceCode) ? "non_refundable" : "refundable",
      customer_charge: price,
    };

    // Charge only after S8V has accepted the request.
    const { data: newBalance, error: chargeError } = await db.rpc("service_charge", {
      p_user_id: user.id,
      p_amount: price,
      p_service_code: service.code,
      p_description: `Paid for ${service.name}`,
    });
    if (chargeError) {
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
        extra_details: JSON.stringify({ ...extra, payment_failed: true, customer_charge: 0 }),
      });
      return json({
        ok: false,
        error: "charge_failed",
        message: `S8V accepted the request, but your wallet could not be charged. Contact support with reference ${trackingId}.`,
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
      status: state === "completed" ? "approved" : "pending",
      result_text: resultText,
      extra_details: JSON.stringify(extra),
    });
    if (insertError) console.error("S8V request insert failed:", insertError.message);

    return json({
      ok: true,
      amount: price,
      balance: Number(newBalance),
      request_code: requestCode,
      service_code: serviceCode,
      provider_reference: String(s8vId || trackingId),
      status: state,
      result: resultText,
      message: state === "completed"
        ? "S8V request completed."
        : `${service.name} was submitted to S8V. Check verification history for updates.`,
    });
  } catch (error) {
    console.error("verify-s8v error:", (error as Error)?.message);
    return json({ ok: false, error: "unexpected", message: "Something went wrong. Please try again." });
  }
});
