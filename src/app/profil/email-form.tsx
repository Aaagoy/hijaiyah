"use client";

import { useActionState } from "react";
import { btn, field } from "@/components/ui";
import { EMAIL_HINT } from "@/lib/auth/email-domains";
import { changeEmail, type EmailState } from "./actions";

const labelClass = "text-sm font-bold text-slate-600";

function EmailField({
  id,
  name,
  label,
  type,
  autoComplete,
  defaultValue,
  hint,
  error,
}: {
  id: string;
  name: "email" | "current";
  label: string;
  type: "email" | "password";
  autoComplete: "email" | "current-password";
  defaultValue?: string;
  hint?: string;
  error?: string;
}) {
  const help = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        defaultValue={defaultValue}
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

/** Change the login email of an email account. Accounts that use Google do not get this form. */
export function EmailForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<EmailState, FormData>(changeEmail, {});

  return (
    <section
      id="ganti-email"
      aria-labelledby="email-title"
      className="mt-8 scroll-mt-24 rounded-2xl border-2 border-slate-200 bg-white p-4 sm:p-6"
    >
      <h2 id="email-title" className="text-lg font-extrabold">Ganti email</h2>
      {!state.ok && (
        <>
          <p className="mt-1 text-slate-600">
            Email sekarang: <span className="font-semibold wrap-anywhere">{email}</span>. Email dipakai untuk masuk, selain
            username.
          </p>
          <form action={action} className="mt-4 space-y-4" noValidate>
            <EmailField
              id="email-new"
              name="email"
              label="Email baru"
              type="email"
              autoComplete="email"
              defaultValue={state.email}
              hint={EMAIL_HINT}
              error={state.errors?.email}
            />
            <EmailField
              id="email-current"
              name="current"
              label="Password saat ini"
              type="password"
              autoComplete="current-password"
              error={state.errors?.current}
            />
            <button type="submit" disabled={pending} className={`${btn.primary} w-full sm:w-auto`}>
              {pending ? "Menyimpan…" : "Ganti email"}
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
