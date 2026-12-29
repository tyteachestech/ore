import { markText } from "../../../packages/core/src/marks";
import { draftKey, FIELDS, type Highlights } from "./highlights";
import { visible, type Doc, type Item } from "./ore";
import { store as windowStore, type Store } from "./store";
import { errorText, save } from "./util";

/** What he sets by hand in the page's head: his until the write that crossed a read is in. */
const head = (d: Pick<Item, "title" | "author" | "skills">) => ({ title: d.title, author: d.author, skills: d.skills });

/** One open document on either device. A wake can cross a filing, a highlight edit, a download or
 *  leaving the page entirely. Only the latest read may touch the page or stamp it as opened. */
export function readerSource(io: {
  /** The window's store (store.ts) unless a test brings its own. */
  store?: Store;
  recheck: () => Promise<void>;
  run: <T>(...args: string[]) => Promise<T>;
  highlights: Pick<Highlights, "reading" | "read" | "setNote">;
  drafts: { get: (id: string) => { note: string; was: string } | null | undefined };
  show: (update: (doc: Doc | null) => Doc | null) => void;
  error: (message: string | null) => void;
  giveUp: () => void;
  first: (doc: Doc) => void;
}) {
  const store = io.store ?? windowStore;
  // Its reads land against every write to this source, from this page or any other screen (store.ts).
  const reads = store.reader();
  const filings = { begin: (id: string) => reads.begin([`sources/${id}`]) };
  let unfollow: (() => void) | undefined;
  const hl = io.highlights;
  let opened: { id: string; body: string } | undefined;
  let generation = 0;
  let unread = "";
  let checked = 0;

  function open(id: string, page: { warn: (why: string) => void; reload: () => void; changed: () => void }, tries = 0) {
    const at = ++generation;
    // A mount discarded before the first paint needs no CLI process.
    queueMicrotask(async () => {
      if (at !== generation) return;
      // Try again must actually ask for previously unavailable files. An ordinary
      // wake should still respect the phone’s limit on automatic retries.
      if (tries !== checked) {
        checked = tries;
        try { await io.recheck(); } catch (e) {
          if (at === generation) io.error(errorText(e));
          return;
        }
        if (at !== generation) return;
      }
      // A write to it from anywhere (the lists' filing, the terminal's `ore`) reads its row again once it lands:
      // followed from before the read, so one that settles while it is out is read again too.
      unfollow?.();
      unfollow = store.follow(`sources/${id}`, () => void check(id, true));
      const filing = filings.begin(id);
      const since = hl.reading();
      io.run<Doc>("show", id, "--annotations").then(
        (d) => {
          if (at !== generation) return;
          const again = opened?.id === id;
          // A different body needs fresh ranges. The page remounts before any highlights move.
          if (again && opened!.body !== d.body) return page.reload();
          unread = "";
          io.error(null);
          io.show((cur) => cur?.id === id && !filing.unchanged() ? { ...d, ...head(cur) } : d);
          if (!d.enriched_at && !d.prequestions?.length && (d.enrich_error || d.enrich_skipped || Date.now() - Date.parse(d.captured_at) > 20 * 60_000)) io.giveUp();
          const server = (d.annotations ?? []).filter(visible);
          hl.read(server, again, since);
          if (again) return;
          opened = { id, body: d.body };
          // A draft is recoverable automatically only while the saved words still match.
          for (const a of server) for (const field of FIELDS) {
            const mine = io.drafts.get(draftKey(a.id, field));
            if (mine && mine.was === markText(a, field) && mine.note.trim() !== mine.was)
              void hl.setNote(a.id, mine.note.trim(), field, false).catch(() => {});
          }
          io.first(d);
          // Its row in the lists reads again once this lands (`opened` touches it, store.ts).
          if (d.preview) return;
          // For Continue reading, at once and to the minute: the library's own stamp waits ten between two (`markOpened`).
          save(`ore.opened.${id}`, new Date().toISOString());
          void io.run("opened", id).catch((e) => page.warn(errorText(e)));
        },
        (e) => {
          if (at !== generation) return;
          const why = errorText(e);
          if (opened?.id !== id) return io.error(why);
          if (/^no item matches/.test(why)) return io.error("This source is no longer in your library: it was moved or deleted outside Ore.");
          // Keep the last readable text. Warn once until a fresh copy arrives.
          if (/doc\.md can’t be read/.test(why) && unread !== why) page.warn(`${why}. This is the text Ore last read.`);
          unread = /doc\.md can’t be read/.test(why) ? why : "";
        },
      );
    });
    return () => {
      if (at !== generation) return;
      generation++;
      unfollow?.();
      unfollow = undefined;
    };
  }

  /** Reads its row: the skills as saved, and, while waiting on its enrich (not `filed`, after a write), what it drafted. */
  async function check(id: string, filed = false) {
    const at = generation;
    const filing = filings.begin(id);
    const rows = await io.run<Item[]>("ls", "--ids", id).catch(() => []);
    if (at !== generation || !filing.newest() || opened?.id !== id) return;
    const d = rows.find((i) => i.id === id);
    // Filed or renamed meanwhile, from here or another screen: its head as saved, unless a write to it is still out.
    // Only when they differ: a new doc for the same head redraws the page under a click.
    if (d && filing.unchanged()) io.show((cur) => (cur && JSON.stringify(head(cur)) !== JSON.stringify(head(d)) ? { ...cur, ...head(d) } : cur));
    if (filed) return;
    if (d && (d.enriched_at || d.prequestions?.length)) {
      io.show((cur) => cur && { ...cur, prequestions: d.prequestions ?? [], skills: filing.unchanged() ? d.skills : cur.skills, suggested_skill: d.suggested_skill, enriched_at: d.enriched_at });
    } else if (d?.enrich_error) {
      io.show((cur) => cur && { ...cur, enrich_error: d.enrich_error });
      io.giveUp();
    }
  }
  return { open, check };
}
