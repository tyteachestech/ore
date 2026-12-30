import { change, type Change } from "./change";
import { sendPlaces, takePlaces } from "./places";
import { sourceKeys, sourcesOf, store as windowStore, type Store } from "./store";
import { landing, opt, oreWith, searchFieldsOf, type Item, type SearchHit, type Skill, type SourceList, type ore } from "./ore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ranked } from "./match";
import { useLite } from "./Lite";
import { errorText, type Notify } from "./util";

/** Replace just the requested rows, including moves between the live and Archive lists. */
export function mergeSourceRows(before: Item[] | null, rows: Item[], ids: readonly string[], archived: boolean): Item[] {
  const touched = new Set(ids);
  const incoming = new Map(rows.filter((i) => !!i.archived_at === archived).map((i) => [i.id, i]));
  const result = (before ?? []).flatMap((i) => {
    if (!touched.has(i.id)) return [i];
    const next = incoming.get(i.id);
    incoming.delete(i.id);
    return next ? [next] : [];
  });
  return [...result, ...incoming.values()];
}

/** Only the saved pin belongs to this edit. The rest of the command's answer
 *  may include a concurrent change from another device. */
export class SavedPin {
  constructor(readonly id: string, readonly at: Item["pinned_at"]) {}
}

/** How long after an add the AI may still be filing it: past this the run has died (as the Reader's own wait has it). */
const FILING = 20 * 60_000;

type SetRows = (rows: Item[] | ((before: Item[] | null) => Item[])) => void;
type Lists = {
  ore: typeof ore;
  items: SetRows;
  archived: SetRows;
  error: (message: string | null) => void;
  /** Offer prior rows while checking the current files. */
  cached?: boolean;
  /** A preview can show rows, but only a full read can confirm an absence. */
  confirmed?: () => void;
  /** A phone refreshes its skills and capture queue independently of the titles. */
  alongside?: () => { read: Promise<() => void>; error: (message: string | null) => void }[];
  /** The window's store (store.ts) unless a test brings its own. */
  store?: Store;
};

/** One reader on both devices. A change settling across a full read owes a full
 *  read, even if that change only wrote one row. A launch preview never pays it. */
