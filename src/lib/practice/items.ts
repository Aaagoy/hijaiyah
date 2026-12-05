import "server-only";
import type { PracticeItem } from "@/components/practice/practice-session";
import type { Candidate } from "@/lib/content/curriculum";
import { createClient } from "@/lib/supabase/server";

/** The items of one sublevel for the practice page, with the public URL of each example recording. */
export async function loadPracticeItems(sublevelId: string): Promise<PracticeItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("items")
    .select("id, key, ord, arabic, latin, phonemes, explanation, candidates, audio_path")
    .eq("sublevel_id", sublevelId)
    .order("ord");
  if (error) throw new Error(`Gagal memuat soal: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    key: row.key,
    arabic: row.arabic,
    latin: row.latin,
    phonemes: row.phonemes,
    explanation: row.explanation,
    candidates: row.candidates as Candidate[],
    audioUrl: row.audio_path ? supabase.storage.from("audio").getPublicUrl(row.audio_path).data.publicUrl : null,
  }));
}
