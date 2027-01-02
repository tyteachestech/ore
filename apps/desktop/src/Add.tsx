import { Rss, BookOpenText, FilePdf, FileText, FileX, Globe, GraduationCap, Headphones, Image as ImageIcon, LinkSimple, NotePencil, Paperclip, PlayCircle, Plus, TextAlignLeft, Stack, YoutubeLogo, type Icon } from "./icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Grow } from "./Grow";
import { feedProof, type FoundFeed } from "./Feed";
import { FEED_REFUSAL, feedAddress, isItself, showLink } from "../../../packages/core/src/feed-link";
import { Hint } from "./Hint";
import { Trap, useEscCloses } from "./Trap";
import { is } from "./keys";
import { hasIcon, SkillIcon } from "./IconPicker";
import { ore, type Item, type Peek, type Skill } from "./ore";
import { alreadyHere, peekLine, usePeek } from "./link-peek";
import { copiedFiles, pastesFiles, takeCopied } from "./copied";
import { copiedWhat, entries, entryName, entryText, fileKind, isCourseLink, linkedFile, pastedHtml, withHtml, words, type Entry, type FileKind, type Pasted } from "./paste";
import { SkillChips, SkillPicker } from "./Skills";
import { count, singleFlight, useFocusWhileMounted, type Notify } from "./util";
import { Working } from "./Working";

/** A site's front page: what it holds is its feed, not one page to read. */
const frontPage = (url: string) => URL.canParse(url) && new URL(url).pathname.replace(/\/+$/, "") === "";

