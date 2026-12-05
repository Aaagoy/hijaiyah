"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { recordAttempt, saveItemResult } from "@/app/belajar/actions";
import { Stars } from "@/components/sublevel-card";
import { btn } from "@/components/ui";
import type { Candidate } from "@/lib/content/curriculum";
import { starsForAttempts } from "@/lib/game/progression";
import { saveGuestItem } from "@/lib/guest/use-guest-stars";
import { feedbackFor, type Feedback } from "@/lib/practice/feedback";
import { latestRun } from "@/lib/practice/latest-run";
import { examItemIds, failedItemIds, sublevelDoneBefore, summarizeSaves, type ItemSave } from "@/lib/practice/resume";
import { canSkip, examReducer, initialExam, remainingIds, type ExamAction, type ExamState } from "@/lib/practice/session-state";
import type { RecognitionResult } from "@/lib/recognition/engine";
import { FeedbackPanel, ListenButton, MicButton, ModelGate } from "./pieces";
import { useReadingCheck } from "./use-reading-check";

export interface PracticeItem {
  id: string;
  key: string;
  arabic: string;
  latin: string;
  phonemes: string;
  explanation: string;
  candidates: Candidate[];
  audioUrl: string | null;
}

interface Props {
  sublevel: { id: string; title: string; levelTitle: string; completed: boolean };
  items: PracticeItem[];
  /** Items already read correctly in an earlier exam run. */
  doneIds: string[];
  nextHref: string | null;
  /** A visitor without an account ("Coba tanpa akun"): results stay in this browser tab, nothing is logged. */
  guest?: boolean;
}

/** Where results go: the account (server) or, for a guest, this browser tab. */
interface Persistence {
  guest: boolean;
  homeHref: string;
  save: (itemId: string, stars: number) => Promise<ItemSave>;
  log: typeof log;
  /** Called once every save of an exam round is in. */
  onAllSaved: () => void;
}

/** "belajar" may be limited to the items left after an exam round ("Latihan dulu"). */
type View = { mode: "menu" } | { mode: "belajar"; only?: string[] } | { mode: "ujian" };

const SAVE_ERROR = "Hasil belum tersimpan. Periksa koneksi internet lalu coba lagi.";

const targetOf = (item: PracticeItem): Candidate => ({ key: item.key, phonemes: item.phonemes, latin: item.latin });

