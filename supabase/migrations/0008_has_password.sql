-- Tell signed-in users whether their account has a password, so /profil can offer to create one.
-- Accounts created with Google start without one, and linking Google removes the old one (0007).
-- Run once in the Supabase SQL editor, after 0007_google_login.sql.

-- Returns only yes or no, and only for the caller: the password hash never leaves the database.
create or replace function public.has_password() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.encrypted_password from auth.users u where u.id = auth.uid()), '') <> '';
$$;

revoke execute on function public.has_password() from public, anon;
grant execute on function public.has_password() to authenticated;
