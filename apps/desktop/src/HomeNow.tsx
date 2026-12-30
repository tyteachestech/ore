// What Home reads beside today's numbers: the exercise the next session opens with, his questions and his plans.
import { useEffect, useState } from "react";
import { askAhead, keepOpening, lastOpening, stands, type Opening } from "./ahead";
import { localDay } from "../../../packages/core/src/ids";
import { loadPath } from "./home-path";
import { opt, ore, PHONE, type Question, type ReviewOpening, type Today, type Try } from "./ore";
import { openingArgs, pickArgs } from "./review-session";
import { useLibraryChanges } from "./util";

/** The exercise the next session opens with, words and all, so Today can ask it. Undefined until it is read, null with
 *  nothing due. The same read starts the session if he starts within the minute (ahead.ts). */
export function useOpening(today: Today | null, pick: string[] | null, paused: boolean, reload: number): Opening | null | undefined {
  const [first, set] = useState(lastOpening);
  const setFirst = (o: Opening | null | undefined) => (keepOpening(o), set(o));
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
    let next: ReturnType<typeof setTimeout>;
    // On the iPhone this runs on the screen's own thread, so the screen is drawn first.
    const t = setTimeout(() => {
      // Read again while he looks at a question, it stays the one asked, in its words as they are now.
      const asked = first && stands(first) ? first : null;
      askAhead<ReviewOpening>(...openingArgs(pickArgs(picked === null ? null : picked.split(","))), ...(asked ? [opt("open-on", asked.id)] : [])).then(
        (o) => {
          if (!live) return;
          const got = o?.first?.question ? { id: o.first.id, question: o.first.question, skill: o.queue[0]?.skills[0], at: asked?.id === o.first.id ? asked.at : Date.now() } : null;
          if (!first || got?.question === first.question) return setFirst(got);
          // Another question may take more lines or fewer and move the buttons: they go for a moment, so a finger on
          // its way to one presses nothing.
          setFirst(undefined);
          next = setTimeout(() => setFirst(got), 300);
        },
        // Not read, the question he sees stays: Review says what went wrong.
        () => live && !first && setFirst(null),
      );
    }, PHONE ? 350 : 0);
    return () => { live = false; clearTimeout(t); clearTimeout(next); };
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