function log(item: PracticeItem, mode: "belajar" | "ujian", attemptNo: number, r: RecognitionResult) {
  void recordAttempt({
    itemId: item.id,
    mode,
    attemptNo,
    status: r.status,
    heardKey: r.heardKey,
    score: r.targetScore,
    transcript: r.transcript,
  }).catch(() => {});
}

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function TopBar({ title, sub, progress, onClose }: { title: string; sub: string; progress?: number; onClose: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-full p-2 text-xl text-slate-500 hover:bg-slate-100">✕</button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-slate-500">{title}</p>
        {progress === undefined ? (
          <p dir="rtl" className="font-arabic truncate text-lg">{sub}</p>
        ) : (
          <div className="mt-1 h-3 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

function BigLetter({ arabic, latin }: { arabic: string; latin?: string }) {
  return (
    <div className="py-4 text-center">
      <p dir="rtl" className="font-arabic text-[7rem] leading-[1.3] text-slate-900 sm:text-[9rem]">{arabic}</p>
      {latin && <p className="text-lg font-bold text-slate-500">{latin}</p>}
    </div>
  );
}

export function PracticeSession({ sublevel, items, doneIds, nextHref, guest = false }: Props) {
  const router = useRouter();
  const persist: Persistence = {
    guest,
    homeHref: guest ? "/coba" : "/belajar",
    save: (itemId, stars) => (guest ? saveGuestItem(itemId, stars, items.map((i) => i.id)) : saveItemResult(itemId, stars)),
    log: guest ? () => {} : log,
    // The navbar's XP comes from the server: show the new total once the exam's saves are in.
    onAllSaved: guest ? () => {} : () => router.refresh(),
  };
  const [view, setView] = useState<View>({ mode: "menu" });
  // Items saved as read correctly, kept up to date while the page stays open (the prop is only the
  // state when the page loaded), so the menu and the next exam never repeat a saved item.
  const [done, setDone] = useState(() => new Set(doneIds));
  // A new key per exam start: every exam begins with fresh attempt counts.
  const [examKey, setExamKey] = useState(0);
  const reading = useReadingCheck();
  const markSaved = useCallback((itemId: string) => {
    setDone((prev) => (prev.has(itemId) ? prev : new Set(prev).add(itemId)));
  }, []);
  const startExam = () => {
    setExamKey((k) => k + 1);
    setView({ mode: "ujian" });
  };
  const doneCount = items.filter((i) => done.has(i.id)).length;
  const shell = "mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-4 sm:py-8";

  if (items.length === 0) {
    return (
      <main className={shell}>
        <p className="rounded-2xl bg-amber-50 p-4 text-amber-800">Bagian ini belum punya soal.</p>
        <Link href={persist.homeHref} className={btn.secondary}>Kembali</Link>
      </main>
    );
  }

  if (view.mode === "menu") {
    return (
      <main className={shell}>
        <TopBar title={sublevel.levelTitle} sub={sublevel.title} onClose={() => history.back()} />
        <div className="rounded-3xl border-2 border-slate-200 bg-white p-6 text-center">
          <p dir="rtl" className="font-arabic text-5xl leading-[1.6]">{sublevel.title}</p>
          <p className="mt-2 text-slate-500">{items.length} item · {sublevel.levelTitle}</p>
        </div>
        <button type="button" className={`${btn.secondary} flex-col gap-0`} onClick={() => setView({ mode: "belajar" })}>
          <span>📖 Belajar dulu</span>
          <span className="text-sm font-normal text-slate-500">Dengar contoh dan coba baca, tanpa nilai</span>
        </button>
        <button type="button" className={btn.primary} onClick={startExam}>
          🎯{" "}
          {sublevel.completed || doneCount === items.length
            ? "Ulangi ujian"
            : doneCount > 0
              ? `Lanjutkan ujian (${doneCount}/${items.length})`
              : "Mulai ujian"}
        </button>
        <Link href={persist.homeHref} className="text-center font-semibold text-slate-500 hover:text-slate-700">Kembali ke daftar</Link>
      </main>
    );
  }

  return (
    <main className={shell}>
      {view.mode === "belajar" ? (
        <LearnMode
          items={view.only ? items.filter((i) => view.only!.includes(i.id)) : items}
          sublevel={sublevel}
          reading={reading}
          persist={persist}
          onExit={() => setView({ mode: "menu" })}
          onExam={startExam}
        />
      ) : (
        <ExamMode
          key={examKey}
          items={items}
          doneIds={done}
          sublevel={sublevel}
          reading={reading}
          persist={persist}
          nextHref={nextHref}
          onSaved={markSaved}
          onPractice={(only) => setView({ mode: "belajar", only })}
          onExit={() => setView({ mode: "menu" })}
        />
      )}
    </main>
  );
}

type Reading = ReturnType<typeof useReadingCheck>;

function LearnMode({
  items,
  sublevel,
  reading,
  persist,
  onExit,
  onExam,
}: {
  items: PracticeItem[];
  sublevel: Props["sublevel"];
  reading: Reading;
  persist: Persistence;
  onExit: () => void;
  onExam: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const tries = useRef<Record<string, number>>({});
  const item = items[index];
  const busy = reading.phase !== "idle";
  const go = (to: number) => {
    setIndex(to);
    setFeedback(null);
  };

  const tryReading = async () => {
    setFeedback(null);
    const result = await reading.check(targetOf(item), item.candidates);
    if (!result) return;
    tries.current[item.id] = (tries.current[item.id] ?? 0) + 1;
    persist.log(item, "belajar", tries.current[item.id], result);
    setFeedback(feedbackFor(item, result));
  };

  return (
    <>
      <TopBar title={`Belajar · ${index + 1}/${items.length}`} sub={sublevel.title} onClose={onExit} />
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-5">
        <BigLetter arabic={item.arabic} latin={item.latin} />
        <p className="text-center text-slate-600">{item.explanation}</p>
        <div className="mt-4">
          <ListenButton url={item.audioUrl} />
        </div>
      </div>
      <ModelGate {...reading.model}>
        <MicButton phase={reading.phase} onStart={tryReading} onStop={reading.stop} />
      </ModelGate>
      {reading.error && <p className="text-center text-sm text-red-600">{reading.error}</p>}
      {feedback && <FeedbackPanel feedback={feedback} />}
      <div className="mt-auto grid grid-cols-2 gap-3">
        <button type="button" className={btn.secondary} disabled={index === 0 || busy} onClick={() => go(index - 1)}>← Sebelumnya</button>
        {index < items.length - 1 ? (
          <button type="button" className={btn.secondary} disabled={busy} onClick={() => go(index + 1)}>Berikutnya →</button>
        ) : (
          <button type="button" className={btn.primary} disabled={busy} onClick={onExam}>Mulai ujian</button>
        )}
      </div>
    </>
  );
}

interface ExamProps {
  items: PracticeItem[];
  /** Items saved as read correctly before this exam started. */
  doneIds: Set<string>;
  sublevel: Props["sublevel"];
  reading: Reading;
  persist: Persistence;
  nextHref: string | null;
  onSaved: (itemId: string) => void;
  onPractice: (itemIds: string[]) => void;
  onExit: () => void;
}

function ExamMode({ items, doneIds, sublevel, reading, persist, nextHref, onSaved, onPractice, onExit }: ExamProps) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const [startOrder] = useState(() => shuffle(examItemIds(items.map((i) => i.id), doneIds, sublevel.completed)));
  // Complete before this exam: on page load, or saved in full while the page stayed open (a replay).
  const [completedBefore] = useState(() => sublevelDoneBefore(sublevel.completed, items.map((i) => i.id), doneIds));
  const [state, dispatch] = useReducer(examReducer, startOrder, initialExam);
  const [result, setResult] = useState<Extract<ItemSave, { ok: true }> | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** One save per item read correctly, sent right away so leaving early keeps the progress. */
  const saves = useRef(new Map<string, Promise<ItemSave>>());
  /** Only the newest collect() may show its outcome: an earlier round's slow saves must not overwrite it. */
  const collectRuns = useRef(latestRun());
  /** Fixed when the exam starts, so the progress bar does not jump back when a new round begins. */
  const alreadyDone = items.length - startOrder.length;

  const saveItem = (itemId: string, stars: number) => {
    const save = persist
      .save(itemId, stars)
      .catch((): ItemSave => ({ ok: false }))
      .then((r) => {
        if (r.ok) onSaved(itemId);
        return r;
      });
    saves.current.set(itemId, save);
  };

  /** Wait for every save of this exam; "Simpan lagi" first sends again only the saves that failed. */
  const collect = async (itemStars: Record<string, number>, retry: boolean) => {
    const isCurrent = collectRuns.current.start();
    setSaveError(null);
    setResult(null);
    if (retry) {
      const settled = await Promise.all([...saves.current].map(async ([id, save]) => [id, await save] as const));
      for (const id of failedItemIds(settled)) saveItem(id, itemStars[id]);
    }
    const summary = summarizeSaves(await Promise.all(saves.current.values()));
    if (!isCurrent()) return;
    if (summary.ok) {
      setResult(summary);
      persist.onAllSaved();
    } else setSaveError(SAVE_ERROR);
  };

  /** Apply an action; when it ends the round (finished or summary), start collecting the saves. */
  const act = (action: ExamAction) => {
    const next = examReducer(state, action);
    dispatch(action);
    const roundOver = (s: ExamState) => s.finished || s.phase === "summary";
    if (!roundOver(state) && roundOver(next)) void collect(next.itemStars, false);
  };

  const saveStatus = result ? "saved" : saveError ? "error" : "saving";

  if (state.phase === "summary") {
    return (
      <ExamSummary
        left={remainingIds(state).map((id) => byId.get(id)!)}
        completedBefore={completedBefore}
        guest={persist.guest}
        homeHref={persist.homeHref}
        saveStatus={saveStatus}
        onSaveAgain={() => void collect(state.itemStars, true)}
        onRetry={() => act({ type: "retry" })}
        onPractice={() => onPractice(remainingIds(state))}
      />
    );
  }

  if (state.finished) {
    const total = Object.values(state.itemStars);
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <p className="text-6xl">🎉</p>
        <h1 className="text-3xl font-extrabold">Bagian selesai!</h1>
        {result ? (
          <>
            <Stars count={result.sublevelStars ?? 0} className="text-4xl" />
            <p className="text-lg font-bold text-brand-600">+{result.xpGained} XP</p>
            {result.xpGained === 0 && <p className="text-sm text-slate-500">XP hanya bertambah kalau bintangmu lebih baik dari sebelumnya.</p>}
          </>
        ) : saveError ? (
          <div className="rounded-2xl bg-red-50 p-4 text-red-700">
            <p>{saveError}</p>
            <button type="button" className={`${btn.primary} mt-3`} onClick={() => void collect(state.itemStars, true)}>
              Simpan lagi
            </button>
          </div>
        ) : (
          <p className="text-slate-500">Menyimpan hasil… ({total.length} item)</p>
        )}
        {persist.guest && result && <GuestSaveNote last={!nextHref} />}
        <div className="grid w-full gap-3">
          {nextHref && result && <Link href={nextHref} className={btn.primary}>Lanjut ke bagian berikutnya</Link>}
          <Link href={persist.homeHref} className={btn.secondary}>Kembali ke daftar</Link>
          <button type="button" className="font-semibold text-slate-500" onClick={onExit}>Ulangi bagian ini</button>
        </div>
      </div>
    );
  }

  const item = byId.get(state.order[state.index])!;
  const attemptsSoFar = state.attempts[item.id] ?? 0;
  const feedback = state.phase === "feedback" && state.last ? feedbackFor(item, state.last) : null;
  const doneCount = Object.keys(state.itemStars).length;

  const answer = async () => {
    const r = await reading.check(targetOf(item), item.candidates);
    if (!r) return;
    const attemptNo = attemptsSoFar + (r.status === "silent" ? 0 : 1);
    persist.log(item, "ujian", attemptNo, r);
    if (r.status === "correct") saveItem(item.id, starsForAttempts(attemptNo));
    act({ type: "verdict", status: r.status, heardKey: r.heardKey });
  };

  return (
    <>
      <TopBar title={`Ujian · ${sublevel.title}`} sub="" progress={((alreadyDone + doneCount) / items.length) * 100} onClose={onExit} />
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-5">
        <p className="text-center text-sm font-bold text-slate-500">Baca huruf ini</p>
        <BigLetter arabic={item.arabic} />
        {attemptsSoFar > 0 && <p className="text-center text-sm text-slate-500">Percobaan ke-{attemptsSoFar + (feedback ? 0 : 1)}</p>}
      </div>

      {feedback ? (
        <>
          <FeedbackPanel
            feedback={feedback}
            extra={state.last?.status === "correct" ? <Stars count={starsForAttempts(attemptsSoFar)} className="ml-1 text-base" /> : null}
          />
          {state.last?.status === "wrong" && <ListenButton url={item.audioUrl} label="Dengar bacaan yang benar" />}
          <button
            type="button"
            className={state.last?.status === "correct" ? btn.primary : btn.danger}
            onClick={() => act({ type: "continue" })}
          >
            {state.last?.status === "correct" ? "Lanjut" : "🎤 Coba lagi"}
          </button>
        </>
      ) : (
        <ModelGate {...reading.model}>
          <MicButton phase={reading.phase} onStart={answer} onStop={reading.stop} />
        </ModelGate>
      )}
      {canSkip(state) && (
        <div className="text-center">
          <button
            type="button"
            className={`${btn.secondary} w-full`}
            disabled={reading.phase !== "idle"}
            onClick={() => act({ type: "skip" })}
          >
            Lewati dulu
          </button>
          <p className="mt-1 text-sm text-slate-500">Huruf ini belum dihitung selesai.</p>
        </div>
      )}
      {reading.error && <p className="text-center text-sm text-red-600">{reading.error}</p>}
    </>
  );
}

/** After a guest's exam: the results live in this tab only, and signing up keeps them. */
function GuestSaveNote({ last }: { last: boolean }) {
  return (
    <div className="w-full rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-left text-amber-900">
      <p className="font-extrabold">{last ? "Mau lanjut ke materi berikutnya?" : "Hasil ini belum tersimpan di akun"}</p>
      <p className="mt-1 text-sm">
        Hasilmu hanya disimpan di browser ini dan hilang saat browser ditutup. Daftar gratis atau masuk, dan hasil tadi
        otomatis pindah ke akunmu{last ? " serta semua materi terbuka" : ""}.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link href="/daftar" className={btn.primary}>Daftar gratis</Link>
        <Link href="/masuk" className={btn.secondary}>Masuk</Link>
      </div>
    </div>
  );
}

interface SummaryProps {
  left: PracticeItem[];
  completedBefore: boolean;
  guest: boolean;
  homeHref: string;
  saveStatus: "saving" | "saved" | "error";
  onSaveAgain: () => void;
  onRetry: () => void;
  onPractice: () => void;
}

/** End of a round with items not read correctly yet: what is left, and what to do next. */
function ExamSummary({ left, completedBefore, guest, homeHref, saveStatus, onSaveAgain, onRetry, onPractice }: SummaryProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Keyboard and screen-reader users land on the news, not on the button they last pressed.
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
      <h1 ref={heading} tabIndex={-1} className="text-3xl font-extrabold outline-none">
        {completedBefore ? `${left.length} huruf belum benar` : `Belum selesai: ${left.length} huruf lagi`}
      </h1>
      <p dir="rtl" className="font-arabic flex flex-wrap justify-center gap-x-6 text-6xl leading-[1.6] text-slate-800">
        {left.map((item) => (
          <span key={item.id}>{item.arabic}</span>
        ))}
      </p>
      {saveStatus === "saving" && <p className="text-slate-500">Menyimpan hasil…</p>}
      {saveStatus === "error" && (
        <div className="rounded-2xl bg-red-50 p-4 text-red-700">
          <p>{SAVE_ERROR}</p>
          <button type="button" className={`${btn.primary} mt-3`} onClick={onSaveAgain}>
            Simpan lagi
          </button>
        </div>
      )}
      {saveStatus === "saved" && (
        <p className="max-w-sm text-slate-600">
          {completedBefore
            ? "Bagian ini tetap selesai, dan bintang lamamu tidak berkurang."
            : guest
              ? "Yang sudah benar tersimpan sementara di browser ini. Bagian berikutnya terbuka setelah semua benar."
              : "Yang sudah benar tersimpan. Bagian berikutnya terbuka setelah semua benar."}
        </p>
      )}
      <div className="grid w-full gap-3">
        <button type="button" className={btn.primary} onClick={onRetry}>
          Coba lagi
        </button>
        <button type="button" className={btn.secondary} onClick={onPractice}>
          Latihan dulu
        </button>
        <Link href={homeHref} className="text-center font-semibold text-slate-500 hover:text-slate-700">
          Kembali ke daftar
        </Link>
      </div>
    </div>
  );
}
