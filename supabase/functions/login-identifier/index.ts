// MAI GORO — Supabase Edge Function: login-identifier
// Lets a customer sign in with their username or phone number (email sign-in
// stays direct in login.html). The browser sends the identifier + password;
// this function resolves candidate account emails through the server-only
// public.resolve_login_emails() RPC, tries the password against Supabase Auth,
// and returns only the session tokens. Email addresses are never sent back.
//
// Deploy:  supabase functions deploy login-identifier
// SQL:     run sql/phase24-login-identifier.sql first.
// Secrets: none extra — uses the default SUPABASE_URL, SUPABASE_ANON_KEY and
//          SUPABASE_SERVICE_ROLE_KEY provided to Edge Functions.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MAX_IDENTIFIER_LENGTH = 255;
const MAX_PASSWORD_LENGTH = 1024;
const MAX_CANDIDATES = 10;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>) {
  // Always HTTP 200: supabase-js discards response bodies on non-2xx
  // responses, so errors must be returned as { ok:false, error, code }.
  return Response.json(body, { headers: CORS });
}

function invalidCredentials() {
  return json({
    ok: false,
    code: "invalid_credentials",
    error: "Wrong login details or password. Please try again.",
  });
}

function isRateLimited(message: string, code: string) {
  return code === "over_request_rate_limit" ||
    /rate limit|too many|security purposes/i.test(message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") {
    return json({ ok: false, error: "POST only" });
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE) {
    console.error("login-identifier: missing Supabase environment variables");
    return json({
      ok: false,
      code: "unavailable",
      error: "Sign-in service is temporarily unavailable. Please try again later.",
    });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "Invalid request." });
  }

  const identifier = String(payload?.identifier ?? "").trim();
  const password = String(payload?.password ?? "");

  if (!identifier || !password) {
    return json({
      ok: false,
      error: "Enter your email, username or phone number and password.",
    });
  }
  if (identifier.length > MAX_IDENTIFIER_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return invalidCredentials();
  }

  try {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const { data: rows, error: lookupError } = await admin.rpc("resolve_login_emails", {
      p_identifier: identifier,
    });

    if (lookupError) {
      const lookupMessage = String(lookupError.message ?? "");
      console.error(
        "login-identifier lookup failed:",
        String((lookupError as { code?: string }).code ?? ""),
        lookupMessage,
      );
      if (/could not find the function|does not exist|schema cache/i.test(lookupMessage)) {
        return json({
          ok: false,
          code: "setup_required",
          error: "Username/phone sign-in is not set up yet. Please use your email for now.",
        });
      }
      return json({
        ok: false,
        code: "unavailable",
        error: "Sign-in service is temporarily unavailable. Please try again later.",
      });
    }

    const emails: string[] = [];
    for (const row of (rows ?? []) as Array<{ email?: string } | string>) {
      const value = typeof row === "string" ? row : row?.email;
      const email = String(value ?? "").trim().toLowerCase();
      if (email && !emails.includes(email)) emails.push(email);
      if (emails.length >= MAX_CANDIDATES) break;
    }

    if (emails.length === 0) return invalidCredentials();

    // Use the public anon client for the password exchange so Auth issues a
    // normal customer session. The service role is only used for the lookup.
    const auth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    let session: { access_token: string; refresh_token: string } | null = null;
    let lastMessage = "";
    let lastCode = "";

    for (const email of emails) {
      const { data, error } = await auth.auth.signInWithPassword({ email, password });
      if (!error && data?.session) {
        session = data.session;
        break;
      }
      lastMessage = String(error?.message ?? "");
      lastCode = String((error as { code?: string } | null)?.code ?? "");
      // Stop hitting Auth if this IP has hit the rate limit.
      if (isRateLimited(lastMessage, lastCode)) break;
    }

    if (!session) {
      if (isRateLimited(lastMessage, lastCode)) {
        return json({
          ok: false,
          code: "rate_limited",
          error: "Too many attempts. Please wait a minute and try again.",
        });
      }
      if (/email not confirmed/i.test(lastMessage)) {
        return json({
          ok: false,
          code: "email_not_confirmed",
          error: "Your email is not confirmed yet. Please contact support so we can activate your account.",
        });
      }
      return invalidCredentials();
    }

    return json({
      ok: true,
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      },
    });
  } catch (error) {
    console.error("login-identifier unexpected error:", String((error as Error)?.message ?? error));
    return json({
      ok: false,
      code: "unavailable",
      error: "Sign-in service is temporarily unavailable. Please try again later.",
    });
  }
});
