import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GuestHeader } from "@/components/guest-header";
import { guestHomeLevels } from "@/lib/guest/home";
import { loadTrial } from "@/lib/guest/queries";
import { loadPracticeItems } from "@/lib/practice/items";
import { GuestPractice } from "./guest-practice";

export const metadata: Metadata = { title: "Coba latihan" };

export default async function CobaSublevelPage({ params }: PageProps<"/coba/[sublevel]">) {
  const { sublevel: key } = await params;
  const trial = await loadTrial();
  if (trial.kind !== "ready") redirect("/coba");

  // Every sublevel outside the trial needs an account.
  const ordered = guestHomeLevels(trial.content, {}).flatMap((l) => l.sublevels.map((s) => ({ ...s, levelTitle: l.title })));
  const index = ordered.findIndex((s) => s.key === key);
  if (index === -1) redirect("/daftar");
  const sub = ordered[index];
  const next = ordered[index + 1];

  return (
    <>
      <GuestHeader />
      <GuestPractice
        content={trial.content}
        sublevel={{ id: sub.id, title: sub.title, levelTitle: sub.levelTitle }}
        items={await loadPracticeItems(sub.id)}
        nextHref={next ? `/coba/${next.key}` : null}
      />
    </>
  );
}
