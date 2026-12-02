"use client";

import { useActionState, useRef, useState, useTransition, type InputHTMLAttributes } from "react";
import { AvatarBadge } from "@/components/avatar-badge";
import { btn, field } from "@/components/ui";
import { USERNAME_HINT } from "@/lib/auth/validation";
import { LETTERS } from "@/lib/content/letters";
import { AVATAR_BUCKET, avatarUrl, checkImageFile, defaultLetterKey, resolveAvatar } from "@/lib/profile/avatar";
import { DISPLAY_NAME_HINT } from "@/lib/profile/display-name";
import { resizeToSquare } from "@/lib/profile/resize-image";
import { createClient } from "@/lib/supabase/client";
import { chooseAvatar, savePhoto, updateDisplayName, updateUsername, type DisplayNameState, type UsernameState } from "./actions";
import { replacePhoto } from "./photo-flow";

interface Props {
  userId: string;
  username: string;
  displayName: string;
  avatar: string | null;
  /** The saved uploaded photo's path, kept while a letter avatar is in use. */
  photo: string | null;
  /** While a change waits for its 7 days: when it is allowed again, in WIB. Null when allowed now. */
  usernameLockedUntil: string | null;
  displayNameLockedUntil: string | null;
  photoLockedUntil: string | null;
}

