// Home as the quest he is on (a preview behind VITE_QUESTS): the question he wants to be able to answer, what is next in
// it, and the few things that wait beside it. A short warm-up comes first on a day he hasn't reviewed.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { continueReading, EmptyStart, timeLeft } from "../Home";
import { questionToSettle, tryInPlay } from "../home-path";
import { useOpenThings } from "../HomeNow";
import { Hint } from "../Hint";
import { SkillIcon } from "../IconPicker";
import { inTextField, label, useKeymap } from "../keys";
import { WithMenu, type MenuAction } from "../Menu";
import { ore, PHONE, rereadLocal, type Item, type Question, type Skill, type Today } from "../ore";
import { useQuestionEdits, useQuestions } from "../Questions";
import { asksWhat, knowsDue, lastToday, pickerSkills, pickLeft, rememberToday, ReviewPick } from "../ReviewPick";
import { minutes, minutesText } from "../Ring";
import { Roll } from "../Roll";
import { archivedOnly } from "../Skills";
import { Picture, placeIn } from "../skill/sources";
import { byNear } from "../skill/Strip";
import { store } from "../store";
import { useTries, type Sub } from "../Forge";
import { errorText, load, save, useDay, useKeptScroll, useLibraryChanges, type Notify } from "../util";
import { focusQuietly } from "../focus-near";
import { useLate, Working } from "../Working";
import { Plus } from "../icons";
import { askedFirst, questToday, type Kept } from "./quest";
import { AskQuest, Mini, QuestBoard, Ticket } from "./QuestBoard";

type Props = {
  items: Item[];
  empty?: boolean;
  skills: Skill[];
  skillsLoading?: boolean;
  itemsReady?: boolean;
  reload: number;
  blocked?: boolean;
  notify: Notify;
  onAdd?: () => void;
  onAdded: () => void;
  onReview: (pick: string[] | null, short?: boolean) => void;
  onOpenSource: (id: string, at?: string) => void;
  onOpenSkill: (id: string, sub?: Sub) => void;
  sourceMenu?: (item: Item) => MenuAction[];
  onRetry?: () => void;
};

const KEY = "ore.quest";
const keptQuest = (): Kept | null => { try { return JSON.parse(load(KEY) ?? "null") as Kept | null; } catch { return null; } };

/** Today's numbers, read again after every write to them. */
function useToday(reload: number) {
  const [today, setToday] = useState<Today | null>(lastToday);
  const [error, setError] = useState<string | null>(null);
  const reads = useRef(store.reader()).current;
  const read = useCallback(async (retry = false) => {
    const r = reads.begin(["today"]);
    try {
      if (retry) await rereadLocal();
      const t = await ore<Today>("today");
      if (r.lands()) (rememberToday(t), setToday(t), setError(null));
    } catch (e) {
      if (r.newest()) setError(errorText(e));
    }
  }, []);
  const changes = useLibraryChanges(), day = useDay();
  useEffect(() => { void read(); return () => { reads.begin([]); }; }, [read, reload, changes, day]);
  useEffect(() => store.follow("today", () => void read()), [read]);
  return { today, error, retry: () => read(true) };
}

