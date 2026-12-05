-- Email sign-ups only from common providers, to keep out accounts on made-up domains (e.g. "tesakun@jhfgjhas.hjad").
-- The sign-up form checks the same list (src/lib/auth/email-domains.ts: change both). This trigger also covers
-- sign-ups sent to Supabase directly with the public anon key. Google sign-ups and accounts that already exist are not
-- affected: Google verifies the address, and the trigger only runs when an account is created.

create or replace function public.is_common_email_domain(p_email text) returns boolean
language sql immutable set search_path = '' as $$
  -- The part after the last "@", matched exactly and without regard to capitals.
  select coalesce(lower(substring(p_email from '@([^@]+)$')) = any (array[
    'gmail.com', 'googlemail.com',
    'yahoo.com', 'yahoo.co.id', 'ymail.com', 'rocketmail.com',
    'outlook.com', 'outlook.co.id', 'hotmail.com', 'live.com', 'msn.com',
    'icloud.com', 'me.com', 'mac.com',
    'aol.com', 'proton.me', 'protonmail.com', 'zoho.com', 'gmx.com', 'mail.com', 'yandex.com'
  ]), false);
$$;

revoke execute on function public.is_common_email_domain(text) from public, anon, authenticated;

create or replace function public.enforce_common_email_domain() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A missing provider counts as an email sign-up, so the rule does not quietly stop applying.
  if coalesce(new.email, '') <> ''
    and coalesce(new.raw_app_meta_data ->> 'provider', 'email') = 'email'
    and not public.is_common_email_domain(new.email) then
    raise exception 'email domain not allowed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_common_email_domain() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_domain on auth.users;
create trigger on_auth_user_email_domain
  before insert on auth.users
  for each row execute function public.enforce_common_email_domain();
