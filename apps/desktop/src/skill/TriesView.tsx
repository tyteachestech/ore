// His tries: the list at the left by how far each has come, one open at the right. The plan is one sentence he can
// change in place; under it, what happened the last time, and the line he takes from it into the next.
import { useRef, useState } from "react";
import { AddTry, PlanField, TechniqueStatus, TryLine, usesOf, type Sub, type Tries } from "../Forge";
import { Grow } from "../Grow";
import { Hint } from "../Hint";
import { ArrowRight, Plus } from "../icons";
import { keepKeysIn } from "../keys";
import { MoreButton, WithMenu, type MenuAction } from "../Menu";
import { PHONE, type Skill, type Try } from "../ore";
import { hasRehearsal, Rehearsal } from "../Rehearsal";
import { passageText } from "../text";
import { kept } from "../util";
import { day } from "./drawn";
import { SourceLine, useSources } from "./sources";
import { TryMark } from "./UseLine";

const STEPS = ["Idea", "Planned", "Used", "Used again", "Yours"] as const;
/** How far it has come, as one of the steps. */
export const stepOf = (t: Try): number => (t.status === "done" ? 4 : usesOf(t) >= 2 ? 3 : usesOf(t) === 1 ? 2 : t.when ? 1 : 0);
/** A plan's line without the word its label already says, and with it again as it is saved ("When I…", "If they…"). */
const bare = (s: string | undefined, word: string) => (s ?? "").replace(new RegExp(`^${word}\\s+`, "i"), "");
const whole = (s: string, word: string) => (s ? `${word} ${s}` : "");
/** What he was writing about a use, by try, kept through a closed page. */
const drafts = kept<{ said: string; next?: string }>("ore.skill-try-drafts", 30 * 24 * 3600_000);

export function TriesView({ one, skill, tries, sub, onSub, onPassage, onNotYet }: { /** The iPhone: the list or the one that is open, never both. */ one?: boolean; skill: Skill; tries: Tries; sub: Sub; onSub: (s: Sub) => void; onNotYet: () => void; onPassage: (t: Pick<Try, "item" | "id">) => void }) {
  const [adding, setAdding] = useState(false);
  const all = tries.ts ?? [];
  const id = typeof sub === "string" && sub.startsWith("try:") ? sub.slice(4) : null;
  const t = tries.open ?? all.find((x) => x.id === id) ?? all.find((x) => x.active) ?? all[0];
  const groups: [string, Try[]][] = [
    ["Trying now", all.filter((x) => x.active)],
    ["Planned", all.filter((x) => x.status === "open" && !x.active && stepOf(x) > 0)],
    ["Ideas", all.filter((x) => x.status === "open" && !x.active && stepOf(x) === 0)],
    ["Yours", all.filter((x) => x.status === "done")],
  ];
  return (
    <div className="desk-split" data-one={one}>
      {one !== true && <nav className="desk-list" aria-label="Tries">
        <div className="desk-list-head forge-head"><h2>Tries</h2>
          <Hint text="Add something to try"><button className="icon-btn" aria-label="Add something to try" onClick={() => setAdding(true)}><Plus size={14} weight="bold" aria-hidden="true" /></button></Hint>
        </div>
        <TechniqueStatus tries={tries} />
        {adding && <AddTry skill={skill.id} onAdd={(plan, when) => tries.add(plan, when)} onClose={() => setAdding(false)} />}
        {groups.map(([name, list]) => list.length > 0 && (
          <section key={name} aria-label={name}>
            <h3>{name}</h3>
            {list.map((x) => (
              <button key={x.id} className="desk-row" data-kind="try" aria-current={one === undefined && x.id === t?.id ? "true" : undefined} onClick={() => onSub(`try:${x.id}`)}>
                <TryMark t={x} />
                <span><span className="t"><TryLine t={x} /></span>{x.when && x.status !== "done" && <span className="s">{x.when}</span>}</span>
              </button>
            ))}
          </section>
        ))}
      </nav>}
      {one === false ? null : t ? <One key={t.id} skill={skill} t={t} tries={tries} onSub={onSub} onPassage={onPassage} onNotYet={onNotYet} /> : tries.ts && !adding && (
        <div className="desk-none"><p>What will you do differently next time?</p><button className="pill-btn" onClick={() => setAdding(true)}>Plan a try</button></div>
      )}
    </div>
  );
}

