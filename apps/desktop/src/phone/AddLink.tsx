// Adding a source on the iPhone (D235): the link is saved to the library's inbox at once, then the phone
// imports it itself with the Mac's importer; what it can't read (a video's transcript) the Mac brings in.
// The sheet is one field, as Raindrop's add-a-link is; a link already on the clipboard is offered by the
// field's own Paste (iOS), never read without his tap. Any other words pasted there are a text source, as in
// the Mac's Add box (paste.ts `entries`): added here at once, its exercises written by the Mac's catch-up.
import { Working } from "../Working";
import { invoke, isTauri, Resource } from "@tauri-apps/api/core";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { feedAddress, FEED_REFUSAL, isItself, showLink } from "../../../../packages/core/src/feed-link";
import { useFeedOf } from "../Add";
import { Grow } from "../Grow";
import { Camera, CaretRight, FileText, Image, X } from "../icons";
import { Trap } from "../Trap";
import { ore, oreWith, queuePicked, type AddedSource, type Item, type Waiting } from "../ore";
import { addArgs, entries, FILE_TYPES, pastedHtml, withHtml, type Pasted } from "../paste";
import { alreadyHere, peekLine, usePeek } from "../link-peek";
import { errorText, kept, type Notify, useFocusWhileMounted } from "../util";
import type { FoundFeed } from "../feed-actions";
import { letDown, sheetLayer, useSwipeDown } from "./sheet";
import { localOnly } from "./fs";

/** Files also holds pictures. Use their extensions there and reserve the image picker for Photos.
 *  Video needs the Mac's tools to hear, and OPML belongs to Follow. */
const TYPES = FILE_TYPES.filter((type) => !["mp4", "mov", "m4v", "opml"].includes(type));
const PICKED = TYPES.map((type) => `.${type}`).join(",");
type Picked = Pick<File, "name" | "size" | "arrayBuffer"> & { error?: string };

/** On iOS the two file inputs both open the same menu. Ask the shell for the chosen place directly.
 *  The shell lends just this selection, one file at a time, until it is saved or refused. */
async function pickNative(photos: boolean, take: (files: Picked[]) => Promise<void>) {
  const batch = await invoke<[number, Omit<Picked, "arrayBuffer">[]] | null>("pick_sources", { photos, types: TYPES });
  if (!batch) return take([]);
  const [rid, files] = batch;
  const selection = new Resource(rid);
  try {
    await take(files.map((file, index) => ({ ...file, arrayBuffer: () => invoke<ArrayBuffer>("picked_bytes", { rid, index }) })));
  } finally {
    await selection.close();
  }
}

export type { Waiting } from "../ore";

/** Words typed or pasted and left with a tap outside, a swipe down or Esc, by where it was typed (a skill's page files
 *  it there): that sheet opens with them selected, so Add takes them and typing replaces them, as the Mac's Add box
 *  keeps his words (D342), and a paste's HTML with them, so its headings and pictures still come in. Kept through a
 *  relaunch too (iOS ends the app when it likes: a long paste was gone, real-use round 8); gone once they go in or
 *  he clears the field. */
const leftLinks = kept<{ text: string; pasted: Pasted | null }>("ore.phone-add-drafts");
/** The Follow sheet's own place among them (no skill is named so). */
const FOLLOW = "\0follow";

/** What the field holds: links (a pasted list too) are queued; anything else is the whole text, one source. */
export function phoneEntries(raw: string, pasted: Pasted | null) {
  const list = entries(raw);
  if (list.every((e) => e.kind === "link")) return list;
  // A file path is the Mac's to read; on the phone it is words like any other.
  return withHtml([{ kind: "text" as const, text: raw.trim() }], pasted);
}

/** `ore feed follow`: the feed a link led to, and what it holds. */
export type Followed = { feed: { url: string; title: string }; already: boolean; found: FoundFeed };

/** `skill`: added from a skill's page, it is filed there. */
/** `follow`: the Feed's sheet (D387). It takes one link, of a blog, a newsletter or a YouTube channel, and
 *  follows its feed: nothing is added as a source, as the Mac's Follow box (F385). */
