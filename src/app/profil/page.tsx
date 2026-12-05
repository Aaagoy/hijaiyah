import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { AppHeader } from "@/components/app-header";
import { AvatarBadge } from "@/components/avatar-badge";
import { btn } from "@/components/ui";
import { canChangeEmail } from "@/lib/auth/account";
import { levelForXp } from "@/lib/game/progression";
import { avatarUrl, resolveAvatar } from "@/lib/profile/avatar";
import { formatWib, nextChangeAt } from "@/lib/profile/cooldown";
import { loadHome, loadLogin, requireProfile } from "@/lib/progress/queries";
import { currentUserAccount } from "@/lib/supabase/server";
import { EmailForm } from "./email-form";
import { PasswordForm } from "./password-form";
import { ProfileEditor } from "./profile-editor";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilPage() {
  const [profile, levels, login, account] = await Promise.all([requireProfile(), loadHome(), loadLogin(), currentUserAccount()]);
  const { level, next } = levelForXp(profile.xp);
  // When a change waits for its 7 days, the editor shows until when (in WIB) and locks the field.
  const lockedUntil = (changedAt: string | null) => {
    const until = nextChangeAt(changedAt, profile.is_tester);
    return until ? formatWib(until) : null;
  };
  const subs = levels.flatMap((l) => l.sublevels);
  const done = subs.filter((s) => s.completed);
  const stars = done.reduce((n, s) => n + s.stars, 0);

  const stats = [
    { label: "Level", value: level },
    { label: "Total XP", value: profile.xp },
    { label: "Bagian selesai", value: `${done.length}/${subs.length}` },
    { label: "Bintang", value: `${stars}/${subs.length * 3}` },
  ];

  return (
    <>
      <AppHeader profile={profile} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="flex items-center gap-4">
          <AvatarBadge avatar={resolveAvatar(profile.avatar, profile.username, avatarUrl)} size="lg" />
          {/* A 20-character name without spaces must wrap, not push the page sideways on phones. */}
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold wrap-anywhere">{profile.display_name}</h1>
            <p className="text-slate-500">{next - profile.xp} XP lagi menuju level {level + 1}</p>
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl border-2 border-slate-200 bg-white p-4">
              <dt className="text-sm font-bold text-slate-500">{s.label}</dt>
              <dd className="text-2xl font-extrabold">{s.value}</dd>
            </div>
          ))}
        </dl>
        <ProfileEditor
          userId={profile.id}
          username={profile.username}
          displayName={profile.display_name}
          avatar={profile.avatar}
          photo={profile.photo}
          usernameLockedUntil={lockedUntil(profile.username_changed_at)}
          displayNameLockedUntil={lockedUntil(profile.display_name_changed_at)}
          photoLockedUntil={lockedUntil(profile.photo_uploaded_at)}
        />
        {/* The current password confirms the change, so accounts without one (Google) do not get the form. */}
        {account && canChangeEmail(account) && login.hasPassword === true && <EmailForm email={account.email} />}
        <PasswordForm email={login.email} hasPassword={login.hasPassword} />
        <h2 className="mt-8 text-lg font-extrabold">Progres per level</h2>
        <ul className="mt-3 space-y-2">
          {levels.filter((l) => !l.comingSoon).map((l) => (
            <li key={l.id} className="flex items-center justify-between rounded-xl border-2 border-slate-200 bg-white px-4 py-3">
              <span className="font-semibold">{l.title}</span>
              <span className="text-sm font-bold text-slate-500">{l.completedCount}/{l.sublevels.length}</span>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/belajar" className={btn.primary}>Lanjut belajar</Link>
          <form action={signOut}>
            <button type="submit" className={btn.secondary}>Keluar</button>
          </form>
        </div>
      </main>
    </>
  );
}