function One({ skill, t, tries, onSub, onPassage, onNotYet }: { onNotYet: () => void; skill: Skill; t: Try; tries: Tries; onSub: (s: Sub) => void; onPassage: (t: Pick<Try, "item" | "id">) => void }) {
  const mine = t.status === "done";
  const step = stepOf(t);
  const [rehearsing, setRehearsing] = useState(false);
  const kept0 = drafts.get(t.id);
  const [writing, setWriting] = useState(!!t.active || !!kept0);
  const [said, setSaidState] = useState(kept0?.said ?? "");
  const [next, setNextState] = useState(kept0?.next ?? t.note ?? "");
  const keep = (s: string, n: string) => (s.trim() || n !== (t.note ?? "") ? drafts.set(t.id, { said: s, next: n }) : drafts.delete(t.id));
  const setSaid = (v: string) => (setSaidState(v), keep(v, next));
  const setNext = (v: string) => (setNextState(v), keep(said, v));
  /** The use he just wrote up, by its place in the log: it arrives, once. */
  const [fresh, setFresh] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const source = useSources(t.point ? [] : [t.item]).get(t.item);
  const rounds = [...(t.uses ?? []), ...(mine ? [{ ts: t.done_at ?? t.ts, plan: undefined, reflection: t.reflection, when: undefined, line: undefined }] : [])];

  const save = async (isMine: boolean) => {
    if (busy || (!said.trim() && !isMine)) return void field.current?.focus();
    setBusy(true);
    const at = rounds.length;
    const ok = await tries.did(t, said.trim(), isMine);
    // What he takes from it is the plan from here on; the one he used stays with that use.
    if (ok && !isMine && next.trim() && next.trim() !== (t.note ?? "")) await tries.plan(t, { plan: next.trim() });
    setBusy(false);
    if (!ok) return;
    drafts.delete(t.id);
    setSaidState("");
    setWriting(false);
    setFresh(at);
  };
  const actions: MenuAction[] = [
    ...(mine ? [{ id: "reopen", label: "Try it again", run: () => void tries.reopen(t) }] : t.active ? [] : [{ id: "pick", label: "Try this now", run: () => void tries.pick(t) }]),
    ...(mine ? [] : [{ id: "rehearse", label: hasRehearsal(t.id) ? "Resume rehearsal" : "Rehearse", run: () => setRehearsing(true) }]),
    ...(t.point ? [] : [{ id: "passage", label: "Open passage", run: () => onPassage(t) }]),
    { id: "delete", label: "Remove", danger: true, divider: true, run: () => void tries.remove(t).then((ok) => ok && onSub("forge")) },
  ];
  if (rehearsing && !mine) return <div className="desk-one"><Rehearsal skill={skill} t={t} onPlan={(p) => tries.plan(t, p, true)} onClose={() => setRehearsing(false)} /></div>;
  const enter = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    keepKeysIn(e);
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), void save(false));
    else if (e.key === "Escape") (e.preventDefault(), e.currentTarget.blur());
  };
  return (
    <article className="desk-one" data-kind="try" data-try={t.id}>
      <WithMenu actions={actions}>
        <header><h1><TryLine t={t} /></h1><MoreButton label="Try actions" actions={actions} className="icon-btn" /></header>
      </WithMenu>
      <ol className="desk-steps" aria-label={`How far it has come: ${STEPS[step]}`}>
        {STEPS.map((s, i) => <li key={s} data-on={i <= step || undefined} aria-current={i === step ? "step" : undefined}>{s}</li>)}
      </ol>

      {!mine && (
        <div className="desk-plan">
          <PlanField label="When" hint="the moment that starts it" value={bare(t.when, "When")} draftKey={`${t.id} when`} onSave={(when) => tries.plan(t, { when: whole(when, "When") })} />
          <PlanField label="I’ll" hint="what you’ll do then" value={t.note ?? ""} draftKey={`${t.id} plan`} onSave={(plan) => (setNextState(plan), tries.plan(t, { plan }))} />
          <PlanField label="If" hint="what might get in the way, and what you’ll do" value={bare(t.obstacle, "If")} draftKey={`${t.id} if`} onSave={(obstacle) => tries.plan(t, { obstacle: whole(obstacle, "If") })} />
        </div>
      )}
      {!mine && !writing && (
        <div className="desk-acts">
          {!t.active && <button className="pill-btn small" onClick={() => void tries.pick(t)}>Try this now</button>}
          <button className={t.active ? "pill-btn small" : "settings-btn"} onClick={() => (setNextState(t.note ?? ""), setWriting(true), requestAnimationFrame(() => field.current?.focus()))}>{fresh !== null ? "I did it again" : "I did it"}</button>
          <button className="btn ghost" onClick={() => setRehearsing(true)}>{hasRehearsal(t.id) ? "Resume rehearsal" : "Rehearse"}</button>
        </div>
      )}
      {!mine && writing && (
        <section className="desk-write" aria-label="How it went">
          <label><span>What happened</span><Grow ref={field} className="field" rows={2} value={said} readOnly={busy} placeholder="What you did, and what they did" onChange={(e) => setSaid(e.target.value)} onKeyDown={enter} /></label>
          <label><span>Next time I’ll</span><Grow className="field" value={next} readOnly={busy} onChange={(e) => setNext(e.target.value)} onKeyDown={enter} /></label>
          <div className="desk-acts">
            {!PHONE && <button className="btn ghost" onClick={() => setRehearsing(true)}>{hasRehearsal(t.id) ? "Resume rehearsal" : "Rehearse"}</button>}
            <span className="fold-fill" />
            {!said.trim() && <button className="settings-btn" onClick={onNotYet}>Not yet</button>}
            {usesOf(t) >= 2 && <Hint text="You do this now without planning it" side="top"><button className="settings-btn" disabled={busy} onClick={() => void save(true)}>It’s mine</button></Hint>}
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
                <p className="said">{u.reflection || "Used it"}</p>
                {after && u.plan && after !== u.plan && <p className="next"><ArrowRight size={13} aria-label="Next time" /> {after}</p>}
              </div>
            );
          })}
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
