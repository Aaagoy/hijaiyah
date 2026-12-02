-- Two names per account, logging in with the username, and changes limited to once every 7 days.
--   display_name: what the app shows. Free text (capitals, symbols, emoji), not unique.
--   username:     unique and used to log in. Capitals now count: "Ahmad" and "ahmad" are two accounts.
--   photo:        the last uploaded photo. It stays saved while a letter avatar is in use, so the child
--                 can switch back to it at any time; only uploading a new photo waits 7 days.
-- Run once in the Supabase SQL editor, after 0008_has_password.sql.

-- ───────────── Columns ─────────────
-- The *_changed_at / photo_uploaded_at times are set by the change itself. Values from signup, Google
-- or this migration leave them empty, so the first change is always allowed.
alter table public.profiles
  add column if not exists display_name text,
  add column if not exists username_changed_at timestamptz,
  add column if not exists display_name_changed_at timestamptz,
  add column if not exists photo text,
  add column if not exists photo_uploaded_at timestamptz;

update public.profiles set display_name = username where display_name is null;
alter table public.profiles alter column display_name set not null;

-- The photo an account already uses becomes its saved photo (the path after "foto:").
update public.profiles set photo = substr(avatar, 6) where avatar like 'foto:%' and photo is null;

-- ───────────── Display name ─────────────
-- Same clean-up as the app: every run of whitespace becomes one space, then the ends are trimmed.
create or replace function public.normalize_display_name(p_display_name text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(coalesce(p_display_name, ''), '[\s\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+', ' ', 'g'), ' ');
$$;

-- At most 64 code points (the app also allows at most 20 visible characters). Refused: control
-- characters, text-direction controls and characters that look empty. Something visible must remain
-- once spaces, joiners, variation selectors and tag characters are left out.
alter table public.profiles drop constraint if exists profiles_display_name_check;
alter table public.profiles add constraint profiles_display_name_check check (
  char_length(display_name) between 1 and 64
  and display_name = btrim(display_name, ' ')
  and display_name !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200C\u200E\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0\uFFF9-\uFFFB]'
  and regexp_replace(display_name, '[ \u200D\uFE00-\uFE0F\U000E0020-\U000E007F]', '', 'g') <> ''
);

-- New profiles start with the username as their display name, for email and Google signups alike.
create or replace function public.default_display_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.display_name is null or new.display_name = '' then
    new.display_name := new.username;
  end if;
  return new;
end;
$$;

revoke execute on function public.default_display_name() from public, anon, authenticated;

drop trigger if exists profiles_default_display_name on public.profiles;
create trigger profiles_default_display_name
  before insert on public.profiles
  for each row execute function public.default_display_name();

-- ───────────── Changes, at most once every 7 days ─────────────
-- Saving the value already stored is not a change. Refused attempts change nothing. Test accounts
-- (is_tester) are not limited. A refusal's detail is the moment a change is allowed again (ISO 8601),
-- so the app can tell the child when. The row is locked first, so two tabs cannot both get through.
create or replace function public.update_display_name(p_display_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_name text := public.normalize_display_name(p_display_name);
  v_profile public.profiles;
begin
  if v_user is null then
    raise exception 'not authenticated';
  end if;
  select * into v_profile from public.profiles where id = v_user for update;
  if v_profile.display_name = v_name then
    return v_name;
  end if;
  if not v_profile.is_tester and v_profile.display_name_changed_at > now() - interval '7 days' then
    raise exception 'display_name_cooldown'
      using detail = to_json(v_profile.display_name_changed_at + interval '7 days') #>> '{}';
  end if;
  update public.profiles set display_name = v_name, display_name_changed_at = now() where id = v_user;
  return v_name;
exception
  when check_violation then
    raise exception 'display_name_invalid';
end;
$$;

revoke execute on function public.update_display_name(text) from public, anon;
grant execute on function public.update_display_name(text) to authenticated;

-- ───────────── Username: capitals count ─────────────
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check
  check (username ~ '^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$' and char_length(username) between 3 and 20);

-- Same clean-up as the app: trim and collapse inner whitespace to one space. Capitals are kept.
create or replace function public.normalize_username(p_username text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(trim(coalesce(p_username, '')), '\s+', ' ', 'g');
$$;

create or replace function public.update_username(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_name text := public.normalize_username(p_username);
  v_profile public.profiles;
begin
  if v_user is null then
    raise exception 'not authenticated';
  end if;
  if v_name !~ '^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$' or char_length(v_name) not between 3 and 20 then
    raise exception 'username_invalid';
  end if;
  select * into v_profile from public.profiles where id = v_user for update;
  if v_profile.username = v_name then
    return v_name;
  end if;
  if not v_profile.is_tester and v_profile.username_changed_at > now() - interval '7 days' then
    raise exception 'username_cooldown'
      using detail = to_json(v_profile.username_changed_at + interval '7 days') #>> '{}';
  end if;
  if exists (select 1 from public.profiles where username = v_name and id <> v_user) then
    raise exception 'username_taken';
  end if;
  update public.profiles set username = v_name, username_changed_at = now() where id = v_user;
  return v_name;
exception
  when unique_violation then
    raise exception 'username_taken';
end;
$$;

-- ───────────── Avatar: letters and the saved photo, at any time ─────────────
create or replace function public.set_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_photo text;
begin
  if v_user is null then
    raise exception 'not authenticated';
  end if;
  select photo into v_photo from public.profiles where id = v_user;
  if not (
    p_avatar ~ '^huruf:(alif|ba|ta|tsa|jim|hha|kho|dal|dzal|ro|zai|sin|syin|shod|dhod|tho|zho|ain|ghoin|fa|qof|kaf|lam|mim|nun|wau|ha|ya)$'
    or (v_photo is not null and p_avatar = 'foto:' || v_photo)
  ) then
    raise exception 'avatar_invalid';
  end if;
  update public.profiles set avatar = p_avatar where id = v_user;
end;
$$;

-- A new upload (already in the user's own folder) becomes the saved photo and the avatar, at most once
-- every 7 days. Returns the previous photo's path, so the app can delete that file. Setting the saved
-- photo's own path again only puts it back as the avatar.
create or replace function public.set_photo(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_user is null then
    raise exception 'not authenticated';
  end if;
  if p_path is null or p_path !~ ('^' || v_user::text || '/[A-Za-z0-9_-]+\.(webp|jpg)$') then
    raise exception 'avatar_invalid';
  end if;
  select * into v_profile from public.profiles where id = v_user for update;
  if v_profile.photo = p_path then
    update public.profiles set avatar = 'foto:' || p_path where id = v_user;
    return null;
  end if;
  if not v_profile.is_tester and v_profile.photo_uploaded_at > now() - interval '7 days' then
    raise exception 'photo_cooldown'
      using detail = to_json(v_profile.photo_uploaded_at + interval '7 days') #>> '{}';
  end if;
  update public.profiles
    set photo = p_path, photo_uploaded_at = now(), avatar = 'foto:' || p_path
    where id = v_user;
  return v_profile.photo;
end;
$$;

revoke execute on function public.set_photo(text) from public, anon;
grant execute on function public.set_photo(text) to authenticated;

-- ───────────── Logging in with the username ─────────────
-- The app's server looks up the email for a username with the service role, then logs in with that
-- email. No one else may call this: it would hand anyone a child's email address.
create or replace function public.login_email(p_username text) returns text
language sql stable security definer set search_path = '' as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username = public.normalize_username(p_username);
$$;

revoke execute on function public.login_email(text) from public, anon, authenticated;
grant execute on function public.login_email(text) to service_role;
