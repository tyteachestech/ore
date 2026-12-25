import { Check } from "./icons";
import { Gem } from "./Gem";
import { Hint } from "./Hint";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { SkillIcon } from "./IconPicker";
import { is } from "./keys";
import { more } from "./more";
import { Trap } from "./Trap";
import { PHONE, type Skill, type Today } from "./ore";
import { letDown, sheetLayer, useSwipeDown } from "./phone/sheet";
import { askAhead, dropAhead } from "./ahead";
import { openingArgs, pickArgs } from "./review-session";
import { plansAhead } from "./try-asked";
import { load, save } from "./util";
import { NO_SKILL } from "../../../packages/core/src/no-skill";
import { localDay } from "../../../packages/core/src/ids";

const PICK = "ore.review-pick";
const day = () => localDay(new Date());

/** The skills he picked to review today, or null for all (D58, D80). A new day starts with all. */
export function loadPick(): string[] | null {
  try {
    const v = JSON.parse(load(PICK) ?? "null");
    return v && v.day === day() && Array.isArray(v.skills) ? v.skills : null;
  } catch {
    return null;
  }
}
const savePick = (skills: string[] | null) => save(PICK, JSON.stringify({ day: day(), skills }));

/** Today's numbers as last read, so ⌘R from anywhere opens the picker at once. Kept through a quit too: Home opens
 *  on them, with Start review, while the library is still being read (1.5 s on a big one on the iPhone), and the
 *  fresh ones replace them. On a later day the minutes start at none; with nothing due then, or in a new week, it waits. */
const TODAY = "ore.today";
let seen: Today | null = null;
let read = false;
export const rememberToday = (t: Today) => (save(TODAY, JSON.stringify({ day: day(), today: t })), void ((seen = t), (read = true)));
export const lastToday = () => (seen ??= savedToday());
function savedToday(): Today | null {
  try {
    const { day: on, today } = JSON.parse(load(TODAY) ?? "null") as { day: string; today: Today };
    if (on === day()) return today;
    const now = today.week.find((d) => d.date === day());
    return today.due && now ? { ...today, counts: now.status !== "off", active_ms: 0, met: false, caught_up: false, away: false } : null;
  } catch {
    return null;
  }
}

/** Until the first Skills response, use the labels the queue actually read.
 *  A loaded list takes precedence, including deletions and archived skills. */
export const pickerSkills = (today: Today | null, skills: Skill[], loading: boolean) =>
  loading && today?.review_skills ? today.review_skills : skills;

/** Skills with cards due, Focus first, then most due first: the ones a session would help most. Last, "No skill"
 *  for the exercises filed under none, so every row ticked is the whole session and unticking it is his call (D80, D204). */
export const dueSkills = (today: Today, skills: Skill[]) => [
  ...today.skills
    .filter((x) => x.due > 0)
    .flatMap((x) => skills.filter((s) => s.id === x.skill && !s.archived).map((s) => ({ skill: s, due: x.due, near: x.ready_today ?? 0, loose: x.win_back ?? 0 })))
    // Focus first, then Normal, then Light (D173), most due first within each.
    .sort((a, b) => (a.skill.priority ?? "P2").localeCompare(b.skill.priority ?? "P2") || b.due - a.due),
  ...(today.no_skill_due > 0 ? [{ skill: { id: NO_SKILL, name: "No skill", color: "gray" } as Skill, due: today.no_skill_due, near: 0, loose: 0 }] : []),
];

/** Whether Start review asks what to review (D80): when there is a choice, and while the numbers are from before he
 *  quit, as another skill may be due by now. With one skill due, it just starts. */
export const asksWhat = (today: Today, skills: Skill[]) => !read || dueSkills(today, skills).length > 1;

/** Whether the skill list names every skill with cards due. Today's numbers can land before the
 *  skills do; until then there is no telling whether to ask what to review. */
export const knowsDue = (today: Today, skills: Skill[]) => today.skills.every((x) => !x.due || skills.some((s) => s.id === x.skill));

/** What to review this session (D80), opened by Start review, ↵ on Home and ⌘R. Preselected with his
 *  pick from earlier today, else every skill with cards due; ↵ (or ⌘R again) starts at once, so the
 *  common case costs one extra key. Rows toggle on one click or Space, Duolingo's raised checkbox;
 *  Select all / Deselect all flips every row at once (D218). */
