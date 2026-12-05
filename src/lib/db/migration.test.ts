import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { COMMON_EMAIL_DOMAINS } from "@/lib/auth/email-domains";

/** Minimal stand-ins for the Supabase-provided auth and storage schemas. */
const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role;
  -- Like Supabase: new functions in public are executable by the API roles unless a migration revokes it.
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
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

/** Clear the 7-day change limits (0009), so a test may rename or upload again. */
async function resetCooldowns(id: string) {
  await db.query(
    "update public.profiles set username_changed_at = null, display_name_changed_at = null, photo_uploaded_at = null where id = $1",
    [id],
  );
}

/** A separate database migrated up to `version`, seeded, then migrated from `version` on: for rows made before it. */
async function migrateAround(version: string, seed: (old: PGlite) => Promise<void>) {
  const fresh = new PGlite();
  await fresh.exec(SUPABASE_STUBS);
  const files = readdirSync("supabase/migrations").sort();
  for (const file of files.filter((f) => f < version)) await fresh.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  await seed(fresh);
  for (const file of files.filter((f) => f >= version)) await fresh.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  return fresh;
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
  it("never lets visitors write content", async () => {
    for (const t of ["levels", "sublevels", "items"]) {
      expect(await can("anon", `public.${t}`, "insert"), t).toBe(false);
      expect(await can("anon", `public.${t}`, "update"), t).toBe(false);
    }
  });
});

describe("0010 trying without an account", () => {
  async function asAnon<T>(sql: string) {
    await db.exec("set role anon");
    try {
      return (await db.query<T>(sql)).rows;
    } finally {
      await db.exec("reset role");
    }
  }

  beforeAll(async () => {
    const level = await db.query<{ id: string }>("select id from public.levels where key = 'huruf'");
    for (const [key, trial] of [
      ["coba-buka", true],
      ["coba-kunci", false],
    ] as const) {
      const sub = await db.query<{ id: string }>(
        "insert into public.sublevels (level_id, key, ord, title, trial) values ($1, $2, 9, 'x', $3) returning id",
        [level.rows[0].id, key, trial],
      );
      await db.query(
        "insert into public.items (sublevel_id, key, ord, arabic, latin, phonemes, explanation) values ($1, $2, 1, 'x', 'x', 'x', 'x')",
        [sub.rows[0].id, `${key}-item`],
      );
    }
  });

  it("lets visitors read the trial sublevels and their items only", async () => {
    expect((await asAnon<{ key: string }>("select key from public.sublevels")).map((r) => r.key)).toEqual(["coba-buka"]);
    expect((await asAnon<{ key: string }>("select key from public.items")).map((r) => r.key)).toEqual(["coba-buka-item"]);
  });

  it("starts new sublevels outside the trial", async () => {
    const row = await db.query<{ trial: boolean }>("select trial from public.sublevels where key = 'huruf-1'");
    expect(row.rows[0].trial).toBe(false);
  });

  it("still shows signed-in users every sublevel", async () => {
    await db.exec("set role authenticated");
    try {
      const rows = await db.query<{ key: string }>("select key from public.sublevels where key like 'coba-%' order by key");
      expect(rows.rows.map((r) => r.key)).toEqual(["coba-buka", "coba-kunci"]);
    } finally {
      await db.exec("reset role");
    }
  });

  it("opens the first two letter sublevels of a database seeded before 0010", async () => {
    const fresh = await migrateAround("0009", async (old) => {
      const level = await old.query<{ id: string }>("insert into public.levels (key, ord, title) values ('huruf', 1, 'Huruf') returning id");
      for (const [i, key] of ["huruf-1", "huruf-2", "huruf-3", "fathah-1"].entries()) {
        await old.query("insert into public.sublevels (level_id, key, ord, title) values ($1, $2, $3, 'x')", [level.rows[0].id, key, i + 1]);
      }
    });
    const rows = await fresh.query<{ key: string }>("select key from public.sublevels where trial order by key");
    expect(rows.rows.map((r) => r.key)).toEqual(["huruf-1", "huruf-2"]);
    await fresh.close();
  });
});

