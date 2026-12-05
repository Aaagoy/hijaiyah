-- Changing the email follows the sign-up rule of 0011: the new address must be from a common provider. Without this, a
-- user could move an account to a made-up domain through the Supabase API. Accounts that use Google are left alone,
-- because their email follows the Google account. An email that does not change is never checked, so accounts made
-- before 0011 on another domain keep working until their owner changes the email (the app asks them to).

create or replace function public.enforce_common_email_domain_on_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email
    and coalesce(new.email, '') <> ''
    and not coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
    and not public.is_common_email_domain(new.email) then
    raise exception 'email domain not allowed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_common_email_domain_on_change() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_change on auth.users;
create trigger on_auth_user_email_change
  before update of email on auth.users
  for each row execute function public.enforce_common_email_domain_on_change();
