import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { PracticeSession } from "@/components/practice/practice-session";
import { loadPracticeItems } from "@/lib/practice/items";
import { loadHome, requireProfile } from "@/lib/progress/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Latihan" };

export default async function SublevelPage({ params }: PageProps<"/belajar/[sublevel]">) {
  const { sublevel: key } = await params;
  const profile = await requireProfile();
  const levels = await loadHome();
  const all = levels.flatMap((l) => l.sublevels.map((s) => ({ ...s, levelTitle: l.title })));
  const index = all.findIndex((s) => s.key === key);
  if (index === -1) notFound();
  const sub = all[index];
  if (sub.locked) redirect("/belajar");

  const items = await loadPracticeItems(sub.id);
  const supabase = await createClient();
  const { data: progress } = await supabase
    .from("item_progress")
    .select("item_id")
    .in("item_id", items.map((i) => i.id));
  const next = all[index + 1];

  return (
    <>
      <AppHeader profile={profile} />
      <PracticeSession
        sublevel={{ id: sub.id, title: sub.title, levelTitle: sub.levelTitle, completed: sub.completed }}
        items={items}
        doneIds={(progress ?? []).map((p) => p.item_id)}
        nextHref={next ? `/belajar/${next.key}` : null}
      />
    </>
  );
}
