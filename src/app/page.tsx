import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { btn } from "@/components/ui";
import { buildCurriculum } from "@/lib/content/curriculum";

const STEPS = [
  { icon: "🔊", title: "Dengar", text: "Dengarkan contoh bacaan setiap huruf dan harakat." },
  { icon: "🎤", title: "Baca", text: "Baca dengan suaramu sendiri lewat mikrofon." },
  { icon: "✅", title: "Cek langsung", text: "Langsung tahu benar atau salah, lengkap dengan cara baca yang benar." },
];

export default function Home() {
  const levels = buildCurriculum();
  return (
    <main className="flex-1">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <BrandLogo size={40} />
        <Link href="/masuk" className="font-bold text-brand-600">Masuk</Link>
      </nav>

      <section className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-10 md:grid-cols-2 md:py-16">
        <div>
          <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">Belajar membaca huruf hijaiyah, selangkah demi selangkah.</h1>
          <p className="mt-4 text-lg text-slate-600">
            Mulai dari mengenal huruf, harakat, sampai tanwin. Dengarkan contohnya, baca dengan suaramu, dan bacaanmu langsung
            diperiksa. Gratis.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/coba" className={btn.primary}>Coba sekarang, tanpa daftar</Link>
            <Link href="/daftar" className={btn.secondary}>Daftar gratis</Link>
          </div>
          <p className="mt-3 text-sm text-slate-500">
            Coba 2 bagian pertama tanpa akun. Sudah punya akun?{" "}
            <Link href="/masuk" className="font-bold text-brand-600 hover:underline">Masuk</Link>
          </p>
          <p className="mt-4 text-sm text-slate-500">🔒 Suaramu diperiksa di perangkatmu sendiri dan tidak pernah dikirim atau disimpan.</p>
        </div>
        <div className="rounded-3xl border-2 border-slate-200 bg-white p-6 text-center shadow-[0_6px_0_#e2e8f0]">
          <p dir="rtl" className="font-arabic text-7xl leading-[1.5] text-slate-800">بَ بِ بُ</p>
          <p className="mt-2 font-bold text-slate-500">ba · bi · bu</p>
          <div className="mt-4 rounded-2xl border-2 border-brand-500 bg-brand-50 p-3 text-left text-brand-700">
            <p className="font-extrabold">✅ Benar! ⭐⭐⭐</p>
            <p className="text-sm">Kamu membaca &quot;ba&quot; dengan tepat. +30 XP</p>
          </div>
        </div>
      </section>

      <section className="bg-white py-12">
        <div className="mx-auto grid max-w-5xl gap-4 px-4 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.title} className="rounded-2xl border-2 border-slate-200 p-5">
              <p className="text-3xl">{s.icon}</p>
              <h2 className="mt-2 text-lg font-extrabold">{s.title}</h2>
              <p className="text-slate-600">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-extrabold">Materi</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {levels.map((l) => (
            <li key={l.key} className={`rounded-2xl border-2 p-4 ${l.comingSoon ? "border-dashed border-slate-300 text-slate-400" : "border-slate-200 bg-white"}`}>
              <p className="text-sm font-bold text-slate-500">Level {l.order}{l.comingSoon && " · Segera hadir"}</p>
              <p className="font-extrabold">{l.title}</p>
              <p className="text-sm">{l.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="border-t-2 border-slate-200 py-6 text-center text-sm text-slate-500">
        <p className="px-4">BacaIQRA · Pengenal suara: model Tilawa (lisensi NPL-1.2, non-komersial)</p>
        <a
          href="https://www.instagram.com/yogapf12/"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-bold text-slate-600 hover:text-brand-600 focus-visible:outline-2 focus-visible:outline-brand-500"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
          </svg>
          <span>
            <span className="sr-only">Instagram </span>@yogapf12
          </span>
        </a>
      </footer>
    </main>
  );
}
