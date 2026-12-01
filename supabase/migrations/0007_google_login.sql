-- Google login next to email + password, without email confirmation.
-- Run once in the Supabase SQL editor, after 0006_tester_flag.sql and BEFORE turning on the
-- Google provider. If this script fails, leave Google off.

-- Stop here if secure_google_link() below could not do its job: a trigger that fails would
-- block Google logins, and without it an account can be taken over.
do $$
declare
  v_table text;
begin
  foreach v_table in array array['auth.sessions', 'auth.one_time_tokens'] loop
    if not (has_table_privilege(current_user, v_table, 'select') and has_table_privilege(current_user, v_table, 'delete')) then
      raise exception 'Role % needs select and delete on %. Nothing was changed; do not turn on Google login.', current_user, v_table;
    end if;
  end loop;
end;
$$;

-- ───────────── Signup: default username from the email ─────────────
-- Email signups send a username. Google does not, so use the part of the email before "@":
-- "ahmad.yusuf99@gmail.com" → "ahmad_yusuf99", then "ahmad_yusuf99_2" and so on when taken.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := public.normalize_username(new.raw_user_meta_data ->> 'username');
  v_base text;
  v_suffix text := '';
begin
  if v_name <> '' then
    insert into public.profiles (id, username) values (new.id, v_name);
    return new;
  end if;

  v_base := split_part(split_part(lower(coalesce(new.email, '')), '@', 1), '+', 1);
  v_base := left(trim(both '_' from regexp_replace(v_base, '[^a-z0-9_]+', '_', 'g')), 20);
  if v_base = '' then
    v_base := 'pelajar';
  elsif char_length(v_base) < 3 then
    v_base := 'pelajar_' || v_base;
  end if;

  for n in 1..99 loop
    if n > 1 then
      v_suffix := '_' || n;
    end if;
    begin
      insert into public.profiles (id, username)
      values (new.id, left(v_base, 20 - char_length(v_suffix)) || v_suffix);
      return new;
    exception
      when unique_violation then
        null; -- Taken (possibly by a signup at the same moment): try the next number.
    end;
  end loop;

  insert into public.profiles (id, username)
  values (new.id, 'pelajar_' || left(replace(new.id::text, '-', ''), 12));
  return new;
end;
$$;

-- ───────────── Linking Google to an existing email account ─────────────
-- Email confirmation is off, so anyone can sign up with someone else's address and their own
-- password. When the real owner later uses Google, Supabase links both into one account and
-- would keep that password. Google proves who owns the address, so everything that gave
-- access before is removed. Profile and progress stay.
-- Supabase Auth updates the providers before it opens the new session, so that one is kept.
create or replace function public.secure_google_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
    and not coalesce(old.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google' then
    new.encrypted_password := null;
    delete from auth.sessions where user_id = new.id; -- refresh tokens go with them
    delete from auth.one_time_tokens where user_id = new.id; -- pending email change or reset links
  end if;
  return new;
end;
$$;

revoke execute on function public.secure_google_link() from public, anon, authenticated;

drop trigger if exists on_google_linked on auth.users;
create trigger on_google_linked
  before update of raw_app_meta_data on auth.users
  for each row execute function public.secure_google_link();
