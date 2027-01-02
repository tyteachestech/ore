// His tries: the list at the left by how far each has come, one open at the right. The plan is one sentence he can
// change in place; under it, what happened the last time, and the line he takes from it into the next.
import { useEffect, useRef, useState } from "react";
import { citeAnswer, copyCited } from "../cite";
import { ExerciseText } from "../ExerciseText";
import { HeadSearch } from "../HeadSearch";
import { ranked } from "../match";
import { errorText, useFocusBack, type Notify } from "../util";
import { AddTry, bare, drafts, keepField, MoleLine, nextPlan, planSettled, nexts, planOf, PlanField, TechniqueStatus, tryLabel, TryLine, useMoleLine, usesOf, whenSaid, type Sub, type Tries } from "../Forge";
import { Grow } from "../Grow";
import { Hint } from "../Hint";
import { ArrowRight, Check, Plus } from "../icons";
import { keepKeysIn } from "../keys";
import { askFirst, MoreButton, WithMenu, type MenuAction } from "../Menu";
import { opt, ore, PHONE, type CardFull, type Skill, type Try } from "../ore";
import { hasRehearsal, Rehearsal } from "../Rehearsal";
import { passageText } from "../text";
import { day } from "./drawn";
import { NewRow, TryMark } from "./Marks";
import { moveRow, toFirstRow } from "./rows";
import { SourceLine, useSources } from "./sources";

const STEPS = ["Idea", "Planned", "Used", "Used again", "Part of how I work"] as const;
/** How far it has come, as one of the steps. */
const stepOf = (t: Try): number => (t.status === "done" ? 4 : usesOf(t) >= 2 ? 3 : usesOf(t) === 1 ? 2 : t.when ? 1 : 0);
/** `bare`'s way back: the line with its word again, as it is saved. */
export const whole = (s: string, word: string, was: string | undefined) => (s && was && bare(was, word) !== was ? `${word} ${bare(s, word)}` : s);

/** What brought him here to do: write up or plan a try, rehearse it, or turn an answer into one. */
export type TryEntry = { id: string; to: "write" | "rehearse" } | { question: string; plan: string };

/** Each use, first to last: the plan it was made under and what happened. */
const roundsOf = (t: Try) => [...(t.uses ?? []), ...(t.status === "done" ? [{ ts: t.done_at ?? t.ts, plan: t.used_under ? t.used_under.plan : planOf(t) || undefined, reflection: t.reflection, when: (t.used_under ?? t).when, line: t.line }] : [])];
/** A try with what happened each time, for another app. */
const copyTry = (t: Try, notify: Notify) =>
  copyCited(citeAnswer(tryLabel(t), roundsOf(t).map((u) => `${day(u.ts)}: ${u.reflection || "Used it"}`))).then(() => notify("Copied as Markdown"), (e) => notify(errorText(e), "error"));

/** What he can do to a try from its row; the rest is on its page. */
export const tryActions = (x: Try, tries: Tries, notify: Notify, onPassage: (t: Pick<Try, "item" | "id">) => void): MenuAction[] => [
  ...(x.status === "done" ? [{ id: "reopen", label: "Try it again", run: () => void tries.reopen(x) }] : x.active ? [] : [{ id: "pick", label: "Try this now", run: () => void tries.pick(x) }]),
  ...(x.point ? [] : [{ id: "passage", label: "Open passage", run: () => onPassage(x) }]),
  { id: "copy", label: "Copy as Markdown", run: () => void copyTry(x, notify) },
  askFirst({ id: "delete", label: "Remove", danger: true, divider: true, run: () => void tries.remove(x) }, "Remove this try", !!x.point),
];

