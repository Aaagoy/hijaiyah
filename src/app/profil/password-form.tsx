"use client";

import { useActionState, useState } from "react";
import { btn, field } from "@/components/ui";
import { changePassword, createPassword, type PasswordState } from "./actions";

const labelClass = "text-sm font-bold text-slate-600";

function PasswordField({
  id,
  label,
  autoComplete,
  hint,
  error,
}: {
  id: "current" | "password" | "confirm";
  label: string;
  autoComplete: "current-password" | "new-password";
  hint?: string;
  error?: string;
}) {
  const help = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input
        id={id}
        name={id}
        type="password"
        autoComplete={autoComplete}
        required
        aria-invalid={Boolean(error)}
        aria-describedby={help ? `${id}-help` : undefined}
        className={`${field} mt-1`}
      />
      {help && (
        <p id={`${id}-help`} className={`mt-1 text-sm ${error ? "font-semibold text-red-600" : "text-slate-500"}`}>
          {help}
        </p>
      )}
    </div>
  );
}

const MODES = {
  create: {
    title: "Buat password",
    intro:
      "Akun ini belum punya password. Buat password supaya kamu juga bisa masuk lewat email. Kalau dulu sudah punya, password itu boleh dipakai lagi.",
    submit: "Buat password",
    action: createPassword,
  },
  change: {
    title: "Ganti password",
    intro: "Masukkan password lama, lalu buat yang baru. Setelah diganti, perangkat lain perlu masuk lagi.",
    submit: "Ganti password",
    action: changePassword,
  },
};

/**
 * Create a password (accounts without one) or change it. Nothing is shown when hasPassword
 * could not be checked (null).
 */
export function PasswordForm({ email, hasPassword }: { email: string; hasPassword: boolean | null }) {
  // Fixed on first render: saving refreshes the page with a new hasPassword, and the result must stay on screen.
  const [mode] = useState<keyof typeof MODES>(hasPassword ? "change" : "create");
  const { title, intro, submit, action: save } = MODES[mode];
  const [state, action, pending] = useActionState<PasswordState, FormData>(save, {});
  if (hasPassword === null) return null;

  return (
    <section aria-labelledby="password-title" className="mt-8 rounded-2xl border-2 border-slate-200 bg-white p-4 sm:p-6">
      <h2 id="password-title" className="text-lg font-extrabold">{title}</h2>
      {!state.ok && (
        <>
          <p className="mt-1 text-slate-600">{intro}</p>
          <form action={action} className="mt-4 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className={labelClass}>Email untuk masuk</label>
              {/* Read-only, but still a field so password managers save the password with this email. */}
              <input id="login-email" type="email" autoComplete="username" value={email} readOnly className={`${field} mt-1 bg-slate-100! text-slate-600`} />
            </div>
            {mode === "change" && (
              <PasswordField id="current" label="Password lama" autoComplete="current-password" error={state.errors?.current} />
            )}
            <PasswordField id="password" label="Password baru" autoComplete="new-password" hint="Minimal 8 karakter." error={state.errors?.password} />
            <PasswordField id="confirm" label="Ulangi password baru" autoComplete="new-password" error={state.errors?.confirm} />
            <button type="submit" disabled={pending} className={`${btn.primary} w-full sm:w-auto`}>
              {pending ? "Menyimpan…" : submit}
            </button>
          </form>
        </>
      )}
      {/* Always present, so screen readers announce the message when it appears. */}
      <p role="status" className={`text-sm font-semibold ${state.message ? "mt-3" : ""} ${state.ok ? "text-brand-700" : "text-red-600"}`}>
        {state.message}
      </p>
    </section>
  );
}
