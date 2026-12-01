import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

/** Minimal stand-ins for the Supabase-provided auth and storage schemas. */
const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, encrypted_password text, raw_app_meta_data jsonb, raw_user_meta_data jsonb);
  create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade);
  create table auth.refresh_tokens (id bigserial primary key, session_id uuid references auth.sessions(id) on delete cascade);
  create table auth.one_time_tokens (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade);
  -- Supabase Auth writes as this role: it has no rights on the app's own tables.
  create role supabase_auth_admin;
  grant usage on schema auth to supabase_auth_admin;
  grant select, insert, update on auth.users to supabase_auth_admin;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
`;

const USER = "11111111-1111-1111-1111-111111111111";
let db: PGlite;
let sublevelId: string;
let itemIds: string[];

async function complete(stars: number[]) {
  const map = Object.fromEntries(itemIds.map((id, i) => [id, stars[i]]));
  const res = await db.query<{ xp_gained: number; total_xp: number; sublevel_stars: number }>(
    "select * from public.complete_sublevel($1, $2)",
    [sublevelId, JSON.stringify(map)],
  );
  return res.rows[0];
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync("supabase/migrations").sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
  await db.exec(`select set_config('test.uid', '${USER}', false)`);
  await db.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2)", [USER, { username: "Ahmad_23" }]);
  const level = await db.query<{ id: string }>("insert into public.levels (key, ord, title) values ('huruf', 1, 'Huruf') returning id");
  const sub = await db.query<{ id: string }>(
    "insert into public.sublevels (level_id, key, ord, title) values ($1, 'huruf-1', 1, 'ا ب') returning id",
    [level.rows[0].id],
  );
  sublevelId = sub.rows[0].id;
  itemIds = [];
  for (const [i, key] of ["huruf-alif", "huruf-ba"].entries()) {
    const item = await db.query<{ id: string }>(
      "insert into public.items (sublevel_id, key, ord, arabic, latin, phonemes, explanation) values ($1, $2, $3, 'x', 'x', 'x', 'x') returning id",
      [sublevelId, key, i + 1],
    );
    itemIds.push(item.rows[0].id);
  }
});

describe("table privileges (new Supabase projects grant nothing by default)", () => {
  const can = async (role: string, table: string, priv: string) =>
    (await db.query<{ ok: boolean }>("select has_table_privilege($1, $2, $3) as ok", [role, table, priv])).rows[0].ok;

  it("lets visitors read the level list for the landing page", async () => {
    expect(await can("anon", "public.levels", "select")).toBe(true);
  });
  it("lets signed-in users read content and their progress", async () => {
    for (const t of ["levels", "sublevels", "items", "profiles", "item_progress", "sublevel_progress", "attempts"]) {
      expect(await can("authenticated", `public.${t}`, "select"), t).toBe(true);
    }
  });
  it("lets signed-in users log attempts but not write progress or XP directly", async () => {
    expect(await can("authenticated", "public.attempts", "insert")).toBe(true);
    expect(await can("authenticated", "public.profiles", "update")).toBe(false);
    expect(await can("authenticated", "public.item_progress", "insert")).toBe(false);
  });
  it("lets the seed script (service role) write content", async () => {
    for (const t of ["levels", "sublevels", "items"]) {
      expect(await can("service_role", `public.${t}`, "insert"), t).toBe(true);
    }
  });
  it("keeps content hidden from visitors", async () => {
    expect(await can("anon", "public.items", "select")).toBe(false);
  });
});

describe("0001_init migration", () => {
  it("creates a lower-cased profile on signup", async () => {
    const res = await db.query<{ username: string; xp: number }>("select username, xp from public.profiles");
    expect(res.rows).toEqual([{ username: "ahmad_23", xp: 0 }]);
  });

  it("reports usernames as taken case-insensitively", async () => {
    const res = await db.query<{ ok: boolean }>("select public.username_available('AHMAD_23') as ok");
    expect(res.rows[0].ok).toBe(false);
  });

  it("awards 10 XP per star on the first completion", async () => {
    expect(await complete([3, 2])).toEqual({ xp_gained: 50, total_xp: 50, sublevel_stars: 2 });
  });

  it("never lowers stars or XP on a worse replay", async () => {
    expect(await complete([1, 1])).toEqual({ xp_gained: 0, total_xp: 50, sublevel_stars: 2 });
    const best = await db.query<{ best_stars: number }>("select best_stars from public.item_progress order by best_stars desc");
    expect(best.rows.map((r) => r.best_stars)).toEqual([3, 2]);
  });

  it("awards only the improvement on a better replay", async () => {
    expect(await complete([3, 3])).toEqual({ xp_gained: 10, total_xp: 60, sublevel_stars: 3 });
  });

  it("rejects a completion that leaves out an item", async () => {
    await expect(
      db.query("select * from public.complete_sublevel($1, $2)", [sublevelId, JSON.stringify({ [itemIds[0]]: 3 })]),
    ).rejects.toThrow(/missing stars/);
  });
});

describe("record_item (progress saved per item)", () => {
  let subId: string;
  let ids: string[];
  const record = async (itemId: string, stars: number) =>
    (
      await db.query<{ xp_gained: number; total_xp: number; sublevel_completed: boolean; sublevel_stars: number | null }>(
        "select * from public.record_item($1, $2)",
        [itemId, stars],
      )
    ).rows[0];

  beforeAll(async () => {
    const level = await db.query<{ id: string }>("insert into public.levels (key, ord, title) values ('fathah', 2, 'Fathah') returning id");
    const sub = await db.query<{ id: string }>(
      "insert into public.sublevels (level_id, key, ord, title) values ($1, 'fathah-1', 1, 'x') returning id",
      [level.rows[0].id],
    );
    subId = sub.rows[0].id;
    ids = [];
    for (const [i, key] of ["fathah-alif", "fathah-ba", "fathah-ta"].entries()) {
      const item = await db.query<{ id: string }>(
        "insert into public.items (sublevel_id, key, ord, arabic, latin, phonemes, explanation) values ($1, $2, $3, 'x', 'x', 'x', 'x') returning id",
        [subId, key, i + 1],
      );
      ids.push(item.rows[0].id);
    }
  });

  const xp = async () => (await db.query<{ xp: number }>("select xp from public.profiles")).rows[0].xp;
  const subRow = async () =>
    (await db.query<{ best_stars: number }>("select best_stars from public.sublevel_progress where sublevel_id = $1", [subId])).rows[0];

  it("saves a single correct item and its XP immediately", async () => {
    const before = await xp();
    expect(await record(ids[0], 3)).toEqual({ xp_gained: 30, total_xp: before + 30, sublevel_completed: false, sublevel_stars: null });
    expect(await subRow()).toBeUndefined();
  });

  it("keeps the best stars per item and awards only improvements", async () => {
    const before = await xp();
    expect((await record(ids[0], 1)).xp_gained).toBe(0);
    expect(await xp()).toBe(before);
  });

  it("completes the sublevel once every item is saved, using best stars", async () => {
    await record(ids[1], 2);
    const last = await record(ids[2], 2);
    expect(last.sublevel_completed).toBe(true);
    expect(last.sublevel_stars).toBe(2); // floor((3 + 2 + 2) / 3)
    expect((await subRow()).best_stars).toBe(2);
  });

  it("rejects an unknown item", async () => {
    await expect(record("00000000-0000-0000-0000-000000000000", 3)).rejects.toThrow(/unknown item/);
  });
});

describe("0004 profile edit", () => {
  const OTHER = "22222222-2222-2222-2222-222222222222";
  const avatar = async () =>
    (await db.query<{ avatar: string | null }>("select avatar from public.profiles where id = $1", [USER])).rows[0].avatar;
  const rename = (name: string) => db.query<{ update_username: string }>("select public.update_username($1)", [name]);
  const setAvatar = (value: string) => db.query("select public.set_avatar($1)", [value]);

  beforeAll(async () => {
    await db.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2)", [OTHER, { username: "budi" }]);
  });

  it("starts without a chosen avatar", async () => {
    expect(await avatar()).toBeNull();
  });

  it("renames to a lower-cased username", async () => {
    expect((await rename("Ahmad_Baru")).rows[0].update_username).toBe("ahmad_baru");
  });

  it("accepts saving the user's own current username again", async () => {
    expect((await rename("ahmad_baru")).rows[0].update_username).toBe("ahmad_baru");
  });

  it("rejects a username another user has", async () => {
    await expect(rename("budi")).rejects.toThrow(/username_taken/);
  });

  it("rejects an invalid username", async () => {
    await expect(rename("ab")).rejects.toThrow(/username_invalid/);
  });

  it("saves a hijaiyah letter avatar", async () => {
    await setAvatar("huruf:ba");
    expect(await avatar()).toBe("huruf:ba");
  });

  it("saves a photo stored in the user's own folder", async () => {
    await setAvatar(`foto:${USER}/1.webp`);
    expect(await avatar()).toBe(`foto:${USER}/1.webp`);
  });

  it("rejects unknown letters and photos in someone else's folder", async () => {
    await expect(setAvatar("huruf:xx")).rejects.toThrow(/avatar_invalid/);
    await expect(setAvatar(`foto:${OTHER}/1.webp`)).rejects.toThrow(/avatar_invalid/);
    await expect(setAvatar(`foto:${USER}/../x.webp`)).rejects.toThrow(/avatar_invalid/);
  });

  it("still gives signed-in users no direct write access to profiles", async () => {
    const ok = (await db.query<{ ok: boolean }>("select has_table_privilege('authenticated', 'public.profiles', 'update') as ok")).rows[0].ok;
    expect(ok).toBe(false);
  });

  it("creates a public avatars bucket limited to small images", async () => {
    const b = (await db.query<{ public: boolean; file_size_limit: number }>("select public, file_size_limit from storage.buckets where id = 'avatars'")).rows[0];
    expect(b.public).toBe(true);
    expect(Number(b.file_size_limit)).toBe(204800);
  });
});

describe("0005 usernames with spaces", () => {
  const rename = (name: string) => db.query<{ update_username: string }>("select public.update_username($1)", [name]);

  it("accepts single spaces between words, up to 20 characters", async () => {
    expect((await rename("Ahmad  Yusuf ")).rows[0].update_username).toBe("ahmad yusuf");
    expect((await rename("abcdefghi abcdefghij")).rows[0].update_username).toBe("abcdefghi abcdefghij");
  });

  it("still rejects symbols and names longer than 20 characters", async () => {
    await expect(rename("ahmad!")).rejects.toThrow(/username_invalid/);
    await expect(rename("abcdefghij abcdefghij")).rejects.toThrow(/username_invalid/);
  });

  it("lets new users sign up with a spaced username", async () => {
    const id = "33333333-3333-3333-3333-333333333333";
    await db.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2)", [id, { username: "Siti  Aisyah" }]);
    const row = await db.query<{ username: string }>("select username from public.profiles where id = $1", [id]);
    expect(row.rows[0].username).toBe("siti aisyah");
  });
});

describe("0006 tester flag", () => {
  it("is off for new users", async () => {
    const row = await db.query<{ is_tester: boolean }>("select is_tester from public.profiles where id = $1", [USER]);
    expect(row.rows[0].is_tester).toBe(false);
  });

  it("cannot be switched on by signed-in users themselves", async () => {
    const can = await db.query<{ ok: boolean }>("select has_column_privilege('authenticated', 'public.profiles', 'is_tester', 'update') as ok");
    expect(can.rows[0].ok).toBe(false);
  });
});

describe("0007 Google login", () => {
  let counter = 0;
  const newId = () => `70000000-0000-0000-0000-${String(++counter).padStart(12, "0")}`;
  const usernameOf = async (id: string) =>
    (await db.query<{ username: string }>("select username from public.profiles where id = $1", [id])).rows[0]?.username;

  /** What Supabase Auth inserts for a first Google login: no username in the metadata. */
  async function googleSignup(email: string | null, id = newId()) {
    await db.query("insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ($1, $2, $3, $4)", [
      id,
      email,
      { provider: "google", providers: ["google"] },
      { full_name: "Nama Dari Google", email },
    ]);
    return id;
  }

  async function emailSignup(email: string, username: string) {
    const id = newId();
    await db.query(
      "insert into auth.users (id, email, encrypted_password, raw_app_meta_data, raw_user_meta_data) values ($1, $2, 'old-hash', $3, $4)",
      [id, email, { provider: "email", providers: ["email"] }, { username }],
    );
    return id;
  }

  async function openSession(userId: string) {
    const session = await db.query<{ id: string }>("insert into auth.sessions (user_id) values ($1) returning id", [userId]);
    await db.query("insert into auth.refresh_tokens (session_id) values ($1)", [session.rows[0].id]);
    await db.query("insert into auth.one_time_tokens (user_id) values ($1)", [userId]);
  }

  const setProviders = (userId: string, providers: string[]) =>
    db.query("update auth.users set raw_app_meta_data = $2 where id = $1", [userId, { provider: providers[0], providers }]);

  async function access(userId: string) {
    const res = await db.query<{ password: string | null; sessions: number; refresh: number; tokens: number }>(
      `select u.encrypted_password as password,
        (select count(*)::int from auth.sessions s where s.user_id = u.id) as sessions,
        (select count(*)::int from auth.refresh_tokens r join auth.sessions s on s.id = r.session_id where s.user_id = u.id) as refresh,
        (select count(*)::int from auth.one_time_tokens t where t.user_id = u.id) as tokens
       from auth.users u where u.id = $1`,
      [userId],
    );
    return res.rows[0];
  }

  const KEPT = { password: "old-hash", sessions: 1, refresh: 1, tokens: 1 };
  const REVOKED = { password: null, sessions: 0, refresh: 0, tokens: 0 };

  describe("default username from the email", () => {
    it.each([
      ["replaces dots and lower-cases", "Ahmad.Yusuf99@gmail.com", "ahmad_yusuf99"],
      ["drops a +tag", "fatimah+belajar@gmail.com", "fatimah"],
      ["trims separators at both ends", ".-hasan-.@contoh.com", "hasan"],
      ["cuts long names to 20 characters", "abcdefghijklmnopqrstuvwxyz@gmail.com", "abcdefghijklmnopqrst"],
      ["prefixes names that are too short", "ab@contoh.com", "pelajar_ab"],
      ["copes with a name without usable characters", "...@contoh.com", "pelajar"],
    ])("%s", async (_name, email, expected) => {
      expect(await usernameOf(await googleSignup(email))).toBe(expected);
    });

    it("still creates a profile when there is no email", async () => {
      expect(await usernameOf(await googleSignup(null))).toMatch(/^pelajar(_\d+)?$/);
    });

    it("numbers a username that is already taken", async () => {
      expect(await usernameOf(await googleSignup("ibrahim@gmail.com"))).toBe("ibrahim");
      expect(await usernameOf(await googleSignup("ibrahim@contoh.com"))).toBe("ibrahim_2");
      expect(await usernameOf(await googleSignup("ibrahim@lain.com"))).toBe("ibrahim_3");
    });

    it("keeps a numbered username within 20 characters", async () => {
      await googleSignup("zyxwvutsrqponmlkjihg@gmail.com");
      expect(await usernameOf(await googleSignup("zyxwvutsrqponmlkjihg@contoh.com"))).toBe("zyxwvutsrqponmlkji_2");
    });

    it("falls back to the user id when every numbered name is taken", async () => {
      await emailSignup("ramai1@contoh.com", "ramai");
      for (let n = 2; n <= 99; n++) await emailSignup(`ramai${n}@contoh.com`, `ramai_${n}`);
      const id = await googleSignup("ramai@gmail.com", "7abcdef0-1234-4000-8000-000000000001");
      expect(await usernameOf(id)).toBe("pelajar_7abcdef01234");
    });
  });

  describe("email signup", () => {
    it("keeps the chosen username", async () => {
      expect(await usernameOf(await emailSignup("alamat.email@contoh.com", "Nama Pilihan"))).toBe("nama pilihan");
    });

    it("still rejects a chosen username that is taken", async () => {
      await emailSignup("satu@contoh.com", "nama dipakai");
      await expect(emailSignup("dua@contoh.com", "Nama Dipakai")).rejects.toThrow(/unique/);
    });
  });

  describe("linking Google to an existing email account", () => {
    it("removes the old password, sessions and pending tokens", async () => {
      const id = await emailSignup("korban@gmail.com", "korban");
      await openSession(id);
      expect(await access(id)).toEqual(KEPT);
      await setProviders(id, ["email", "google"]);
      expect(await access(id)).toEqual(REVOKED);
    });

    it("works with the limited role Supabase Auth uses", async () => {
      const id = await emailSignup("peran@gmail.com", "peran auth");
      await openSession(id);
      await db.exec("set role supabase_auth_admin");
      try {
        await setProviders(id, ["email", "google"]);
      } finally {
        await db.exec("reset role");
      }
      expect(await access(id)).toEqual(REVOKED);
    });

    it("keeps the profile and progress", async () => {
      const id = await emailSignup("rajin@gmail.com", "rajin belajar");
      await db.query("update public.profiles set xp = 40, avatar = 'huruf:ba' where id = $1", [id]);
      await db.query("insert into public.item_progress (user_id, item_id, best_stars) values ($1, $2, 3)", [id, itemIds[0]]);
      await setProviders(id, ["email", "google"]);
      const profile = await db.query("select username, xp, avatar from public.profiles where id = $1", [id]);
      expect(profile.rows).toEqual([{ username: "rajin belajar", xp: 40, avatar: "huruf:ba" }]);
      const progress = await db.query("select best_stars from public.item_progress where user_id = $1", [id]);
      expect(progress.rows).toEqual([{ best_stars: 3 }]);
    });

    it("does not touch other users", async () => {
      const other = await emailSignup("tetangga@contoh.com", "tetangga");
      await openSession(other);
      const id = await emailSignup("gabung@gmail.com", "gabung");
      await setProviders(id, ["email", "google"]);
      expect(await access(other)).toEqual(KEPT);
    });

    it("does nothing on a metadata change that does not add Google", async () => {
      const id = await emailSignup("biasa@contoh.com", "biasa");
      await openSession(id);
      await setProviders(id, ["email"]);
      await setProviders(id, ["email", "github"]);
      expect(await access(id)).toEqual(KEPT);
    });

    it("keeps active sessions on later Google logins", async () => {
      const id = await emailSignup("sering@gmail.com", "sering masuk");
      await setProviders(id, ["email", "google"]);
      await openSession(id);
      await setProviders(id, ["email", "google"]);
      expect(await access(id)).toEqual({ password: null, sessions: 1, refresh: 1, tokens: 1 });
    });

    it("keeps the session of an account created with Google", async () => {
      const id = await googleSignup("baru.google@gmail.com");
      await openSession(id);
      await setProviders(id, ["google"]);
      expect(await access(id)).toEqual({ password: null, sessions: 1, refresh: 1, tokens: 1 });
    });
  });

  it("stops before changing anything when the auth tables cannot be cleaned up", async () => {
    const fresh = new PGlite();
    await fresh.exec(SUPABASE_STUBS);
    for (const file of readdirSync("supabase/migrations").sort().filter((f) => f < "0007")) {
      await fresh.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
    }
    const migration = readFileSync("supabase/migrations/0007_google_login.sql", "utf8");
    await fresh.exec(`
      create role terbatas;
      grant usage on schema auth to terbatas;
      grant select on auth.sessions, auth.one_time_tokens to terbatas;
      set role terbatas;
    `);
    await expect(fresh.exec(migration)).rejects.toThrow(/auth\.sessions/);
    await fresh.exec("reset role");
    const triggers = await fresh.query("select 1 from pg_trigger where tgname = 'on_google_linked'");
    expect(triggers.rows).toEqual([]);
    await fresh.close();
  });

  it("does not let API users call the trigger function", async () => {
    for (const role of ["anon", "authenticated"]) {
      const can = await db.query<{ ok: boolean }>("select has_function_privilege($1, 'public.secure_google_link()', 'execute') as ok", [role]);
      expect(can.rows[0].ok, role).toBe(false);
    }
  });
});