/** `onAdded`'s `open`: the sheet was still up when it went in, so what it added opens (D109); closed meanwhile, he
 *  has moved on (another sheet, another page) and it only says so. */
/** `start`: a link picked in Search (D390): the sheet opens on it and follows it at once, so the wait
 *  and a refusal show here, where he can fix the link. */
/** If Add was closed, a long list of failures can be read when he reopens it with Try again. */
export function AddLink({ skill, follow, start, notify, onClose, have, onOpen, onAdded, onFollowed, fileError, onRetryFiles }: {
  notify: Notify;
  skill?: string;
  follow?: boolean;
  start?: string;
  onClose: () => void;
  onAdded: (text: AddedSource | undefined, open: boolean) => void | Promise<void>;
  /** Every source, so a link already here opens instead of going in again, as on the Mac. */
  have?: Item[];
  onOpen?: (id: string) => void;
  onFollowed?: (r: Followed, link: string, skill?: string) => void;
  fileError?: string;
  onRetryFiles?: (message: string) => void;
}) {
  const place = follow ? FOLLOW : (skill ?? "");
  const left = leftLinks.get(place);
  const [url, setUrl] = useState(start ?? left?.text ?? "");
  const [pasted, setPasted] = useState<Pasted | null>(left?.pasted ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ from: "files" | "text"; message: string } | null>(
    fileError ? { from: "files", message: fileError } : null,
  );
  const box = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  // Focus goes back where it was when the sheet closes, however it closes (a tap outside too).
  // Retrying a batch starts with its report and the pickers. Leave room for those above the keyboard.
  useFocusWhileMounted(fileError ? box : field);
  useEffect(() => { if (!fileError) field.current?.select(); }, [fileError]);
  /** Whether this sheet is still up: an add can end after it was closed and another opened. */
  const up = useRef(true);
  useEffect(() => {
    up.current = true; // again after React's dev remount
    return () => void (up.current = false);
  }, []);
  // A transfer can outlive its sheet. Give it its own progress toast so a second Add
  // cannot hide a late failure or have its own status cleared by the first.
  const slot = useId();
  const report = (message: string, kind: "progress" | "error" | "quiet") => notify(message, kind, undefined, undefined, undefined, undefined, slot);
  // A transfer finishing during the slide out already belongs to the screen behind Add.
  const leaving = () => {
    up.current = false;
    if (busy) report(follow ? "Finding its feed…" : "Adding…", "progress");
  };
  const dismiss = (animate = false) => {
    if (!up.current) return;
    leaving();
    if (animate) letDown(box.current, onClose);
    else onClose();
  };
  useSwipeDown(box, onClose, true, false, leaving);
  const done = () => {
    if (up.current) onClose();
    else report("", "quiet");
  };
  const failed = async (message: string, queued: number, from: "text" | "files", count = 1) => {
    // Each accepted link or file is already in the inbox. Import it even if the next one failed.
    const imported = queued && onAdded(undefined, false);
    if (!up.current) {
      // The files that made it get their own toasts. Put the refusal in front of those,
      // instead of replacing the progress toast behind them.
      await imported;
      report("", "quiet");
      if (from === "files" && onRetryFiles && (count > 1 || message.length > 160)) {
        const title = count > 1 ? `${count} files couldn’t be added.` : "A file couldn’t be added.";
        return void notify(title, "error", undefined, undefined, () => onRetryFiles(message), true, slot);
      }
      return void report(message, "error");
    }
    setError({ from, message });
    setBusy(false);
    if (from === "text") field.current?.focus();
  };
  // One link: what it will come in as, as the Mac's Add box says it; a page the phone can't read says why, and that the Mac tries it.
  const only = !follow && !busy ? phoneEntries(url, pasted) : [];
  // Only what Add would take as a link (queueLink's test): "https://notalink" is refused, never fetched.
  const link = only.length === 1 && only[0]!.kind === "link" && /^https?:\/\/[^\s/]+\.[^\s.]+\S*$/i.test(only[0]!.url) ? only[0]!.url : null;
  const saved = useMemo(() => alreadyHere(link, have ?? []), [link, have]);
  const opens = saved && onOpen && !saved.item.archived_at && (!skill || saved.item.skills.includes(skill)) ? saved.item : null;
  const peek = usePeek(saved ? null : link);
  // Feed discovery shares the phone's write queue. Ordinary pages go straight to the inbox.
  // A page already read as an article goes in at once, whatever its address looks like.
  const article = !!peek && !("refused" in peek);
  const candidate = link && !saved && !article && (feedAddress(link) || showLink(link) || (peek && "refused" in peek && peek.refused.endsWith(FEED_REFUSAL))) ? link : null;
  const { feed, find } = useFeedOf(candidate);
  const direct = !!feed && isItself(feed, candidate);
  const preview = saved ? saved.said : direct ? feed.following ? `You follow ${feed.following}` : `Feed · ${feed.title}` : peek && ("refused" in peek ? retryMessage(peek.refused) : peekLine(peek));
  const remember = (text: string, p: Pasted | null) => (text ? leftLinks.set(place, { text, pasted: p }) : leftLinks.delete(place));
  const add = async () => {
    if (busy || (follow ? !url.trim() : !only.length)) return;
    if (opens) {
      leftLinks.delete(place);
      onClose();
      return onOpen!(opens.id);
    }
    const sent = url;
    let queued = 0;
    setBusy(true);
    const to = skill ? ["--skill", skill] : [];
    try {
      // Go can beat the preview. Only the feed itself qualifies, never a page advertising it.
      const found = candidate && feed === undefined ? await find() : feed;
      const target = follow ? url.trim() : isItself(found, candidate) ? candidate : null;
      if (target) {
        // The words of a link only: anything else is no feed, and is never saved as a source from here.
        if (/\s/.test(target) || !/^(https?:\/\/)?[^\s/]+\.[^\s/]+/i.test(target)) throw new Error("Paste the link of a blog, a newsletter or a YouTube channel.");
        const r = await ore<Followed>("feed", "follow", /^https?:\/\//i.test(target) ? target : `https://${target}`, ...to);
        if (leftLinks.get(place)?.text === sent) leftLinks.delete(place);
        onFollowed?.(r, r.feed.url, skill);
        done();
        return;
      }
      let text: AddedSource | undefined;
      for (const e of only) {
        if (e.kind === "link") {
          await ore("inbox", "--add", e.url, ...to);
          queued++;
        } else if (e.kind === "text") {
          const { args, stdin } = addArgs(e);
          text = await oreWith<AddedSource>(stdin, ...args, ...to);
        }
      }
      // Only what went in leaves: words typed into a sheet opened since stay.
      if (leftLinks.get(place)?.text === sent) leftLinks.delete(place);
      onAdded(text, up.current);
      done();
    } catch (e) {
      if (queued) {
        const rest = only.slice(queued).map((entry) => entry.kind === "link" ? entry.url : "").join("\n");
        if (leftLinks.get(place)?.text === sent) remember(rest, null);
        if (up.current) { setUrl(rest); setPasted(null); }
      }
      await failed(errorText(e), queued, "text");
    }
  };
  const began = useRef(false);
  useEffect(() => {
    if (!start || began.current) return;
    began.current = true;
    remember(start, null); // a follow that fails and is left is there the next time, as a link he typed is
    void add();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const files = useRef<HTMLInputElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const pick = async (list: Picked[]) => {
    if (busy) return;
    if (!list.length) {
      if (up.current) setBusy(false);
      else report("", "quiet");
      return;
    }
    setError(null);
    setBusy(true);
    let queued = 0;
    const errors: string[] = [];
    for (const f of list) {
      // A refusal belongs to that one file. Still try every later selection.
      if (f.error) {
        errors.push(`“${f.name}” ${f.error}`);
        continue;
      }
      if (!f.size) {
        errors.push(`“${f.name}” is empty. Choose a copy with content.`);
        continue;
      }
      try {
        await queuePicked(f.name, new Uint8Array(await f.arrayBuffer()), skill);
        queued++;
      } catch (e) {
        errors.push(`Couldn’t add “${f.name}”. ${errorText(e)}`);
      }
    }
    if (errors.length) {
      const saved = queued ? `${queued} ${queued === 1 ? "file" : "files"} saved for import.\n` : "";
      return failed(saved + errors.join("\n"), queued, "files", errors.length);
    }
    onAdded(undefined, up.current);
    done();
  };
  const fromInput = (input: HTMLInputElement) => {
    const list = Array.from(input.files ?? []);
    input.value = ""; // the same file can be picked again after a refusal
    void pick(list);
  };
  const choose = (place: "files" | "photos") => {
    if (!isTauri()) return (place === "files" ? files : photos).current?.click();
    // The sheet comes back into view while the provider is still fetching a large file.
    setBusy(true);
    void pickNative(place === "photos", pick).catch((e) => failed(errorText(e), 0, "files"));
  };
  return sheetLayer(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && dismiss(true)}>
      <Trap>
        <form ref={box} tabIndex={-1} noValidate className="panel sheet add-link" role="dialog" aria-modal="true" aria-label={follow ? "Follow a feed" : "Add a source"}
          onSubmit={(e) => (e.preventDefault(), void add())}
          onKeyDown={(e) => e.key === "Escape" && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229 && (e.stopPropagation(), dismiss())}>
          {!follow && (
            <header>
              <button type="button" aria-label="Close add" onClick={() => dismiss(true)}><X /></button>
              {busy ? <Working label="Adding…" /> : "Add a source"}
              <button type="submit" disabled={!only.length}>{opens || (direct && feed?.following && !skill) ? "Open" : direct ? "Follow" : "Add"}</button>
            </header>
          )}
          <Grow
            ref={field}
            className="field"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={follow ? "Paste a blog, newsletter or channel link" : "Paste a link or text"}
            aria-label={follow ? "Link to follow" : "Link or text"}
            inputMode={follow ? "url" : undefined}
            aria-invalid={error?.from === "text"}
            aria-describedby={error?.from === "text" ? "add-link-error" : undefined}
            value={url}
            readOnly={busy}
            onChange={(e) => {
              const p = e.target.value.trim() ? pasted : null;
              setUrl(e.target.value);
              setPasted(p);
              remember(e.target.value, p);
              setError(null);
            }}
            // The paste as it came, so a page's headings, tables and pictures come in with it, as on the Mac.
            onPaste={(e) => {
              const f = e.currentTarget;
              if (!f.value.trim() || f.selectionEnd - f.selectionStart === f.value.length) {
                const p = { text: e.clipboardData.getData("text/plain"), html: pastedHtml(e.clipboardData) };
                setPasted(p);
                remember(f.value, p);
              }
            }}
            // The keyboard's Go adds, as the one-line field's did; pasted text keeps its lines.
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229 && (e.preventDefault(), void add())}
          />
          {error ? <p className="phone-error" id="add-link-error" role="alert">{error.message}</p> : preview && (
            <p className="add-link-peek">{preview}</p>
          )}
          {follow ? (
            <button className="pill-btn" type="submit" disabled={!url.trim() || busy}>
              {busy ? <Working label="Finding its feed…" /> : "Follow"}
            </button>
          ) : (
            <>
              <button className="add-link-file" type="button" disabled={busy} onClick={() => choose("files")}>
                <FileText /> Choose a file <CaretRight />
              </button>
              <input ref={files} type="file" hidden multiple accept={PICKED} aria-label="Files" onChange={(e) => fromInput(e.currentTarget)} />
              <button className="add-link-file" type="button" disabled={busy} onClick={() => choose("photos")}>
                <Image /> Photo library <CaretRight />
              </button>
              <input ref={photos} type="file" hidden multiple accept="image/*" aria-label="Photos" onChange={(e) => fromInput(e.currentTarget)} />
              <button className="add-link-file" type="button" disabled={busy} onClick={() => camera.current?.click()}>
                <Camera /> Take a photo <CaretRight />
              </button>
              <input ref={camera} type="file" hidden capture="environment" accept="image/*" aria-label="Camera" onChange={(e) => fromInput(e.currentTarget)} />
            </>
          )}
        </form>
      </Trap>
    </div>,
  );
}

/** A link only the Mac can read (a video's transcript needs its tools) isn't a failure: it says where it
 *  comes in. Anything else the phone couldn't read keeps its reason, and the Mac tries it. */
export function macOnly(error: string): string | null {
  if (/is a playlist/.test(error)) return "Your Mac adds a playlist as a course, each video a lesson.";
  // The Mac tried the course and needs a tool it lacks: say so, not that it will come in.
  if (/course’s videos need yt-dlp/.test(error)) return "Your Mac needs yt-dlp for this course’s videos: run brew install yt-dlp there.";
  if (/yt-dlp/.test(error)) return "A video comes in through your Mac.";
  if (/Transcribing audio needs/.test(error)) return "Your Mac writes the transcript for a podcast.";
  if (/scanned pages/.test(error)) return "Your Mac reads the text in a picture or a scan.";
  if (/only on the Mac|on a Mac only/.test(error)) return "This one comes in through your Mac.";
  return null;
}

/** How core's refusals name the Mac's way in (core's FROM_TAB starts with it; phone-waiting.test.ts checks). */
export const MAC_WAY = "add it from the browser";

/** Why the phone couldn't read a link, without the Mac's own instructions for its Add box.
 *  In each sentence the clause naming one of them goes, with the rest of that sentence; what came before it
 *  stays, and a sentence that was only that goes whole. */
export function phoneReason(error: string): string {
  const kept = error
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => {
      // The Mac's ways in: its Browser tab, or pasting the text into its add box (said several ways).
      const at = Math.min(...[sentence.indexOf(MAC_WAY), sentence.search(/\bcopy (it|its|the)\b[^.]*\bpaste\b|\bpaste (it|its|the)\b[^.]*\bhere\b/i)].filter((i) => i >= 0));
      if (!Number.isFinite(at)) return sentence;
      const head = sentence.slice(0, at);
      const cut = Math.max(head.lastIndexOf("; "), head.lastIndexOf(", or "), head.lastIndexOf(", then "));
      const left = cut > 0 ? sentence.slice(0, cut).trim() : "";
      return left && (/[.!?]$/.test(left) ? left : `${left}.`);
    })
    .filter(Boolean)
    .join(" ");
  return kept || "Ore couldn’t read this page here.";
}

