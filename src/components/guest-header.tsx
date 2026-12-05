import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

/** The navbar of the "Coba tanpa akun" pages: the counterpart of AppHeader for visitors. */
export function GuestHeader() {
  return (
    <header className="sticky top-0 z-10 border-b-2 border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
        <Link href="/" className="shrink-0 rounded-xl">
          <BrandLogo size={40} />
        </Link>
        <span className="hidden rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 sm:inline">
          Mode coba tanpa akun
        </span>
        <nav className="ml-auto flex items-center gap-2">
          <Link
            href="/masuk"
            className="rounded-full border-2 border-slate-200 px-4 py-1.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
          >
            Masuk
          </Link>
          <Link
            href="/daftar"
            className="rounded-full border-2 border-brand-500 bg-brand-500 px-4 py-1.5 text-sm font-bold text-white hover:bg-brand-600"
          >
            Daftar
          </Link>
        </nav>
      </div>
    </header>
  );
}
