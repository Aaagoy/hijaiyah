"use client";

import Link from "next/link";
import { PageLoading } from "@/components/page-loading";
import { PracticeSession, type PracticeItem } from "@/components/practice/practice-session";
import { btn } from "@/components/ui";
import { guestHomeLevels, type TrialContent } from "@/lib/guest/home";
import { useGuestStars } from "@/lib/guest/use-guest-stars";

interface Props {
  content: TrialContent;
  sublevel: { id: string; title: string; levelTitle: string };
  items: PracticeItem[];
  nextHref: string | null;
}

/** A trial sublevel for a visitor: opened and resumed from the guest progress of this browser tab. */
export function GuestPractice({ content, sublevel, items, nextHref }: Props) {
  const stars = useGuestStars();
  if (!stars) return <PageLoading label="Menyiapkan latihan…" />;

  const state = guestHomeLevels(content, stars)
    .flatMap((l) => l.sublevels)
    .find((s) => s.id === sublevel.id);
  if (!state || state.locked) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-8 text-center">
        <p className="text-5xl" aria-hidden>🔒</p>
        <h1 className="text-2xl font-extrabold">Bagian ini belum terbuka</h1>
        <p className="text-slate-600">Selesaikan ujian bagian sebelumnya dulu, lalu bagian ini terbuka.</p>
        <Link href="/coba" className={btn.primary}>Kembali ke daftar</Link>
      </main>
    );
  }

  return (
    <PracticeSession
      guest
      sublevel={{ ...sublevel, completed: state.completed }}
      items={items}
      doneIds={items.filter((i) => stars[i.id] !== undefined).map((i) => i.id)}
      nextHref={nextHref}
    />
  );
}
