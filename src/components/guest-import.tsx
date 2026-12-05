"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { importGuestProgress, type GuestImport } from "@/app/belajar/actions";
import { guestStore } from "@/lib/guest/use-guest-stars";

/** One import at a time per tab: React may run the effect twice, and both would send the same list. */
let inFlight: Promise<GuestImport> | null = null;

/**
 * Moves what the visitor read correctly before signing up or logging in ("Coba tanpa akun") into the account,
 * then forgets it in the browser. If the save fails, the progress stays in the tab and is sent on the next visit.
 */
export function GuestImport() {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const stars = guestStore.read();
    if (Object.keys(stars).length === 0) return;
    let active = true;
    inFlight ??= importGuestProgress(stars)
      .catch((): GuestImport => ({ ok: false }))
      .finally(() => {
        inFlight = null;
      });
    void inFlight.then((result) => {
      if (!result.ok) return;
      guestStore.clear();
      if (result.imported === 0) return;
      if (active) {
        setNotice(
          `Hasil latihanmu tadi sudah disimpan ke akun ini${result.xpGained > 0 ? ` (+${result.xpGained} XP)` : ""}.`,
        );
      }
      router.refresh();
    });
    return () => {
      active = false;
    };
  }, [router]);

  if (!notice) return null;
  return (
    <div role="status" className="mt-4 flex items-start gap-3 rounded-2xl border-2 border-brand-500 bg-brand-50 p-4 text-brand-700">
      <p className="flex-1 font-bold">✅ {notice}</p>
      <button
        type="button"
        onClick={() => setNotice(null)}
        aria-label="Tutup pemberitahuan"
        className="rounded-full px-2 text-lg text-brand-700 hover:bg-brand-100"
      >
        ✕
      </button>
    </div>
  );
}
