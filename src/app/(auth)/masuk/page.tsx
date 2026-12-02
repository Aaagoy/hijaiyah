"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";
import { btn, field } from "@/components/ui";
import { loginNotice } from "@/lib/auth/login-notice";
import { signIn, type AuthState } from "../actions";
import { AuthCard } from "../auth-card";
import { GoogleLogin } from "../google-button";

function LoginNotice() {
  const params = useSearchParams();
  const notice = loginNotice({ konfirmasi: params.get("konfirmasi"), google: params.get("google") });
  return notice ? (
    <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
      {notice}
    </p>
  ) : null;
}

export default function MasukPage() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, {});
  return (
    <AuthCard title="Masuk" subtitle="Lanjutkan belajar dari terakhir kali.">
      <Suspense>
        <LoginNotice />
      </Suspense>
      <GoogleLogin />
      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="login" className="mb-1 block font-semibold">Email atau username</label>
          {/* Usernames are case-sensitive: the keyboard must not capitalize or correct what is typed. */}
          <input
            id="login"
            name="login"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            defaultValue={state.values?.login}
            className={field}
          />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block font-semibold">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className={field} />
        </div>
        {state.message && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.message}</p>}
        <button type="submit" disabled={pending} className={`${btn.primary} w-full`}>
          {pending ? "Masuk…" : "Masuk"}
        </button>
      </form>
      <p className="mt-6 text-center text-slate-500">
        Belum punya akun? <Link href="/daftar" className="font-bold text-brand-600">Daftar gratis</Link>
      </p>
    </AuthCard>
  );
}
