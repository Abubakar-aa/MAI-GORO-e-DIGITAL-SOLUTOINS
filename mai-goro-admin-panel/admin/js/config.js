// ═══════════════════════════════════════════════════════════
//  MAI GORO Admin Panel — Supabase connection
//  Use your project URL from Project Settings → API.
//  Do NOT include /rest/v1/ here; the SDK adds that automatically.
// ═══════════════════════════════════════════════════════════

const SUPABASE_URL = "https://ojulosctgnieeepaiomz.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9qdWxvc2N0Z25pZWVlcGFpb216Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxOTIwMTUsImV4cCI6MjEwNTc2ODAxNX0.Zpu5t7nZGNeNCYeujVjho1wWXHO9YF0v3bb2Kk3gi64";
// Keep the admin login separate from the customer website login. Both live on
// the same domain, so the default storage key would let one panel sign the
// other one out. This key is intentionally not named sb-*-auth-token so the
// public site's "My Portal" check ignores it.
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { storageKey: 'maigoro-admin-auth-token' }
});
