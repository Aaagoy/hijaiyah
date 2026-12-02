"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  USERNAME_LOGIN_UNAVAILABLE,
  WRONG_USERNAME_LOGIN,
  signupOutcome,
  translateAuthError as translate,
} from "@/lib/auth/signup-result";
import { hasErrors, normalizeUsername, validateSignup, validateUsername, type SignupErrors } from "@/lib/auth/validation";
import { emailForUsername } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface AuthState {
  errors?: Partial<SignupErrors>;
  message?: string;
  success?: string;
  /** What the form shows again after a failed attempt: only what the user typed, never a looked-up email. */
  values?: { username?: string; email?: string; login?: string };
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const input = {
    username: normalizeUsername(text(form, "username")),
    email: text(form, "email"),
    password: String(form.get("password") ?? ""),
  };
  const values = { username: input.username, email: input.email };
  const errors = validateSignup(input);
  if (hasErrors(errors)) return { errors, values };

  const supabase = await createClient();
  const { data: available, error: rpcError } = await supabase.rpc("username_available", { p_username: input.username });
  if (rpcError) {
    console.error("username_available failed:", rpcError.message);
    return { message: translate(rpcError.message), values };
  }
  if (!available) return { errors: { username: "Username sudah dipakai. Pilih yang lain." }, values };

  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: { data: { username: input.username }, emailRedirectTo: `${origin}/auth/confirm` },
  });
  const outcome = signupOutcome(data, error);
  if (outcome.kind === "username-taken") return { errors: { username: "Username sudah dipakai. Pilih yang lain." }, values };
  if (outcome.kind === "error") return { message: outcome.message, values };
  if (outcome.kind === "confirm") {
    return { success: "Pendaftaran berhasil! Cek email kamu dan klik tautan konfirmasi, lalu masuk.", values };
  }
  redirect("/belajar");
}

/** Log in with an email or a username, typed into the same field. */
export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const login = text(form, "login");
  const password = String(form.get("password") ?? "");
  const values = { login };
  if (!login || !password) return { message: "Isi email/username dan password.", values };

  // An email has "@" and a username never does. A username's email is looked up here on the server.
  let email = login;
  const byUsername = !login.includes("@");
  if (byUsername) {
    const username = normalizeUsername(login);
    if (validateUsername(username)) return { message: WRONG_USERNAME_LOGIN, values };
    const found = await emailForUsername(username);
    if (found.kind === "unavailable") return { message: USERNAME_LOGIN_UNAVAILABLE, values };
    if (found.kind === "none") return { message: WRONG_USERNAME_LOGIN, values };
    email = found.email;
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const wrongPassword = /invalid login credentials/i.test(error.message);
    return { message: byUsername && wrongPassword ? WRONG_USERNAME_LOGIN : translate(error.message), values };
  }
  redirect("/belajar");
}

/** Log in or sign up with Google; the browser comes back through /auth/callback. */
export async function signInWithGoogle() {
  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
      // Always ask which account to use: phones are often shared.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("signInWithOAuth failed:", error?.message ?? "no url returned");
    redirect("/masuk?google=gagal");
  }
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