/** A course link says what ↵ will add (D79): the course and how many lessons, read from the link. */
function useCourse(url: string | null): { title: string; lessons: unknown[] } | "reading" | "unreadable" | null {
  const [plan, setPlan] = useState<{ url: string; got: { title: string; lessons: unknown[] } | "unreadable" } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const t = setTimeout(() => {
      ore<{ title: string; lessons: unknown[] }>("course", "preview", url).then(
        (got) => live && setPlan({ url, got }),
        () => live && setPlan({ url, got: "unreadable" }),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [url]);
  if (!url) return null;
  return plan?.url === url ? plan.got : "reading";
}

/** The feed behind a link he pasted (a blog, a Substack, a YouTube channel), so the box can offer Follow. */
export function useFeedOf(url: string | null) {
  const [found, setFound] = useState<{ from: string; feed: FoundFeed | null } | null>(null);
  // Go on the phone can ask before the preview answers. Share that lookup for this URL only.
  const find = useMemo(() => singleFlight(() => url ? ore<FoundFeed>("feed", "find", url).catch(() => null) : Promise.resolve(null)), [url]);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const t = setTimeout(() => {
      find().then((feed) => live && setFound({ from: url, feed }));
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [url, find]);
  return { feed: url && found?.from === url ? found.feed : undefined, find };
}

/** A link's line once its page is read: "How to Move Fast · NFX · 6 min", or why ↵ won't bring it in, as much as fits, the rest on hover. */
function Peeked({ peek }: { peek: Peek }) {
  if ("refused" in peek)
    return (
      <Hint text={peek.refused} side="top" align="start">
        <span className="add-kind refused" tabIndex={0}>
          <FileX size={14} aria-hidden="true" />
          <span className="add-what">{peek.refused}</span>
        </span>
      </Hint>
    );
  const Icon = peek.type === "youtube" ? YoutubeLogo : LinkSimple;
  return (
    <span className="add-kind">
      <Icon size={14} aria-hidden="true" />
      <span className="add-what">{peekLine(peek)}</span>
    </span>
  );
}

function Detected({ list, peek, here }: { list: Entry[]; peek: Peek | null; /** How many of the links are sources already. */ here: number }) {
  const one = list.length === 1 && list[0]!.kind === "link" && isCourseLink(list[0]!.url) ? list[0]!.url : null;
  const course = useCourse(one);
  if (!list.length) return null;
  if (peek && list.length === 1) return <Peeked peek={peek} />;
  if (course)
    return (
      <span className="add-kind">
        <GraduationCap size={14} aria-hidden="true" />
        {course === "reading" ? "Course · reading its lessons…" : course === "unreadable" ? "Course · couldn’t read its lessons; ↵ tries again" : `Course · ${count(course.lessons.length, "lesson")} · ${course.title}`}
      </span>
    );
  const e = list[0]!;
  const Icon = e.kind === "link" ? LinkSimple : e.kind === "file" ? FileText : TextAlignLeft;
  const what =
    list.length > 1 ? `${list.length} ${e.kind === "file" || list.some((x) => x.kind === "file") ? "sources" : "links"}`
    : e.kind === "text" ? `Text · ${count(words(e.text), "word")}`
    : `${e.kind === "link" ? "Link" : "File"} · ${entryName(e)}`;
  return (
    <span className="add-kind">
      <Icon size={14} aria-hidden="true" />
      {what}{here > 0 && ` · ${here} already here`}
    </span>
  );
}

/** ⌘N and the add buttons: paste anything, like Raindrop's "Add link" box. A link or file path is
 *  fetched or read, any other text becomes a source as written. Its skills are picked in the box, as
 *  labels are in Linear's new-issue box: the open skill is ticked already, Tab reaches the pills, and a
 *  course is filed whole. ↵ adds, ⇧↵ is a new line; files can also be picked (⌘O) or dropped anywhere. */
/** What he typed and left with Esc or a click outside, by box (Add, Follow): the next ⌘N shows it selected, so
 *  ↵ adds it and typing replaces it (F449). In memory only: gone when Ore quits, and once it goes in. */
type Left = { value: string; pasted: Pasted | null; picked: string[]; files: string[] };
/** An add that fails after its box closed joins the end: each open takes the next one, with its own skills. */
const left: { add: Left[]; follow: Left[] } = { add: [], follow: [] };

export function AddBox({ skill, skills, have, onOpen, onCreate, onAdd, onFollow, following, onPickFiles, onClose, giveBack, notify }: {
  skill: Skill | null;
  skills: Skill[];
  /** Every source, archived ones too: a link already here is never offered from the clipboard, and Add says where it is. */
  have: Item[];
  onOpen: (id: string) => void;
  onCreate: (name: string) => Promise<Skill | undefined>;
  onAdd: (list: Entry[], skills: string[], toastError: boolean) => Promise<{ failure: string | null; failed: Entry[]; cancelled: boolean }>;
  /** Follows the feed behind a link (Feed); why it failed, or null. */
  onFollow: (url: string, skills: string[]) => Promise<string | null>;
  /** Opened by Feed's Follow: it takes one link and follows it, and never saves what is typed as a source. */
  following?: boolean;
  /** Where the keys go if the control that opened the box is gone. */
  giveBack?: () => HTMLElement | null;
  /** Opens the system's file panel: the files picked, none on Cancel. */
  onPickFiles: () => Promise<string[]>;
  onClose: () => void;
  /** Says why an add failed after the box was closed while it ran (Esc mid-add). */
  notify: Notify;
}) {
  const box = following ? "follow" : "add";
  const [draft] = useState(() => left[box][0]);
  const [value, setValue] = useState(draft?.value ?? "");
  // The skills he picked for a draft he left come back with it (Codex UX sweep 4), else the open skill's.
  const [picked, setPicked] = useState<string[]>(draft?.picked ?? (skill ? [skill.id] : []));
  /** A skill he made here that is still being written: an add pressed meanwhile waits for it and goes in it. */
  const making = useRef<Promise<Skill | undefined>>(undefined);
  const create = (name: string) => (making.current = onCreate(name).finally(() => (making.current = undefined)));
  const into = async () => {
    const made = await making.current;
    return made ? [...picked, made.id] : picked;
  };
  /** Files chosen in the file panel: their lines go in as those files, beside any text (Codex UX sweep 4). */
  const [files, setFiles] = useState<string[]>(draft?.files ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const skillsRef = useRef<HTMLSpanElement>(null);
  useFocusWhileMounted(ref, giveBack);
  const panel = useRef<HTMLDivElement>(null);
  useEscCloses(panel, onClose);
  const open = useRef(true);
  /** What to keep if the box closes now: nothing while an add runs or once it went in. */
  /** It went in (or was followed): the box closes with nothing to keep. */
  const went = useRef(false);
  const close = () => ((went.current = true), (leaving.current = undefined), onClose());
  const leaving = useRef<Left | undefined>(undefined);
  useEffect(() => {
    open.current = true;
    left[box] = left[box].filter((d) => d !== draft && d !== leaving.current); // it is in the box now (React's dev double mount left it again)
    if (value) ref.current?.select();
    return () => {
      open.current = false;
      if (leaving.current) left[box].unshift(leaving.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A link or file he just copied in another app: the first row while the field is empty; ↵ adds it.
  const [copied, setCopied] = useState<Entry | null>(null);
  useEffect(() => void takeCopied(have.flatMap((i) => (i.url ? [i.url] : []))).then(setCopied), []); // eslint-disable-line react-hooks/exhaustive-deps
  const offer = !value.trim() && !busy && !error && (!following || copied?.kind === "link") ? copied : null;
  // A page's text pasted into the empty box (a ChatGPT answer) goes in as its HTML, images and tables kept.
  const [pasted, setPasted] = useState<Pasted | null>(draft?.pasted ?? null);
  leaving.current = value.trim() && !busy && !went.current ? { value, pasted, picked, files } : undefined;
  const list = withHtml(entries(value, files), pasted);
  const one = list.length === 1 && list[0]!.kind === "link" && (following || !isCourseLink(list[0]!.url)) ? list[0]!.url : null;
  const { feed } = useFeedOf(busy || (one && linkedFile(one)) ? null : one);
  const peek = usePeek(busy || following || alreadyHere(one, have) ? null : one);
  const saved = useMemo(() => alreadyHere(following ? null : one, have), [following, one, have]);
  const here = useMemo(() => (list.length > 1 ? list.filter((e) => e.kind === "link" && alreadyHere(e.url, have)).length : 0), [value, files, have]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Nothing to add: it is open to read and under the skills he picked. Else ↵ files it there, or brings it back. */
  const opens = saved && !saved.item.archived_at && picked.every((k) => saved.item.skills.includes(k)) ? saved.item : null;
  /** The link is the feed itself: adding it would be refused, so ↵ follows it. */
  const isFeed = !!feed && isItself(feed, one);
  /** `link`: the feed, when it isn't the one in the box (the link he copied, offered and taken with ↵). */
  const follow = async (link = one, chosen?: string[]) => {
    if (!link || busy) return;
    setBusy(true);
    setError(null);
    const why = await onFollow(link, chosen ?? (await into()));
    if (!open.current) return why ? notify(why, "error") : undefined;
    setBusy(false);
    if (!why) return close();
    setError(why);
  };

  /** Picked files join the box as pasted ones do, so his text and skills stay and ↵ adds them all. */
  const pickFiles = async () => {
    if (busy) return; // what is going in was read when he pressed ↵: nothing joins it now
    const paths = await onPickFiles();
    if (!open.current) return;
    if (paths.length) {
      setFiles((f) => [...f, ...paths]);
      setValue((v) => [v.trim(), ...paths.map((path) => entryText({ kind: "file", path }))].filter(Boolean).join("\n"));
      setError(null);
    }
    ref.current?.focus();
  };

  const submit = async (what = list) => {
    if (!what.length || busy) return;
    setBusy(true);
    setError(null);
    const chosen = await into();
    const { failure, failed, cancelled } = await onAdd(what, chosen, false);
    // What he typed stands if none of it went in, or if what failed was a Browser tab or a copied link beside it;
    // else the box keeps only what didn't go in: the rest is already added, and a retry mustn't add it twice.
    const stands = what === list ? failed.length === what.length : !!value.trim();
    const rest = stands ? value : failed.map(entryText).join("\n");
    /** Closed while it ran: what didn't go in, failed or cancelled, is back in the box, at the next open or after what
     *  he left since. */
    const late = () => {
      if (failed.length && rest.trim()) left[box].push({ value: rest, pasted: stands ? pasted : null, picked: chosen, files });
      if (failure) notify(failure, "error");
    };
    if (!open.current) return late();
    // ↵ before the preview knew the link is a feed itself, which can't be added as a source: follow it (D107).
    // Only what Ore refused as a feed, or what is addressed like one, is looked up: a page that failed says why at once.
    // Still busy while it looks, so nothing else starts meanwhile.
    const link = what.length === 1 && what[0]!.kind === "link" ? what[0]!.url : null;
    if (failure && !cancelled && link && (failure.endsWith(FEED_REFUSAL) || feedAddress(link) || showLink(link)) && isItself(await ore<FoundFeed>("feed", "find", link).catch(() => null), link)) return open.current ? follow(link, chosen) : late();
    if (!open.current) return late();
    setBusy(false);
    ref.current?.focus(); // the button he pressed was disabled while it ran, and took the keys with it
    if (!failure && !failed.length) return close();
    // Cancelled from the toast too: the box stays with what didn't go in, to fix or add again.
    if (!stands) setValue(rest);
    if (failure) setError(failed.length < what.length ? `Added ${what.length - failed.length} of ${what.length}. ${failure}` : failure);
  };

  /** ↵, or a click on the foot's Add: follows a feed's own link, else adds what is in the box (or the copied one). */
  const go = () => {
    if (opens && !making.current) return close(), onOpen(opens.id);
    if (!following) return void (isFeed && !offer ? follow() : submit(offer ? [offer] : list));
    const link = one ?? (offer?.kind === "link" ? offer.url : null);
    if (link) void follow(link);
    else if (list.length || offer) setError("Following takes one link: a blog, a newsletter or a YouTube channel. Paste its link here.");
  };

  const goes = opens || (isFeed && feed.following && !picked.length) ? "Open" : isFeed || following ? "Follow" : "Add";
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <Trap>
      <div ref={panel} className="panel add-box" role="dialog" aria-modal="true" aria-label={following ? "Follow a feed" : "Add a source"} data-gives-back={giveBack ? "" : undefined}>
        {/* What can come in, on the left (Tyler, 2026-12-29): the field takes a link or any text, a file and the page
            in his browser come in from here. Following takes a link only, so it has no list. */}
        {!following && (
          <div className="add-from" role="group" aria-label="Add from">
            <Hint text="An article, video, podcast, course or feed, or any text" side="left">
              <button className="add-way on" aria-current="true" onClick={() => ref.current?.focus()} disabled={busy}><LinkSimple size={16} aria-hidden="true" />Link or text</button>
            </Hint>
            <Hint text="A PDF, book, document, slides, notebook, image or recording" keys="file" side="left">
              <button className="add-way" onClick={() => void pickFiles()} disabled={busy}><Paperclip size={16} aria-hidden="true" />File</button>
            </Hint>
            {/* A page that needs his sign-in (Medium, X, Notion) comes in as his browser shows it (D96). */}
            <Hint text="The page open in Safari or Chrome, signed in as you are" side="left">
              <button className="add-way" onClick={() => void submit([{ kind: "tab" }])} disabled={busy}><Globe size={16} aria-hidden="true" />Browser tab</button>
            </Hint>
          </div>
        )}
        <div className="add-main">
        <Grow
          ref={ref}
          className="panel-input add-input"
          aria-label={following ? "Link" : "Link, file path or text"}
          aria-describedby={error ? "add-error" : undefined}
          value={value}
          readOnly={busy}
          rows={following ? 1 : 3}
          placeholder={following ? "Paste the link of a blog, newsletter or YouTube channel…" : "Paste a link, a file or any text…"}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          onChange={(e) => {
            setValue(e.target.value);
            if (!e.target.value.trim()) setPasted(null);
            setError(null);
          }}
          onPaste={(e) => {
            const box = e.currentTarget;
            if (!box.value.trim() || box.selectionEnd - box.selectionStart === box.value.length) setPasted({ text: e.clipboardData.getData("text/plain"), html: pastedHtml(e.clipboardData) });
            // A file copied in Finder pastes only its name: put its path in, as a drop would add it.
            if (following || !pastesFiles(e.clipboardData)) return;
            e.preventDefault();
            void copiedFiles().then((files) => {
              if (!files.length) return setError("Couldn't read the copied file. Drag it in, or choose it with File.");
              setFiles((f) => [...f, ...files.flatMap((e) => (e.kind === "file" ? [e.path] : []))]);
              setValue((v) => [v.trim(), ...files.map(entryText)].filter(Boolean).join("\n"));
              setError(null);
            });
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              go();
            } else if (e.key === "Tab" && !e.shiftKey) {
              // Tab goes to the skills and opens them (the field and its skills are the box's two choices).
              e.preventDefault();
              skillsRef.current?.querySelector("button")?.click();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            } else if (is(e.nativeEvent, "file")) {
              // ⌘O here picks into the box, not past it (the app's ⌘O would close it).
              e.preventDefault();
              e.stopPropagation();
              if (!following) void pickFiles();
            }
          }}
        />
        {offer && <Copied entry={offer} onAdd={() => (following ? go() : void submit([offer]))} />}
        <div className="panel-foot">
          {busy ? <span><Working label={following ? "Following…" : "Adding…"} /></span> : error ? <span id="add-error" className="err" role="alert">{error}</span> : isFeed ? (
            <span className="add-kind">
              <Rss size={14} aria-hidden="true" />
              {feed.following ? `You follow ${feed.following}` : `Feed · ${feed.title} · ${feedProof(feed)}`}
            </span>
          ) : feed && !saved && (!peek || "refused" in peek || frontPage(one!)) ? (
            // The page has a feed: what it holds, so he can tell Follow will bring real posts.
            <span className="add-kind">
              <Rss size={14} aria-hidden="true" />
              {feed.following ? `You follow ${feed.following}` : `${feed.title} · ${feedProof(feed)}`}
            </span>
          ) : saved ? (
            <span className="add-kind">
              <LinkSimple size={14} aria-hidden="true" />
              <span className="add-what">{saved.said}</span>
            </span>
          ) : <Detected list={list} peek={peek} here={here} />}
          <span className="right">
            <span className="add-skills" ref={skillsRef}>
              <SkillPicker skills={skills} value={picked} title="the new source" disabled={busy} onChange={(next) => setPicked(next)} onCreate={create} returnFocus={ref}>
                {picked.length ? (
                  <SkillChips ids={picked} skills={skills} />
                ) : (
                  <span className="add-dest">
                    <Plus size={12} weight="bold" aria-hidden="true" />
                    Skill
                  </span>
                )}
              </SkillPicker>
            </span>
            {/* A blog, newsletter or channel: its new posts land in the Feed, nothing saved until he keeps one. */}
            {feed && !feed.following && !isFeed && !following && (
              <Hint text={`Follow ${feed.title} (${feedProof(feed)}): new posts show in the Feed`}>
                <button className="add-file" onClick={() => void follow()} disabled={busy}>
                  <Rss size={13} aria-hidden="true" />
                  Follow
                </button>
              </Hint>
            )}
            {/* A pointer adds too, not only ↵ (Codex sweep 5). */}
            <Hint text={<>{goes}<kbd>↵</kbd></>}>
              <button className="pill-btn add-go" onClick={() => (go(), ref.current?.focus())} disabled={busy || (!list.length && !offer)}>
                {goes}
              </button>
            </Hint>
          </span>
        </div>
        </div>
      </div>
      </Trap>
    </div>
  );
}

/** The copied link or file, as Chrome's address bar offers "Link you copied": what it is and where from. */
function Copied({ entry, onAdd }: { entry: Entry; onAdd: () => void }) {
  const what = copiedWhat(entry);
  const Icon = entry.kind === "file" ? TILES[fileKind(entry.path)!] : what === "video" ? YoutubeLogo : what === "course" ? GraduationCap : what === "episode" ? Headphones : what === "PDF" ? FilePdf : LinkSimple;
  return (
    <button className="add-copied" onClick={onAdd}>
      <Icon size={16} aria-hidden="true" />
      <span className="text">
        <span className="what">{entry.kind === "link" ? entry.url.replace(/^https?:\/\/(www\.)?/, "") : entryName(entry)}</span>
        <span className="from">The {what} you copied</span>
      </span>
    </button>
  );
}

const TILES = { pdf: FilePdf, book: BookOpenText, note: NotePencil, page: Globe, image: ImageIcon, audio: Headphones, video: PlayCircle, feeds: Rss } satisfies Record<FileKind, Icon>;
const NAMES: Record<FileKind, string> = { pdf: "PDF", book: "book", note: "note", page: "web page", image: "image", audio: "audio", video: "video", feeds: "feed list" };

export type Dropping = { kinds: (FileKind | null)[]; skill: Skill | null };

/** While files are dragged over the window (ChatGPT's "Add anything"): the main pane dims and a stack of
 *  source tiles fans out, the front one the kind being dragged, over where letting go files it. The
 *  sidebar stays lit, so a skill there is still a target. It fades out on drop or leave. */
export function DropOverlay({ drop }: { drop: Dropping | null }) {
  const [shown, setShown] = useState<{ drop: Dropping; leaving: boolean } | null>(null);
  useEffect(() => {
    if (drop) return setShown({ drop, leaving: false });
    setShown((s) => s && { ...s, leaving: true });
    const t = setTimeout(() => setShown(null), 150); // --t-2, the veil's fade
    return () => clearTimeout(t);
  }, [drop]);
  if (!shown) return null;
  const { kinds, skill } = shown.drop;
  const known = kinds.filter((k): k is FileKind => k !== null);
  const front = known[0] ?? null;
  const back = (["pdf", "book", "note"] as const).filter((k) => k !== front).slice(0, 2);
  const FrontIcon = front ? TILES[front] : FileX;
  return (
    <div className={`drop-veil${shown.leaving ? " leaving" : ""}${front ? "" : " refused"}`} role="status">
      <div className="drop-tiles" aria-hidden="true">
        {back.map((k, i) => {
          const Tile = TILES[k];
          return (
            <span key={k} className={`drop-tile back b${i}`}>
              <Tile size={26} weight="fill" />
            </span>
          );
        })}
        <span className="drop-tile front">
          <FrontIcon size={30} weight="fill" />
        </span>
      </div>
      {front ? (
        <>
          {front === "feeds" && kinds.length === 1 ? <h2>Follow its feeds</h2> : <h2>
            Add to
            {hasIcon(skill?.icon) ? <SkillIcon icon={skill?.icon} color={skill?.color} /> : !skill && <Stack size={22} weight="bold" aria-hidden="true" />}
            <span className="name">{skill ? skill.name : "All sources"}</span>
          </h2>}
          <p>{front === "feeds" && kinds.length === 1 ? "Drop the feed list to follow what it lists in the Feed" : kinds.length > 1 ? `Drop ${kinds.length} files to read and highlight them` : front === "audio" ? "Drop the audio to transcribe it" : `Drop the ${NAMES[front]} to read and highlight it`}</p>
        </>
      ) : (
        <>
          <h2>Can’t add {kinds.length > 1 ? "these files" : "this file"}</h2>
          <p>Ore reads PDF, EPUB, Word, PowerPoint, Markdown, text, HTML, notebook, subtitle, image and audio files</p>
        </>
      )}
    </div>
  );
}
