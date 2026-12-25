import * as Tooltip from "@radix-ui/react-tooltip";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { ArrowClockwise, CaretLeft, CaretRight, ArrowDown, ArrowUp, BookOpen, CaretDown, Check, Circle, Copy, FilePdf, FileText, Image, Paperclip, PencilSimple, Plus, Quotes, SidebarRight, Square, Stack, Stop, TextAlignLeft, Trash, X, type Icon } from "./icons";
import { chatGroups } from "./chat-groups";
import { askAgain, flip, versionCount, versionShown, type Version } from "./chat-versions";
import { WithMenu } from "./Menu";
import { citeJump, citeRuns, siteName } from "./cite-pills";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { copiedFiles, pastesFiles } from "./copied";
import { openUrl } from "@tauri-apps/plugin-opener";
import ReactMarkdown from "react-markdown";
import { mend } from "./mend";
import { useSteady } from "./steady";
import { CodeBlock } from "./Code";
import { aiMath, reply as math, wholeFormulas } from "./math-md";
import { Evidence } from "./Evidence";
import { SkillIcon } from "./IconPicker";
import { Grow } from "./Grow";
import { arrayMove } from "@dnd-kit/sortable";
import { TutorTray, marked } from "./TutorTray";
import { Stale } from "./history";
import { escTaken, Hint, onlyTabbed } from "./Hint";
import { useSideWidth } from "./Notes";
import { cancelOre, ore, oreJob, oreWith, opt, whileOut, type AttachedFile, type ChatFile, type ChatRow, type OpenedChat, type SettingsData, type SkillColor } from "./ore";
import { is, type KeyId } from "./keys";
import { errorText, inOrder, kept, load, type Notify } from "./util";
import { readingAt, readingNear } from "./Outline";
import { Working } from "./Working";
import { mentionMatches, pointedAt, type Mention } from "./mentions";
import { glow, pulse } from "./Lamp";
import { HOVER, MOVES, Mole, hoverMove, type Mood } from "./Mole";
import { still } from "./SideCursor";

/** How lately the reply being written gained words: the mole's lamp follows it (the lamp, D263). */
const writing = () => glow("tutor", 900);
import { firstWords, landedClosed } from "./mole-says";

export type Citation = { n: number; item: string; title: string; heading: string; quote: string; text: string; start: number; end: number };
/** A web page the tutor's search found (D128, Tyler 2026-11-08): cited like a passage, opened in the browser. */
type WebCitation = { n: number; url: string; title: string; site: string; quote: string; text: string };
type AnyCitation = Citation | WebCitation;
/** The first of his own sources a reply cites: where a card from it belongs. */
/** A skill's note is cited with no source (F1009): never the source an exercise is kept under. */
const firstSource = (cs: AnyCitation[] | undefined) => cs?.find((c): c is Citation => !("url" in c) && !!c.item)?.item;
/** One exchange. `item`/`title` is the source it was asked about (the context chip at the time). */
type TutorCard = { kind: "card" | "prompt"; content_type: string; question: string; answer: string; rubric: string[] };
type Ai = { vendor: string; model: string; prompt_version: string };
/** An open exercise (D128.6): its heading in his note, the placeholder lines under it, and the card it
 *  becomes if he misses (D158), committed before he answers and never shown until then. */
type Exercise = { heading: string; prompts: string[]; card: TutorCard; cases?: string[] | null };
/** Feedback on an exercise (D162): each point of its committed card, whether his answer covered it, and his words that did. */
type Mark = { point: string; covered: boolean; quote: string };
export type TutorTurn = {
  /** Unique across chats: a reply lands only on the turn that asked for it. */
  id: string;
  message: string; item?: string; title?: string; mentions?: Mention[];
  /** Words of the source he had selected when he asked (D380): "this" is those words. */
  selected?: string;
  /** The heading of the section on his screen when he asked (D294): "this part" is that part. */
  at?: string;
  /** How far down the source he was, 0 to 1, which tells two sections of one name apart. */
  near?: number;
  /** The furthest place in the source this device has seen him read to (D382), a body offset. */
  readTo?: number;
  /** The @ context the request carried: his own @s, else the ones still in effect from before (D128.3), then
   *  the skill whose page he asked from (D191). Try again sends it as it was. */
  pointed?: Mention[];
  /** While the reply is written: its text so far, and whether it is searching the web (claude streams both). */
  partial?: string; searching?: boolean;
  /** While it stops to read more of his sources before answering (D381): what it is reading, as the wait says it. */
  looking?: string;
  /** A web search has run on this turn, so the reply is being written from what it found (D146). */
  searched?: boolean;
  reply?: string; citations?: AnyCitation[]; general?: boolean; hint?: boolean; exercise?: Exercise | null; card?: TutorCard | null; ai?: Ai; error?: string;
  /** A worked answer's steps, shown one at a time (D142); empty for any other reply. */
  steps?: string[];
  stepsShown?: number;
  /** Feedback on his answer to an exercise: its card's points, marked (D162); empty for any other reply. */
  marks?: Mark[];
  /** Files he attached to this message (D189), as `ore chat --attach` returned them. */
  files?: ChatFile[];
  /** He stopped this reply (D187): what was written by then is its reply; with nothing written it says so. */
  stopped?: boolean;
  /** The card he kept from this reply: its id, or "adding" while it is written. */
  kept?: string;
  /** Its other versions (D201, chat-versions.ts): the ones not on screen, and where the shown one sits among them all. */
  alts?: Version[]; alt?: number;
};
type Reply = { reply: string; citations: AnyCitation[]; general: boolean; hint: boolean; exercise: Exercise | null; card: TutorCard | null; steps?: string[]; marks?: Mark[]; ai: Ai };
/** Context travels with a saved question, even if he opens it on another page. */
type Place = Pick<TutorTurn, "item" | "title" | "at" | "near" | "readTo" | "selected"> & { scope?: Mention };
type Input = { id?: string; input: string; mentions: Mention[]; files?: ChatFile[]; place?: Place };
type Unsent = Input & { id: string };
type Queued = { id: string; turn: Omit<TutorTurn, "id" | "pointed">; page: Mention[]; editing?: string };
export type TutorDraft = Input & {
  /** What he has written under a tell-apart exercise's two cases, not yet sent, and the turn that asked. */
  cases?: { turn: TutorTurn["id"]; said: string[] };
  /** Each Enter while a reply is pending keeps its own source and files. */
  queued?: Queued[];
  /** Where he last typed, for recovery. A live composer still follows the page until he sends. */
  typingAt?: Place;
  /** These stay put until he opens one and sends it himself. */
  saved?: Unsent[];
};
export type TutorChat = ReturnType<typeof useTutorChat>;