/** Keep the page's paste alternative (D350) in the phone's words. Only a shared library sends it on to the Mac. */
export function retryMessage(error: string) {
  const paste = (error.includes(MAC_WAY) && /\bpaste\b/i.test(error)) || /copy the page’s text and paste/i.test(error);
  return phoneReason(error) + (paste ? " Copy the page text and paste it in Add a source." : "") + (localOnly() ? "" : " Your Mac will try it.");
}

/** Links on their way in, including those that need another try. */
export function WaitingLinks({ links, reading, onRemove, onRetry }: { links: Waiting[]; reading: boolean; onRemove: (l: Waiting) => void; onRetry: () => void }) {
  if (!links.length) return null;
  return (
    <section>
      <h2>Coming in</h2>
      <ul>
        {links.map((l) => (
          <li key={l.id} className="phone-waiting">
            <span className="phone-title">{l.url.replace(/^https?:\/\/(www\.)?/, "")}</span>
            {l.error && macOnly(l.error) ? (
              <span className="phone-waiting-note phone-waiting-why">{macOnly(l.error)}{localOnly() && " Turn on Ore Sync in Settings to send it."}</span>
            ) : l.error && !reading ? (
              <>
                <span className="phone-error">{retryMessage(l.error)}</span>
                {/* An import tries every one that failed again, so one tap does (a train's tunnel, a site that was down). */}
                <button className="phone-back" onClick={onRetry}>
                  Try again
                </button>
              </>
            ) : (
              reading && (
                <span className="phone-waiting-note">
                  <Working label="Reading" />
                </span>
              )
            )}
            <button className="phone-back" onClick={() => onRemove(l)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
