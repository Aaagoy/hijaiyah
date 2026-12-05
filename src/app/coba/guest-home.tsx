"use client";

import Link from "next/link";
import { PageLoading } from "@/components/page-loading";
import { SublevelCard } from "@/components/sublevel-card";
import { btn } from "@/components/ui";
import { guestHomeLevels, type TrialContent } from "@/lib/guest/home";
import { useGuestStars } from "@/lib/guest/use-guest-stars";

/** The trial sublevels with the guest's progress, and what signing up opens. */
export function GuestHome({ content }: { content: TrialContent }) {
  const stars = useGuestStars();
  if (!stars) return <PageLoading label="Memuat materi…" />;

  const levels = guestHomeLevels(content, stars);
  const current = levels.flatMap((l) => l.sublevels).find((s) => !s.locked && !s.completed);
  const closedLevels = [...content.levels]
    .sort((a, b) => a.ord - b.ord)
    .filter((l) => !l.coming_soon && !levels.some((open) => open.id === l.id));

  return (
    <>
      <div className="mt-6 space-y-8">
        {levels.map((level) => (
          <section key={level.id} aria-labelledby={`level-${level.key}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-brand-500 px-4 py-3 text-white">
              <h2 id={`level-${level.key}`} className="text-lg font-extrabold">
                Level {level.ord} · {level.title}
              </h2>
              <span className="text-sm font-semibold opacity-90">
                {level.completedCount}/{level.sublevels.length} bagian percobaan
              </span>
            </div>
            <p className="mt-2 px-1 text-sm text-slate-500">{level.description}</p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {level.sublevels.map((sub, i) => (
                <SublevelCard key={sub.id} sub={sub} index={i} current={sub.id === current?.id} href={`/coba/${sub.key}`} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className="mt-8 rounded-3xl border-2 border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="materi-lain">
        <h2 id="materi-lain" className="text-xl font-extrabold">
          <span aria-hidden>🔒</span> Materi lainnya terbuka setelah daftar
        </h2>
        <p className="mt-1 text-slate-600">
          Bagian lain dari Huruf Hijaiyah dan level berikutnya menunggu. Hasil percobaanmu otomatis pindah ke akunmu saat
          kamu daftar atau masuk.
        </p>
        {closedLevels.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {closedLevels.map((l) => (
              <li key={l.id} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600">
                Level {l.ord} · {l.title}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/daftar" className={btn.primary}>Daftar gratis</Link>
          <Link href="/masuk" className={btn.secondary}>Saya sudah punya akun</Link>
        </div>
      </section>
    </>
  );
}
