import type { CardFull } from "./ore";
import { DRAFT_MS, kept, type Join } from "./util";

type EarlierAnswer = { text: string; conf?: number; at: number };
/** `firstTry`: what a Fact's first Check missed with, while its second try is open (D372). `later`: put off with Later (D192). */
type AnswerDraft = { text: string; conf?: number; asked: string; elapsedMs?: number; earlier?: EarlierAnswer; firstTry?: string; later?: boolean; cue?: { source: string; level: number } };
// A month lets him recover unfinished work after a break without keeping abandoned attempts indefinitely.
export const ANSWER_RETENTION_MS = 30 * DRAFT_MS;
/** A draft belongs to the exact question he saw, including its remixed version (D66). */
export const askedOf = (c: Pick<CardFull, "variant" | "question">) => `${c.variant ?? ""}\n${c.question}`;
/** One window typed while the other gave a hint: the words of the first, the hint of the second. Where both typed,
 *  the newer words stand. */
export const joinDrafts: Join<AnswerDraft> = (own, other, was) => {
  const newer = other.at >= own.at ? other : own;
  if (own.v.asked !== other.v.asked) return newer.v;
  const old = was?.v.asked === own.v.asked ? was.v : undefined;
  const typed = (d: AnswerDraft) => d.text !== (old?.text ?? "");
  const words = typed(own.v) === typed(other.v) ? newer.v : typed(own.v) ? own.v : other.v;
  const hinted = JSON.stringify(own.v.cue) !== JSON.stringify(old?.cue) ? own.v : other.v;
  return { ...words, cue: hinted.cue };
};
type Asked = Pick<CardFull, "id" | "variant" | "question">;

/** The answers he typed and hasn't rated, by exercise. Review and the quick quiz are two windows over the same drafts. */
export function reviewDrafts(store = kept("ore.review-drafts", ANSWER_RETENTION_MS, joinDrafts)) {
  /** The words this window last showed or wrote. */
  const seen = new Map<string, string | undefined>();
  const see = (id: string) => void seen.set(id, store.get(id)?.text);

  function answers(c: Asked) {
    const draft = store.get(c.id);
    const at = store.at(c.id);
    if (!draft || at === undefined || draft.asked !== askedOf(c)) return {};
    const active = Date.now() - at <= DRAFT_MS ? draft : undefined;
    const earlier = draft.earlier && Date.now() - draft.earlier.at <= ANSWER_RETENTION_MS
      ? draft.earlier
      : !active && draft.text.trim() ? { text: draft.text, conf: draft.conf, at } : undefined;
    return { active, earlier, at };
  }

  function set(id: string, draft: AnswerDraft, at?: number) {
    store.set(id, draft, at);
    see(id);
  }

  return {
    answers, set,
    /** Put off, it waits its turn; typed in again, it is what he is doing. */
    putOff(id: string, on: boolean) {
      const draft = store.get(id);
      if (draft) store.set(id, { ...draft, later: on || undefined }, store.at(id));
    },
    /** The exercise he broke off in the middle of today, the last one: a session opens on it. */
    newest: () => store.rows().findLast(([, d, at]) => (d.text.trim() || d.cue) && !d.later && Date.now() - at <= DRAFT_MS)?.[0],
    /** The exercise comes on screen: its draft, unless it was typed for another question. */
    open(c: Asked, source?: string, lastRating = 0) {
      const saved = store.get(c.id);
      if (saved && saved.asked !== askedOf(c)) store.delete(c.id);
      see(c.id);
      const { active, at } = answers(c);
      if (!active?.cue || (active.cue.source === source && lastRating <= at!)) return active;
      // A rating elsewhere or an edited answer ends the hint, even if he keeps typing.
      const fresh = { ...active, cue: undefined };
      store.set(c.id, fresh, at);
      return fresh;
    },
    /** A hint can be his first action. Don't claim words typed in the other window as ours. */
    hint(c: Asked, source: string, level: number) {
      const saved = store.get(c.id);
      if (saved && saved.asked !== askedOf(c)) return;
      const { active, earlier } = answers(c);
      store.set(c.id, { text: "", asked: askedOf(c), ...active, earlier, later: undefined, cue: { source, level } });
    },
    // Typing a fresh answer keeps the set-aside one available. Only a fresh draft carries time.
    keep(c: Asked, text: string, conf?: number, firstTry?: string) {
      const { active, earlier } = answers(c);
      set(c.id, { text, conf, asked: askedOf(c), elapsedMs: active?.elapsedMs, earlier, firstTry: firstTry ?? active?.firstTry, cue: active?.cue });
    },
    /** How sure he is, set beside the words of his answer. Ones typed since in the other window, to the same question, stay. */
    sure(c: Asked, text: string, conf?: number) {
      const draft = store.get(c.id);
      const now = draft?.asked === askedOf(c) ? draft.text : undefined;
      if (draft?.text.trim() && now === undefined && !text.trim()) return; // an answer to another wording outlives a rating of how sure
      const was = seen.get(c.id);
      this.keep(c, now?.trim() && now !== was ? now : text, conf);
      seen.set(c.id, was);
    },
    /** Its answer is rated. Other words typed since in the other window are another answer, and stay: for a
     *  first try, since the rated one's second try and time went with its rating. */
    clear(id: string) {
      const draft = store.get(id);
      if (!draft?.text.trim() || draft.text === seen.get(id)) store.delete(id);
      else store.set(id, { ...draft, firstTry: undefined, elapsedMs: undefined, cue: undefined }, store.at(id));
    },
    delete: store.delete,
  };
}
/** This window's: Review, the quick quiz, and the answer typed on a skill's overview. */
export const drafts = reviewDrafts();
/** How a review was started: `true`, by a press on the question itself, so nothing comes before it; "check", by his
 *  answer to it typed there, so it opens checked. */
export type Straight = boolean | "check";