export function QuestHome({ items, empty, skills, skillsLoading, itemsReady = true, reload, blocked, notify, onAdd, onAdded, onReview, onOpenSource, onOpenSkill, sourceMenu, onRetry }: Props) {
  const keys = useKeymap(), day = useDay();
  const { today, error, retry } = useToday(reload);
  const open = useOpenThings(reload);
  const [kept, setKept] = useState(keptQuest);
  const [asking, setAsking] = useState(false), [picking, setPicking] = useState(false);
  const live = useMemo(() => skills.filter((s) => !s.archived).sort((a, b) => (a.priority ?? "P2").localeCompare(b.priority ?? "P2")), [skills]);
  const sources = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const skillOf = (q: Question) => live.find((s) => sources.get(q.item)?.skills.includes(s.id));
  const ready = !!open && itemsReady && (!skillsLoading || skills.length > 0);
  // A question he just typed is its own source, which no list shows: until the sources are read again it has no skill.
  const mine = (open?.questions ?? []).filter(skillOf);
  const quest = ready ? questToday(mine, kept, day, () => askedFirst([questionToSettle(mine, items, skills)?.q, ...byNear(mine)].filter((q) => !!q))[0]) : undefined;
  const skill = quest && skillOf(quest);
  const go = (id: string) => { const next = { day, id }; save(KEY, JSON.stringify(next)); setKept(next); setAsking(false); (PHONE ? root.current?.closest(".phone-page") : root.current)?.scrollTo({ top: 0 }); };
  useEffect(() => { if (quest && (kept?.id !== quest.id || (quest.status !== "done" && kept.day !== day))) { const next = { day, id: quest.id }; save(KEY, JSON.stringify(next)); setKept(next); } }, [quest?.id, quest?.status, day]);
  const others = askedFirst(byNear(mine)).filter((q) => q.id !== quest?.id);

  const waits = tryInPlay((open?.tries ?? []).filter((t) => t.id !== quest?.id), skills);
  const book = continueReading(items).find((i) => i.status === "reading" && !i.archived_at && !archivedOnly(i.skills, skills));

  const choices = pickerSkills(today, skills, !!skillsLoading);
  const canStart = !!today && today.due > 0 && knowsDue(today, choices);
  const review = (short = false) => onReview(pickLeft(today, choices), short);
  const warm = canStart && today.counts && !today.met && !today.active_ms;

  const root = useRef<HTMLDivElement>(null);
  useKeptScroll(root, "home");
  // ↵ does what is next (D58) unless focus is on something that takes Enter itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || blocked || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || inTextField(e)) return;
      if ((e.target as HTMLElement).closest?.("button, a, [role='dialog'], [role='menu']")) return;
      const b = root.current?.querySelector<HTMLElement>(".quest-go");
      if (b) (e.preventDefault(), b.click());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked]);
  const drawn = !!quest || (ready && !!today);
  useEffect(() => {
    if (PHONE || !drawn || blocked || (document.activeElement && document.activeElement !== document.body)) return;
    const b = root.current?.querySelector<HTMLElement>(".quest-go");
    if (b) focusQuietly(b);
  }, [drawn]);

  const late = useLate(!drawn && !error, 300);
  const elapsed = today ? minutesText(today.active_ms, today.counts ? today.goal_ms : 0) : "";
  const top = (
    <div className="quest-top">
      {skill && <button className="quest-skill" onClick={() => onOpenSkill(skill.id)}><SkillIcon icon={skill.icon} color={skill.color} dot />{skill.name}</button>}
      <span className="fold-fill" />
      {today && !empty && <>
        <span className="quest-time" role="img" aria-label={`${elapsed === "<1" ? "Less than 1" : elapsed} of ${today.goal_minutes} minutes today`}><Roll id="goal" value={elapsed} /> of {today.goal_minutes} min</span>
        {canStart && !warm && <Hint text={`${today.due} due, about ${Math.max(1, minutes(today.estimate_ms))} min in all`} keys="review"><button className="settings-btn quest-quiet" onClick={() => (asksWhat(today, choices) ? setPicking(true) : review())}>Review</button></Hint>}
      </>}
    </div>
  );
  const warmUp = warm && <>
    <button className="pill-btn quest-go" onClick={() => review(true)}>Warm up</button>
    <button className="settings-btn quest-quiet" onClick={() => review()}>Whole review</button>
  </>;

  return (
    <div className="home quest-home" ref={root}>
      {late && !drawn && <Working label={PHONE ? "Opening Today…" : "Opening Home…"} />}
      {error && <div className="home-error" role="alert"><p className="err">{error}</p><button className="pill-btn" onClick={() => (void retry(), onRetry?.())}>Try again</button></div>}
      {empty && today ? (
        <EmptyStart onAdd={onAdd}>{PHONE ? "Nothing to read yet. Add a link, any text, a file or a photo with +." : <>Nothing to read yet. Paste a link, a file or any text with <b>{label(keys.add)}</b>, or drop files here.</>}</EmptyStart>
      ) : quest && skill ? (
        <Quest key={quest.id} fallback={quest} skill={skill} notify={notify} onSource={onOpenSource} onTry={(id) => onOpenSkill(skill.id, `try:${id}`)} onAdded={onAdded} onNext={others[0] && (() => go(others[0]!.id))} head={top} first={warmUp || undefined} />
      ) : drawn && live.length > 0 && <>
        {top}
        <AskQuest main={!warmUp} skills={live} notify={notify} onAsked={(id) => (go(id), onAdded())} />
        {warmUp && <div className="quest-acts">{warmUp}</div>}
      </>}
      {quest && !empty && (
        <nav className="quest-next" aria-label="Your other questions">
          {others.slice(0, 3).map((q) => <Mini key={q.id} q={q} onOpen={() => go(q.id)} />)}
          {asking ? <AskQuest skills={live} notify={notify} onClose={() => setAsking(false)} onAsked={(id) => (go(id), onAdded())} /> : <button className="quest-new" onClick={() => setAsking(true)}><Plus size={14} weight="bold" aria-hidden="true" />Ask a question</button>}
        </nav>
      )}
      {!empty && drawn && (waits || book) && (
        <div className="quest-beside">
          {waits && <div data-color={skills.find((s) => s.id === waits.activeSkill)?.color}><Ticket t={waits} onOpen={() => onOpenSkill(waits.activeSkill!, `try:${waits.id}`)} /></div>}
          {book && (
            <WithMenu actions={() => sourceMenu?.(book) ?? []} hold>
              <button className="quest-book" onClick={() => onOpenSource(book.id)}><Picture item={book} /><span className="words"><span className="t">{book.title}</span><span className="s">{timeLeft(book, placeIn(book.id))}</span></span></button>
            </WithMenu>
          )}
        </div>
      )}
      {picking && today && <ReviewPick today={today} skills={choices} onClose={() => setPicking(false)} onStart={(pick) => (setPicking(false), onReview(pick))} />}
    </div>
  );
}

/** The quest with its skill's questions and tries, read for this board alone. `fallback`: as Home's list has it, until then. */
function Quest({ fallback, skill, notify, ...rest }: { fallback: Question } & Omit<Parameters<typeof QuestBoard>[0], "q" | "qs" | "edits" | "tries">) {
  const qs = useQuestions("skill", skill.id);
  const edits = useQuestionEdits(qs.setQs, notify, qs.writing);
  const tries = useTries(skill.id, notify);
  const q = qs.qs?.find((x) => x.id === fallback.id) ?? fallback;
  return <QuestBoard q={q} skill={skill} qs={qs} edits={edits} tries={tries} notify={notify} {...rest} />;
}