export function sourceLists(io: Lists) {
  const store = io.store ?? windowStore;
  // Which reads land, against every write to a source, from this list or any other screen (store.ts).
  const reads = store.reader();
  const guard = { begin: () => reads.begin(["sources"]) };
  // Read again what a write settled, from the first read on: a copy React made and dropped (StrictMode) never reads.
  let following = false;
  const follow = () => void (following ||= !!store.follow("sources", (keys) => void refresh(sourcesOf(keys))));
  let missed = false;
  let opening: "first" | "waiting" | "current" = "first";
  let requested = io.cached;
  let previewRead: ReturnType<typeof guard.begin> | undefined;
  let unavailable: string | null = null;
  const unconfirmed = new Map<string, Item>();
  // Just added, and the AI is still filing it: that runs on its own and writes to the library with no word to the app,
  // so its row is read again until it lands. Without this "No skill" kept a source long filed, until a relaunch.
  const filing = new Map<string, number>(); // when each was added
  const opened = Date.now(); // one added before this is not just added
  let filingTimer: ReturnType<typeof setTimeout> | undefined;
  /** `rows` answer a read of `asked`: one asked for with no row has left the library. */
  const watchFiling = (rows: Item[], asked: Iterable<string>) => {
    for (const id of [...asked]) filing.delete(id);
    for (const i of rows) if (Date.parse(i.captured_at) >= opened && !i.enriched_at && !i.enrich_error && !i.enrich_skipped && !i.archived_at && !i.preview) filing.set(i.id, Date.parse(i.captured_at));
    for (const [id, added] of filing) if (!(Date.now() - added < FILING)) filing.delete(id);
    if (filing.size) filingTimer ??= setTimeout(() => void readFiling(), 5000);
  };
  const polls = store.reader();
  /** A read of its own, beside the lists' reads: no one asked for it, so it never holds one up or shows its failure. */
  const readFiling = async () => {
    filingTimer = undefined;
    const ids = [...filing.keys()];
    if (!ids.length) return;
    const read = polls.begin(["sources"]);
    const at = shown;
    const rows = await io.ore<Item[]>("ls", "--ids", ids.join(",")).catch(() => null);
    const lands = !!rows && read.unchanged() && at === shown; // rows a list read showed meanwhile are newer
    if (lands) show(rows, ids);
    watchFiling(lands ? rows : [], lands ? ids : []);
  };
  let shown = 0;
  const show = (rows: Item[], ids?: readonly string[], preview = false) => {
    shown++;
    if (ids) for (const id of ids) unconfirmed.delete(id);
    else unconfirmed.clear();
    for (const row of rows) if (preview || row.unavailable) unconfirmed.set(row.id, { ...row });
    if (ids) {
      io.items((before) => mergeSourceRows(before, rows, ids, false));
      io.archived((before) => mergeSourceRows(before, rows, ids, true));
    } else {
      const active = rows.filter((i) => !i.archived_at);
      const archived = rows.filter((i) => i.archived_at);
      // Neither half of the preview can establish that a list is empty.
      if (!preview || active.length) io.items(active);
      if (!preview || archived.length) io.archived(archived);
    }
  };

  // A phone can start on Today and need the list later, before the first
  // read has finished. The same guard covers either order and repeated taps.
  const preview = () => {
    requested = true;
    const read = previewRead;
    if (!read || opening !== "waiting") return;
    previewRead = undefined;
    if (!read.unchanged()) return;
    void io.ore<SourceList | null>("ls", "--cached", "--all").then((last) => {
      // A later pending read still needs this preview. A write or a current
      // answer (including an empty folder) makes it obsolete.
      if (last?.items.length && opening === "waiting" && read.unchanged()) show(last.items, undefined, true);
    }, () => { /* only the fresh read can report a failure */ });
  };

  // Only Try again waits for the inbox and skills. If another refresh takes
  // over, its results finish the retry, even if the old read never answers.
  const retries: (() => void)[] = [];
  const refresh = (sources?: readonly string[], options?: { retry: boolean }) => {
    if (!options?.retry) return load(sources);
    return new Promise<void>((done) => {
      retries.push(done);
      if (retries.length === 1) void load(sources);
    });
  };

  const load = async (sources?: readonly string[]) => {
    follow();
    const ids = sources?.length && !missed ? sources : undefined;
    const read = guard.begin();
    missed = true;
    if (opening === "first") {
      opening = "waiting";
      if (!ids) previewRead = read;
      if (requested) preview();
    }
    let alongside: Promise<void>[] = [];
    try {
      const list = ids ? io.ore<Item[]>("ls", "--ids", ids.join(",")).then((items) => ({ items, unavailable: [] })) : io.ore<SourceList>("ls", "--all");
      // Each part can appear as soon as it is read. A stalled inbox must not stall the sources or skills.
      alongside = (io.alongside?.() ?? []).map(({ read: part, error }) =>
        part.then((apply) => {
          if (!read.lands()) return;
          apply();
          error(null);
        }).catch((e) => {
          if (read.lands()) error(errorText(e));
        }));
      const rows = await list;
      if (!read.newest()) return;
      if ((missed = !read.lands())) return;
      opening = "current";
      previewRead = undefined;
      if ("places" in rows) takePlaces(rows.places), void sendPlaces();
      show(rows.items, ids);
      watchFiling(rows.items, ids ?? filing.keys());
      // A targeted read knows nothing about the other files that failed.
      if (!ids) {
        unavailable = rows.unavailable[0] ?? null;
        io.confirmed?.();
      }
      io.error(unavailable);
    } catch (e) {
      if (read.newest()) io.error(errorText(e));
    } finally {
      const finish = () => {
        if (!read.newest()) return;
        for (const done of retries.splice(0)) done();
      };
      if (retries.length) void Promise.all(alongside).then(finish);
      else finish();
    }
  };

  const listChange = (notify: Notify, c: Change) => {
    follow();
    const pending = c.sources?.flatMap((id) => unconfirmed.get(id) ?? []) ?? [];
    // A preview may predate a rename or filing on the other device. Verify only the
    // affected rows, in write order, without waiting for the rest of the library.
    let verified = !pending.length;
    const write = async (on: boolean) => {
      if (!verified) {
        const now = await io.ore<Item[]>("ls", "--ids", pending.map((i) => i.id).join(","));
        const index = new Map(now.map((i) => [i.id, i]));
        for (const displayed of pending) {
          const saved = index.get(displayed.id);
          if (!saved || editable(saved) !== editable(displayed)) throw new Error("This source changed. Check the updated list and try again.");
        }
        verified = true;
      }
      const result = await c.write(on);
      // A second edit queued on this preview must recheck it against the
      // actual saved pin. Never accept a changed filing or mutate a visible row.
      if (result instanceof SavedPin) {
        for (const row of pending) if (row.id === result.id) row.pinned_at = result.at;
      }
      // Checked and written: the row on screen is his saved row now. A change he makes next starts from it, so it
      // is no longer the saved list's to check; checked against that list it was refused as changed (F2169). An
      // edit queued before this one landed keeps its own check, so an outside edit made meanwhile still stops it.
      for (const row of pending) if (unconfirmed.get(row.id) === row) unconfirmed.delete(row.id);
      return result;
    };
    // Counted from when it is asked, so a read begun while it waits its turn never lands; the store reads its rows
    // again once it settles (store.ts). An Undo or Redo that fails after a write of this change saved reads them
    // too: what `show` put back is checked against the library. A first write that fails changed nothing.
    let saved = false;
    const out = (p: Promise<unknown>) => {
      store.writing(sourceKeys(c.sources), p, () => saved);
      void p.then(() => (saved = true), () => {});
    };
    return change(notify, { out, ...c, write }).then((ok) => {
      if (!ok && (missed || !verified)) void refresh();
      return ok;
    });
  };
  return { refresh, listChange, preview };
}