describe("0001_init migration", () => {
  it("creates a profile that keeps the capitals of the chosen username", async () => {
    const res = await db.query<{ username: string; xp: number }>("select username, xp from public.profiles");
    expect(res.rows).toEqual([{ username: "Ahmad_23", xp: 0 }]);
  });

  it("reports a username as taken only when the capitals match exactly", async () => {
    const res = await db.query<{ same: boolean; other_case: boolean }>(
      "select public.username_available('Ahmad_23') as same, public.username_available('AHMAD_23') as other_case",
    );
    expect(res.rows[0]).toEqual({ same: false, other_case: true });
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
  const rename = async (name: string) => {
    await resetCooldowns(USER);
    return db.query<{ update_username: string }>("select public.update_username($1)", [name]);
  };
  const setAvatar = (value: string) => db.query("select public.set_avatar($1)", [value]);

  beforeAll(async () => {
    await db.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2)", [OTHER, { username: "budi" }]);
  });

  it("starts without a chosen avatar", async () => {
    expect(await avatar()).toBeNull();
  });

  it("renames to a username with capitals", async () => {
    expect((await rename("Ahmad_Baru")).rows[0].update_username).toBe("Ahmad_Baru");
  });

  it("accepts saving the user's own current username again", async () => {
    expect((await rename("Ahmad_Baru")).rows[0].update_username).toBe("Ahmad_Baru");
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

  it("saves an uploaded photo, which the user can then pick as the avatar", async () => {
    await db.query("select public.set_photo($1)", [`${USER}/1.webp`]);
    await setAvatar("huruf:ba");
    await setAvatar(`foto:${USER}/1.webp`);
    expect(await avatar()).toBe(`foto:${USER}/1.webp`);
  });

  it("rejects unknown letters, and photos other than the saved one", async () => {
    await expect(setAvatar("huruf:xx")).rejects.toThrow(/avatar_invalid/);
    await expect(setAvatar(`foto:${USER}/2.webp`)).rejects.toThrow(/avatar_invalid/);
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
  const rename = async (name: string) => {
    await resetCooldowns(USER);
    return db.query<{ update_username: string }>("select public.update_username($1)", [name]);
  };

  it("accepts single spaces between words, up to 20 characters", async () => {
    expect((await rename("Ahmad  Yusuf ")).rows[0].update_username).toBe("Ahmad Yusuf");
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
    expect(row.rows[0].username).toBe("Siti Aisyah");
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
      await emailSignup("ramai1@gmail.com", "ramai");
      for (let n = 2; n <= 99; n++) await emailSignup(`ramai${n}@gmail.com`, `ramai_${n}`);
      const id = await googleSignup("ramai@gmail.com", "7abcdef0-1234-4000-8000-000000000001");
      expect(await usernameOf(id)).toBe("pelajar_7abcdef01234");
    });
  });

  describe("email signup", () => {
    it("keeps the chosen username, capitals included", async () => {
      expect(await usernameOf(await emailSignup("alamat.email@gmail.com", "Nama Pilihan"))).toBe("Nama Pilihan");
    });

    it("still rejects a chosen username that is taken", async () => {
      await emailSignup("satu@gmail.com", "nama dipakai");
      await expect(emailSignup("dua@gmail.com", "nama dipakai")).rejects.toThrow(/unique/);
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
      const other = await emailSignup("tetangga@gmail.com", "tetangga");
      await openSession(other);
      const id = await emailSignup("gabung@gmail.com", "gabung");
      await setProviders(id, ["email", "google"]);
      expect(await access(other)).toEqual(KEPT);
    });

    it("does nothing on a metadata change that does not add Google", async () => {
      const id = await emailSignup("biasa@gmail.com", "biasa");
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

  describe("creating a password again (0008)", () => {
    /** Ask has_password() as a signed-in user, the way the app does. */
    async function hasPassword(userId: string) {
      await db.query("select set_config('test.uid', $1, false)", [userId]);
      await db.exec("set role authenticated");
      try {
        return (await db.query<{ ok: boolean }>("select public.has_password() as ok")).rows[0].ok;
      } finally {
        await db.exec("reset role");
        await db.query("select set_config('test.uid', $1, false)", [USER]);
      }
    }
    const setPassword = (userId: string, hash: string) =>
      db.query("update auth.users set encrypted_password = $2 where id = $1", [userId, hash]);

    it("reports a password for an email account until Google is linked", async () => {
      const id = await emailSignup("status@gmail.com", "status sandi");
      expect(await hasPassword(id)).toBe(true);
      await setProviders(id, ["email", "google"]);
      expect(await hasPassword(id)).toBe(false);
    });

    it("reports no password for an account created with Google", async () => {
      const id = await googleSignup("tanpa.sandi@gmail.com");
      expect(await hasPassword(id)).toBe(false);
      await setPassword(id, "");
      expect(await hasPassword(id)).toBe(false);
    });

    it("only looks at the caller's own account", async () => {
      await emailSignup("punya.sandi@gmail.com", "punya sandi");
      expect(await hasPassword(await googleSignup("lain.sandi@gmail.com"))).toBe(false);
    });

    it("keeps the new password of a linked account on later Google logins", async () => {
      const id = await emailSignup("sandi.baru@gmail.com", "sandi baru");
      await setProviders(id, ["email", "google"]);
      await setPassword(id, "new-hash");
      await setProviders(id, ["email", "google"]);
      expect((await access(id)).password).toBe("new-hash");
      expect(await hasPassword(id)).toBe(true);
    });

    it("keeps the first password of an account created with Google when the email login is added", async () => {
      const id = await googleSignup("sandi.pertama@gmail.com");
      await setPassword(id, "first-hash");
      await setProviders(id, ["google", "email"]);
      expect((await access(id)).password).toBe("first-hash");
    });

    it("can only be called by signed-in users", async () => {
      const can = async (role: string) =>
        (await db.query<{ ok: boolean }>("select has_function_privilege($1, 'public.has_password()', 'execute') as ok", [role])).rows[0].ok;
      expect(await can("authenticated")).toBe(true);
      expect(await can("anon")).toBe(false);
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

describe("0009 names", () => {
  let counter = 0;
  const newId = () => `90000000-0000-0000-0000-${String(++counter).padStart(12, "0")}`;

  // Invisible characters, spelled by code point so the source stays readable.
  const ZWJ = String.fromCodePoint(0x200d); // zero-width joiner
  const VS16 = String.fromCodePoint(0xfe0f); // emoji variation selector
  const RLO = String.fromCodePoint(0x202e); // right-to-left override: flips the text after it
  const ZWSP = String.fromCodePoint(0x200b); // zero-width space
  const HANGUL_FILLER = String.fromCodePoint(0x3164); // renders as an empty box or nothing

  /** Sign up like Supabase Auth does: email signups send a username, Google signups do not. */
  async function signUp(metadata: { username?: string }, email: string | null = null) {
    const id = newId();
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, email, metadata]);
    return id;
  }

  const names = async (id: string) =>
    (await db.query<{ username: string; display_name: string }>("select username, display_name from public.profiles where id = $1", [id]))
      .rows[0];

  /** Call update_display_name as that user, then switch auth.uid() back to USER. */
  async function setDisplayName(id: string, name: string) {
    await db.query("select set_config('test.uid', $1, false)", [id]);
    try {
      return (await db.query<{ update_display_name: string }>("select public.update_display_name($1)", [name])).rows[0]
        .update_display_name;
    } finally {
      await db.query("select set_config('test.uid', $1, false)", [USER]);
    }
  }

  it("lets usernames that differ only in capitals belong to two accounts", async () => {
    const upper = await signUp({ username: "Ahmad" });
    const lower = await signUp({ username: "ahmad" });
    expect((await names(upper)).username).toBe("Ahmad");
    expect((await names(lower)).username).toBe("ahmad");
  });

  it("starts the display name as the username for email and Google signups", async () => {
    expect(await names(await signUp({ username: "Siti  Rahma" }))).toEqual({ username: "Siti Rahma", display_name: "Siti Rahma" });
    expect(await names(await signUp({}, "fatimah.zahra@gmail.com"))).toEqual({
      username: "fatimah_zahra",
      display_name: "fatimah_zahra",
    });
  });

  it("copies the username into the display name of accounts made before 0009", async () => {
    const id = newId();
    const fresh = await migrateAround("0009", async (old) => {
      await old.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2)", [id, { username: "akun lama" }]);
    });
    const row = await fresh.query<{ display_name: string }>("select display_name from public.profiles where id = $1", [id]);
    expect(row.rows).toEqual([{ display_name: "akun lama" }]);
    await fresh.close();
  });

  it("saves a display name with emoji, collapsing the spaces around it", async () => {
    const id = await signUp({ username: "emoji satu" });
    expect(await setDisplayName(id, "  Ahmad \t 😎 ")).toBe("Ahmad 😎");
    expect((await names(id)).display_name).toBe("Ahmad 😎");
  });

  it("accepts emoji sequences: families, flags, skin tones and keycaps", async () => {
    const id = await signUp({ username: "emoji dua" });
    expect(await setDisplayName(id, "👨‍👩‍👧 🇮🇩 👍🏽 1️⃣")).toBe("👨‍👩‍👧 🇮🇩 👍🏽 1️⃣");
  });

  it("rejects blank, invisible, direction-flipping and overlong display names", async () => {
    const id = await signUp({ username: "nama aman" });
    for (const bad of ["", "   ", ZWJ + VS16, `a${RLO}b`, `a${ZWSP}b`, HANGUL_FILLER, "x".repeat(65)]) {
      await expect(setDisplayName(id, bad), JSON.stringify(bad)).rejects.toThrow(/display_name_invalid/);
    }
    expect((await names(id)).display_name).toBe("nama aman");
  });

  it("finds the login email for a username, capitals included", async () => {
    await signUp({ username: "Login_Satu" }, "login.satu@gmail.com");
    const email = async (username: string) =>
      (await db.query<{ email: string | null }>("select public.login_email($1) as email", [username])).rows[0].email;
    expect(await email("Login_Satu")).toBe("login.satu@gmail.com");
    expect(await email("  Login_Satu ")).toBe("login.satu@gmail.com");
    expect(await email("login_satu")).toBeNull();
  });

  it("lets only the service role look up login emails", async () => {
    const can = async (role: string) =>
      (await db.query<{ ok: boolean }>("select has_function_privilege($1, 'public.login_email(text)', 'execute') as ok", [role]))
        .rows[0].ok;
    expect(await can("anon")).toBe(false);
    expect(await can("authenticated")).toBe(false);
    expect(await can("service_role")).toBe(true);
  });
});

describe("0009 cooldowns and saved photo", () => {
  let counter = 0;
  async function newUser(username: string) {
    const id = `90000000-0000-0000-0001-${String(++counter).padStart(12, "0")}`;
    await db.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2)", [id, { username }]);
    return id;
  }

  /** Run a query as that signed-in user (auth.uid()), then switch back to USER. */
  async function as<T>(id: string, sql: string, params: unknown[] = []) {
    await db.query("select set_config('test.uid', $1, false)", [id]);
    try {
      return await db.query<T>(sql, params);
    } finally {
      await db.query("select set_config('test.uid', $1, false)", [USER]);
    }
  }

  const rename = (id: string, name: string) => as(id, "select public.update_username($1)", [name]);
  const setDisplayName = (id: string, name: string) => as(id, "select public.update_display_name($1)", [name]);
  const setPhoto = async (id: string, path: string) =>
    (await as<{ previous: string | null }>(id, "select public.set_photo($1) as previous", [path])).rows[0].previous;
  const setAvatar = (id: string, value: string) => as(id, "select public.set_avatar($1)", [value]);

  type TimeColumn = "username_changed_at" | "display_name_changed_at" | "photo_uploaded_at";
  type Row = { username: string; display_name: string; avatar: string | null; photo: string | null; changed: string | null };
  /** The profile, with `changed` = that time column as the database spells it (or null). */
  const read = async (id: string, column: TimeColumn) =>
    (
      await db.query<Row>(
        `select username, display_name, avatar, photo, to_json(${column}) #>> '{}' as changed from public.profiles where id = $1`,
        [id],
      )
    ).rows[0];
  /** When the limit on that column ends: 7 days after the last change. */
  const until = async (id: string, column: TimeColumn) =>
    (
      await db.query<{ until: string }>(
        `select to_json(${column} + interval '7 days') #>> '{}' as until from public.profiles where id = $1`,
        [id],
      )
    ).rows[0].until;
  /** Pretend the last change happened 7 days and 1 minute ago. */
  const expire = (id: string, column: TimeColumn) =>
    db.query(`update public.profiles set ${column} = now() - interval '7 days 1 minute' where id = $1`, [id]);
  const makeTester = (id: string) => db.query("update public.profiles set is_tester = true where id = $1", [id]);

  /** The error a call raises, so its code and detail can be checked. */
  async function failure(run: Promise<unknown>) {
    try {
      await run;
    } catch (e) {
      return e as { message: string; detail?: string };
    }
    throw new Error("expected the call to be refused");
  }

  describe("username", () => {
    it("allows the first change and records when it happened", async () => {
      const id = await newUser("batas satu");
      await rename(id, "Batas Dua");
      const row = await read(id, "username_changed_at");
      expect(row.username).toBe("Batas Dua");
      expect(row.changed).not.toBeNull();
    });

    it("refuses another change within 7 days and says when it is allowed again", async () => {
      const id = await newUser("batas tiga");
      await rename(id, "Batas Empat");
      const err = await failure(rename(id, "Batas Lima"));
      expect(err.message).toMatch(/username_cooldown/);
      expect(err.detail).toBe(await until(id, "username_changed_at"));
      expect((await read(id, "username_changed_at")).username).toBe("Batas Empat");
    });

    it("allows a change again once 7 days have passed", async () => {
      const id = await newUser("batas enam");
      await rename(id, "Batas Tujuh");
      await expire(id, "username_changed_at");
      await rename(id, "Batas Delapan");
      expect((await read(id, "username_changed_at")).username).toBe("Batas Delapan");
    });

    it("treats saving the same username as no change", async () => {
      const id = await newUser("batas sembilan");
      await rename(id, "Batas Sepuluh");
      const before = (await read(id, "username_changed_at")).changed;
      await rename(id, " Batas  Sepuluh ");
      expect((await read(id, "username_changed_at")).changed).toBe(before);
    });

    it("counts a change in capitals as a change", async () => {
      const id = await newUser("kapital satu");
      await rename(id, "Kapital Dua");
      expect((await failure(rename(id, "kapital dua"))).message).toMatch(/username_cooldown/);
    });

    it("does not count a refused change", async () => {
      const id = await newUser("ditolak satu");
      await newUser("sudah dipakai");
      await expect(rename(id, "sudah dipakai")).rejects.toThrow(/username_taken/);
      await rename(id, "Ditolak Dua");
      expect((await read(id, "username_changed_at")).username).toBe("Ditolak Dua");
    });

    it("does not limit test accounts, but still records the change", async () => {
      const id = await newUser("tester satu");
      await makeTester(id);
      await rename(id, "Tester Dua");
      await rename(id, "Tester Tiga");
      const row = await read(id, "username_changed_at");
      expect(row.username).toBe("Tester Tiga");
      expect(row.changed).not.toBeNull();
    });
  });

  describe("display name", () => {
    it("allows the first change and records when it happened", async () => {
      const id = await newUser("tampil satu");
      await setDisplayName(id, "Nama 😎");
      const row = await read(id, "display_name_changed_at");
      expect(row.display_name).toBe("Nama 😎");
      expect(row.changed).not.toBeNull();
    });

    it("refuses another change within 7 days and says when it is allowed again", async () => {
      const id = await newUser("tampil dua");
      await setDisplayName(id, "Ahmad ★");
      const err = await failure(setDisplayName(id, "Ahmad ™"));
      expect(err.message).toMatch(/display_name_cooldown/);
      expect(err.detail).toBe(await until(id, "display_name_changed_at"));
      expect((await read(id, "display_name_changed_at")).display_name).toBe("Ahmad ★");
    });

    it("allows a change again once 7 days have passed", async () => {
      const id = await newUser("tampil tiga");
      await setDisplayName(id, "Satu");
      await expire(id, "display_name_changed_at");
      await setDisplayName(id, "Dua");
      expect((await read(id, "display_name_changed_at")).display_name).toBe("Dua");
    });

    it("treats saving the same display name as no change", async () => {
      const id = await newUser("tampil empat");
      await setDisplayName(id, "Sama Saja");
      const before = (await read(id, "display_name_changed_at")).changed;
      await setDisplayName(id, "  Sama   Saja ");
      expect((await read(id, "display_name_changed_at")).changed).toBe(before);
    });

    it("does not count a refused change", async () => {
      const id = await newUser("tampil lima");
      await expect(setDisplayName(id, "   ")).rejects.toThrow(/display_name_invalid/);
      await setDisplayName(id, "Boleh ✓");
      expect((await read(id, "display_name_changed_at")).display_name).toBe("Boleh ✓");
    });

    it("does not limit test accounts", async () => {
      const id = await newUser("tampil tester");
      await makeTester(id);
      await setDisplayName(id, "Satu");
      await setDisplayName(id, "Dua");
      expect((await read(id, "display_name_changed_at")).display_name).toBe("Dua");
    });
  });

  describe("photo", () => {
    const path = (id: string, file: string) => `${id}/${file}`;

    it("saves the first upload, uses it as the avatar, and returns no previous photo", async () => {
      const id = await newUser("foto satu");
      expect(await setPhoto(id, path(id, "1.webp"))).toBeNull();
      const row = await read(id, "photo_uploaded_at");
      expect(row).toMatchObject({ photo: path(id, "1.webp"), avatar: `foto:${path(id, "1.webp")}` });
      expect(row.changed).not.toBeNull();
    });

    it("refuses a new upload within 7 days and says when it is allowed again", async () => {
      const id = await newUser("foto dua");
      await setPhoto(id, path(id, "1.webp"));
      const err = await failure(setPhoto(id, path(id, "2.webp")));
      expect(err.message).toMatch(/photo_cooldown/);
      expect(err.detail).toBe(await until(id, "photo_uploaded_at"));
      expect((await read(id, "photo_uploaded_at")).photo).toBe(path(id, "1.webp"));
    });

    it("replaces the saved photo after 7 days and returns the previous path", async () => {
      const id = await newUser("foto tiga");
      await setPhoto(id, path(id, "1.webp"));
      await expire(id, "photo_uploaded_at");
      expect(await setPhoto(id, path(id, "2.jpg"))).toBe(path(id, "1.webp"));
      expect((await read(id, "photo_uploaded_at")).photo).toBe(path(id, "2.jpg"));
    });

    it("switches between letters and the saved photo at any time, without restarting the 7 days", async () => {
      const id = await newUser("foto empat");
      await setPhoto(id, path(id, "1.webp"));
      const uploaded = (await read(id, "photo_uploaded_at")).changed;
      await setAvatar(id, "huruf:ba");
      expect((await read(id, "photo_uploaded_at")).avatar).toBe("huruf:ba");
      await setAvatar(id, `foto:${path(id, "1.webp")}`);
      expect(await read(id, "photo_uploaded_at")).toMatchObject({
        avatar: `foto:${path(id, "1.webp")}`,
        photo: path(id, "1.webp"),
        changed: uploaded,
      });
    });

    it("uses the saved photo again when its own path is set, without counting an upload", async () => {
      const id = await newUser("foto lima");
      await setPhoto(id, path(id, "1.webp"));
      const uploaded = (await read(id, "photo_uploaded_at")).changed;
      await setAvatar(id, "huruf:ta");
      expect(await setPhoto(id, path(id, "1.webp"))).toBeNull();
      expect(await read(id, "photo_uploaded_at")).toMatchObject({ avatar: `foto:${path(id, "1.webp")}`, changed: uploaded });
    });

    it("refuses a photo avatar when no photo was uploaded", async () => {
      const id = await newUser("foto enam");
      await expect(setAvatar(id, `foto:${path(id, "1.webp")}`)).rejects.toThrow(/avatar_invalid/);
    });

    it("refuses uploads outside the user's own folder or of other file types", async () => {
      const id = await newUser("foto tujuh");
      await expect(setPhoto(id, path(USER, "x.webp"))).rejects.toThrow(/avatar_invalid/);
      await expect(setPhoto(id, path(id, "../x.webp"))).rejects.toThrow(/avatar_invalid/);
      await expect(setPhoto(id, path(id, "x.png"))).rejects.toThrow(/avatar_invalid/);
    });

    it("does not limit uploads for test accounts", async () => {
      const id = await newUser("foto tester");
      await makeTester(id);
      await setPhoto(id, path(id, "1.webp"));
      expect(await setPhoto(id, path(id, "2.webp"))).toBe(path(id, "1.webp"));
    });

    it("keeps the photo an account used before 0009, with its 7 days not started", async () => {
      const id = "90000000-0000-0000-0002-000000000001";
      const fresh = await migrateAround("0009", async (old) => {
        await old.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2)", [id, { username: "foto lama" }]);
        await old.query("update public.profiles set avatar = $2 where id = $1", [id, `foto:${id}/1.webp`]);
      });
      const row = await fresh.query<{ photo: string; photo_uploaded_at: string | null }>(
        "select photo, photo_uploaded_at from public.profiles where id = $1",
        [id],
      );
      expect(row.rows).toEqual([{ photo: `${id}/1.webp`, photo_uploaded_at: null }]);
      await fresh.close();
    });
  });

  it("lets signed-in users, not visitors, change their display name and photo", async () => {
    for (const fn of ["public.update_display_name(text)", "public.set_photo(text)"]) {
      const can = async (role: string) =>
        (await db.query<{ ok: boolean }>("select has_function_privilege($1, $2, 'execute') as ok", [role, fn])).rows[0].ok;
      expect(await can("authenticated"), fn).toBe(true);
      expect(await can("anon"), fn).toBe(false);
    }
  });
});

describe("0011 common email domains", () => {
  let counter = 0;
  const newId = () => `11000000-0000-0000-0000-${String(++counter).padStart(12, "0")}`;
  const EMAIL = { provider: "email", providers: ["email"] };

  /** The row Supabase Auth inserts for a sign-up, written as the limited role it uses. */
  async function signup(email: string | null, appMeta: object) {
    const id = newId();
    await db.exec("set role supabase_auth_admin");
    try {
      await db.query("insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ($1, $2, $3, $4)", [
        id,
        email,
        appMeta,
        { username: `domain ${counter}` },
      ]);
    } finally {
      await db.exec("reset role");
    }
    return id;
  }

  it("accepts an email sign-up from every provider the sign-up form allows", async () => {
    for (const domain of COMMON_EMAIL_DOMAINS) {
      await expect(signup(`nama@${domain}`, EMAIL), domain).resolves.toBeTruthy();
    }
  });

  it("ignores capitals in the domain", async () => {
    await expect(signup("Ahmad@Gmail.COM", EMAIL)).resolves.toBeTruthy();
  });

  it.each([
    ["a made-up domain", "tesakun@jhfgjhas.hjad"],
    ["a look-alike name", "a@fakegmail.com"],
    ["a longer domain that starts the same", "a@gmail.com.co"],
    ["a subdomain", "a@mail.gmail.com"],
    ["a listed domain before another @", "a@gmail.com@evil.id"],
  ])("rejects an email sign-up from %s", async (_name, email) => {
    await expect(signup(email, EMAIL)).rejects.toThrow(/email domain/);
  });

  it("treats a sign-up without a provider as an email sign-up", async () => {
    await expect(signup("tesakun@jhfgjhas.hjad", {})).rejects.toThrow(/email domain/);
  });

  it("lets Google sign-ups through with any domain", async () => {
    await expect(signup("guru@sekolah.sch.id", { provider: "google", providers: ["google"] })).resolves.toBeTruthy();
  });

  it("lets users without an email through", async () => {
    await expect(signup(null, {})).resolves.toBeTruthy();
  });

  it("keeps accounts made before 0011, and Google can still be linked to them", async () => {
    const id = "11000000-0000-0000-0000-999999999999";
    const fresh = await migrateAround("0011", async (old) => {
      await old.query(
        "insert into auth.users (id, email, encrypted_password, raw_app_meta_data, raw_user_meta_data) values ($1, 'lama@contoh.com', 'hash', $2, $3)",
        [id, EMAIL, { username: "akun lama" }],
      );
    });
    await fresh.query("update auth.users set raw_app_meta_data = $2 where id = $1", [id, { provider: "email", providers: ["email", "google"] }]);
    const row = await fresh.query<{ email: string; encrypted_password: string | null }>(
      "select email, encrypted_password from auth.users where id = $1",
      [id],
    );
    // 0007 removes the old password when Google is linked: the update went through.
    expect(row.rows[0]).toEqual({ email: "lama@contoh.com", encrypted_password: null });
    await fresh.close();
  });

  it("does not expose the domain check through the API", async () => {
    for (const role of ["anon", "authenticated"]) {
      const res = await db.query<{ ok: boolean }>("select has_function_privilege($1, 'public.is_common_email_domain(text)', 'execute') as ok", [role]);
      expect(res.rows[0].ok, role).toBe(false);
    }
  });
});

describe("0012 changing the email", () => {
  let counter = 0;
  const newId = () => `12000000-0000-0000-0000-${String(++counter).padStart(12, "0")}`;
  const EMAIL = { provider: "email", providers: ["email"] };

  async function account(email: string, appMeta: object) {
    const id = newId();
    await db.query(
      "insert into auth.users (id, email, encrypted_password, raw_app_meta_data, raw_user_meta_data) values ($1, $2, 'hash', $3, $4)",
      [id, email, appMeta, { username: `ganti ${counter}` }],
    );
    return id;
  }

  /** An update written as the limited role Supabase Auth uses. */
  async function asAuth(target: PGlite, sql: string, params: unknown[]) {
    await target.exec("set role supabase_auth_admin");
    try {
      await target.query(sql, params);
    } finally {
      await target.exec("reset role");
    }
  }
  const setEmail = (id: string, email: string, target = db) => asAuth(target, "update auth.users set email = $2 where id = $1", [id, email]);

  it("lets an email account change to a common provider", async () => {
    const id = await account("lama@gmail.com", EMAIL);
    await expect(setEmail(id, "Baru@Yahoo.co.id")).resolves.toBeUndefined();
  });

  it("rejects a change to a domain that is not on the list", async () => {
    const id = await account("lama.dua@gmail.com", EMAIL);
    await expect(setEmail(id, "baru@jhfgjhas.hjad")).rejects.toThrow(/email domain/);
  });

  it("leaves accounts that use Google alone", async () => {
    const id = await account("guru@gmail.com", { provider: "email", providers: ["email", "google"] });
    await expect(setEmail(id, "guru@sekolah.sch.id")).resolves.toBeUndefined();
  });

  it("lets an account made before 0011 keep its old email until it moves to a common provider", async () => {
    const id = "12000000-0000-0000-0000-999999999999";
    const fresh = await migrateAround("0011", async (old) => {
      await old.query(
        "insert into auth.users (id, email, encrypted_password, raw_app_meta_data, raw_user_meta_data) values ($1, 'lama@contoh.com', 'hash', $2, $3)",
        [id, EMAIL, { username: "akun lama" }],
      );
    });
    try {
      // Supabase Auth writes whole rows, so the unchanged email is in the SET list too.
      await expect(asAuth(fresh, "update auth.users set email = email, encrypted_password = 'baru' where id = $1", [id])).resolves.toBeUndefined();
      await expect(setEmail(id, "lain@contoh.com", fresh)).rejects.toThrow(/email domain/);
      await expect(setEmail(id, "baru@gmail.com", fresh)).resolves.toBeUndefined();
    } finally {
      await fresh.close();
    }
  });
});
