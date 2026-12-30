// What Home reads beside today's numbers: the exercise the next session opens with, his questions and his plans.
import { useEffect, useState } from "react";
import { askAhead } from "./ahead";
import { localDay } from "../../../packages/core/src/ids";
import { loadPath } from "./home-path";
import { ore, PHONE, type Question, type ReviewOpening, type Today, type Try } from "./ore";
import { openingArgs, pickArgs } from "./review-session";
import { load, save, useLibraryChanges } from "./util";

type Opening = { id: string; question: string; skill?: string };
/** The last one read, for Home to open on. */
let last: Opening | null | undefined;

/** Kept through a quit too, as today's numbers are (ReviewPick.tsx): the question takes a big library 1.5 s to read on
 *  the iPhone, and Start review waits for it. After two days another is likelier to be recalled (D176). */
const KEPT = "ore.today-first";
const KEEP_MS = 2 * 86_400_000;
const keep = (o: Opening | null | undefined) => save(KEPT, o ? JSON.stringify({ at: Date.now(), first: o }) : "");
export function keptOpening(): Opening | undefined {
  try {
    const { at, first } = JSON.parse(load(KEPT) || "null") as { at: number; first: Opening };
    return Date.now() - at < KEEP_MS ? first : undefined;
  } catch {
    return undefined;
  }
}
/** What Home asks once the queue is read: still the kept question while it is due, so nothing he sees changes. */
export const opensOn = (kept: Opening | null | undefined, o: ReviewOpening | null): Opening | null => {
  if (!o?.first?.question) return null;
  return kept && kept.id !== o.first.id && o.queue.some((e) => e.id === kept.id) ? kept : { id: o.first.id, question: o.first.question, skill: o.queue[0]?.skills[0] };
};
/** The question on screen is one kept from the last launch: this launch has read none yet. */
let fromKept = false;
const openingNow = () => {
  if (last === undefined && (last = keptOpening())) fromKept = true;
  return last;
};

/** The exercise the next session opens with, words and all, so Today can ask it. Undefined until it is read, null with
 *  nothing due. The same read starts the session if he starts within the minute (ahead.ts). */
export function useOpening(today: Today | null, pick: string[] | null, paused: boolean, reload: number): Opening | null | undefined {
  const [first, set] = useState(openingNow);
  const setFirst = (o: Opening | null | undefined) => ((fromKept = false), keep(o), set((last = o)));
  // Something was answered in a review over it: the question he saw is not what is next.
  const [under, setUnder] = useState({ paused, reload });
  if (under.paused !== paused || (!paused && under.reload !== reload)) {
    if (under.paused && !paused && under.reload !== reload) setFirst(undefined);
    setUnder({ paused, reload });
  }
  const picked = pick?.join(",") ?? null;
  const due = !!today?.due;
  useEffect(() => {
    // He may answer it in what is over Home now, and quit there.
    if (paused) return keep(null);
    if (!today) return;
    if (!due) return setFirst(null);
    let live = true;
    // On the iPhone this runs on the screen's own thread, so the screen is drawn first.
    const t = setTimeout(() => {
      askAhead<ReviewOpening>(...openingArgs(pickArgs(picked === null ? null : picked.split(",")))).then(
        (o) => live && setFirst(opensOn(fromKept ? last : null, o)),
        () => live && setFirst(null),
      );
    }, PHONE ? 350 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [today, due, picked, paused]);
  return due ? first : null;
}

/** As last read, so Back finds the step he left from. */
let lastOpen: { questions: Question[]; tries: Try[] } | null = null;

/** His questions and the plan he is trying in each skill, for today's path. Null until they are read. */
export function useOpenThings(reload: number): { questions: Question[]; tries: Try[] } | null {
  const changes = useLibraryChanges();
  const [open, setOpen] = useState(lastOpen);
  useEffect(() => {
    let live = true;
    const list = <T,>(v: T[]) => (Array.isArray(v) ? v : []);
    const load = async () => {
      // One that can't be read keeps what he saw, and never holds the rest of the path back: these steps are an offer,
      // and each has its own page to say what went wrong.
      const [questions, tries] = await Promise.all([
        ore<Question[]>("questions").then(list, () => lastOpen?.questions ?? []),
        ore<Try[]>("tries", "--now").then(list, () => lastOpen?.tries ?? []),
      ]);
      // The plan chosen this morning is his for good now, or another took its place: today's path still shows it.
      const kept = loadPath(localDay(new Date())).plan;
      const more = kept && !tries.some((t) => t.id === kept) ? (await ore<Try[]>("tries").then(list, () => [])).filter((t) => t.id === kept) : [];
      if (live) setOpen((lastOpen = { questions, tries: [...tries, ...more] }));
    };
    void load();
    return () => { live = false; };
  }, [changes, reload]);
  return open;
}