const editable = (i: Item) => JSON.stringify([i.title, i.author, i.status, i.skills, i.priority, i.pinned_at, i.archived_at, i.course]);

/** The Mac's lists and Reading on the phone: metadata first, then passages in the remaining sources (D203). */
export function useSourceSearch(tabRows: Item[], skills: Skill[], q: string, sourcesReady: boolean, /** A source is open over the list: what he changes there can change what matches, so the text is searched again on the way back. */ covered = false) {
  const pasted = useRef<string | null>(null);
  /** Each source whose text, highlights or notes hold the words: its best match's line and where opening it lands
   *  (as ⌘K's does). Every source that has one, so a tab or filter is never left with only those that made a
   *  cut across the whole library. `error`: why searching the text failed, so it never reads as "nothing matches". */
  const [hits, setHits] = useState<{ q: string; snip: Map<string, string>; at: Map<string, string | undefined>; error?: string }>({ q: "", snip: new Map(), at: new Map() });
  const fieldsOf = useMemo(() => searchFieldsOf(tabRows, skills), [tabRows, skills]);
  const byTitle = useMemo(() => (q ? ranked(tabRows, q, fieldsOf) : tabRows), [tabRows, q, fieldsOf]);
  const titled = useMemo(() => new Set(byTitle), [byTitle]);
  /** The rows a match in the text can add, in the list's order (one per line, `--within`): the first ones get their line. */
  const rest = useMemo(() => (q ? tabRows.flatMap((r) => (titled.has(r) ? [] : [r.id])).join("\n") : ""), [q, tabRows, titled]);
  /** Rows past those, shown without their line, ask for it as they near the screen. */
  const asked = useRef(new Set<string>());
  const wanted = useRef(new Set<string>());
  const flushWanted = useRef(0);
  useEffect(() => {
    if (!q || !sourcesReady || covered) return;
    const paste = pasted.current === q;
    pasted.current = null;
    let live = true;
    const t = setTimeout(() => {
      oreWith<SearchHit[]>(rest, "search", opt("query", q), "--sources", "--within").then(
        (r) => {
          const snip = new Map<string, string>();
          const at = new Map<string, string | undefined>();
          for (const h of r) if (h.item) (snip.set(h.item, h.snippet ?? ""), at.set(h.item, landing(h, q)));
          if (!live) return;
          asked.current = new Set();
          setHits({ q, snip, at });
        },
        (e) => live && setHits({ q, snip: new Map(), at: new Map(), error: errorText(e) }),
      );
    }, paste ? 0 : 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, rest, sourcesReady, covered]);
  const wantSnippet = useCallback(
    (id: string) => {
      if (asked.current.has(id)) return;
      asked.current.add(id);
      wanted.current.add(id);
      clearTimeout(flushWanted.current);
      flushWanted.current = window.setTimeout(() => {
        const ids = [...wanted.current];
        wanted.current = new Set();
        const at = hits.q;
        oreWith<SearchHit[]>(ids.join("\n"), "search", opt("query", at), "--sources", "--within").then(
          (r) => setHits((h) => (h.q !== at ? h : { ...h, snip: new Map([...h.snip, ...r.flatMap((x) => (x.item && x.snippet ? [[x.item, x.snippet] as const] : []))]) })),
          () => {}, // the row keeps no line, as before it asked
        );
      }, 50);
    },
    [hits.q],
  );
  const byText = useMemo(
    () => (q && hits.q === q ? tabRows.filter((r) => hits.snip.has(r.id) && !titled.has(r)) : []),
    [tabRows, titled, hits, q],
  );
  return { byTitle, byText, titled, hits, wantSnippet, pasted };
}

/** A row found in its text but shown without its line: asks for it once the row nears the screen. */
export function WantsLine({ id, want }: { id: string; want: (id: string) => void }) {
  const lite = useLite();
  useEffect(() => {
    if (!lite) want(id);
  }, [lite, id, want]);
  return null;
}