export function TriesView({ one, notify, skill, tries, sub, onSub, onPassage, onNotYet, onReview, enter, onEntered }: { /** The try a button on the overview opened to write in: its use, or its plan. */ enter?: TryEntry | null; onEntered?: () => void; /** The iPhone: the list or the one that is open, never both. */ one?: boolean; notify: Notify; skill: Skill; tries: Tries; sub: Sub; onSub: (s: Sub) => void; onNotYet: () => void; onPassage: (t: Pick<Try, "item" | "id">) => void; /** A review of that source's exercises, the try's own among them. */ onReview: (item: string) => void }) {
  const [adding, setAdding] = useState<boolean | { question: string; plan: string }>(() => (enter && "plan" in enter ? enter : false));
  useEffect(() => { if (enter && "plan" in enter) onEntered?.(); }, []);
  /** The try he is recalling: its row keeps its words back. */
  const [recalling, setRecalling] = useState<string | null>(null);
  const all = tries.ts ?? [];
  const id = typeof sub === "string" && sub.startsWith("try:") ? sub.slice(4) : null;
  const t = tries.open ?? all.find((x) => x.id === id) ?? all.find((x) => x.active) ?? all[0];
  const to = enter && "id" in enter && enter.id === t?.id ? enter.to : undefined;
  // The try he was in is gone (removed, here or on the iPhone), or the app opened here: the list has the keys, not nothing.
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) (list.current?.querySelector<HTMLElement>(".desk-row[aria-current]") ?? list.current)?.focus({ preventScroll: true });
  }, [t?.id]);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const find = query.trim();
  const groups: [string, Try[]][] = find ? [["Found", ranked(all, find, (x) => [tryLabel(x), x.when, x.item_title, ...roundsOf(x).map((u) => u.reflection)])]] : [
    ["Trying now", all.filter((x) => x.active)],
    ["Planned", all.filter((x) => x.status === "open" && !x.active && stepOf(x) > 0)],
    ["Ideas", all.filter((x) => x.status === "open" && !x.active && stepOf(x) === 0)],
    ["Part of how I work", all.filter((x) => x.status === "done")],
  ];
  return (
    <div className="desk-split" data-one={one}>
      {one !== true && <nav className="desk-list" aria-label="Tries" ref={list} tabIndex={-1}>
        <div className="desk-list-head forge-head">{PHONE ? <h2>Tries</h2> : <NewRow label="Add something to try" onClick={() => setAdding(true)} />}
          {PHONE && <Hint text="Add something to try"><button className="icon-btn" aria-label="Add something to try" onClick={() => setAdding(true)}><Plus size={14} weight="bold" aria-hidden="true" /></button></Hint>}
          {(all.length > 6 || searching) && <HeadSearch label="Search tries" value={query} onChange={setQuery} open={searching} setOpen={setSearching} onKeys={toFirstRow} />}
        </div>
        <TechniqueStatus tries={tries} />
        {adding && <AddTry skill={skill.id} from={typeof adding === "object" ? adding : undefined} onAdd={(plan, when) => tries.add(plan, when)} onClose={() => setAdding(false)} />}
        {groups.map(([name, list]) => list.length > 0 && (
          <section key={name} aria-label={name}>
            <h3>{name}</h3>
            {list.map((x) => (
              <WithMenu key={x.id} actions={tryActions(x, tries, notify, onPassage)} hold>
              <button className="desk-row" data-kind="try" data-find="" onKeyDown={moveRow} aria-current={one === undefined && x.id === t?.id ? "true" : undefined} onClick={() => onSub(`try:${x.id}`)}>
                <TryMark t={x} size={22} />
                <span><span className="t">{x.id === recalling ? "Recall it" : <TryLine t={x} />}</span>{x.when && x.status !== "done" && <span className="s">{whenSaid(x.when)}</span>}</span>
              </button>
              </WithMenu>
            ))}
          </section>
        ))}
        {find && !groups[0]![1].length && <p className="quiet">No try matches.</p>}
      </nav>}
      {one && <TechniqueStatus tries={tries} />}
      {one === false && t ? null : t ? <One key={t.id} notify={notify} to={to} onEntered={onEntered} onRecall={(on) => setRecalling(on ? t.id : null)} skill={skill} t={t} tries={tries} onSub={onSub} onPassage={onPassage} onNotYet={onNotYet} onReview={onReview} /> : tries.ts && !adding && (
        <div className="desk-none"><p>What will you do differently next time?</p><button className="pill-btn" onClick={() => setAdding(true)}>Plan a try</button></div>
      )}
    </div>
  );
}

