// A skill's page as his quests in it (a preview behind VITE_QUESTS): the one he is on, what he can do by now, each in his
// own words on its own memory line, the plans waiting for their moment, and the questions still ahead.
import { useEffect, useState } from "react";
import { planOf, type Tries } from "../Forge";
import { Gem } from "../Gem";
import { ArrowLeft, Plus } from "../icons";
import { WithMenu } from "../Menu";
import { MemoryLine } from "../Timeline";
import { stepsOf } from "../memory";
import { opt, ore, type HeldCard, type Question, type Skill, type Try } from "../ore";
import { questionText, type useQuestionEdits, type useQuestions } from "../Questions";
import { questionActions } from "../skill/QuestionsView";
import { useSources } from "../skill/sources";
import { byNear } from "../skill/Strip";
import { useLibraryChanges, type Notify } from "../util";
import { useLate, Working } from "../Working";
import { isUsed } from "./quest";
import { AskQuest, Mini, QuestBoard, Ticket } from "./QuestBoard";

/** This many before "Show all": what fits a glance. */
const TILES = 6, NEXT = 8, PLANS = 3;

export function QuestSkill({ skill, qs, edits, tries, open, onOpen, asking, onAsking, notify, onSource, onTry, onTries, onAdded }: {
  skill: Skill;
  qs: ReturnType<typeof useQuestions>;
  edits: ReturnType<typeof useQuestionEdits>;
  tries: Tries;
  open: string | null;
  onOpen: (id: string | null) => void;
  asking: boolean;
  onAsking: (on: boolean) => void;
  notify: Notify;
  onSource: (id: string, at?: string) => void;
  onTry: (id: string) => void;
  onTries: () => void;
  onAdded: () => void;
}) {
  const all = qs.qs ?? [];
  const cards = useHeldCards(skill.id);
  const sources = useSources(all.flatMap((q) => [q.item, ...q.matches.map((m) => m.item)]));
  const [every, setEvery] = useState({ tiles: false, next: false });
  const late = useLate(qs.qs === null && !qs.failed, 300);
  const live = byNear(all), on = live[0], ahead = live.slice(1);
  const it = open ? all.find((q) => q.id === open) : undefined;
  useEffect(() => { if (open && qs.qs && !it) onOpen(null); }, [open, qs.qs, it]);

  if (qs.failed && !all.length) return <div className="empty-state err" role="alert"><p>{qs.failed}</p><button className="pill-btn" onClick={qs.retry}>Try again</button></div>;
  if (qs.qs === null) return late ? <p className="quiet quest-page"><Working label="Loading questions…" /></p> : null;
  if (it) {
    const after = live.find((q) => q.id !== it.id);
    return (
      <div className="quest-page">
        <QuestBoard
          key={it.id} q={it} skill={skill} qs={qs} edits={edits} tries={tries} notify={notify} onSource={onSource} onTry={onTry} onAdded={onAdded} onNext={after && (() => onOpen(after.id))}
          head={<button className="skill-back quest-back" onClick={() => onOpen(null)}><ArrowLeft size={16} aria-hidden="true" />All quests</button>}
        />
      </div>
    );
  }

  const ts = tries.ts ?? [];
  const asked = new Set(all.map((q) => q.id));
  const plans = ts.filter((t) => t.status === "open" && planOf(t) && !isUsed(t)).sort((a, b) => Number(!!b.active) - Number(!!a.active));
  const can = [
    ...all.filter((q) => q.status === "done").map((q) => ({ id: q.id, ts: q.answers.at(-1)?.ts ?? q.ts, words: q.answers.at(-1)?.text ?? questionText(q), used: isUsed(ts.find((t) => t.id === q.id)), run: () => onOpen(q.id), q: q as Question | undefined })),
    ...ts.filter((t) => isUsed(t) && !asked.has(t.id)).map((t: Try) => ({ id: t.id, ts: t.uses?.at(-1)?.ts ?? t.ts, words: planOf(t), used: true, run: () => onTry(t.id), q: undefined })),
  ].sort((a, b) => b.ts.localeCompare(a.ts));
  const lineOf = (id: string) => cards.find((c) => c.annotation === id || c.also?.includes(id));

  return (
    <div className="quest-page">
      {on ? (
        <div className="quest-on">
          <Mini q={on} sources={sources} actions={questionActions(on, { edits, onSource })} onOpen={() => onOpen(on.id)} />
          <button className="pill-btn quest-go" onClick={() => onOpen(on.id)}>{on.answers.length ? "Carry on" : "Start"}</button>
        </div>
      ) : !asking && <AskQuest main skills={[skill]} skill={skill} notify={notify} onAsked={(id) => (qs.reload(), onAdded(), onOpen(id))} />}

      {can.length > 0 && <section>
        <h2>What you can do</h2>
        <div className="tiles">
          {can.slice(0, every.tiles ? undefined : TILES).map((c) => {
            const steps = stepsOf(lineOf(c.id)?.reviews ?? []).slice(-8);
            const tile = (
              <button key={c.id} className="tile" onClick={c.run}>
                <span className="t">{c.words}</span>
                <span className="foot">{steps.length > 0 && <MemoryLine steps={steps} high={48} />}{c.used && <><Gem size={24} /><span className="sr-only">Used for real</span></>}</span>
              </button>
            );
            return c.q ? <WithMenu key={c.id} actions={questionActions(c.q, { edits, onSource })} hold>{tile}</WithMenu> : tile;
          })}
        </div>
        {can.length > TILES && !every.tiles && <button className="settings-btn quest-quiet" onClick={() => setEvery((e) => ({ ...e, tiles: true }))}>Show all</button>}
      </section>}

      {ts.length > 0 && plans.length > 0 && <section data-color={skill.color}>
        <h2>To try</h2>
        <div className="tiles plans">{plans.slice(0, PLANS).map((t) => <Ticket key={t.id} t={t} onOpen={() => onTry(t.id)} />)}</div>
      </section>}
      {(ts.length > plans.length || plans.length > PLANS) && <button className="settings-btn quest-quiet quest-tries" onClick={onTries}>All tries</button>}

      {(on || asking) && <section>
        <h2>{ahead.length ? "Next questions" : "Another question"}</h2>
        <div className="quest-next">
          {ahead.slice(0, every.next ? undefined : NEXT).map((q) => <Mini key={q.id} q={q} sources={sources} actions={questionActions(q, { edits, onSource })} onOpen={() => onOpen(q.id)} />)}
          {asking ? <AskQuest skills={[skill]} skill={skill} notify={notify} onClose={() => onAsking(false)} onAsked={(id) => (onAsking(false), qs.reload(), onAdded(), onOpen(id))} /> : <button className="quest-new" onClick={() => onAsking(true)}><Plus size={14} weight="bold" aria-hidden="true" />Ask a question</button>}
        </div>
        {ahead.length > NEXT && !every.next && <button className="settings-btn quest-quiet" onClick={() => setEvery((e) => ({ ...e, next: true }))}>Show all</button>}
      </section>}
    </div>
  );
}

function useHeldCards(skill: string): HeldCard[] {
  const [cards, set] = useState<HeldCard[]>([]);
  const changes = useLibraryChanges();
  useEffect(() => {
    let live = true;
    ore<HeldCard[]>("cards", opt("skill", skill), "--history").then((c) => live && set(c), () => {});
    return () => void (live = false);
  }, [skill, changes]);
  return cards;
}