/** A file attached to a message (D189): its name, its path from the library's root, and what it is. */
export type { ChatFile } from "./ore";
/** The library folder for attachments and device-local drafts, learned from Settings or a chat. */
let libraryRoot = "";
const ATTACH_EXTS = ["png", "jpg", "jpeg", "gif", "webp", "pdf", "txt", "md", "csv", "json", "py", "js", "ts", "tsx", "html", "css", "sql", "sh", "yaml", "yml", "tex", "ipynb"];
const MAX_FILES = 4;
const FILE_LIMIT = `A message takes up to ${MAX_FILES} files`;
/** A citation marker cut off mid-stream, or one whose source list never came. */
const CUT_MARKS = /\s?\[\d*$|\s?\[\d+\](?!\()/g;
let turnSeq = 0;
const turnId = () => `${Date.now().toString(36)}-${++turnSeq}`;

const hasInput = (d: TutorDraft) => !!(d.input.trim() || d.files?.length || (d.place ?? d.typingAt)?.selected);
const hasDrafts = (d: TutorDraft) => !!(hasInput(d) || d.queued?.length || d.saved?.length);
const inBox = ({ id, input, mentions, files, place }: Input): Unsent => ({ id: id ?? turnId(), input, mentions, files, place });
const unsentDrafts = (d: TutorDraft): Unsent[] =>
  [...(hasInput(d) ? [{ ...inBox(d), place: d.place ?? d.typingAt }] : []), ...(d.saved ?? [])];
const unsent = ({ id, turn, editing, page }: Queued): Unsent => {
  const { item, title, at, near, readTo, selected } = turn;
  return { id, input: editing?.trim() || turn.message, mentions: turn.mentions ?? [], files: turn.files, place: { item, title, at, near, readTo, selected, scope: page[0] } };
};

// Tutor owns the contents of its turns. The chat command also carries exercise chats.
type SavedChat = Pick<ChatRow, "id" | "title"> & { updated?: ChatRow["updated"]; carry: Mention[]; turns: TutorTurn[] };
type TutorFile = Omit<OpenedChat, "turns" | "carry"> & Pick<SavedChat, "turns" | "carry">;
/** A chat's name until its first reply names it: his first message, on one line. */
const firstLine = (m: string) => { const s = m.replace(/\s+/g, " ").trim(); return s.length > 60 ? `${s.slice(0, 59).trimEnd()}…` : s; };
/** What is saved of a turn: not the words of a reply still being written. */
const settled = ({ partial: _p, searching: _s, looking: _l, kept, ...t }: TutorTurn): TutorTurn => (kept && kept !== "adding" ? { ...t, kept } : t);

/** The question he was typing, and a chat whose save failed, kept on this device: both were only on screen, so a
 *  relaunch lost the question and the whole chat with its reply (real-use round 14). */
type DeviceDraft = Input & { waiting?: Unsent[]; saved?: Unsent[] };
const typed = kept<DeviceDraft>("ore.tutor-draft", 30 * 24 * 3600_000, { immediate: true });
const draftKey = (chat: string, root = libraryRoot) => JSON.stringify([root, chat]);
type Backup = SavedChat & { neverSaved?: boolean };
const unsavedChats = kept<Record<string, Backup>>("ore.tutor-unsaved", 30 * 24 * 3600_000, { immediate: true });
/** By chat, so one still waiting from an earlier launch is not written over by the next one that fails. */
const unsavedChat = {
  set: (c: Backup) => {
    const key = draftKey("chats");
    unsavedChats.set(key, { ...unsavedChats.get(key), [c.id]: c });
  },
  delete: (id: string, key = draftKey("chats")) => {
    const { [id]: gone, ...rest } = unsavedChats.get(key) ?? {};
    if (gone) Object.keys(rest).length ? unsavedChats.set(key, rest) : unsavedChats.delete(key);
  },
};

/** The tutor's chat, his draft and its requests, held in App so closing the panel or moving around the
 *  app loses nothing and never asks twice. Every chat is saved in the library (D172, `ore chat`) after each
 *  message and reply, so New chat sets nothing aside to lose: the old one is in the list of chats, and a
 *  reply still being written for it lands in its file. */
export function useTutorChat(notify: Notify) {
  const [turns, setTurns] = useState<TutorTurn[]>([]);
  const [draft, setDraftState] = useState<TutorDraft>(() => ({ input: "", mentions: [], ...typed.get("draft") }));
  const draftNow = useRef(draft);
  // Stop and failed replies can run from before he attached the file. While it copies, even
  // an empty input belongs to the new draft. Earlier questions go under Saved drafts (D301).
  const copying = useRef(0);
  const recover = (d: TutorDraft, incoming: Unsent[]): TutorDraft => {
    if (!incoming.length) return d;
    const [first, ...rest] = incoming;
    if (hasInput(d) || copying.current) return { ...d, saved: [...(d.saved ?? []), ...incoming] };
    return { ...d, ...inBox(first!), saved: [...(d.saved ?? []), ...rest] };
  };
  // Only clear the New chat draft this window opened or wrote, never another window’s newer text.
  const startup = useRef({ key: "draft", at: typed.at("draft") });
  // A recovered message stays with the library and chat it was meant for, including edits to it.
  const owner = useRef<string | null>(null);
  // Before a first send, New chat has no chat id. Leave its original draft in the startup slot
  // while he looks at a saved conversation, and restore its files and selection when he returns.
  const unstarted = useRef<Unsent[] | null>(null);
  // A first message and even a switch can precede the first read of the library's folder.
  const pending = useRef(new Map<string, { value: DeviceDraft; at: number }>());
  // New chat has no id. Its provisional copy belongs to this launch only, never the legacy "draft" slot.
  const firstDraft = useRef("");
  const provisionalKey = (id: string) => draftKey(id || (firstDraft.current ||= `new:${turnId()}`), "");
  const storageKey = (id: string) => libraryRoot ? draftKey(id) : provisionalKey(id);
  // A read can outlive the window. Until it settles, keep the questions typed for the
  // picked chat separate from both the visible chat and the picked chat's earlier drafts.
  const opening = useRef<{
    id: string; done?: boolean; at?: number;
    landed?: { id: string; result: Partial<TutorTurn>; title?: string };
  } | null>(null);
  const duringRead = (id: string) => `opening:${id}`;
  const restoreRead = (id: string) => {
    const key = draftKey(duringRead(id));
    const later = typed.get(key);
    if (!later) return;
    // A previous quit left the read unfinished. All its questions return unsent.
    const old = typed.get(draftKey(id));
    const saved = [...(old?.saved ?? []), ...(old && hasInput(old) ? [inBox(old)] : []), ...(later.saved ?? [])];
    // Keep the original queue first. With an empty input, comeBack opens
    // the first waiting question and keeps the rest as separate drafts.
    const waiting = [...(old?.waiting ?? []), ...(later.waiting ?? [])];
    typed.set(draftKey(id), { ...later, saved, waiting });
    typed.delete(key);
  };
  const foundLibrary = (root: string) => {
    if (!root?.trim()) return; // the empty key holds unassigned work, never a verified folder
    const first = !libraryRoot;
    libraryRoot = root;
    if (first && opening.current) restoreRead(opening.current.id);
    // A late read is not a new edit. Respect newer typing in a second window.
    const started = pending.current.has("");
    for (const [id, { value, at }] of pending.current) {
      const key = draftKey(id);
      const earlier = !id && typed.get(key);
      // A file or a question from the last visit stays separate from typing begun during the read.
      const other = earlier ? unsentDrafts(earlier) : [];
      if ((typed.at(key) ?? 0) < at) typed.set(key, recover(value, other), at);
      if (!id) {
        startup.current = { key, at };
        if (unstarted.current) unstarted.current.push(...other);
        else if (other.length) setDraftState((draftNow.current = recover(draftNow.current, other)));
      }
      const provisional = provisionalKey(id);
      if (typed.at(provisional) === at) typed.delete(provisional);
    }
    pending.current.clear();
    if (first) {
      replay(draftKey("chats"));
      // Only this window can associate its pending first writes with the folder just read.
      const provisional = draftKey("chats", "");
      const backups = unsavedChats.get(provisional);
      for (const id of creating.current) {
        const chat = backups?.[id];
        if (!chat) continue;
        unsavedChat.set(chat);
        unsavedChat.delete(id, provisional);
      }
    }
    if (first && !started && !unstarted.current) {
      // New chat has no turn id yet. Never show its files or passage before checking the folder.
      const key = draftKey("");
      const initial = typed.get(key);
      if (!initial) return;
      const drafts = unsentDrafts(initial);
      if (metaNow.current || opening.current) unstarted.current = drafts;
      else if (hasDrafts(draftNow.current) || copying.current) {
        // He started another question while the folder was being read.
        setDraft((d) => recover(d, drafts));
        return;
      } else setDraftState((draftNow.current = recover(draftNow.current, drafts)));
      startup.current = { key, at: typed.at(key) };
    }
  };
  const locating = useRef(false);
  const locate = () => {
    if (libraryRoot || locating.current) return;
    locating.current = true;
    void ore<SettingsData>("settings").then(({ library }) => {
      if (!libraryRoot) foundLibrary(library);
    }).catch(() => {}).finally(() => { locating.current = false; });
  };
  useEffect(() => {
    if (load("ore.tutor-draft") || load("ore.tutor-unsaved")) locate();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const storeDraft = (id: string, value: DeviceDraft, at = Date.now()) => {
    const keep = hasDrafts(value) || value.waiting?.length;
    // An unknown folder gets a device backup too. No later launch may guess which folder owns it.
    if (!libraryRoot) {
      if (keep) pending.current.set(id, { value, at });
      else pending.current.delete(id);
    }
    if (keep) typed.set(storageKey(id), value, at);
    else typed.delete(storageKey(id));
  };
  // A follow-up can already be on screen while the preceding chat write is still in line.
  // Keep it with later drafts until a successful write actually includes its turn (D-new-tutor-unsent).
  const sending = useRef(new Map<string, Unsent[]>());
  const sendingNow = (chat: string, q: Queued) => {
    sending.current.set(chat, [...(sending.current.get(chat) ?? []), unsent(q)]);
    owner.current = chat;
  };
  const remember = (id: string, d: TutorDraft) => {
    const waiting = [...(sending.current.get(id) ?? []), ...(d.queued?.map(unsent) ?? [])];
    storeDraft(id, { ...inBox(d), place: d.place ?? d.typingAt, saved: d.saved, waiting });
  };
  const savedTurns = (chat: SavedChat) => {
    const all = sending.current.get(chat.id);
    if (!all) return;
    const saved = new Set(chat.turns.map((t) => t.id));
    const rest = all.filter((q) => !saved.has(q.id));
    if (rest.length === all.length) return;
    if (rest.length) sending.current.set(chat.id, rest);
    else sending.current.delete(chat.id);
    // Clean only the saved ids. This callback is neither new typing nor authority to clear another window’s work.
    const local = pending.current.get(chat.id);
    const key = draftKey(chat.id);
    const d = local?.value ?? typed.get(key);
    if (d?.waiting?.some((q) => saved.has(q.id))) {
      storeDraft(chat.id, { ...d, waiting: d.waiting.filter((q) => !saved.has(q.id)) }, local?.at ?? typed.at(key));
    }
  };
  const setDraft = (f: (d: TutorDraft) => TutorDraft) => {
    const next = f(draftNow.current);
    const wait = opening.current;
    if (wait && !wait.done) {
      if (hasDrafts(next) || wait.at !== undefined) {
        const slot = duringRead(wait.id);
        remember(slot, next);
        wait.at = pending.current.get(slot)?.at ?? typed.at(draftKey(slot));
      }
      setDraftState((draftNow.current = next));
      return;
    }
    // Keep a follow-up in its chat from the first keystroke. Moving the same words between
    // New chat and this one at Return took two writes, either of which could fail.
    if (metaNow.current && !opening.current && (hasInput(next) || next.saved?.length)) owner.current = metaNow.current.id;
    const d = (draftNow.current = owner.current && !next.id && hasInput(next) ? { ...next, id: turnId() } : next);
    if (owner.current) {
      remember(owner.current, d);
      if (!hasDrafts(d)) owner.current = null;
    }
    if (!unstarted.current) {
      const prev = startup.current;
      const keep = !metaNow.current && !owner.current && (hasInput(d) || d.saved?.length);
      if (keep) {
        locate();
        remember("", d);
        const key = storageKey("");
        startup.current = { key, at: typed.at(key) };
      }
      if ((!keep || prev.key !== startup.current.key) && prev.at !== undefined && typed.at(prev.key) === prev.at) {
        typed.delete(prev.key);
        if (!keep) {
          pending.current.delete("");
          startup.current = { key: prev.key, at: undefined };
        }
      }
    }
    setDraftState(d);
  };
  const restoreNew = () => {
    const drafts = unstarted.current;
    // A failed read can return typing to a previously empty New chat before Return.
    if (!drafts && !hasDrafts(draftNow.current)) return;
    unstarted.current = null;
    setDraft((d) => recover(d, drafts ?? []));
  };
  // Undo belongs to this wait. Once the answer arrives or he switches chats, a stale undo
  // could put a message back on its way without his asking again.
  const waitingSteps = useRef(new Set<() => void>());
  const endWait = () => {
    for (const forget of waitingSteps.current) forget();
    waitingSteps.current.clear();
  };
  /** Questions from ⌘K and the exercise note follow the composer's order, leaving its draft alone. */
  const ask = (turn: Omit<TutorTurn, "id" | "pointed">, page: Mention[] = [], id = turnId(), fromField = false) => {
    if (!opening.current && !draftNow.current.queued?.length && !now.current.some((t) => t.reply === undefined && !t.error)) {
      return sendNow(turn, page, id, fromField);
    }
    if (!opening.current && metaNow.current) owner.current = metaNow.current.id;
    // Give the turn its id now. Its saved form wins over a stale local copy after a quit.
    const next = { id, turn, page };
    setDraft((d) => ({
      ...(fromField ? { input: "", mentions: [], saved: d.saved } : d),
      queued: [...(d.queued ?? []), next],
    }));
  };
  /** Messages waiting on a reply in a chat he has left, by chat (F1208): each stays with its own chat, shows
   *  there again when he comes back, and goes there when its reply lands, never into the chat he moved to. */
  // A retry can be earlier than the chat’s last message. Track both so only its reply
  // can release the queue, and a new message from a second window cannot take it over.
  type Parked = { queued: Queued[]; after: string; last: string };
  const parked = useRef(new Map<string, Parked>());
  /** He leaves the chat on screen: a message waiting on its reply stays with it; one with nothing to wait for
   *  (the chat is still opening) is put back in the field. */
  const leave = () => {
    endWait();
    const id = metaNow.current?.id;
    const d = draftNow.current;
    const written = hasInput(d) || d.saved?.length;
    if (!owner.current && written) {
      if (id) remember(id, d);
      else unstarted.current = unsentDrafts(d);
    }
    if (owner.current || written) {
      owner.current = null;
      setDraft(() => ({ input: "", mentions: [], queued: d.queued }));
    }
    const q = d.queued;
    const pendingTurn = now.current.find((t) => t.reply === undefined && !t.error);
    const last = now.current.at(-1)?.id;
    if (!q || !id || !last || (!pendingTurn && q[0]?.editing === undefined)) return unqueue();
    const p = parked.current.get(id);
    parked.current.set(id, { queued: p ? [...p.queued, ...q] : q, after: pendingTurn?.id ?? last, last });
    setDraft(({ queued: _q, ...d }) => d);
  };
  const unqueue = () => {
    endWait();
    const { queued, ...d } = draftNow.current;
    if (!queued?.length) return;
    const next = recover(d, queued.map(unsent));
    // Cancelling a request on quit can reach here before the last save. The stored draft
    // already has the right order, including the earlier question still on its way to disk.
    // Moving a later question into the input is a screen change, not new typing.
    if (owner.current && sending.current.has(owner.current)) setDraftState((draftNow.current = next));
    else setDraft(() => next);
  };
  const now = useRef(turns);
  const update = (f: (t: TutorTurn[]) => TutorTurn[]) => setTurns((now.current = f(now.current)));
  // The chat on screen: its id (its first turn's) and name; null until he sends its first message.
  const [meta, setMetaState] = useState<{ id: string; title: string } | null>(null);
  const metaNow = useRef(meta);
  const setMeta = (m: { id: string; title: string } | null) => setMetaState((metaNow.current = m));
  // Turns whose reply is on its way in this run of the app (a turn saved with none was cut off by a quit).
  const flying = useRef(new Set<string>());
  // A second switch could show New chat even as a previous read took its questions.
  const [switching, setSwitching] = useState(false);
  // The picked chat owns a message sent during its read, even while the previous chat is on screen.
  const here = (chat: string) => metaNow.current?.id === chat && !opening.current;
  // One write at a time, in order, so a reply never lands under an older copy of its chat.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // Reads of a saved chat wait their turn too, so none reads a copy older than a write already asked for.
  const serial = <T,>(f: () => Promise<T>): Promise<T> => {
    const r = queue.current.then(f);
    queue.current = r.catch(() => {});
    return r;
  };
  const write = (f: () => Promise<unknown>) =>
    serial(f).then(
      () => true,
      (e) => {
        // Says what wasn't saved: beside a whole answer, the bare reason read as nothing lost (real-use round 14).
        notify(`Chat not saved: ${errorText(e)}`, "error");
        return false;
      },
    );
  // The chat on screen whose last save failed, by id: until a save of it lands, the screen holds its only copy.
  const unsaved = useRef<string | null>(null);
  const creating = useRef(new Set<string>());
  // A chat whose save was tried again on the way out and failed: a second ask to leave it leaves it, as he chose.
  const stuck = useRef<string | null>(null);
  const save = async (leaving = false) => {
    const m = metaNow.current;
    if (!m || !now.current.length) return;
    // He went on with the chat after the warning: the next leave warns again.
    if (!leaving) stuck.current = null;
    const chat = { ...m, carry: carryNow.current, turns: now.current.map(settled) };
    const ok = await write(() => oreWith(JSON.stringify(chat), "chat", "--set", "--merge"));
    if (ok && unsaved.current === m.id) unsaved.current = stuck.current = null;
    if (ok) {
      creating.current.delete(m.id);
      savedTurns(chat);
      unsavedChat.delete(m.id);
    } else (unsaved.current = m.id), unsavedChat.set({ ...chat, neverSaved: creating.current.has(m.id) });
  };
  // A turn with no reply or request in flight was cut off by a quit, even in a recovered chat.
  const showChat = (c: SavedChat) => {
    const landed = opening.current?.id === c.id ? opening.current.landed : undefined;
    update(() => c.turns.map((t) => {
      if (landed?.id === t.id) return { ...t, ...landed.result };
      return t.reply === undefined && !t.error && !flying.current.has(t.id) ? { ...t, error: "No reply came: Ore closed before it did." } : t;
    }));
    setCarry(c.carry ?? []);
    setMeta({ id: c.id, title: landed?.title ?? c.title });
  };
  // A chat whose save failed before the app closed is saved now, into the list of chats; if the write fails again
  // it stays kept for the next time.
  const replay = (key: string) => {
    for (const { neverSaved, ...c } of Object.values(unsavedChats.get(key) ?? {})) {
      // F1146: a lone follow-up can return at startup, but only with the conversation it is asking about.
      // Check after the merge. While that was running he could have started another question.
      const restore = (chat: SavedChat, error?: unknown) => {
        if (!neverSaved || !libraryRoot || key !== draftKey("chats") || metaNow.current || opening.current ||
            copying.current || hasDrafts(draftNow.current) || typed.get(draftKey(""))) return;
        const d = typed.get(draftKey(c.id));
        if (!d || !hasInput(d) || d.waiting?.length || d.saved?.length || chat.turns.some((t) => t.id === d.id)) return;
        if (error !== undefined) {
          creating.current.add(c.id);
          unsaved.current = c.id;
          notify(`Chat not saved: ${errorText(error)}`, "error");
        }
        showChat(chat);
        owner.current = c.id;
        setDraftState((draftNow.current = inBox(d)));
      };
      void serial(() => oreWith<SavedChat>(JSON.stringify(c), "chat", "--set", "--merge")).then(
        (saved) => { unsavedChat.delete(c.id, key); restore(saved); },
        (error) => restore(c, error),
      );
    }
  };
  // Older versions kept failed writes without a folder. Preserve the existing retry for those only.
  useEffect(() => replay("chats"), []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Before the chat on screen gives way to another: one whose save failed is saved again first, and stays on
   *  screen (with the error) if that fails too, so leaving it never loses it (Codex UX sweep 2). */
  const savedFirst = async () => {
    const id = metaNow.current?.id;
    if (!unsaved.current || unsaved.current !== id) return true;
    if (stuck.current === id) return true;
    await save(true);
    if (!unsaved.current) return true;
    stuck.current = id;
    notify("This chat isn’t saved. Leave it again to go without it, or keep it open and try later.", "error");
    return false;
  };
  /** A turn's change, in the chat on screen or, once he has moved on, in its own saved chat. */
  const patch = (chat: string, id: string, p: Partial<TutorTurn>, title?: string) => {
    if (metaNow.current?.id === chat) {
      update((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
      if (title) setMeta({ id: chat, title });
      if (!("partial" in p && p.partial !== undefined) && !p.searching && !p.searched && !p.looking) save();
      return;
    }
    if (p.partial !== undefined || p.searching || p.searched || p.looking) return;
    // The selected chat's read can finish before this result's write. Keep
    // the result with that read so it can resume the queue against the reply.
    if (opening.current?.id === chat && (p.reply !== undefined || p.error)) opening.current.landed = { id, result: p, title };
    void write(async () => {
      // Deleted while the reply was on its way: nothing to put it in.
      const read = await ore<TutorFile>("chat", chat).catch(() => null);
      if (!read) return;
      const { root: _root, ...c } = read; // where the library is, not part of the chat
      await oreWith(JSON.stringify({ ...c, ...(title ? { title } : {}), turns: c.turns.map((t) => (t.id === id ? settled({ ...t, ...p }) : t)) }), "chat", "--set", "--merge");
    });
  };
  // The @ context in effect (D128.3): the last message's own @s carry to later ones until he @s
  // something else, drops one (its chip's ×) or starts a new chat.
  const [carry, setCarryState] = useState<Mention[]>([]);
  const carryNow = useRef(carry);
  const setCarry = (m: Mention[]) => setCarryState((carryNow.current = m));
  const drop = (m: Mention) => {
    setCarry(carryNow.current.filter((x) => x.kind !== m.kind || x.id !== m.id));
    save();
  };
  const run = async (t: TutorTurn, before: TutorTurn[], chat = metaNow.current!.id) => {
    const first = !before.length;
    flying.current.add(t.id);
    // This run of the turn: Stop, or a Try again that starts another, makes it no longer the turn's own,
    // and whatever it still sends or returns is dropped.
    const job = `${t.id}.${++turnSeq}`;
    jobs.current.set(t.id, job);
    const mine = () => jobs.current.get(t.id) === job;
    // The steps of a worked answer he has shown are part of what the tutor said, so a follow-up ("why step
    // 2?") can lean on them; the ones still hidden aren't, so his own try at the next step is his (D142).
    const said = (x: TutorTurn) => [x.reply, ...(x.steps ?? []).slice(0, x.stepsShown ?? 1).map((s, i) => `${i + 1}. ${s}`)].join("\n\n");
    // A turn that set an exercise carries it, so the feedback judges against the card committed then (D158).
    const earlier = before.flatMap((x) => (x.reply ? [{ message: x.message, reply: said(x), ...(x.exercise ? { exercise: x.exercise } : {}), ...(x.files?.length ? { files: x.files } : {}) }] : []));
    // The reply as it is written lands on this turn (ChatGPT's streaming), so the first words show in a
    // second or two instead of the whole reply after five.
    const stop = await listen<{ stream?: string; reply?: string; searching?: boolean; looking?: { sections: string[]; library: boolean }; ai?: TutorTurn["ai"] }>("ore-progress", ({ payload: p }) => {
      // Who is answering, said first: a reply stopped part way is saved with it (F186).
      if (p.stream === t.id && mine() && p.ai) return void answering.current.set(t.id, p.ai);
      if (p.stream === t.id && mine() && p.reply !== undefined) pulse("tutor"); // words arriving: the mole's lamp follows them (D263)
      // It stopped to open a section or search his library first: the wait names it.
      if (p.stream === t.id && mine() && p.looking) return patch(chat, t.id, { looking: p.looking.sections.length ? `Reading ${p.looking.sections[0]}${p.looking.sections.length > 1 ? ` and ${p.looking.sections.length - 1} more` : ""}…` : "Searching your library…" });
      if (p.stream === t.id && mine()) patch(chat, t.id, p.reply !== undefined ? { partial: p.reply } : p.searching ? { searching: true } : { searching: false, searched: true, looking: undefined });
    }).catch(() => () => {});
    try {
      if (!mine()) return; // stopped before the run began
      const pointed = (t.pointed ?? []).map((m) => opt(m.kind, m.id));
      const history = earlier.length ? JSON.stringify(earlier) : null;
      const r = await oreJob<Reply & { title?: string }>(job, history, "tutor", t.message, ...(t.item ? [opt("item", t.item), ...(t.at ? [opt("at", t.at), ...(t.near !== undefined ? [opt("near", String(t.near))] : [])] : []), ...(t.readTo ? [opt("read-to", String(t.readTo))] : []), ...(t.selected ? [opt("selected", t.selected)] : [])] : []), ...pointed, ...(earlier.length ? [opt("earlier", "-")] : []), opt("chat", chat), ...(t.files?.length ? [opt("files", JSON.stringify(t.files))] : []), opt("stream", t.id));
      if (!mine()) return;
      // An empty or malformed reply is a failure, said as one with Try again, never a wait that doesn't end.
      if (typeof r?.reply !== "string" || !r.reply.trim()) throw new TypeError("The tutor gave no reply");
      jobs.current.delete(t.id);
      flying.current.delete(t.id);
      patch(chat, t.id, { reply: r.reply, citations: r.citations, general: r.general, hint: r.hint, exercise: r.exercise, card: r.card, steps: r.steps ?? [], marks: r.marks ?? [], ai: r.ai, error: undefined, partial: undefined, searching: undefined, looking: undefined }, first ? r.title?.trim() || undefined : undefined);
      advance(chat, { id: t.id, reply: r.reply });
    } catch (e) {
      if (!mine()) return;
      jobs.current.delete(t.id);
      flying.current.delete(t.id);
      patch(chat, t.id, { error: errorText(e, "answer that"), partial: undefined, searching: undefined, looking: undefined });
      if (here(chat)) unqueue();
    } finally {
      stop();
    }
  };
  /** Only a complete reply releases the next message, in the conversation it was sent to. */
  const advance = (chat: string, answered?: { id: string; reply: string }) => {
    const visible = here(chat);
    if (visible) endWait();
    const list = visible ? draftNow.current.queued : parked.current.get(chat)?.queued;
    if (!list?.length) return;
    const next = list[0]!;
    if (next.editing !== undefined) return;
    if (!visible) return answered && sendAway(chat, next, answered);
    sendingNow(chat, next);
    setDraft((d) => ({ ...d, queued: list.length > 1 ? list.slice(1) : undefined }));
    sendNow(next.turn, next.page, next.id);
  };
  const changeWaiting = (label: string, change: (all: Queued[]) => Queued[], undo: (all: Queued[]) => Queued[], removed = false) => {
    // These edits only change the device draft, synchronously. There is no library write for
    // change() to order. Keep the history handle until the reply lands or he leaves the chat.
    const apply = (f: typeof change) => {
      // History may already have queued Undo behind another write when endWait forgot this step.
      if (!waitingSteps.current.has(forget)) throw new Stale("The waiting questions have changed.");
      const next = f(draftNow.current.queued ?? []);
      if (next.length && metaNow.current && !opening.current) owner.current = metaNow.current.id;
      setDraft((d) => ({ ...d, queued: next.length ? next : undefined }));
    };
    const forget = notify(label, removed ? "info" : "quiet", async () => apply(undo), async () => apply(change));
    waitingSteps.current.add(forget);
    apply(change);
  };
  const moveWaiting = (id: string, over: string) => {
    const list = draftNow.current.queued ?? [];
    const from = list.findIndex((q) => q.id === id);
    const to = list.findIndex((q) => q.id === over);
    // A reply may have landed and sent either question while he was dragging.
    if (from < 0 || to < 0 || from === to) return;
    const move = (index: number) => (all: Queued[]) => {
      const at = all.findIndex((q) => q.id === id);
      return at < 0 ? all : arrayMove(all, at, index);
    };
    changeWaiting("Moved waiting message", move(to), move(from));
    resume();
  };
  const removeWaiting = (id: string) => {
    const list = draftNow.current.queued ?? [];
    const i = list.findIndex((q) => q.id === id);
    const q = list[i];
    if (!q) return;
    changeWaiting("Removed from queue", (all) => all.filter((x) => x.id !== id),
      (all) => [...all.slice(0, i), q, ...all.slice(i)], true);
    resume();
  };
  const editWaiting = (id: string, text: string) =>
    setDraft((d) => ({ ...d, queued: d.queued?.map((q) => q.id === id ? { ...q, editing: text } : q) }));
  const finishWaiting = (id: string, save: boolean) => {
    const q = draftNow.current.queued?.find((q) => q.id === id);
    if (q?.editing === undefined || (save && !q.editing.trim())) return;
    const message = save ? q.editing.trim() : q.turn.message;
    // Close this editor on Save. Undo and Redo follow the question through a move and
    // leave any newer typing in its editor alone.
    const revise = (turn: Queued["turn"]) => (all: Queued[]) => all.map((item) =>
      item.id === id ? { ...item, turn, editing: item === q ? undefined : item.editing } : item);
    const original = revise(q.turn);
    if (message === q.turn.message) {
      setDraft((d) => ({ ...d, queued: original(d.queued!) }));
    } else {
      const mentions = q.turn.mentions?.filter((m) => message.includes(`@${m.name}`));
      changeWaiting("Edited waiting message", revise({ ...q.turn, message, mentions }), original);
    }
    resume();
  };
  // The preceding reply may have landed while he was editing.
  const resume = () => {
    if (draftNow.current.queued?.[0]?.editing !== undefined) return;
    const chat = metaNow.current?.id;
    if (chat && !opening.current && !now.current.some((t) => t.reply === undefined && !t.error)) advance(chat);
  };
  /** Sends a message that waited in a chat he has left into that chat's saved file, and asks there. */
  const sendAway = (chat: string, q: Queued, answered: { id: string; reply: string }) =>
    void write(async () => {
      // A return to this chat (including a failed switch) or its deletion took the queue already.
      const wait = parked.current.get(chat);
      if (wait?.queued[0] !== q || wait.after !== answered.id) return;
      const list = wait.queued;
      // Leave every question in the device draft until we know this one is in the chat.
      // If either operation fails the next open will recover them as unsent.
      parked.current.delete(chat);
      const read = await ore<TutorFile>("chat", chat).catch(() => null);
      // A failed save of the answer would send a follow-up without the very reply it refers to.
      if (read?.turns.at(-1)?.id !== wait.last || read.turns.find((t) => t.id === wait.after)?.reply !== answered.reply) return;
      const { root: _root, ...c } = read;
      const carry = q.turn.mentions?.length ? q.turn.mentions : (c.carry ?? []);
      const pointed = pointedAt(carry, q.page);
      const t: TutorTurn = { ...q.turn, ...(pointed.length ? { pointed } : {}), id: q.id };
      await oreWith(JSON.stringify({ ...c, carry, turns: [...c.turns, t] }), "chat", "--set", "--merge");
      const rest = list.length > 1 ? list.slice(1) : undefined;
      if (rest) parked.current.set(chat, { queued: rest, after: t.id, last: t.id });
      const prior = pending.current.get(chat)?.value ?? typed.get(draftKey(chat));
      if (prior) remember(chat, { ...prior, queued: rest });
      void run(t, c.turns, chat);
    });
  /** Adds his message to the thread and asks. `page` is the page's own context beyond the @s (the skill page
   *  he is on, D191): it goes with this message only, never carried, and once even if he @s it too. */
  const sendNow = (turn: Omit<TutorTurn, "id" | "pointed">, page: Mention[], id: string, fromField = false) => {
    if (turn.mentions?.length) setCarry(turn.mentions);
    const pointed = pointedAt(carryNow.current, page);
    const t: TutorTurn = { ...turn, ...(pointed.length ? { pointed } : {}), id };
    const before = now.current;
    const first = !metaNow.current;
    if (first) {
      const chat = { id: t.id, title: firstLine(t.message) };
      creating.current.add(t.id);
      setMeta(chat);
      // Until this first write lands, even the chat id that owns the next drafts exists only here.
      // Restore the interrupted turn through the usual merge. Only Try again can ask it again.
      unsavedChat.set({ ...chat, carry: carryNow.current, turns: [t], neverSaved: true });
      // A saved chat tells us the library folder. A brand-new one hasn't read any chat yet.
      locate();
    }
    update((ts) => [...ts, t]);
    if (fromField) {
      if (!first) sendingNow(metaNow.current!.id, { id, turn, page });
      setDraft((d) => ({ input: "", mentions: [], queued: d.queued, saved: d.saved }));
    }
    const saved = save();
    // A slow settings read is as risky as a failed one if he closes Ore. Once saved, this
    // chat also knows the folder. Never let a late result override a newer chat or attachment.
    if (first && !libraryRoot) void saved.then(async () => {
      if (libraryRoot) return;
      const { root } = await ore<OpenedChat>("chat", t.id);
      if (!libraryRoot) foundLibrary(root);
    }).catch(() => {});
    void run(t, before);
  };
  /** Stops the reply being written (ChatGPT's and Claude's Stop): the words so far stay as the reply, with
   *  none it says Stopped and offers Try again. The turn settles now; the cancelled run's end is ignored. */
  const jobs = useRef(new Map<string, string>());
  /** Who is writing each reply in flight, as its stream said. */
  const answering = useRef(new Map<string, NonNullable<TutorTurn["ai"]>>());
  const stop = () => {
    const chat = metaNow.current?.id;
    const t = now.current.find((x) => x.reply === undefined && !x.error);
    if (!chat || !t) return;
    // A waiting turn always settles, even one whose run has already ended without settling it.
    const job = jobs.current.get(t.id);
    jobs.current.delete(t.id);
    flying.current.delete(t.id);
    if (job) void cancelOre(job);
    const said = t.partial?.replace(CUT_MARKS, "").trim();
    const ai = answering.current.get(t.id);
    patch(chat, t.id, { ...(said ? { reply: said, citations: [], steps: [], marks: [], ...(ai ? { ai } : {}) } : { error: "Stopped." }), stopped: true, partial: undefined, searching: undefined, looking: undefined });
    if (!opening.current) unqueue();
  };
  /** Asks a turn again: Try again after a failure, Try another reply, or his message edited (`edited`). A
   *  reply it already had is kept as a version he can flip back to (D201); a failure is replaced. */
  const retry = (id: string, edited?: string) => {
    const i = now.current.findIndex((t) => t.id === id);
    if (i < 0) return;
    const t = askAgain(now.current[i]!, edited);
    update((ts) => ts.map((x) => (x.id === id ? t : x)));
    save();
    void run(t, now.current.slice(0, i));
  };
  /** Shows another version of a turn (D201). */
  const version = (id: string, i: number) => {
    update((ts) => ts.map((x) => (x.id === id ? flip(x, i) : x)));
    save();
  };
  const showSteps = (id: string, stepsShown: number) => {
    const chat = metaNow.current;
    if (chat) patch(chat.id, id, { stepsShown });
  };
  /** Keeps the reply's card on the source it cites first (else the one he asked about); ⌘Z retires it. */
  const keep = async (id: string) => {
    const t = now.current.find((x) => x.id === id);
    const item = firstSource(t?.citations) ?? t?.item;
    if (!t?.card || !t.ai || !item || t.kept) return;
    const chat = metaNow.current!.id;
    const mark = (kept: string | undefined) => patch(chat, id, { kept });
    mark("adding");
    try {
      const citations = t.citations?.filter((c) => "item" in c) ?? [];
      const c = await ore<{ id: string }>("tutor-card", item, opt("card", JSON.stringify(t.card)), opt("ai", JSON.stringify(t.ai)), opt("citations", JSON.stringify(citations)));
      mark(c.id);
      notify(
        "Exercise added",
        "quiet",
        () => ore("card", "retire", c.id).then(() => mark(undefined)),
        () => ore("card", "restore", c.id, "--state=draft").then(() => mark(c.id)),
      );
    } catch (e) {
      mark(undefined);
      notify(errorText(e, "add that exercise"), "error");
    }
  };
  /** Puts words he selected in a reply into the note of the source it is about, as a quote under "From the
   *  tutor" (D164); ⌘Z puts the note back as it was, keeping anything he has written since. The open
   *  note's editor saves its draft first, then shows the file (ore:note-written, as Diagram.tsx does). */
  const quote = async (item: string, text: string) => {
    const lines = text.trim().split(/\n+/).map((l) => `> ${l.trim()}`).join("\n>\n");
    const written = () => window.dispatchEvent(new CustomEvent("ore:note-written", { detail: item }));
    try {
      const before = (await ore<{ text: string }>("notes", item)).text;
      const after = (await ore<{ text: string }>("notes", item, opt("append", lines), opt("heading", "From the tutor"))).text;
      written();
      if (after === before) return notify("Already in your note", "info");
      notify(
        "Added to your note",
        "info",
        // A failed write puts the step back and says why (history.ts).
        // On stdin, as every note save: a long note's text is past what arguments hold (F929).
        () => oreWith(JSON.stringify({ set: before, base: after }), "notes", item, "--stdin").then(written),
        () => ore("notes", item, opt("append", lines), opt("heading", "From the tutor")).then(written),
      );
    } catch (e) {
      notify(errorText(e, "add that to your note"), "error");
    }
  };
  /** A new chat, even while one is thinking (its reply lands in its own saved chat). */
  const fresh = async () => {
    // A message sent while the save was tried again stays on screen: he went on with this chat.
    const n = now.current.length;
    setSwitching(true);
    try {
      if ((await savedFirst()) && now.current.length === n && !copying.current) clear();
    } finally {
      setSwitching(false);
    }
  };
  const clear = () => {
    // Left unsaved by his own second ask: it is not brought back at the next launch.
    if (unsaved.current) unsavedChat.delete(unsaved.current);
    unsaved.current = null;
    stuck.current = null;
    leave();
    update(() => []);
    setCarry([]);
    setMeta(null);
    setDraft((d) => ({ ...d, cases: undefined }));
    restoreNew();
  };
  /** Opens a saved chat where he left it, with its @ context. A turn saved with no reply, and none on its
   *  way, was cut off by a quit: it says so and offers Try again. */
  const open = async (id: string) => {
    if (metaNow.current?.id === id) return;
    setSwitching(true);
    leave();
    // A message he sends while it opens (or while the chat he leaves is saved first) waits on screen, and goes
    // into the opened chat after its turns, never into a chat of its own that the opened one then covers; if the
    // chat can't be opened it goes back in the field (F984).
    const wait = (opening.current = { id });
    if (libraryRoot) restoreRead(id);
    else locate();
    let ok = false;
    try {
      // Until the chosen chat is open, even a failed save of the old one must give his message back.
      if (!(await savedFirst())) return;
      if (unsaved.current) unsavedChat.delete(unsaved.current); // left unsaved by his second ask
      const c = await serial(() => ore<TutorFile>("chat", id));
      if (c.root) foundLibrary(c.root);
      showChat(c);
      setDraft((d) => ({ ...d, cases: undefined }));
      ok = true;
    } catch (e) {
      notify(errorText(e, "open that chat"), "error");
    } finally {
      if (opening.current === wait) {
        setSwitching(false);
        settle(ok);
      }
    }
  };
  /** A message he left waiting in the chat now on screen (opened, or kept when leaving it failed) waits here again,
   *  ahead of one sent while it opened; if its reply ended without one (failed, or cut off by a quit), it is back
   *  in the field, as a stopped reply's is. */
  const comeBack = () => {
    const id = metaNow.current?.id;
    if (!id) return restoreNew();
    const p = parked.current.get(id);
    parked.current.delete(id);
    const prior = typed.get(draftKey(id));
    // Even a chat with no earlier draft can have typing from the wait while it opened.
    if (!prior && !p && !hasDrafts(draftNow.current)) return;
    owner.current = id;
    setDraft((d) => {
      const stillUnsent = (q: Input) => !now.current.some((t) => t.id === q.id);
      const saved = prior?.saved?.filter(stillUnsent);
      const input = prior && hasInput(prior) && stillUnsent(prior) ? [inBox(prior)] : [];
      const next = recover({ ...d, saved: [...(d.saved ?? []), ...(saved ?? [])] }, input);
      const after = p && now.current.find((t) => t.id === p.after);
      const result = opening.current?.id === id ? opening.current.landed?.result : undefined;
      const interrupted = after?.error || after?.stopped || result?.error || result?.stopped;
      if (p && after && !interrupted && now.current.at(-1)?.id === p.last) {
        return { ...next, queued: [...p.queued, ...(next.queued ?? [])] };
      }
      const waiting = (p?.queued.map(unsent) ?? prior?.waiting ?? []).filter(stillUnsent);
      // Questions added during the read depended on the same answer. A failed
      // reply puts them back after the earlier questions, never on their way.
      if (interrupted && next.queued?.length) {
        const { queued, ...rest } = next;
        return recover(rest, [...waiting, ...queued.map(unsent)]);
      }
      // He may have sent the first interrupted question, leaving only saved drafts.
      if (!waiting.length && !hasInput(next) && next.saved?.length) return recover({ ...next, saved: [] }, next.saved);
      return recover(next, waiting);
    });
  };
  /** The open is done: what he sent meanwhile goes now, or, with a reply still on its way in the opened chat, when
   *  it lands (as any queued message); a chat that didn't open puts it back in the field. */
  const settle = (ok: boolean) => {
    const wait = opening.current!;
    wait.done = true;
    // A failed read gives the new message back before the previous chat resumes its own queue.
    if (!ok) unqueue();
    comeBack();
    opening.current = null;
    if (wait.at !== undefined) {
      const key = draftKey(duringRead(wait.id));
      if (typed.at(key) === wait.at) typed.delete(key);
      pending.current.delete(duringRead(wait.id));
    }
    resume();
  };
  /** Deletes a saved chat; Undo puts it back where it was in the list (and on screen, if it was open). */
  const remove = async (id: string) => {
    // Off the screen first, so a reply landing meanwhile can't save it back.
    const wasOpen = metaNow.current?.id === id;
    parked.current.delete(id);
    if (wasOpen) unqueue(), clear();
    try {
      // Out until it lands: its Undo step exists only then, and ⌘Z pressed meanwhile waits for it, where it was
      // dropped and the chat stayed deleted (real-use round 11).
      const c = await whileOut(serial(() => ore<SavedChat>("chat", id, "--delete")));
      notify(
        "Chat deleted",
        "info",
        () => serial(() => oreWith(JSON.stringify(c), "chat", "--set", "--keep-time")).then(() => (wasOpen && !now.current.length ? open(id) : undefined)),
        () => serial(() => ore("chat", id, "--delete")).then(() => (metaNow.current?.id === id ? clear() : undefined)),
      );
    } catch (e) {
      notify(errorText(e, "delete that chat"), "error");
    }
  };
  /** Copies files into the library for the message he is writing (D189): paths (picked, or copied in Finder)
   *  or pasted bytes. One the tutor can't read is refused with the reason; at most four a message. */
  const [attaching, setAttaching] = useState(0);
  const attachmentQueue = useId();
  type Attachment = string | { name: string; data: string };
  const attach = async (read: () => Promise<Attachment[]>, place: Place) => {
    // The file belongs to this message from the paste or picker, before the first byte is read.
    setAttaching(++copying.current);
    try {
      // Read the clipboard now, before it changes. Check the limit and copy in paste order,
      // even when the next read finishes first or the last slot is still being filled.
      const files = read().catch((e) => {
        notify(errorText(e, "attach that"), "error");
        return [];
      });
      await inOrder(attachmentQueue, async () => attachEach(await files, place));
    } finally {
      setAttaching(--copying.current);
    }
  };
  const attachEach = async (from: Attachment[], place: Place) => {
    for (const f of from) {
      if ((draftNow.current.files?.length ?? 0) >= MAX_FILES) return notify(FILE_LIMIT, "info");
      try {
        const r = typeof f === "string" ? await ore<AttachedFile>("chat", opt("attach", f)) : await oreWith<AttachedFile>(f.data, "chat", "--attach", "-", opt("name", f.name));
        foundLibrary(r.root);
        const file = { name: r.name, path: r.path, kind: r.kind };
        setDraft((d) => (d.files?.some((x) => x.path === file.path) ? d : { ...d, typingAt: d.typingAt ?? place, files: [...(d.files ?? []), file] }));
      } catch (e) {
        notify(errorText(e, "attach that"), "error");
      }
    }
  };
  /** A web page a reply cites, in his browser. */
  const openLink = (url: string) => void openUrl(url).catch((e) => notify(`Couldn’t open the link: ${errorText(e)}`, "error"));
  return { turns, draft, setDraft, carry, drop, ask, editWaiting, finishWaiting, removeWaiting, moveWaiting, stop, retry, version, showSteps, attach, attaching: attaching > 0, canSwitch: !switching && !attaching, say: notify, keep, quote, fresh, open, remove, current: meta, openLink };
}

/** Starters for an empty chat, so he sees what it does (NotebookLM's suggested questions). */
const STARTERS_READING: [string, Icon][] = [["Explain this simply", TextAlignLeft], ["Give me an example", Quotes], ["Practice", PencilSimple]];
const STARTERS: [string, Icon][] = [["What have I been learning?", Stack], ["Explain something I saved", BookOpen], ["Practice", PencilSimple]];

/** The tutor (D128): a chat docked at the window's right, like Notion AI's and Linear's Ask panels,
 *  opened from the bubble at the bottom right or ⌘J. It sees the source he is reading (the chip over
 *  the field, removable) and what he @-mentions, answers from his sources with numbered citations that open the passage
 *  (the panel stays), says when an answer is from general knowledge, and gives hints, not answers, on
 *  practice. It floats over the bottom right corner (Notion AI's default) or docks at the right in the
 *  side panel's place; the header switches, and the choice is remembered. The thread lives in App, so
 *  it survives navigation; + starts a new one. */
export function Tutor({ docked, onFit, chat, reading, selection, onTakeSelection, skillPage, sources, skills, onOpen, onClose, onQuiz, onWrite }: {
  chat: TutorChat;
  /** Write an exercise's answer in the note of the source it was asked about, the source hidden (D128.6). */
  onWrite: (exercise: { heading: string; prompts: string[] }, source: { id: string; title: string }) => void;
  /** Quiz me: Review on his due cards in these skills (none: all of them). */
  onQuiz: (skills: string[]) => void;
  /** Docked at the right, in the side panel's place; else floating over the bottom right corner. */
  docked: boolean;
  onFit: () => void;
  /** What @ can point at. */
  sources: { id: string; title: string }[];
  skills: { id: string; name: string; icon?: string; color?: SkillColor | "" }[];
  /** The source on screen, if any. */
  reading: { id: string; title: string; skills: string[] } | null;
  /** A Reader selection the field has not taken yet (D380). */
  selection: string | null;
  onTakeSelection: () => void;
  /** The skill whose page is on screen, if any (no source is open then). */
  skillPage: string | null;
  onOpen: (item: string, at: string) => void;
  onClose: () => void;
}) {
  const { turns, draft: { input, mentions, files = [], cases: caseDraft, place, typingAt }, setDraft, carry } = chat;
  // The page on screen is the context (Notion AI): the open source, else the skill whose page it is. He can
  // take it out (the chip's ×): it stays out for that page while the tutor is open, and another page has its own.
  const onPage = reading ? `item:${reading.id}` : skillPage ? `skill:${skillPage}` : null;
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set());
  // A removed chip must also leave the saved copy of his typing, even if he never types another key.
  const updateContext = (next: Place) =>
    setDraft((d) => d.place ? { ...d, place: next } : { ...d, typingAt: next });
  const drop = () => {
    updateContext({});
    if (!place && onPage) setDropped((d) => new Set(d).add(onPage));
  };
  const kept = !place && !!onPage && !dropped.has(onPage);
  const context = place?.item ? { id: place.item, title: place.title, skills: place.item === reading?.id ? reading.skills : [] } : reading && kept ? reading : null;
  // The Reader offers its selection until it reaches the field. Then the draft owns it, even
  // if he closes Tutor. A switch or a new message cannot take it again from the same popup.
  const held = typingAt && typingAt.item === context?.id ? typingAt.selected : null;
  const selected = place ? place.selected : context ? selection ?? held : null;
  const hold = () => {
    if (!selection) return;
    onTakeSelection();
    if (context && !place && selection !== held) updateContext(where());
  };
  const skill = place?.scope?.id ?? (!reading && kept ? skillPage : null);
  const pageSkill = skill ? skills.find((k) => k.id === skill) : undefined;
  const scope: Mention | undefined = place?.scope ?? (pageSkill ? { kind: "skill", id: pageSkill.id, name: pageSkill.name } : undefined);
  const where = (): Place => {
    if (place) return place;
    if (!context) return { scope };
    const at = readingAt(), readTo = Number(load(`ore.read.${context.id}`));
    return { item: context.id, title: context.title, ...(at ? { at, near: +readingNear().toFixed(3) } : {}), ...(readTo ? { readTo } : {}), ...(selected ? { selected } : {}) };
  };
  const setInput = (text: string) => setDraft((d) => {
    // Measure the section when the source or selection changes, not at every keystroke.
    const at = d.typingAt;
    const changed = !at || at.item !== context?.id || at.scope?.id !== scope?.id || at.selected !== (selected ?? undefined);
    const typingAt = !place && changed ? where() : at;
    return { ...d, input: text, typingAt };
  });
  // @-mentions (Claude's and ChatGPT's @): the name goes into the text, and each one still written
  // there when he sends points the tutor at it.
  const [at, setAt] = useState<{ query: string; start: number } | null>(null);
  const [pick, setPick] = useState(0);
  // Where the caret goes once a picked @name is in the text: set before the next key lands, so typing
  // straight on never splits the name.
  const caretAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caretAt.current === null) return;
    field.current?.setSelectionRange(caretAt.current, caretAt.current);
    caretAt.current = null;
  }, [input]);
  // Quiz me's scope: the skills he @-mentioned in what he is typing, else those still in effect, else the open source's.
  const typedSkills = mentions.filter((m) => m.kind === "skill" && input.includes(`@${m.name}`)).map((m) => m.id);
  const carriedSkills = carry.filter((m) => m.kind === "skill").map((m) => m.id);
  const quizSkills = typedSkills.length ? typedSkills : carriedSkills.length ? carriedSkills : (context?.skills ?? (scope ? [scope.id] : []));
  const matches = at ? mentionMatches(at.query, sources, skills, mentions.filter((m) => input.includes(`@${m.name}`))) : [];
  // Focus stays in the multiline field. The highlighted suggestion is also the one it announces and inserts.
  const mentionList = useId();
  const active = matches[pick] ? pick : 0;
  const optionId = (i: number) => `${mentionList}-${i}`;
  // A tray or a short window can leave fewer than eight rows. Keep the active
  // suggestion visible without moving the transcript or the source behind it.
  const pickedId = matches.length ? optionId(active) : undefined;
  useLayoutEffect(() => {
    if (!pickedId) return;
    const item = document.getElementById(pickedId);
    const menu = item?.parentElement;
    if (!item || !menu) return;
    const top = item.offsetTop;
    menu.scrollTop = Math.max(top + item.offsetHeight - menu.clientHeight, Math.min(menu.scrollTop, top));
  }, [pickedId, matches.length]);
  const field = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  /** The log follows the end only while he is at it (ChatGPT, Claude): scrolled up to reread, a reply grows
   *  below without moving what he is reading. `end` is the log's height when he was last at its end, so a
   *  reply that just grew it still finds him there; `force` follows the next change whatever (he sent). */
  const end = useRef(0);
  const force = useRef(true);
  const following = useRef(true);
  /** Something new landed below while he was scrolled up: the pill that takes him there. */
  const [below, setBelow] = useState(false);
  const toEnd = () => {
    const el = log.current;
    following.current = true;
    if (el) end.current = el.scrollTop = el.scrollHeight;
    setBelow(false);
  };
  const busy = turns.some((t) => t.reply === undefined && !t.error);
  const waits = busy || !!chat.draft.queued?.length;
  /** His last message while he edits it (D201): the text in its field. */
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const lastTurn = turns[turns.length - 1];
  const caseAnswers = lastTurn?.exercise?.cases?.length === 2 && caseDraft?.turn === lastTurn.id
    ? caseDraft.said.map((answer) => answer.trim()) : [];
  const [caseA, caseB] = caseAnswers;
  const caseAnswer = caseA && caseB ? `A: ${caseA}\nB: ${caseB}` : "";
  // The newest reply typed out at a steady pace (D321): the model sends words in clumps, and a
  // Codex reply comes whole, so the words on screen run on their own clock, never more than LAG behind.
  // Its [n] markers wait for the citations, which come with the whole reply; Stop shows what was sent.
  const sent = !lastTurn || lastTurn.error ? "" : (lastTurn.reply ?? lastTurn.partial ?? "").replace(CUT_MARKS, "");
  const steady = useSteady(lastTurn?.id, sent, !!lastTurn && lastTurn.reply === undefined && !lastTurn.error);
  const typing = (t: TutorTurn) => t.id === lastTurn?.id && !t.error && !t.stopped && (t.reply === undefined || !steady.caught);
  const editField = useRef<HTMLTextAreaElement>(null);
  const editingId = editing?.id;
  useEffect(() => {
    const el = editField.current;
    if (!editingId || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editingId]);
  const edit = () => !busy && lastTurn && setEditing({ id: lastTurn.id, text: lastTurn.message });
  const editDone = (sendIt: boolean) => {
    const e = editing;
    setEditing(null);
    field.current?.focus();
    if (!sendIt || !e) return;
    const text = e.text.trim();
    if (text && text !== lastTurn?.message) chat.retry(e.id, text);
  };
  /** Words he selected in one reply, and where to show what he can do with them (D164, Linear's and assistant-ui's quote toolbar). */
  const [picked, setPicked] = useState<{ turn: string; text: string; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    const read = () => {
      const sel = document.getSelection();
      const el = log.current;
      const range = sel && !sel.isCollapsed && sel.rangeCount ? sel.getRangeAt(0) : null;
      const reply = range && (range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)?.closest<HTMLElement>("[data-reply]");
      const text = sel?.toString().trim() ?? "";
      if (!el || !range || !reply || !el.contains(reply) || !text) return setPicked(null);
      const r = range.getBoundingClientRect(), box = el.getBoundingClientRect();
      // Above the words, as the reader's popup sits; below them when the log's top would clip it.
      const below = r.top - box.top < 40;
      setPicked({ turn: reply.dataset.reply!, text, below, x: Math.max(70, Math.min(r.left + r.width / 2 - box.left, box.width - 70)), y: (below ? r.bottom : r.top) - box.top + el.scrollTop });
    };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, []);
  /** The point of an exercise's feedback under the pointer or focus: its words are underlined in his answer (D162). */
  const [lit, setLit] = useState<{ turn: string; quote: string } | null>(null);
  const { width, dragging, divider } = useSideWidth("ore.tutorwidth", 380, 300);

  /** Opening a draft trades its place with any unsent work. It never enters the sending queue. */
  const openDraft = (id: string) => {
    setDraft((d) => {
      const selected = d.saved?.find((q) => q.id === id);
      if (!selected) return d;
      const prior = hasInput(d) ? [{ ...inBox(d), place: d.place ?? d.typingAt ?? where() }] : [];
      return { ...d, ...inBox(selected), typingAt: undefined, saved: d.saved?.flatMap((q) => q.id === id ? prior : [q]) };
    });
    setAt(null);
    field.current?.focus();
  };
  /** `typed`: the message is what is in the box, so the box empties; a starter or Show me leaves his draft. */
  const send = (text: string, typed = false) => {
    const message = text.trim();
    // A file still being copied in goes with this message, so sending waits for it.
    // While a reply is being written, what he types waits and goes when it lands; a starter or a chip does not queue.
    if (!message || (waits && !typed) || chat.attaching) return;
    // Several interrupted messages can have more attachments together than one can send (D189).
    if (typed && files.length > MAX_FILES) return chat.say(FILE_LIMIT, "info");
    const pointed = mentions.filter((m, i) => message.includes(`@${m.name}`) && mentions.findIndex((x) => x.kind === m.kind && x.id === m.id) === i);
    // A queued send scrolls now, below. Don't pull him back a second time if he scrolls up before the reply.
    force.current = !waits;
    // What he attached goes with the message he typed, not with a starter or a chip's canned one.
    const { scope: page, selected: words, ...source } = where();
    const turn = { message, ...source, ...(words && typed ? { selected: words } : {}), ...(pointed.length ? { mentions: pointed } : {}), ...(typed && files.length ? { files } : {}) };
    const id = typed ? chat.draft.id : undefined;
    chat.ask(turn, page ? [page] : [], id, typed);
    if (waits) requestAnimationFrame(toEnd);
    setAt(null);
    field.current?.focus();
  };
  const sendCases = () => send(caseAnswer);

  /** The @word the caret is in, if any. */
  const track = (text: string, caret: number) => {
    const m = /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, caret));
    const next = m ? { query: m[1]!, start: caret - m[1]!.length - 1 } : null;
    // Replacing the text can deliver onSelect with the next arrow. The same caret and
    // query must not reset the choice he just made.
    if (at && next && at.start === next.start && at.query === next.query) return;
    setAt(next);
    setPick(0);
  };
  const choose = (m: Mention) => {
    if (!at) return;
    const word = `@${m.name} `;
    const text = input.slice(0, at.start) + word + input.slice(at.start + 1 + at.query.length).replace(/^ /, "");
    setDraft((d) => ({ ...d, input: text, mentions: [...d.mentions, m] }));
    setAt(null);
    caretAt.current = at.start + word.length;
  };

  useEffect(() => {
    field.current?.focus();
  }, []);
  // Window-fixed controls at the top right (the reader's side panel toggle) move left of the panel.
  useEffect(() => {
    if (!docked) return;
    document.documentElement.style.setProperty("--tutor-w", `${width}px`);
    return () => void document.documentElement.style.removeProperty("--tutor-w");
  }, [width, docked]);
  // Only the log scrolls, never the page under a floating tutor.
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    const atEnd = force.current || !turns.length || el.scrollTop + el.clientHeight >= end.current - 24;
    force.current = false;
    if (atEnd) toEnd();
    else if (el.scrollHeight > end.current + 1) setBelow(true); // grew below him, not a change higher up (+ Card)
  }, [turns, steady.shown]);

  // A taller tray or input can hide the last line without changing the conversation.
  // Keep following only if he was at the bottom before the log shrank.
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(() => { if (following.current) toEnd(); });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  // The reply he was waiting for lands in the chat he is looking at: the mole hops for it (a jolt for an error).
  // Followed by its turn, so opening another chat mid-reply, or a turn that is taken away, is not a landing.
  const [landed, setLanded] = useState<{ id: string; failed: boolean } | null>(null);
  const pending = turns.find((t) => t.reply === undefined && !t.error)?.id;
  const waited = useRef(pending);
  useEffect(() => {
    const t = turns.find((x) => x.id === waited.current);
    if (t && t.id !== pending && !t.stopped) setLanded({ id: t.id, failed: !!t.error });
    waited.current = pending;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);
  // ⌘. stops the reply, from anywhere in the app while the chat is open (the Mac's own cancel key).
  useEffect(() => {
    if (!busy) return;
    const key = (e: KeyboardEvent) => { if (is(e, "tutor-stop")) { e.preventDefault(); chat.stop(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (t: TutorTurn) => {
    // Without the [n] markers of its sources (the pills), and only those: `arr[0]` in a reply stays.
    const cited = new Set((t.citations ?? []).map((c) => String(c.n)));
    const text = [t.reply, ...(t.steps ?? []).map((x, i) => `${i + 1}. ${x}`)].join("\n\n").replace(/\s?\[(\d+)\](?!\()/g, (m, n: string) => (cited.has(n) ? "" : m));
    void navigator.clipboard.writeText(text).then(() => { setCopied(t.id); setTimeout(() => setCopied((c) => (c === t.id ? null : c)), 1500); }, (e) => chat.say(errorText(e, "copy that"), "error"));
  };
  const pickFiles = async () => {
    await chat.attach(async () => {
      const picked = await openDialog({ multiple: true, directory: false, filters: [{ name: "Images, PDFs and text", extensions: ATTACH_EXTS }] });
      return picked ? (Array.isArray(picked) ? picked : [picked]) : [];
    }, where());
    field.current?.focus();
  };
  /** A paste that carries files: ones copied in Finder come by path from the pasteboard; a copied picture
   *  (a screenshot) has only its bytes. Text pastes as text. */
  const pasteFiles = (e: React.ClipboardEvent) => {
    if (!pastesFiles(e.clipboardData)) return;
    e.preventDefault();
    const blobs = [...e.clipboardData.files];
    void chat.attach(async () => {
      const paths = (await copiedFiles()).flatMap((x) => (x.kind === "file" ? [x.path] : []));
      if (paths.length) return paths;
      const read = (b: File) => new Promise<{ name: string; data: string }>((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok({ name: b.name && b.name !== "image.png" ? b.name : `Pasted image.${(b.type.split("/")[1] ?? "png").replace("jpeg", "jpg")}`, data: String(r.result).split(",")[1] ?? "" });
        r.onerror = () => no(r.error);
        r.readAsDataURL(b);
      });
      return Promise.all(blobs.map(read));
    }, where());
  };
  // The skill page's chip stands for an @ of the same skill too, so it shows once and its × takes out both.
  const carried = carry.filter((m) => !(scope && m.kind === "skill" && m.id === scope.id));
  const chips = (context || scope || !!carry.length || !!files.length) && (
    <div className="tutor-chips">
      {context && (
        <span className="tutor-chip tutor-source">
          <span className="tutor-chip-title">{context.title}</span>
          <Hint text="Leave this source out">
            <button aria-label={`Leave “${context.title}” out`} onClick={() => { drop(); field.current?.focus(); }}>
              <X size={10} aria-hidden="true" />
            </button>
          </Hint>
        </span>
      )}
      {selected && (
        <span className="tutor-chip tutor-quote">
          <Quotes size={14} aria-hidden="true" />
          <Hint text={selected.length > 200 ? `${selected.slice(0, 200).trimEnd()}…` : selected} side="top" through>
            <span className="tutor-chip-title">{selected}</span>
          </Hint>
          <Hint text="Leave the selected words out">
            <button aria-label="Leave the selected words out" onClick={() => {
              updateContext({ ...where(), selected: undefined });
              field.current?.focus();
            }}>
              <X size={10} aria-hidden="true" />
            </button>
          </Hint>
        </span>
      )}
      {scope && pageSkill && (
        <span className="tutor-chip">
          <SkillIcon icon={pageSkill.icon} color={pageSkill.color} dot className="palette-icon" />
          <span className="tutor-chip-title">{scope.name}</span>
          <Hint text="Leave this skill out">
            <button aria-label={`Leave “${scope.name}” out`} onClick={() => { drop(); if (carried.length !== carry.length) chat.drop(scope); field.current?.focus(); }}>
              <X size={10} aria-hidden="true" />
            </button>
          </Hint>
        </span>
      )}
      {files.map((x) => (
        <span key={x.path} className="tutor-chip">
          <FileIcon kind={x.kind} />
          <span className="tutor-chip-title">{x.name}</span>
          <Hint text="Remove this file">
            <button aria-label={`Remove “${x.name}”`} onClick={() => { setDraft((d) => ({ ...d, files: d.files?.filter((y) => y.path !== x.path) })); field.current?.focus(); }}>
              <X size={10} aria-hidden="true" />
            </button>
          </Hint>
        </span>
      ))}
      {carried.map((m) => (
        <span key={m.kind + m.id} className="tutor-chip">
          <span className="tutor-chip-title">@{m.name}</span>
          <Hint text={m.kind === "skill" ? "Leave this skill out" : "Leave this source out"}>
            <button aria-label={`Leave “${m.name}” out`} onClick={() => { chat.drop(m); field.current?.focus(); }}>
              <X size={10} aria-hidden="true" />
            </button>
          </Hint>
        </span>
      ))}
    </div>
  );
  return (
    <aside
      className={`tutor${docked ? "" : " float"}${dragging ? " dragging" : ""}`}
      aria-label="Tutor"
      style={docked ? { width } : undefined}
      // A press in the message box clears the source's selection before its click lands: the words are held first,
      // so the quote's × is still there to be clicked, and what it leaves out stays out (F983).
      // A press elsewhere (a reply's text, a menu) leaves them unheld, as before.
      onPointerDownCapture={(e) => selection && (e.target as Element).closest(".ask-input") && hold()}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // An Esc something in the tutor took (a citation's list, a menu) ends here too: it went on to the source
        // behind, which closed on the same press.
        e.stopPropagation();
        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || escTaken(e.nativeEvent)) return;
        e.preventDefault();
        onClose();
      }}
    >
      {docked && (
        <Hint text="Drag to resize · double-click to reset" side="left">
          <div className="divider" role="separator" aria-orientation="vertical" aria-label="Resize the tutor" {...divider} />
        </Hint>
      )}
      <ChatList chat={chat} onPicked={() => field.current?.focus()} />
      <div className="tutor-head">
        <Hint text={quizSkills.length ? `Review your due exercises in ${quizSkills.map((s) => skills.find((k) => k.id === s)?.name ?? s).join(", ")}` : "Review your due exercises"}>
          <button className="tutor-quiz" onClick={() => onQuiz(quizSkills)}>Quiz me</button>
        </Hint>
        <Hint text="New chat">
          <button className="icon-btn" aria-label="New chat" disabled={!turns.length || !chat.canSwitch} onClick={() => { void chat.fresh(); field.current?.focus(); }}>
            <Plus size={14} aria-hidden="true" />
          </button>
        </Hint>
        <Hint text={docked ? "Float over the page" : "Dock to the side"}>
          <button className="icon-btn" aria-label={docked ? "Float over the page" : "Dock to the side"} onClick={() => { onFit(); field.current?.focus(); }}>
            {docked ? <Square size={14} aria-hidden="true" /> : <SidebarRight size={14} aria-hidden="true" />}
          </button>
        </Hint>
        <Hint text="Close" keys="tutor">
          <button className="icon-btn" aria-label="Close the tutor" onClick={onClose}>
            <X size={14} aria-hidden="true" />
          </button>
        </Hint>
      </div>
      <div
        className="tutor-turns"
        aria-live="polite"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) toEnd();
          else following.current = false;
        }}
      >
        {turns.length === 0 && (
          <div className="tutor-starters">
            {(context ? STARTERS_READING : STARTERS).map(([s, Glyph]) => (
              <button key={s} className="menu-item" onClick={() => send(s)}><Glyph size={14} aria-hidden="true" />{s}</button>
            ))}
          </div>
        )}
        {turns.map((t, i) => {
          const last = i === turns.length - 1 && !busy;
          return (
          <div key={t.id} className="library-turn">
            {!!t.files?.length && (
              <div className="ask-files">
                {t.files.map((x) => (x.kind === "image" && libraryRoot
                  ? <img key={x.path} src={convertFileSrc(`${libraryRoot}/${x.path}`)} alt={x.name} draggable={false} />
                  : <span key={x.path} className="tutor-chip"><FileIcon kind={x.kind} /><span className="tutor-chip-title">{x.name}</span></span>))}
              </div>
            )}
            {editing?.id === t.id ? (
              // His message back in a field (ChatGPT, Claude): Enter sends it again, Esc leaves it as it was.
              <Grow
                rows={1}
                className="field ask-edit"
                aria-label="Edit your message"
                ref={editField}
                onBlur={() => editDone(false)}
                value={editing.text}
                onChange={(e) => setEditing({ id: t.id, text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                  if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
                    e.preventDefault();
                    e.stopPropagation();
                    editDone(e.key === "Enter");
                  }
                }}
              />
            ) : (
              <p className="ask-me">
                {t.selected && <span className="ask-selected">“{t.selected}”</span>}
                {lit?.turn === t.id ? <Evidence answer={t.message} quote={lit.quote} /> : marked(t.message, t.mentions ?? [])}
                {i === turns.length - 1 && !busy && (
                  <Hint text="Edit" side="top">
                    <button className="icon-btn ask-edit-btn" aria-label="Edit your message" onClick={edit}>
                      <PencilSimple size={14} aria-hidden="true" />
                    </button>
                  </Hint>
                )}
              </p>
            )}
            <div className={`ask-ai${i === turns.length - 1 ? " newest" : ""}`}>
              <div className={`ask-text${typing(t) ? ` typing${steady.shown && !steady.caught ? " moving" : ""}` : ""}`}>
                {t.error ? (
                  <p className={t.stopped ? "tutor-stopped" : "err"}>
                    {t.error}{" "}
                    <button className="link" disabled={waits} onClick={() => { chat.retry(t.id); field.current?.focus(); }}>Try again</button>
                  </p>
                ) : typing(t) && steady.shown ? (
                  <Answer text={mend(wholeFormulas(steady.shown, sent))} citations={[]} onOpen={onOpen} onLink={chat.openLink} />
                ) : t.reply === undefined || typing(t) ? (
                  // What it is doing, as far as the stream says (D146): his sources come first (D137), a web search
                  // is reported as it starts and ends, and after one the reply is written from what it found.
                  <Working stage={t.searching ? "search" : t.searched ? "write" : "read"} label={t.searching ? "Searching the web…" : t.looking ?? (t.searched ? "Writing…" : "Reading your sources…")} slow={t.searching ? "A search takes about 10 seconds." : "A reply takes about 10 seconds."} long="You can keep reading, or stop it and ask again." />
                ) : (
                  <>
                    {/* Copy (ChatGPT, Claude, Notion AI): beside the bubble, shown for the newest reply and on hover. */}
                    <Hint text={copied === t.id ? "Copied" : "Copy"} side="top">
                      <button className="icon-btn tutor-copy" aria-label="Copy the reply" onClick={() => copy(t)}>
                        {copied === t.id ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      </button>
                    </Hint>
                    {last && (
                      <Hint text="Try another reply" side="top">
                        <button className="icon-btn tutor-copy tutor-again" aria-label="Try another reply" onClick={() => { chat.retry(t.id); field.current?.focus(); }}>
                          <ArrowClockwise size={14} aria-hidden="true" />
                        </button>
                      </Hint>
                    )}
                    <div data-reply={t.id}>
                      <Answer text={t.reply} citations={t.citations ?? []} onOpen={onOpen} onLink={chat.openLink} general={t.general} worked={t.steps?.length ? {
                        steps: t.steps,
                        count: t.stepsShown ?? 1,
                        onReveal: (count) => {
                          chat.showSteps(t.id, count);
                          if (count === t.steps!.length) field.current?.focus();
                        },
                      } : undefined} />
                    </div>
                    {t.stopped && <p className="tutor-general">Stopped</p>}
                    {t.exercise?.cases?.length === 2 && (
                      <Cases cases={t.exercise.cases} open={last} said={caseDraft?.turn === t.id ? caseDraft.said : NO_CASES} onSaid={(said) => setDraft((d) => ({ ...d, cases: { turn: t.id, said } }))} onSend={sendCases} />
                    )}
                    {!!t.marks?.length && (
                      <ul className="quiz-points tutor-points" aria-label="Key points">
                        {t.marks.map((m, j) => {
                          const show = () => setLit(m.quote ? { turn: t.id, quote: m.quote } : null);
                          const hide = () => setLit((l) => (l?.turn === t.id ? null : l));
                          return (
                            <li
                              key={j}
                              className={m.covered ? "got" : "missed"}
                              tabIndex={0}
                              aria-label={m.covered ? `Got: ${m.point}${m.quote ? `, from “${m.quote}”` : ""}` : `Missed: ${m.point}`}
                              onMouseEnter={show}
                              onMouseLeave={hide}
                              onFocus={show}
                              onBlur={hide}
                            >
                              <span className="quiz-mark" aria-hidden="true">{m.covered ? <Check size={14} weight="bold" /> : <Circle size={14} weight="bold" />}</span>
                              <span className="quiz-point">{m.point}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {((last && (t.hint || (t.exercise && t.item))) || (t.card && (firstSource(t.citations) ?? t.item))) && (
                      <div className="tutor-acts">
                        {last && t.hint && <button onClick={() => send("Show me")}>Show me</button>}
                        {last && t.exercise && t.item && (
                          <Hint text="Source hidden · send it back" keys="finish">
                            <button onClick={() => onWrite({ heading: t.exercise!.heading, prompts: t.exercise!.prompts }, { id: t.item!, title: t.title ?? "" })}>Write it in your note</button>
                          </Hint>
                        )}
                        {t.card && (firstSource(t.citations) ?? t.item) && (
                          <Hint text={t.kept && t.kept !== "adding" ? "In review from tomorrow" : t.card.question}>
                            <button className={t.kept ? "done" : undefined} aria-label={t.kept ? "Exercise added" : `Add exercise: ${t.card.question}`} disabled={!!t.kept} onClick={(e) => {
                              if (e.currentTarget === document.activeElement) field.current?.focus({ preventScroll: true });
                              void chat.keep(t.id);
                            }}>
                              {t.kept ? <><Check size={12} aria-hidden="true" />Exercise added</> : <><Plus size={12} aria-hidden="true" />Exercise</>}
                            </button>
                          </Hint>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
            {versionCount(t) > 1 && (t.reply !== undefined || t.error) && (
              // Its other versions (D201): the same ‹ 2 / 2 › as ChatGPT and Claude show under a message.
              <div className="ask-versions" role="group" aria-label="Versions of this reply">
                <Hint text="Previous version" side="top"><button className="icon-btn" aria-label="Previous version" disabled={versionShown(t) === 0} onClick={() => chat.version(t.id, versionShown(t) - 1)}><CaretLeft size={11} aria-hidden="true" /></button></Hint>
                <span aria-live="polite">{versionShown(t) + 1} / {versionCount(t)}</span>
                <Hint text="Next version" side="top"><button className="icon-btn" aria-label="Next version" disabled={versionShown(t) === versionCount(t) - 1} onClick={() => chat.version(t.id, versionShown(t) + 1)}><CaretRight size={11} aria-hidden="true" /></button></Hint>
              </div>
            )}
          </div>
          );
        })}
        {picked && (() => {
          const t = turns.find((x) => x.id === picked.turn);
          const item = firstSource(t?.citations) ?? t?.item;
          const done = () => (document.getSelection()?.removeAllRanges(), setPicked(null));
          return (
            <div className={`tutor-sel${picked.below ? " below" : ""}`} role="toolbar" aria-label="Selected words" style={{ left: picked.x, top: picked.y }} onMouseDown={(e) => e.preventDefault()}>
              <Hint text="The tutor writes it as an exercise to keep">
                <button onClick={() => { send(`Make an exercise from this: “${picked.text}”`); done(); }}>
                  <Plus size={12} aria-hidden="true" />Exercise
                </button>
              </Hint>
              {item && (
                <Hint text={`Quote it in the note on ${t?.title || "its source"}`}>
                  <button onClick={() => { void chat.quote(item, picked.text); done(); }}>Into note</button>
                </Hint>
              )}
            </div>
          );
        })()}
        {/* The log's foot: keeps the last turn (or the starters) a gap above the @ list. */}
        <div />
        {below && (
          <button className="tutor-down" onClick={toEnd}>
            <ArrowDown size={12} aria-hidden="true" />
            New reply
          </button>
        )}
      </div>
      <div className="tutor-foot">
        {at && (
          <div className="tutor-mention" id={mentionList} role={matches.length ? "listbox" : undefined} aria-label={matches.length ? "Point the tutor at" : undefined}>
            {matches.length ? (
              matches.map((m, i) => (
                <button
                  key={m.kind + m.id}
                  id={optionId(i)}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === active}
                  className={`menu-item${i === active ? " active" : ""}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setPick(i)}
                  onClick={() => choose(m)}
                >
                  {/* Its skill's own icon, as every skill menu shows it; a source gets the page. */}
                  {m.kind === "skill" ? <SkillIcon icon={skills.find((k) => k.id === m.id)?.icon} color={skills.find((k) => k.id === m.id)?.color} dot className="palette-icon" /> : <FileText className="tutor-mention-icon" size={14} aria-hidden="true" />}
                  <span className="tutor-mention-name">{m.name}</span>
                  <span className="tutor-mention-kind">{m.kind === "skill" ? "Skill" : "Source"}</span>
                </button>
              ))
            ) : (
              <p className="tutor-mention-none" role="status">No source or skill matches “{at.query}”</p>
            )}
          </div>
        )}
        {/* The one mole (D186): it peeks over the field's edge, wonders while a reply is written and hops when one lands;
            the newest bubble's tail points down at it. */}
        <div className="tutor-perch">
          <span className="tutor-mole"><Mole bare size={36} mood={busy ? "thinking" : landed ? (landed.failed ? "surprised" : "happy") : "idle"} cue={landed?.id} signal={writing} /></span>
        </div>
        <TutorTray chat={chat} busy={busy} field={field} openDraft={openDraft} />
        {/* What he pointed the chat at is a row of chips inside the field, over his words (Notion, Fabric; D328).
            A press on the row's bare edge goes to the words, as a field's padding does. */}
        <div
          className={`ask-input${waits ? " queuing" : ""}`}
          onMouseDown={(e) => {
            const at = e.target as HTMLElement;
            if (at === e.currentTarget || at.classList.contains("tutor-chips")) { e.preventDefault(); field.current?.focus(); }
          }}
        >
          {chips}
          <div className="ask-line">
            <Grow
              ref={field}
              onFocus={hold}
              rows={1}
              className="field"
              aria-label="Message the tutor"
              aria-autocomplete="list"
              aria-controls={matches.length ? mentionList : undefined}
              aria-activedescendant={pickedId}
              onPaste={pasteFiles}
              placeholder={files.length ? "Ask about it…" : turns.length ? "Reply…" : context || scope ? "Ask about this, or @ a source or skill…" : "Ask anything, or @ a source or skill…"}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                track(e.target.value, e.target.selectionStart);
              }}
              onSelect={(e) => at && track(e.currentTarget.value, e.currentTarget.selectionStart)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (at) {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    if (matches.length) setPick((active + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
                    return;
                  }
                  if ((e.key === "Enter" || e.key === "Tab") && matches[active]) {
                    e.preventDefault();
                    choose(matches[active]!);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setAt(null);
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input, true);
                }
                // ↑ in the empty field edits his last message (Slack, Claude).
                if (e.key === "ArrowUp" && !input && !files.length && !busy && lastTurn) {
                  e.preventDefault();
                  edit();
                }
              }}
            />
          </div>
          <Hint text="Attach an image, PDF or text file" side="top">
            <button className="icon-btn ask-attach" aria-label="Attach a file" onClick={() => void pickFiles()}>
              <Paperclip size={14} aria-hidden="true" />
            </button>
          </Hint>
          {busy && (
            <Hint text="Stop" keys="tutor-stop" side="top">
              <button className="ask-send stop" aria-label="Stop the reply" onClick={() => { chat.stop(); field.current?.focus(); }}>
                <Stop size={14} aria-hidden="true" />
              </button>
            </Hint>
          )}
          {waits ? (
            <Hint text={<>Queue question <kbd>↵</kbd></>} side="top">
              <button className="ask-queue" aria-label="Queue question" disabled={!input.trim() || chat.attaching} onClick={() => send(input, true)}>
                Queue <ArrowUp size={14} aria-hidden="true" />
              </button>
            </Hint>
          ) : (
            <Hint text={input.trim() || !caseAnswer ? <>Send <kbd>↵</kbd></> : <>Send case answers <kbd>↵</kbd> in Case B</>} side="top">
              <button className="ask-send" aria-label="Send" disabled={!(input.trim() || caseAnswer) || chat.attaching} onClick={() => input.trim() ? send(input, true) : sendCases()}>
                <ArrowUp size={14} aria-hidden="true" />
              </button>
            </Hint>
          )}
        </div>
      </div>
    </aside>
  );
}

const citeName = (c: AnyCitation) => ("url" in c ? siteName(c.site) : c.title);

// Focus on attachment. A queued frame could move the keys into a list already closing on Esc.
// A stable ref also leaves the second passage alone when a reply re-renders.
const focusPassage = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true });

/** One run of citations as a pill named for its first source, "+1" for each more; its card on hover
 *  says where each is and quotes it, and a click opens it. A pill for several lists them on a press and holds
 *  the list open, since a press that opened the first left the others to a pointer's hover: no way to them by
 *  keyboard or on the iPhone (real-use rounds 8 to 13). Arrows move in the list, Enter opens, Esc or a press
 *  elsewhere puts it away. Every source is also under Sources. */
function Pill({ run, open }: { run: AnyCitation[]; open: (c: AnyCitation) => void }) {
  const [hover, setHover] = useState(false);
  const [held, setHeld] = useState<"keys" | "pointer" | false>(false);
  const pill = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const many = run.length > 1;
  // A press by keyboard (no pointer in the click) puts the keys in the list.
  const press = (keys: boolean) => {
    if (!many) return open(run[0]!);
    setHeld(held ? false : keys ? "keys" : "pointer");
  };
  const away = (back: boolean) => {
    setHeld(false);
    setHover(false);
    if (back) pill.current?.focus();
  };
  return (
    <Tooltip.Root delayDuration={150} open={hover || !!held} onOpenChange={setHover}>
      <Tooltip.Trigger asChild onFocus={onlyTabbed}>
        <button ref={pill} className="cite" aria-expanded={many ? !!held : undefined} aria-label={run.map((c) => `Source ${c.n}: ${"url" in c ? (c.title ? `${c.title} (${c.site})` : c.site) : c.title}`).join("; ")} onClick={(e) => press(e.detail === 0)}>
          <span className="cite-name">{citeName(run[0]!)}</span>
          {many && <span className="cite-more">+{run.length - 1}</span>}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          ref={card}
          className="cite-card"
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          onEscapeKeyDown={() => away(card.current?.contains(document.activeElement) ?? false)}
          onPointerDownOutside={(e) => (pill.current?.contains(e.target as Node) ? e.preventDefault() : away(false))}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const rows = [...e.currentTarget.querySelectorAll("button")];
            rows[(rows.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length]?.focus();
          }}
        >
          {run.map((c, i) => (
            <button key={c.n} ref={i === 0 && held === "keys" ? focusPassage : undefined} tabIndex={held ? 0 : -1} onClick={() => (away(false), open(c))}>
              <span className="cite-where">{"url" in c ? c.site : c.heading ? `Your source › ${c.heading}` : "Your source"}</span>
              {c.title && <span className="cite-title">{c.title}</span>}
              <span className="cite-quote">{c.text}</span>
            </button>
          ))}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** A reply in Markdown, cited as ChatGPT's desktop app cites: each run of [n] markers one small pill
 *  named for its source ("britannica", "How spaced repetition works", "+1" for a second), its passage or
 *  page on hover, opened on click (his source at the quote, a page in the browser). The full list waits
 *  behind "Sources" under the reply. A reply from general knowledge says so. */
type WorkedAnswer = { steps: string[]; count: number; onReveal: (count: number) => void };

function Answer({ text, citations, general, onOpen, onLink, worked }: { text: string; citations: AnyCitation[]; general?: boolean; onOpen: (item: string, at: string) => void; onLink: (url: string) => void; worked?: WorkedAnswer }) {
  const [listed, setListed] = useState(false);
  const opener = useRef({ onOpen, onLink });
  opener.current = { onOpen, onLink };
  const cited = (n: number) => citations.some((c) => c.n === n);
  // A count on the end makes each click a new jump, so the same citation clicked again goes again.
  const open = (c: AnyCitation) => ("url" in c ? opener.current.onLink(c.url) : opener.current.onOpen(c.item, citeJump(c, ++turnSeq)));
  // Made once per set of citations, so a re-render (a keystroke, a streaming reply) doesn't remount the pills and close an open card.
  const components = useMemo(() => ({
    pre: ({ children }: { children?: ReactNode }) => <CodeBlock>{children}</CodeBlock>,
    a: ({ href, children }: { href?: string; children?: ReactNode }) => {
      if (!href?.startsWith("#cite-")) return <span>{children}</span>;
      const nums = href.slice(6).split(",");
      const run = nums.map((n) => citations.find((x) => x.n === Number(n))).filter((c): c is AnyCitation => !!c);
      return run.length ? <Pill run={run} open={open} /> : <span>{nums.map((n) => `[${n}]`).join("")}</span>;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [citations]);
  return (
    <>
      <ReactMarkdown {...math} components={components}>
        {citeRuns(aiMath(text), cited)}
      </ReactMarkdown>
      {worked && (
        <Steps {...worked}>
          {(s) => (
            <ReactMarkdown {...math} components={components}>
              {citeRuns(aiMath(s), cited)}
            </ReactMarkdown>
          )}
        </Steps>
      )}
      {general && <p className="tutor-general">Not from your sources</p>}
      {!!citations.length && (
        <button className="tutor-sources" aria-expanded={listed} onClick={(e) => {
          // In WebKit a click alone leaves Escape for the Reader behind the tutor.
          e.currentTarget.focus({ preventScroll: true });
          setListed(!listed);
        }}>
          Sources
        </button>
      )}
      {listed && (
        <ol className="library-sources">
          {citations.map((c) => (
            <li key={c.n}>
              <button onClick={() => open(c)}>
                <span className="library-src">
                  <span className="library-title">
                    {/* A page leads with its site, so a long title can't hide that it is from the web (Perplexity). */}
                    {"url" in c && <span className="sub">{c.site}{c.title && " · "}</span>}
                    {c.title}
                    {!("url" in c) && c.heading && <span className="sub"> › {c.heading}</span>}
                  </span>
                  <span className="library-quote">{c.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** A worked answer one step at a time (D142, after assistant-ui's math block): the first shows, Next step
 *  shows the one after, and the hover asks him to work it out first, so he explains each move to himself
 *  before he reads it (faded worked examples; self-explanation). */
function Steps({ steps, count, onReveal, children }: WorkedAnswer & { children: (step: string) => ReactNode }) {
  const n = Math.min(count, steps.length);
  const list = useRef<HTMLOListElement>(null);
  const shown = useRef(false);
  const next = () => {
    shown.current = true;
    onReveal(n + 1);
  };
  // The step he just showed scrolls into view inside the log only, never the page under a floating tutor,
  // and only when he asked for it (not when the tutor reopens on a worked answer).
  useLayoutEffect(() => {
    if (!shown.current) return;
    shown.current = false;
    const step = list.current?.lastElementChild;
    if (step) reveal(step);
  }, [n]);
  return (
    <>
      {/* Where he is in the working (D150): the steps shown are short marks, the current one a bar, the rest
          dots, so he knows how many moves are left; a shown mark scrolls back to its step. */}
      <div className="step-track" role="group" aria-label={`Step ${n} of ${steps.length}`}>
        {steps.map((_, i) =>
          i < n ? (
            <Hint key={i} text={`Step ${i + 1}`}>
              <button className={i === n - 1 ? "now" : undefined} aria-label={`Step ${i + 1}`} aria-current={i === n - 1 ? "step" : undefined} onClick={(e) => {
                // Keep Escape with the worked answer after a WebKit click.
                e.currentTarget.focus({ preventScroll: true });
                const li = list.current?.children[i];
                if (li) reveal(li);
              }} />
            </Hint>
          ) : (
            <i key={i} />
          ),
        )}
      </div>
      <ol className="tutor-steps" ref={list}>
        {steps.slice(0, n).map((s, i) => (
          <li key={i}>{children(s)}</li>
        ))}
      </ol>
      {n < steps.length && (
        <div className="tutor-acts">
          <Hint text="Work out the next step yourself first">
            <button onClick={(e) => {
              e.currentTarget.focus({ preventScroll: true });
              next(); // the final step hands focus to the message field
            }}>Next step</button>
          </Hint>
        </div>
      )}
    </>
  );
}

/** The chat's name, which opens the list of saved chats (D172, Notion AI's chat switcher): find one by
 *  name, grouped by day, one click opens it where he left off; the bin on a row or its right-click menu
 *  deletes it, with Undo. */
function ChatList({ chat, onPicked }: { chat: TutorChat; onPicked: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [query, setQuery] = useState("");
  // A read that fails says so with Try again, never "No chats yet" over chats that are there (Codex UX sweep 9).
  const [failed, setFailed] = useState<string | null>(null);
  const load = () => void ore<ChatRow[]>("chat").then((r) => (setFailed(null), setRows(r)), (e) => (setFailed(errorText(e)), setRows(null)));
  // The chat on screen as it is now, though its last save may still be on its way.
  const cur = chat.current;
  const all = !rows ? [] : cur ? [{ id: cur.id, title: cur.title, updated: rows.find((r) => r.id === cur.id)?.updated ?? new Date().toISOString() }, ...rows.filter((r) => r.id !== cur.id)] : rows;
  const shown = all.filter((r) => r.title.toLowerCase().includes(query.trim().toLowerCase()));
  // A picked chat puts focus in the field; on Esc Radix gives it back to the title (a click outside, to where it lands).
  const picked = useRef(false);
  const pick = (id: string) => {
    picked.current = true;
    setOpen(false);
    void chat.open(id);
  };
  const remove = (id: string) => {
    setRows((rs) => rs?.filter((r) => r.id !== id) ?? null);
    void chat.remove(id).then(load); // as the library has it, should the delete fail
  };
  const title = chat.current?.title ?? "New chat";
  const [sel, setSel] = useState("");
  return (
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); setQuery(""); setSel(""); if (o) load(); }}>
      <Hint text="Your chats">
        <Popover.Trigger asChild>
          <button className="tutor-title" disabled={!chat.canSwitch} aria-label={chat.current ? `Chats: ${title}` : "Chats"}>
            <span>{title}</span>
            <CaretDown size={14} aria-hidden="true" />
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content className="popover menu tutor-chats" side="bottom" align="start" sideOffset={4} collisionPadding={8} onCloseAutoFocus={(e) => {
          if (!picked.current) return;
          picked.current = false;
          e.preventDefault();
          onPicked();
        }}>
          <Command
            label="Chats"
            loop
            shouldFilter={false}
            value={sel}
            onValueChange={setSel}
          >
            {/* ⌘⌫ in the empty field deletes the chat the keys are on, as in Finder and Mail (real-use round 20: Delete was for the pointer only). */}
            <Command.Input className="menu-input" placeholder="Find a chat…" value={query} onValueChange={setQuery} autoFocus
              onKeyDown={(e) => {
                // In an empty field only: with words in it, ⌘⌫ clears them, as in any Mac field.
                if (e.key !== "Backspace" || !e.metaKey || query || !shown.some((r) => r.id === sel)) return;
                e.preventDefault();
                remove(sel);
              }} />
            <Command.List>
              {failed && (
                <>
                  <div className="tutor-chats-none" role="alert">Couldn’t read your chats: {failed}</div>
                  {/* An item, so ↓ and ↵ reach it from the filter as well as a click (Codex UX sweep 9 review). */}
                  <Command.Item value="try again" onSelect={load}>Try again</Command.Item>
                </>
              )}
              {rows && !shown.length && <Command.Empty className="tutor-chats-none">{query.trim() ? "No chat by that name" : "No chats yet"}</Command.Empty>}
              {chatGroups(shown).map((g) => (
                <Command.Group key={g.heading} heading={g.heading}>
                  {g.rows.map((r) => (
                    <WithMenu key={r.id} actions={[{ id: "delete", label: "Delete chat", danger: true, run: () => remove(r.id) }]}>
                      <Command.Item value={r.id} onSelect={() => pick(r.id)}>
                        <span className="menu-label">{r.title}</span>
                        {r.id === chat.current?.id && <Check size={12} className="check" aria-label="Open" />}
                        <Hint text={<>Delete chat <kbd>⌘⌫</kbd></>} side="right">
                          <button
                            className="icon-btn tutor-chat-del"
                            aria-label={`Delete “${r.title}”`}
                            tabIndex={-1}
                            onClick={(e) => (e.stopPropagation(), remove(r.id))}
                          >
                            <Trash size={12} aria-hidden="true" />
                          </button>
                        </Hint>
                      </Command.Item>
                    </WithMenu>
                  ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Scrolls a step into view inside the log only, never the page under a floating tutor. */
function reveal(step: Element) {
  const box = step.closest(".tutor-turns");
  if (!box) return;
  const s = step.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (s.top < b.top) box.scrollTop -= b.top - s.top;
  else if (s.bottom > b.bottom) box.scrollTop += s.bottom - b.bottom;
}

/** The reply the mole says until he opens the tutor or waves it off (D159). */
export function useUnheard(turns: TutorTurn[], open: boolean) {
  const asked = useRef(new Set<string>());
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const t = landedClosed(turns, asked.current, open);
    if (open) setId(null);
    else if (t) setId(t.id);
  }, [turns, open]);
  // Gone with its thread (New chat), or sent again (Try again) and waiting: nothing to say.
  const said = useMemo(() => {
    const t = id ? turns.find((x) => x.id === id) : undefined;
    return (t && (t.reply !== undefined || t.error) && firstWords(t)) || null;
  }, [id, turns]);
  // The mole thinks while a reply is being written with the tutor closed, and is pleased when one lands (D169).
  const thinking = !open && turns.some((t) => t.reply === undefined && t.error === undefined);
  const failed = !!(id && turns.find((x) => x.id === id)?.error);
  return { said, failed, thinking, hush: () => setId(null) };
}


/** A tell apart's two cases side by side (D163, after assistant-ui's comparison card): comparing two cases
 *  teaches the difference when they are seen together, so each sits in its own column, A and B, with a line
 *  under it for which idea fits and what decides it. Enter in A goes to B; Enter in B or Send submits
 *  both filled lines as one answer ("A: … B: …"); ⇧Enter is a new line.
 *  Once he has answered (`open` false) the cases stay, without their lines. */
const NO_CASES = ["", ""];
/** `said` lives with the chat's draft, so closing the tutor mid-answer keeps it. */
function Cases({ cases, open, said, onSaid, onSend }: { cases: string[]; open: boolean; said: string[]; onSaid: (said: string[]) => void; onSend: () => void }) {
  const first = useRef<HTMLTextAreaElement>(null);
  const second = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="tutor-cases">
      {cases.map((c, i) => (
        <section key={i} className="tutor-case" aria-label={`Case ${"AB"[i]}`}>
          <span className="tutor-case-tag" aria-hidden="true">{"AB"[i]}</span>
          <p>{c}</p>
          {open && (
            <Grow
              ref={i ? second : first}
              rows={1}
              className="field"
              aria-label={`Case ${"AB"[i]}: which idea fits, and what decides it`}
              placeholder="Which idea fits, and why…"
              value={said[i]}
              onChange={(e) => onSaid(said.map((x, j) => (j === i ? e.target.value : x)))}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                e.preventDefault();
                if (!i) return second.current?.focus();
                // A tell-apart wants both cases: Enter in B with A empty goes to A rather than doing nothing.
                if (!said[0]?.trim()) return first.current?.focus();
                onSend();
              }}
            />
          )}
        </section>
      ))}
    </div>
  );
}

const FileIcon = ({ kind }: { kind: ChatFile["kind"] }) => (kind === "image" ? <Image size={12} aria-hidden="true" /> : kind === "pdf" ? <FilePdf size={12} aria-hidden="true" /> : <FileText size={12} aria-hidden="true" />);

/** The tutor's button (D160, after Notion AI's bubble at the bottom right): the mole, where the floating tutor
 *  opens. A reply that landed while it was closed comes out of it as a speech bubble (D159, after Cult UI's
 *  speech bubble): a click opens the tutor at it. */
/** The mole comes out of its hole once a launch, not each time the tutor closes (⌘J is a 100-times-a-day key). */
let peeked = false;

/** In Review (D363) the same button opens the chat about the exercise: `wave` is his one paw up
 *  after a miss, `name` and `keys` say what the click does there. */
export function TutorBubble({ onOpen, selection = null, said = null, failed = false, thinking = false, onHush, wave = false, name = "Tutor", label = "Open the tutor", keys = "tutor" }: { onOpen: (words: string | null) => void; selection?: string | null; said?: string | null; failed?: boolean; thinking?: boolean; onHush?: () => void; wave?: boolean; name?: string; label?: string; keys?: KeyId }) {
  const [look, setLook] = useState(false);
  // Out of its hole once a launch; thinking while a reply is written; a hop when one lands, a jolt for an error.
  const [first, setFirst] = useState<Mood>(() => (peeked ? "idle" : ((peeked = true), "peek")));
  // The mouse landing on him while he rests: one friendly move, never the one before, and no new one until it is over (D320).
  const [hover, setHover] = useState<{ move: (typeof HOVER)[number]; n: number } | null>(null);
  const play = useRef({ last: null as Mood | null, n: 0, until: first === "peek" ? performance.now() + MOVES.peek.end! : 0, timer: 0 });
  useEffect(() => () => clearTimeout(play.current.timer), []);
  const greet = (e: ReactPointerEvent) => {
    const p = play.current, now = performance.now();
    if (e.pointerType !== "mouse" || thinking || said || now < p.until || still()) return;
    const move = hoverMove(p.last, Math.random()), ms = MOVES[move].end!;
    Object.assign(p, { last: move, n: p.n + 1, until: now + ms + 300 });
    setFirst("idle");
    setHover({ move, n: p.n });
    clearTimeout(p.timer);
    p.timer = window.setTimeout(() => setHover(null), ms);
  };
  const mood: Mood = thinking ? "thinking" : said ? (failed ? "surprised" : "happy") : (hover?.move ?? (wave ? "wave" : first));
  const mole = useRef<HTMLButtonElement>(null);
  // The Reader popup closes between pointer down and click (F2298). A keyboard click has no preceding press.
  const pressed = useRef<string | null>(null);
  const press = () => { pressed.current = selection; };
  const open = (e: React.MouseEvent) => onOpen(e.detail ? pressed.current : selection);
  return (
    <>
      {said && (
        <div className="mole-says">
          <Hint text="Open the tutor" keys="tutor" side="top">
            <button className="mole-says-text" onPointerDown={press} onClick={open}><span>{said}</span></button>
          </Hint>
          <Hint text="Dismiss" side="top">
            <button className="icon-btn mole-says-x" aria-label="Dismiss the reply" onClick={(e) => (onHush?.(), e.detail === 0 && mole.current?.focus())}>
              <X size={10} aria-hidden="true" />
            </button>
          </Hint>
          {/* The tail points at the mole: it says who is speaking. A smooth wedge, no stepped pixels (Tyler 2026-11-14). */}
          <svg className="mole-says-tail" width="9" height="15" viewBox="0 0 9 15" aria-hidden="true">
            <path d="M0 0L8 6.5Q9 7.5 8 8.5L0 15z" />
          </svg>
        </div>
      )}
      <Hint text={name} keys={keys} side={said ? "top" : "left"}>
        <button
          ref={mole}
          className="tutor-bubble"
          aria-label={label}
          onPointerDown={press}
          onClick={open}
          onPointerEnter={(e) => (setLook(true), greet(e))}
          onPointerLeave={() => setLook(false)}
          onFocus={() => setLook(true)}
          onBlur={() => setLook(false)}
        >
          <Mole mood={mood} cue={said ?? hover?.n} look={look || !!said} signal={writing} />
        </button>
      </Hint>
    </>
  );
}