export function ProfileEditor({
  userId,
  username,
  displayName,
  avatar: initialAvatar,
  photo: initialPhoto,
  usernameLockedUntil,
  displayNameLockedUntil,
  photoLockedUntil,
}: Props) {
  // No chosen avatar yet: pin the default letter now so a rename does not change the picture.
  const [avatar, setAvatar] = useState(initialAvatar ?? `huruf:${defaultLetterKey(username)}`);
  const [photo, setPhoto] = useState(initialPhoto);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<{ tone: "info" | "error" | "ok"; text: string } | null>(null);
  const [busy, startBusy] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const [nameState, saveName, savingName] = useActionState<UsernameState, FormData>(updateUsername, { value: username });
  const [displayState, saveDisplay, savingDisplay] = useActionState<DisplayNameState, FormData>(updateDisplayName, {
    value: displayName,
  });

  const shown = resolveAvatar(avatar, nameState.ok ? nameState.value : username, avatarUrl);
  const photoAvatar = photo ? `foto:${photo}` : null;

  /** Use a letter or the saved photo: allowed at any time, and no file is deleted. */
  function pick(value: string) {
    startBusy(async () => {
      const result = await chooseAvatar(value);
      if (!result.ok) {
        setStatus({ tone: "error", text: result.message ?? "Gagal menyimpan foto profil." });
        return;
      }
      setAvatar(value);
      setStatus({ tone: "ok", text: "Foto profil tersimpan." });
      setOpen(false);
    });
  }

  /** Upload a new photo: it replaces the saved one, at most once every 7 days. */
  function upload(file: File) {
    const problem = checkImageFile(file);
    if (problem) {
      setStatus({ tone: "error", text: problem });
      return;
    }
    startBusy(async () => {
      setStatus({ tone: "info", text: "Mengunggah…" });
      try {
        const blob = await resizeToSquare(file);
        const ext = blob.type === "image/webp" ? "webp" : "jpg";
        const path = `${userId}/${Date.now()}.${ext}`;
        const storage = createClient().storage.from(AVATAR_BUCKET);
        const result = await replacePhoto(
          {
            async upload(target) {
              const { error } = await storage.upload(target, blob, { contentType: blob.type });
              if (error) console.error("avatar upload failed:", error.message);
              return !error;
            },
            save: savePhoto,
            async remove(target) {
              const { error } = await storage.remove([target]);
              if (error) throw new Error(error.message);
            },
          },
          path,
        );
        if (!result.ok) {
          setStatus({ tone: "error", text: result.message });
          return;
        }
        setPhoto(path);
        setAvatar(`foto:${path}`);
        setStatus({ tone: "ok", text: "Foto profil tersimpan." });
        setOpen(false);
      } catch (e) {
        setStatus({ tone: "error", text: e instanceof Error ? e.message : "Gagal memproses foto." });
      }
    });
  }

  const statusColor = { info: "text-slate-500", error: "text-red-600", ok: "text-brand-700" };
  const optionClass = (selected: boolean) =>
    `flex justify-center rounded-full p-0.5 ring-offset-2 transition hover:scale-105 disabled:opacity-50 ${selected ? "ring-2 ring-brand-500" : ""}`;

  return (
    <section className="mt-8 rounded-2xl border-2 border-slate-200 bg-white p-4 sm:p-6">
      <h2 className="text-lg font-extrabold">Edit profil</h2>

      <div className="mt-4 flex items-center gap-4">
        <AvatarBadge avatar={shown} size="lg" />
        <button type="button" className={btn.secondary} onClick={() => setOpen((v) => !v)} disabled={busy} aria-expanded={open}>
          {open ? "Tutup" : "Ganti foto"}
        </button>
      </div>
      {status && (
        <p className={`mt-2 text-sm font-semibold ${statusColor[status.tone]}`} role="status">
          {status.text}
        </p>
      )}

      {open && (
        <div className="mt-4 rounded-2xl bg-slate-50 p-3 sm:p-4">
          <p className="text-sm font-bold text-slate-600">Foto upload</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {photo && photoAvatar && (
              <button
                type="button"
                disabled={busy}
                onClick={() => pick(photoAvatar)}
                className={optionClass(avatar === photoAvatar)}
                aria-label="Pakai foto upload"
                aria-pressed={avatar === photoAvatar}
              >
                <AvatarBadge avatar={{ kind: "foto", url: avatarUrl(photo) }} size="md" label="" />
              </button>
            )}
            <button
              type="button"
              className={btn.primary}
              disabled={busy || Boolean(photoLockedUntil)}
              onClick={() => fileInput.current?.click()}
            >
              {busy ? "Memproses…" : photo ? "Upload foto baru" : "Upload foto"}
            </button>
            <span className="text-xs text-slate-500">
              {photoLockedUntil
                ? `Upload foto baru bisa lagi: ${photoLockedUntil}`
                : "JPG, PNG, atau WebP, maks 5 MB. Foto dipotong persegi otomatis. Foto baru bisa diupload sekali seminggu."}
            </span>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) upload(file);
              }}
            />
          </div>

          <p className="mt-4 text-sm font-bold text-slate-600">Pilih huruf</p>
          <div className="mt-2 grid grid-cols-7 gap-2 sm:grid-cols-10">
            {LETTERS.map((letter) => {
              const value = `huruf:${letter.key}`;
              const selected = avatar === value;
              return (
                <button
                  key={letter.key}
                  type="button"
                  disabled={busy}
                  onClick={() => pick(value)}
                  className={optionClass(selected)}
                  aria-label={`Pakai huruf ${letter.name}`}
                  aria-pressed={selected}
                >
                  <AvatarBadge avatar={resolveAvatar(value, username, avatarUrl)} size="md" label={letter.name} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      <NameForm
        id="display_name"
        label="Nama tampilan"
        hint={DISPLAY_NAME_HINT}
        lockedUntil={displayNameLockedUntil}
        state={displayState}
        action={saveDisplay}
        pending={savingDisplay}
        input={{ autoComplete: "nickname", maxLength: 128 }}
      />
      <NameForm
        id="username"
        label="Username untuk masuk"
        hint={USERNAME_HINT}
        lockedUntil={usernameLockedUntil}
        state={nameState}
        action={saveName}
        pending={savingName}
        // Usernames are case-sensitive: the keyboard must not capitalize or correct what is typed.
        input={{ autoComplete: "username", autoCapitalize: "none", autoCorrect: "off", spellCheck: false, maxLength: 20 }}
      />
    </section>
  );
}

interface NameFormProps {
  id: string;
  label: string;
  hint: string;
  lockedUntil: string | null;
  state: { value: string; ok?: boolean; message?: string };
  action: (form: FormData) => void;
  pending: boolean;
  input: InputHTMLAttributes<HTMLInputElement>;
}

/** One name with its own save button. While its 7 days run, the field is locked and says until when. */
function NameForm({ id, label, hint, lockedUntil, state, action, pending, input }: NameFormProps) {
  const locked = Boolean(lockedUntil);
  return (
    <form action={action} className="mt-6">
      <label htmlFor={id} className="text-sm font-bold text-slate-600">
        {label}
      </label>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <input
          {...input}
          id={id}
          name={id}
          defaultValue={state.value}
          key={state.value}
          disabled={locked}
          className={`${field} disabled:bg-slate-100 disabled:text-slate-600`}
          aria-describedby={`${id}-help ${id}-status`}
        />
        <button type="submit" className={btn.primary} disabled={locked || pending}>
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
      <p id={`${id}-help`} className="mt-1 text-sm text-slate-500">
        {locked ? `Bisa diganti lagi: ${lockedUntil}` : hint}
      </p>
      {/* Always present, so screen readers announce the result when it appears. */}
      <p
        id={`${id}-status`}
        role="status"
        className={`text-sm font-semibold ${state.message ? "mt-1" : ""} ${state.ok ? "text-brand-700" : "text-red-600"}`}
      >
        {state.message}
      </p>
    </form>
  );
}
