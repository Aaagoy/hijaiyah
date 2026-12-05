-- "Coba tanpa akun": visitors may try the first two sub-levels before signing up.
-- Visitors read only those sub-levels and their items. Their results stay in the browser tab and are saved
-- with record_item once they sign up or log in, so nothing here lets visitors write anything.
-- Run once in the Supabase SQL editor, after 0009_names_and_cooldowns.sql, and before `npm run seed`
-- (the seed writes the trial flag from the curriculum in src/lib/content/curriculum.ts).

alter table public.sublevels add column if not exists trial boolean not null default false;

-- A database seeded before this migration: same choice as the curriculum (first two letter sub-levels).
update public.sublevels set trial = true where key in ('huruf-1', 'huruf-2');

grant select on public.sublevels, public.items to anon;

create policy "trial sublevels public" on public.sublevels for select to anon using (trial);
create policy "trial items public" on public.items for select to anon
  using (exists (select 1 from public.sublevels s where s.id = sublevel_id and s.trial));
