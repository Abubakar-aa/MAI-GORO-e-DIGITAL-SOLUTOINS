import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ABJIKTECH_API_KEY = Deno.env.get("ABJIKTECH_API_KEY") ?? "";
const PROVIDER_URL = "https://abjiktech.com.ng/api/verification";
const TIMEOUT_MS = 25000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS, "Content-Type": "application/json" },
});

type ServiceCode = "ipe_clearance" | "nin_ipe_clearance" | "bvn_by_phone" | "nin_validation";
const endpoints: Record<ServiceCode, { submit: string; status: string }> = {
  ipe_clearance: { submit: "ipe_clearance.php", status: "get_status.php" },
  nin_ipe_clearance: { submit: "personalization.php", status: "personalization_status.php" },
  bvn_by_phone: { submit: "bvn_retrieval.php", status: "bvn_retrieval_status.php" },
  nin_validation: { submit: "validation.php", status: "get_status.php" },
};

const lower = (value: unknown) => String(value ?? "").trim().toLowerCase();
const dataOf = (body: any) => body?.data && typeof body.data === "object" ? body.data : body;
const statusOf = (body: any) => lower(dataOf(body)?.status ?? body?.status ?? body?.state);
const referenceOf = (body: any) => String(
  dataOf(body)?.transaction_id ?? dataOf(body)?.transactionID ?? dataOf(body)?.ticket_id ??
  dataOf(body)?.reference ?? dataOf(body)?.request_id ?? body?.transaction_id ??
  body?.transactionID ?? body?.ticket_id ?? body?.reference ?? body?.request_id ?? "",
).trim();
const messageOf = (body: any) => String(body?.message ?? dataOf(body)?.message ?? body?.error ?? "").trim();
const isCompleted = (status: string) => ["complete", "completed", "success", "successful"].includes(status);
const isFailed = (status: string) => ["failed", "rejected", "error", "suspended", "invalid nin"].includes(status);

async function callProvider(endpoint: string, payload: Record<string, unknown>) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${PROVIDER_URL}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ api_key: ABJIKTECH_API_KEY, ...payload }),
      signal: controller.signal,
    });
    return { response, body: await response.json().catch(() => null) };
  } finally {
    clearTimeout(timeout);
  }
}

async function getUser(req: Request) {
  const auth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data } = await auth.auth.getUser();
  return data?.user ?? null;
}