export function ReviewPick({ today, skills, onStart, onClose }: {
  today: Today;
  skills: Skill[];
  onStart: (pick: string[] | null) => void;
  onClose: () => void;
}) {
  const rows = dueSkills(today, skills);
  const ids = rows.map((r) => r.skill.id);
  // Null is every row, also one that fresh numbers bring while he looks (a skill due since last night's numbers).
  const [ticked, setTicked] = useState<Set<string> | null>(() => {
    const prev = loadPick()?.filter((id) => ids.includes(id));
    return prev?.length ? new Set(prev) : null;
  });
  const on = ticked ?? new Set(ids);
  const box = useRef<HTMLDivElement>(null);
  const back = useRef(document.activeElement as HTMLElement | null);
  useSwipeDown(box, onClose, PHONE);
  useEffect(() => {
    // The first row takes focus (a Mac sheet's first control), so Space ticks and ↓ moves at once; the panel only when there is none.
    (box.current?.querySelector<HTMLElement>(".pick-row") ?? box.current)?.focus();
    const to = back.current;
    return () => to?.focus?.();
  }, []);

  const all = ids.every((id) => on.has(id));
  // ⌥-click solos a row, and ⌥-click on the only one ticked brings every row back (D58's chips, Final Cut and Logic).
  const toggle = (id: string, solo = false) =>
    setTicked((was) => {
      const cur = was ?? new Set(ids);
      if (solo) return cur.size === 1 && cur.has(id) ? null : new Set([id]);
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // Fresh numbers can drop a ticked row: its tick goes, so it comes back unticked if it returns.
  const shown = ids.join(",");
  useEffect(() => {
    const ids = shown.split(",");
    setTicked((cur) => (!cur || [...cur].every((id) => ids.includes(id)) ? cur : new Set([...cur].filter((id) => ids.includes(id)))));
  }, [shown]);
  const picked = ids.filter((id) => on.has(id));
  const pick = picked.length === rows.length ? null : picked;
  const started = useRef(false);
  useEffect(() => {
    // On the phone these run on the screen's own thread, so they wait for the sheet to have risen.
    const t = setTimeout(() => {
      plansAhead(pick);
      askAhead(...openingArgs(pickArgs(pick)));
    }, PHONE ? 350 : 0);
    // In another app he may rate or change something with `ore`, and a short trip there wakes no screen.
    addEventListener("blur", dropAhead);
    return () => {
      clearTimeout(t);
      removeEventListener("blur", dropAhead);
      if (!started.current) dropAhead();
    };
  }, []);
  const start = () => {
    if (!picked.length) return;
    started.current = true;
    savePick(pick);
    onStart(pick);
  };

  const onKey = (e: KeyboardEvent) => {
    const list = [...(box.current?.querySelectorAll<HTMLElement>(".pick-row") ?? [])];
    const at = list.indexOf(e.target as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if ((e.key === "Enter" && !e.metaKey && !e.altKey && !e.shiftKey && !e.ctrlKey) || is(e.nativeEvent, "review")) {
      e.preventDefault();
      e.stopPropagation(); // the app's own ⌘R and Home's ↵ must not start a second review
      if (!e.repeat) start(); // a held ↵ starts once, and never toggles the focused row
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const down = e.key === "ArrowDown";
      list[at < 0 ? (down ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, at + (down ? 1 : -1)))]?.focus();
    }
  };

  return sheetLayer(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && letDown(box.current, onClose)}>
      <Trap>
      <div ref={box} className="panel review-pick" role="dialog" aria-modal="true" aria-label="What to review" tabIndex={-1} onKeyDown={onKey}>
        <div className="review-pick-head">
          <h2>What to review</h2>
          {rows.length > 1 && (
            <button className="pick-all" onClick={() => setTicked(all ? new Set() : null)}>
              {all ? "Deselect all" : "Select all"}
            </button>
          )}
        </div>
        <div className="pick-list" ref={more}>
          {rows.map(({ skill: s, due, near, loose }) => (
            <button key={s.id} className="pick-row" role="checkbox" aria-checked={on.has(s.id)} onClick={(e) => toggle(s.id, e.altKey)}>
              <Hint through side="left" off={PHONE || rows.length < 2} text={on.size === 1 && on.has(s.id) ? "Option-click to select all" : "Option-click to select only this skill"}>
                <span className="pick-choice">
                  <span className="pick-box" aria-hidden="true">
                    {on.has(s.id) && <Check size={14} weight="bold" />}
                  </span>
                  <span className="pick-icon">
                    <SkillIcon icon={s.icon} color={s.color} dot />
                  </span>
                  <span className="name">{s.name}</span>
                </span>
              </Hint>
              {/* D249: what a session here could win, never the size of the pile: gems one Good from cut
                  today, and cut ones that came loose, as a gem and a number with the words on hover (Tyler's pick). The count of what is due is for a screen reader only. */}
              {(near > 0 || loose > 0) && (
                <span className="pick-gems" data-color={s.color}>
                  {near > 0 && <Hint text={`${near} ${near === 1 ? "gem" : "gems"} one good answer from cut`}><span className="near"><Gem kind="ready" size={16} />{near}<span className="sr-only"> one good answer from cut</span></span></Hint>}
                  {loose > 0 && <Hint text={`${loose} ${loose === 1 ? "gem" : "gems"} to win back`}><span className="loose"><Gem kind="dull" size={16} />{loose}<span className="sr-only"> to win back</span></span></Hint>}
                </span>
              )}
              <span className="sr-only">{due} {due === 1 ? "exercise" : "exercises"} ready</span>
            </button>
          ))}
        </div>
        <div className="review-pick-foot">
          <button className="pill-btn home-go" data-color="green" disabled={!picked.length} onClick={start}>
            {picked.length ? "Start review" : "Pick a skill"}
            {picked.length > 0 && <kbd>↵</kbd>}
          </button>
        </div>
      </div>
      </Trap>
    </div>
  );
}
