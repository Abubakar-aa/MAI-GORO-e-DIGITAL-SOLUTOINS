-- MAI GORO - resolve customer sign-in with email, username or phone number
-- Run this once in Supabase Dashboard -> SQL Editor.
--
-- The login-identifier Edge Function calls public.resolve_login_emails()
-- with the service role after the customer enters their username or phone
-- number. The browser cannot call these functions directly because EXECUTE
-- is granted only to service_role.
--
-- Candidate emails are tried with the supplied password against Supabase Auth
-- inside the Edge Function. No email address is ever returned to the browser.

-- Canonical Nigerian phone number: 08012345678.
-- Accepts 080..., 23480... (without +) and 10-digit 80... formats.
create or replace function public.normalize_login_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $function$
declare
  v_digits text;
begin
  if p_phone is null then
    return null;
  end if;

  v_digits := pg_catalog.regexp_replace(p_phone, '[^0-9]', '', 'g');
  if v_digits = '' then
    return null;
  end if;

  if pg_catalog.length(v_digits) = 13 and pg_catalog.left(v_digits, 3) = '234' then
    return '0' || pg_catalog.right(v_digits, 10);
  end if;

  if pg_catalog.length(v_digits) = 11 and pg_catalog.left(v_digits, 1) = '0' then
    return v_digits;
  end if;

  if pg_catalog.length(v_digits) = 10 and pg_catalog.left(v_digits, 1) in ('7', '8', '9') then
    return '0' || v_digits;
  end if;

  return v_digits;
end;
$function$;

-- Returns candidate account emails for an email, username or phone number.
-- Matches are case-insensitive for email/username and normalized for phone.
create or replace function public.resolve_login_emails(p_identifier text)
returns table(email text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_identifier text;
  v_phone text;
  v_looks_like_email boolean;
  v_looks_like_phone boolean;
begin
  v_identifier := pg_catalog.lower(pg_catalog.btrim(coalesce(p_identifier, '')));
  if v_identifier = '' then
    return;
  end if;

  v_phone := public.normalize_login_phone(p_identifier);
  v_looks_like_email := v_identifier ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$';
  v_looks_like_phone := coalesce(v_phone ~ '^0[789][01][0-9]{8}$', false);

  return query
    select candidates.email
    from (
      select distinct pg_catalog.lower(u.email)::text as email
      from auth.users u
      where u.email is not null
        and (
          (v_looks_like_email and pg_catalog.lower(u.email) = v_identifier)
          or (
            not v_looks_like_email
            and pg_catalog.lower(pg_catalog.btrim(coalesce(
              u.raw_user_meta_data->>'username',
              u.raw_user_meta_data->>'user_name',
              u.raw_user_meta_data->>'preferred_username',
              ''
            ))) = v_identifier
          )
          or (
            v_looks_like_phone
            and (
              public.normalize_login_phone(u.raw_user_meta_data->>'phone') = v_phone
              or public.normalize_login_phone(u.raw_user_meta_data->>'phone_number') = v_phone
              or public.normalize_login_phone(u.phone) = v_phone
            )
          )
        )
    ) as candidates
    order by candidates.email
    limit 10;
end;
$function$;

comment on function public.normalize_login_phone(text) is
  'Server-only helper: converts a Nigerian phone number to 0XXXXXXXXXX format.';

comment on function public.resolve_login_emails(text) is
  'Server-only helper for the login-identifier Edge Function: resolves email, username or phone to candidate account emails.';

-- Only the Edge Function service role may execute these helpers. Revoke the
-- default PUBLIC execute privilege so anon/authenticated browsers cannot call
-- them through PostgREST to discover account emails.
revoke all on function public.normalize_login_phone(text) from public;
revoke all on function public.normalize_login_phone(text) from anon, authenticated;
grant execute on function public.normalize_login_phone(text) to service_role;

revoke all on function public.resolve_login_emails(text) from public;
revoke all on function public.resolve_login_emails(text) from anon, authenticated;
grant execute on function public.resolve_login_emails(text) to service_role;

-- Verification result: security_definer = true, anon_can_execute = false,
-- service_role_can_execute = true.
select p.proname,
       p.prosecdef as security_definer,
       pg_catalog.has_function_privilege('anon', 'public.resolve_login_emails(text)', 'execute') as anon_can_execute,
       pg_catalog.has_function_privilege('service_role', 'public.resolve_login_emails(text)', 'execute') as service_role_can_execute
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'resolve_login_emails';
