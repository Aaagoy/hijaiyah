import type { Metadata } from "next";
import Link from "next/link";
import { GuestHeader } from "@/components/guest-header";
import { btn } from "@/components/ui";
import { loadTrial } from "@/lib/guest/queries";
import { GuestHome } from "./guest-home";

export const metadata: Metadata = { title: "Coba tanpa akun" };

export default async function CobaPage() {
  const trial = await loadTrial();
  return (
    <>
      <GuestHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
        <h1 className="text-2xl font-extrabold sm:text-3xl">Coba belajar tanpa akun</h1>
        {trial.kind === "ready" ? (
          <>
            <p className="mt-1 max-w-2xl text-slate-500">
              Dengarkan contoh, baca dengan suaramu, lalu ikuti ujiannya. Hasilmu disimpan sementara di browser ini dan
              hilang saat browser ditutup.
            </p>
            <GuestHome content={trial.content} />
          </>
        ) : (
          <div className="mt-6 max-w-xl rounded-2xl bg-amber-50 p-5 text-amber-900">
            <p className="font-bold">Mode coba belum tersedia saat ini.</p>
            <p className="mt-1">Daftar gratis untuk langsung mulai belajar.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/daftar" className={btn.primary}>Daftar gratis</Link>
              <Link href="/masuk" className={btn.secondary}>Masuk</Link>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