function resultText(body: any, serviceCode: ServiceCode, reference: string) {
  const data = dataOf(body);
  return [
    "Provider: Abjiktech",
    `Provider reference: ${reference || "—"}`,
    `Status: ${statusOf(body) || "pending"}`,
    data?.bvn ? `BVN: ${data.bvn}` : "",
    Array.isArray(data?.bvns) ? `BVNs: ${data.bvns.join(", ")}` : "",
    data?.nin ? `NIN: ${data.nin}` : "",
    data?.new_nin ? `New NIN: ${data.new_nin}` : "",
    data?.new_tracking_id ? `New tracking ID: ${data.new_tracking_id}` : "",
    serviceCode === "ipe_clearance" && data?.trackingID ? `Tracking ID: ${data.trackingID}` : "",
    data?.error_type_label ? `Validation issue: ${data.error_type_label}` : "",
    messageOf(body),
  ].filter(Boolean).join("\n");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  try {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ ok: false, error: "invalid_request" }, 400);
    const user = await getUser(req);
    if (!user) return json({ ok: false, error: "not_authenticated", message: "Please sign in again." }, 401);
    if (!ABJIKTECH_API_KEY) return json({ ok: false, error: "server_not_configured", message: "This provider is not configured yet." }, 503);
    const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

    if (body.action === "status") {
      const requestCode = String(body.request_code ?? "").trim();
      if (!requestCode) return json({ ok: false, error: "missing_request_code" }, 400);
      const { data: request, error } = await db.from("verify_requests")
        .select("request_code,user_id,service_id,lookup_value,status,result_text,extra_details")
        .eq("request_code", requestCode).eq("user_id", user.id).maybeSingle();
      if (error || !request) return json({ ok: false, error: "request_not_found" }, 404);
      let extra: Record<string, any> = {};
      try { extra = typeof request.extra_details === "string" ? JSON.parse(request.extra_details) : request.extra_details ?? {}; } catch { extra = {}; }
      const code = String(extra.service_code ?? "") as ServiceCode;
      if (extra.provider !== "abjiktech" || !endpoints[code]) return json({ ok: false, error: "unsupported_request" }, 400);
      if (request.status !== "pending") return json({ ok: true, status: request.status, result: request.result_text ?? "", unchanged: true });

      const transactionId = String(extra.transaction_id ?? "").trim();
      const ticketId = String(extra.ticket_id ?? "").trim();
      const lookup = String(request.lookup_value ?? "");
      const statusParams: Record<string, unknown> = code === "nin_ipe_clearance"
        ? { tracking_id: lookup }
        : code === "nin_validation"
          ? (ticketId ? { ticket_id: ticketId } : { transaction_id: transactionId })
          : code === "bvn_by_phone"
          ? (transactionId ? { transaction_id: transactionId } : { phone: lookup })
          : (transactionId ? { transaction_id: transactionId } : { trackingID: lookup });
      let response: Response;
      let providerBody: any;
      try {
        ({ response, body: providerBody } = await callProvider(endpoints[code].status, statusParams));
        // Abjiktech documentation lists both a dedicated validation_status.php
        // endpoint and the shared get_status.php endpoint for validation.
        if (code === "nin_validation" && [404, 405].includes(response.status)) {
          ({ response, body: providerBody } = await callProvider("validation_status.php", statusParams));
        }
      }
      catch { return json({ ok: false, error: "provider_unreachable", message: "Could not check status right now." }, 502); }
      if (!response.ok || !providerBody || providerBody?.error) return json({ ok: false, error: "provider_status_error", message: messageOf(providerBody) || "Could not check provider status." }, 502);

      const state = statusOf(providerBody);
      const complete = isCompleted(state);
      const failed = isFailed(state);
      const data = dataOf(providerBody);
      const providerRefunded = data?.refunded === true || providerBody?.refunded === true;
      const refundCustomer = failed && Number(extra.customer_charge ?? 0) > 0 &&
        (code === "ipe_clearance" || code === "nin_validation" || (code === "bvn_by_phone" && providerRefunded));
      let balance: number | undefined;
      if (refundCustomer) {
        const providerReference = transactionId || requestCode;
        const { data: credit, error: creditError } = await db.rpc("credit_wallet_verified", {
          p_user_id: user.id,
          p_amount: Number(extra.customer_charge),
          p_reference: `ABJIKTECH-REFUND-${providerReference}`,
          p_description: `Refund for failed ${extra.service_name || "verification request"}`,
          p_provider: "abjiktech_refund",
          p_provider_reference: providerReference,
        });
        if (creditError) return json({ ok: false, error: "refund_pending", message: "The request was refunded by the provider but the customer wallet refund needs support review." }, 500);
        balance = Number(credit?.balance);
      }
      const nextStatus = complete ? "approved" : failed ? (refundCustomer ? "refunded" : "failed") : "pending";
      const text = resultText(providerBody, code, transactionId || referenceOf(providerBody));
      const { error: updateError } = await db.from("verify_requests").update({
        status: nextStatus,
        result_text: text,
        extra_details: JSON.stringify({ ...extra, provider_status: state || "pending" }),
      }).eq("request_code", requestCode).eq("user_id", user.id);
      if (updateError) return json({ ok: false, error: "request_update_failed", message: "Status was received but could not be saved. Contact support." }, 500);
      return json({ ok: true, status: nextStatus, provider_status: state || "pending", result: text, balance });
    }

    // New IPE Clearance requests must go through verify-s8v. Existing pending
    // Abjiktech requests can still use the status action above.
    if (String(body.service_code ?? "") === "ipe_clearance") {
      return json({ ok: false, error: "service_moved", message: "IPE Clearance now uses S8V. Please submit it from Verification Services." }, 400);
    }

    const code = String(body.service_code ?? "") as ServiceCode;
    if (!endpoints[code]) return json({ ok: false, error: "unsupported_service", message: "This service is not routed through Abjiktech." }, 400);
    const { data: service, error: serviceError } = await db.from("verify_services")
      .select("id,code,name,price,active").eq("code", code).maybeSingle();
    if (serviceError || !service || !service.active) return json({ ok: false, error: "service_unavailable", message: "This service is not available right now." }, 404);
    const price = Number(service.price) || 0;
    if (price <= 0) return json({ ok: false, error: "invalid_price", message: "This service price is not set." }, 400);

    let lookup = "";
    let payload: Record<string, unknown>;
    if (code === "nin_validation") {
      lookup = String(body.nin ?? "").replace(/\D/g, "");
      const errorType = String(body.error_type ?? "").trim().toLowerCase();
      const allowedTypes = ["no_record", "simbank_validation", "modification", "photo_error"];
      if (!/^\d{11}$/.test(lookup)) return json({ ok: false, error: "invalid_nin", message: "NIN must be exactly 11 digits." }, 400);
      if (!allowedTypes.includes(errorType)) return json({ ok: false, error: "invalid_error_type", message: "Choose a valid NIN validation issue type." }, 400);
      payload = { nin: lookup, error_type: errorType };
    } else if (code === "ipe_clearance") {
      lookup = String(body.tracking_id ?? "").replace(/\s+/g, "").toUpperCase();
      if (!/^[A-Z0-9]{1,20}$/.test(lookup)) return json({ ok: false, error: "invalid_tracking_id", message: "Enter an IPE tracking ID with 1 to 20 letters or numbers." }, 400);
      payload = { trackingID: lookup };
    } else if (code === "nin_ipe_clearance") {
      lookup = String(body.tracking_id ?? "").replace(/\s+/g, "").toUpperCase();
      if (!/^[A-Z0-9]{15}$/.test(lookup)) return json({ ok: false, error: "invalid_tracking_id", message: "Personalization requires exactly 15 letters or numbers in the tracking ID." }, 400);
      payload = { tracking_id: lookup };
    } else {
      const phone = String(body.phone ?? "").replace(/[\s()-]/g, "");
      const lastName = String(body.last_name ?? "").trim();
      const firstName = String(body.first_name ?? "").trim();
      if (!/^(?:0[789][01]\d{8}|234[789][01]\d{8}|\+234[789][01]\d{8})$/.test(phone)) return json({ ok: false, error: "invalid_phone", message: "Enter a valid Nigerian mobile number." }, 400);
      if (lastName.length < 2 || lastName.length > 60 || !/^[\p{L}][\p{L} .'-]*$/u.test(lastName)) return json({ ok: false, error: "invalid_last_name", message: "Enter the surname linked to the phone number." }, 400);
      if (firstName && (firstName.length < 2 || firstName.length > 60 || !/^[\p{L}][\p{L} .'-]*$/u.test(firstName))) return json({ ok: false, error: "invalid_first_name", message: "Enter a valid first name or leave it empty." }, 400);
      lookup = phone;
      payload = { phone, last_name: lastName, ...(firstName ? { first_name: firstName } : {}) };
    }

    const { data: duplicate } = await db.from("verify_requests").select("request_code,status")
      .eq("user_id", user.id).eq("service_id", service.id).eq("lookup_value", lookup)
      .in("status", ["pending", "approved"]).limit(1).maybeSingle();
    if (duplicate) return json({ ok: false, error: "duplicate_request", message: `This request already exists (${duplicate.request_code}). Check verification history first.` }, 409);
    const { data: wallet } = await db.from("wallets").select("balance").eq("user_id", user.id).maybeSingle();
    const walletBalance = Number(wallet?.balance ?? 0);
    if (walletBalance < price) return json({ ok: false, error: "insufficient_balance", balance: walletBalance, required: price, message: "Your wallet balance is not enough. Fund your wallet, then try again." }, 402);

    let response: Response;
    let providerBody: any;
    try { ({ response, body: providerBody } = await callProvider(endpoints[code].submit, payload)); }
    catch { return json({ ok: false, error: "provider_unreachable", message: "Abjiktech could not be reached. Nothing was charged." }, 502); }
    if (response.status === 409) return json({ ok: false, error: "provider_duplicate", message: "An open request already exists for this phone number. Nothing was charged." }, 409);
    const providerState = statusOf(providerBody);
    const providerData = dataOf(providerBody);
    const immediateRefund = code === "bvn_by_phone" && isFailed(providerState) && (providerData?.refunded === true || providerBody?.refunded === true);
    const accepted = response.ok && !!providerBody && (
      providerBody.success === true || providerBody.status === true ||
      ["success", "successful", "pending", "processing", "inprogress", "completed", "complete"].includes(providerState) || immediateRefund
    ) && !providerBody.error;
    if (!accepted) return json({ ok: false, error: "provider_error", message: messageOf(providerBody) || "Abjiktech did not accept this request. Nothing was charged." }, response.status >= 400 ? response.status : 502);

    const requestCode = "VR-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const transactionId = referenceOf(providerBody);
    const complete = isCompleted(providerState) || (code === "bvn_by_phone" && !!providerData?.bvn);
    // BVN no-match is immediately refunded upstream. Do not debit the customer.
    const chargeCustomer = !immediateRefund;
    let newBalance: number | null = null;
    if (chargeCustomer) {
      const { data: charged, error: chargeError } = await db.rpc("service_charge", {
        p_user_id: user.id,
        p_amount: price,
        p_service_code: service.code,
        p_description: `Paid for ${service.name}`,
      });
      if (chargeError) {
        const metadata = (user.user_metadata ?? {}) as Record<string, string>;
        await db.from("verify_requests").insert({
          request_code: requestCode, user_id: user.id, user_email: user.email,
          service_id: service.id, lookup_value: lookup,
          customer_name: metadata.full_name || metadata.name || null,
          customer_phone: metadata.phone || metadata.phone_number || null,
          status: "pending", result_text: `Abjiktech accepted the request. Provider reference: ${transactionId || "—"}`,
          extra_details: JSON.stringify({ provider: "abjiktech", service_code: code, service_name: service.name, transaction_id: transactionId || undefined, tracking_id: code === "bvn_by_phone" ? undefined : lookup, payment_failed: true, customer_charge: 0 }),
        });
        return json({ ok: false, error: "charge_failed", request_code: requestCode, message: `Abjiktech accepted the request but your Mai Goro wallet could not be charged. Contact support with reference ${transactionId || requestCode}.` }, 500);
      }
      newBalance = Number(charged);
    }
    const text = resultText(providerBody, code, transactionId);
    const metadata = (user.user_metadata ?? {}) as Record<string, string>;
    const extra = {
      provider: "abjiktech", service_code: code, service_name: service.name,
      transaction_id: transactionId || undefined, provider_status: providerState || (complete ? "completed" : "pending"),
      customer_charge: chargeCustomer ? price : 0,
      tracking_id: code === "bvn_by_phone" ? undefined : lookup,
      ticket_id: providerData?.ticket_id || providerBody?.ticket_id || undefined,
      error_type: code === "nin_validation" ? payload.error_type : undefined,
    };
    const { error: insertError } = await db.from("verify_requests").insert({
      request_code: requestCode, user_id: user.id, user_email: user.email,
      service_id: service.id, lookup_value: lookup,
      customer_name: metadata.full_name || metadata.name || null,
      customer_phone: metadata.phone || metadata.phone_number || null,
      status: immediateRefund ? "refunded" : complete ? "approved" : "pending",
      result_text: text, extra_details: JSON.stringify(extra),
    });
    if (insertError) console.error("Abjiktech request history insert failed:", insertError.message);
    return json({
      ok: true, amount: chargeCustomer ? price : 0, balance: newBalance,
      request_code: requestCode, provider_reference: transactionId,
      status: immediateRefund ? "refunded" : complete ? "completed" : "pending",
      result: text,
      message: immediateRefund
        ? "No BVN matched that phone number and surname. Abjiktech refunded its charge; your Mai Goro wallet was not charged."
        : complete ? `${service.name} completed successfully.` : `${service.name} was accepted and is being processed. Check verification history for updates.`,
    });
  } catch (error) {
    console.error("verify-abjiktech error:", (error as Error)?.message);
    return json({ ok: false, error: "unexpected", message: "Something went wrong. Please try again." }, 500);
  }
});
