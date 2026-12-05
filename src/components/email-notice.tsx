import Link from "next/link";
import { btn } from "@/components/ui";

/** Shown after login to email accounts on a domain outside the common providers, until the email is changed. */
export function EmailNotice({ email }: { email: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-900">
      <p className="min-w-0 flex-1 basis-64">
        <span aria-hidden>⚠️ </span>
        Email akunmu (<span className="font-bold wrap-anywhere">{email}</span>) bukan dari penyedia email umum. Ganti ke email
        aktif dari Gmail, Yahoo, Outlook, atau iCloud.
      </p>
      <Link href="/profil#ganti-email" className={btn.primary}>Ganti email</Link>
    </div>
  );
}