function One({ notify, skill, t, tries, onSub, onPassage, onNotYet, onReview, to, onEntered, onRecall }: { notify: Notify; to?: "write" | "rehearse"; onEntered?: () => void; onRecall: (on: boolean) => void; onNotYet: () => void; skill: Skill; t: Try; tries: Tries; onSub: (s: Sub) => void; onPassage: (t: Pick<Try, "item" | "id">) => void; onReview: (item: string) => void }) {
  const mine = t.status === "done";
  const step = stepOf(t);
  const write = to === "write";
  const [rehearsing, setRehearsing] = useState(to === "rehearse");
  // The one he is on is open to write up, and so is one he left half-written, until he saves it or says otherwise.
  const [asked, setWriting] = useState<boolean | null>(() => (drafts.get(t.id)?.trim() || (write && (t.when || usesOf(t))) ? true : null));
  const writing = asked ?? !!t.active;
  const [said, setSaidState] = useState(() => drafts.get(t.id) ?? "");
  const setSaid = (v: string) => (setSaidState(v), v ? drafts.set(t.id, v) : drafts.delete(t.id));
  // The plan as it stands, until he writes another here: one changed on the iPhone meanwhile is the one he sees.
  const [other, setOther] = useState<string | undefined>(() => nexts.get(t.id));
  const next = other ?? t.note ?? "";
  const setNext = (v: string | undefined) => (setOther(v), v !== undefined ? nexts.set(t.id, v) : nexts.delete(t.id));
  /** The use he just wrote up, by its place in the log: it arrives, once. */
  const [fresh, setFresh] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    if (to) onEntered?.();
    if (!write) return;
    // On the iPhone he taps the field himself, which brings up the keyboard.
    // A try with no plan yet was opened by Plan it, even where what happened can be written too.
    const plan = page.current?.querySelector<HTMLElement>(".desk-plan .field");
    if (!PHONE) (t.when || usesOf(t) ? field.current ?? plan : plan ?? field.current)?.focus();
  }, []);
  const source = useSources(t.point ? [] : [t.item]).get(t.item);
  const rounds = roundsOf(t);
  /** The last use, while the try is open: its words are his to change. */
  const [rewording, setRewording] = useState(false);
  const words = useRef<HTMLButtonElement>(null);
  useFocusBack(rewording, words);
  const mole = useMoleLine(t, rounds);
  // It became his while this page was open: the tool lands with a pop.
  const was = useRef(mine);
  const forged = mine && !was.current;
  useEffect(() => void (mine || (was.current = false)), [mine]);
  // The exercise may already exist from a key point or an answer, before his first use.
  const [card, setCard] = useState<CardFull | null>(null);
  useEffect(() => {
    let live = true;
    setCard(null);
    ore<CardFull[]>("cards", opt("item", t.item)).then((cs) => live && setCard(cs.find((c) => c.state !== "retired" && (c.annotation === t.id || c.also?.includes(t.id))) ?? null), () => {});
    return () => void (live = false);
  }, [t.item, t.id, t.rev]);

  const save = async (isMine: boolean) => {
    if (saving.current) return;
    if (!said.trim() && !isMine) return void field.current?.focus();
    saving.current = true;
    setBusy(true);
    const at = rounds.length;
    const sent = said, typed = other?.trim();
    const now = await planSettled(t);
    if (!now) {
      saving.current = false;
      return setBusy(false);
    }
    const plan = typed && nextPlan(now, typed);
    // What he takes from it is the plan from here on; the one he used stays with that use.
    const ok = await tries.did(now, sent.trim(), isMine, !isMine && plan && plan !== (now.note ?? "") ? plan : undefined);
    if (ok && !isMine && nexts.get(t.id)?.trim() === typed) setNext(undefined);
    saving.current = false;
    setBusy(false);
    // A save that failed leaves every word, and so does one that lands while he is already writing the next.
    if (!ok || (drafts.get(t.id) ?? "") !== sent) return;
    setSaid("");
    setWriting(false);
    setFresh(at);
  };
  useEffect(() => void (fresh !== null && again.current?.focus({ preventScroll: true })), [fresh]);
  const rehearse = () => void planSettled(t).then((now) => now && setRehearsing(true));
  const actions: MenuAction[] = [
    ...(mine ? [{ id: "reopen", label: "Try it again", run: () => void tries.reopen(t) }] : t.active ? [] : [{ id: "pick", label: "Try this now", run: () => void tries.pick(t) }]),
    ...(mine ? [] : [{ id: "rehearse", label: hasRehearsal(t.id) ? "Resume rehearsal" : "Rehearse", run: rehearse }]),
    ...(t.point ? [] : [{ id: "passage", label: "Open passage", run: () => onPassage(t) }]),
    { id: "copy", label: "Copy as Markdown", run: () => void copyTry(t, notify) },
    askFirst({ id: "delete", label: "Remove", danger: true, divider: true, run: () => void tries.remove(t).then((ok) => ok && onSub("forge")) }, "Remove this try", !!t.point),
  ];
  if (rehearsing && !mine) return <div className="desk-one"><Rehearsal skill={skill} t={t} onPlan={(p) => tries.plan(t, p, true)} onClose={() => setRehearsing(false)} onRecall={onRecall} /></div>;
  const enter = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    keepKeysIn(e);
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), void save(false));
    else if (e.key === "Escape") (e.preventDefault(), e.currentTarget.blur());
  };
  return (
    <article className="desk-one" data-kind="try" data-try={t.id} ref={page}>
      <WithMenu actions={actions}>
        <header><TryMark t={t} size={30} fresh={forged} /><h1><TryLine t={t} /></h1><MoreButton label="Try actions" actions={actions} className="icon-btn" /></header>
      </WithMenu>
      <ol className="desk-steps" aria-label={`How far it has come: ${STEPS[step]}`}>
        {STEPS.map((s, i) => <li key={s} data-on={i <= step || undefined} aria-current={i === step ? "step" : undefined}>{s}</li>)}
      </ol>

      {!mine && (
        <div className="desk-plan">
          <PlanField label="When" hint="the moment that starts it" value={bare(t.when, "When")} draftKey={`${t.id} when`} onSave={(when) => tries.plan(t, { when: whole(when, "When", t.when) })} />
          <PlanField label="I’ll" hint="what you’ll do then" value={t.note ?? ""} draftKey={`${t.id} plan`} onSave={(plan) => tries.plan(t, { plan })} />
          <PlanField label="If" hint="what might get in the way, and what you’ll do" value={bare(t.obstacle, "If")} draftKey={`${t.id} if`} onSave={(obstacle) => tries.plan(t, { obstacle: whole(obstacle, "If", t.obstacle) })} />
        </div>
      )}
      {!mine && !writing && (
        <div className="desk-acts">
          {!t.active && <button className="pill-btn small" onClick={() => void tries.pick(t)}>Try this now</button>}
          <button ref={again} className={t.active ? "pill-btn small" : "settings-btn"} onClick={() => (setWriting(true), requestAnimationFrame(() => field.current?.focus()))}>{fresh !== null ? "I did it again" : "I did it"}</button>
          <button className="settings-btn try-rehearse" onClick={rehearse}>{hasRehearsal(t.id) ? "Resume rehearsal" : "Rehearse"}</button>
        </div>
      )}
      {!mine && writing && (
        <section className="desk-write" aria-label="How it went">
          <label><span>What happened</span><Grow ref={field} className="field" rows={2} value={said} placeholder="What you did, and what they did" onChange={(e) => setSaid(e.target.value)} onKeyDown={enter} /></label>
          <label><span>Next time I’ll</span><Grow className="field" value={next} onChange={(e) => setNext(e.target.value)} onKeyDown={enter} /></label>
          <div className="desk-acts" onMouseDown={keepField}>
            {!PHONE && <button className="settings-btn try-rehearse" onClick={rehearse}>{hasRehearsal(t.id) ? "Resume rehearsal" : "Rehearse"}</button>}
            <span className="fold-fill" />
            {!said.trim() && <button className="settings-btn" onClick={() => (void planSettled(t), onNotYet())}>Not yet</button>}
            {usesOf(t) >= 2 && <Hint text="You do this now without planning it" side="top"><button className="settings-btn" disabled={busy} onClick={() => void save(true)}>Part of how I work</button></Hint>}
            <button className="pill-btn small" disabled={busy || !said.trim()} onClick={() => void save(false)}>Save <kbd>↵</kbd></button>
          </div>
        </section>
      )}

      {rounds.length > 0 && (
        <section className="desk-log" aria-label="What happened">
          {rounds.map((u, i) => ({ u, i })).reverse().map(({ u, i }) => {
            const after = i + 1 < rounds.length ? rounds[i + 1]!.plan : i === rounds.length - 1 && !mine ? t.note : undefined;
            return (
              <div key={i} data-new={fresh === i || undefined}>
                <small>{day(u.ts)}{u.when ? ` · ${u.when}` : ""}</small>
                {u.plan && <p className="did">{u.plan}</p>}
                {mine || i < rounds.length - 1 ? <p className="said">{u.reflection || "Used it"}</p>
                  : rewording ? <Said text={u.reflection ?? ""} onSave={(v) => tries.rewrite(t, v)} onClose={() => setRewording(false)} />
                  : <p className="said"><Hint text="Edit"><button ref={words} className="qa-piece" onClick={() => setRewording(true)}>{u.reflection || "Used it"}</button></Hint></p>}
                <MoleLine text={mole.of(u, i)} thinks={mole.thinks && i === rounds.length - 1} spoke={mole.spoke && i === rounds.length - 1} />
                {after && u.plan && after !== u.plan && <p className="next"><ArrowRight size={13} aria-label="Next time" /> {after}</p>}
              </div>
            );
          })}
        </section>
      )}
      {card && (
        <section className="desk-earned" aria-label="Exercise">
          <Hint text="Review this source to answer it"><button onClick={() => onReview(t.item)}><Check size={14} aria-hidden="true" /><span>Exercise: <ExerciseText text={card.question} inline /></span><ArrowRight size={13} aria-hidden="true" /></button></Hint>
        </section>
      )}
      {!t.point && (
        <section className="desk-from">
          <SourceLine item={source} title={t.item_title} sub={<>“{passageText(t.exact, true)}”</>} onOpen={() => onPassage(t)} />
        </section>
      )}
    </article>
  );
}

/** What happened last time, open to edit in place: Enter or clicking away saves, Esc keeps the old words. */
function Said({ text, onSave, onClose }: { text: string; onSave: (v: string) => Promise<boolean>; onClose: () => void }) {
  const [v, setV] = useState(text);
  const done = useRef(false);
  const save = () => {
    if (done.current) return;
    done.current = true;
    void onSave(v.trim()).then((ok) => (ok ? onClose() : (done.current = false)));
  };
  return (
    <Grow
      autoFocus
      className="field qa-piece-edit"
      aria-label="What happened"
      value={v}
      onFocus={(e) => e.currentTarget.setSelectionRange(v.length, v.length)}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => document.hasFocus() && save()}
      onKeyDown={(e) => {
        keepKeysIn(e);
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), save());
        else if (e.key === "Escape") (e.preventDefault(), (done.current = true), onClose());
      }}
    />
  );
}
