// What Home reads beside today's numbers: the exercise the next session opens with, his questions and his plans.
import { useEffect, useRef, useState } from "react";
import { askAhead } from "./ahead";
import { drawNow, letGo } from "./drag";
import { localDay } from "../../../packages/core/src/ids";
import { loadPath } from "./home-path";
import { ore, PHONE, type Question, type ReviewOpening, type Today, type Try } from "./ore";
import { openingArgs, pickArgs } from "./review-session";
import { store } from "./store";
import { useLibraryChanges } from "./util";

type Opening = { id: string; question: string; skill?: string };
/** The last one read, for Home to open on. */
let last: Opening | null | undefined;

/** The exercise the next session opens with, words and all, so Today can ask it. Undefined until it is read, null with
 *  nothing due. The same read starts the session if he starts within the minute (ahead.ts). */
export function useOpening(today: Today | null, pick: string[] | null, paused: boolean, reload: number): Opening | null | undefined {
  const [first, set] = useState(last);
  const setFirst = (o: Opening | null | undefined) => set((last = o));
  // Something was answered in a review over it: the question he saw is not what is next.
  const [under, setUnder] = useState({ paused, reload });
  if (under.paused !== paused || (!paused && under.reload !== reload)) {
    if (under.paused && !paused && under.reload !== reload) setFirst(undefined);
    setUnder({ paused, reload });
  }
  const picked = pick?.join(",") ?? null;
  const due = !!today?.due;
  useEffect(() => {
    if (paused) return;
    if (!today) return;
    if (!due) return setFirst(null);
    let live = true;
    // On the iPhone this runs on the screen's own thread, so the screen is drawn first.
    const t = setTimeout(() => {
      askAhead<ReviewOpening>(...openingArgs(pickArgs(picked === null ? null : picked.split(",")))).finally(letGo).then(
        (o) => live && drawNow(() => setFirst(o?.first?.question ? { id: o.first.id, question: o.first.question, skill: o.queue[0]?.skills[0] } : null)),
        () => live && drawNow(() => setFirst(null)),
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
  // The iPhone's Today stays under the page he answers or writes up a use on: each is read again once it is saved.
  const [wrote, setWrote] = useState(0);
  useEffect(() => {
    const off = ["questions", "tries"].map((key) => store.follow(key, () => setWrote((n) => n + 1)));
    return () => off.forEach((f) => f());
  }, []);
  const reads = useRef(store.reader()).current;
  useEffect(() => {
    let live = true;
    const read = reads.begin(["questions/list", "tries"]);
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
      await letGo();
      if (live && read.lands()) drawNow(() => setOpen((lastOpen = { questions, tries: [...tries, ...more] })));
    };
    void load();
    return () => { live = false; };
  }, [changes, reload, wrote]);
  return open;
}
