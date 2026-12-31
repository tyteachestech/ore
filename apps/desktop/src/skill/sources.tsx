// The sources a skill page names, each with its picture, and how far he is in one.
import { useEffect, useState, type ReactNode } from "react";
import { timeLeft } from "../Home";
import { ore, type Item } from "../ore";
import { ThumbLine } from "../Ring";
import { KindMark, Thumb } from "../Thumb";
import { load, useLibraryChanges } from "../util";

/** These sources, by id, read again when the library changes. */
export function useSources(ids: string[]): Map<string, Item> {
  const [map, setMap] = useState<Map<string, Item>>(new Map());
  const changes = useLibraryChanges();
  const key = [...new Set(ids)].sort().join(",");
  useEffect(() => {
    if (!key) return;
    let live = true;
    ore<Item[]>("ls", "--ids", key).then((r) => live && setMap(new Map(r.map((i) => [i.id, i]))), () => {});
    return () => void (live = false);
  }, [key, changes]);
  return map;
}

export const placeIn = (id: string): number => Number(load(`ore.pos.${id}`) ?? 0) || 0;

/** How far he is, in words: what is left of it, or that it is not started. */
export function howFar(i: Item): string {
  if (i.status === "done") return "Finished";
  const at = placeIn(i.id);
  const started = at >= 0.02 || i.status === "reading";
  const span = timeLeft(i, at, at < 0.02);
  return started ? (at >= 0.02 ? span ?? "Reading" : ["Started", span].filter(Boolean).join(" · ")) : ["Not started", span].filter(Boolean).join(" · ");
}

/** A source's picture with his place along its foot. `titled`: without a picture, its title is its cover. */
export function Picture({ item, titled }: { item: Item | undefined; titled?: boolean }) {
  const at = item ? placeIn(item.id) : 0;
  return (
    <span className="desk-pic">
      {item ? <Thumb item={item} iconSize={16} blank={titled && <span className="sh-face" data-kind={item.type}><b>{item.title}</b><KindMark item={item} /></span>} /> : <span className="thumb none" />}
      {item && item.status !== "done" && at >= 0.02 && <ThumbLine share={at} />}
    </span>
  );
}

/** A source as a line: its picture, its title, and one thing about it. */
export function SourceLine({ item, title, sub, onOpen }: { item: Item | undefined; title: string; sub?: ReactNode; onOpen: () => void }) {
  return (
    <button className="desk-source" onClick={onOpen}>
      <Picture item={item} />
      <span className="desk-source-words">
        <span className="t">{item?.title ?? title}</span>
        {sub && <span className="s">{sub}</span>}
      </span>
    </button>
  );
}
