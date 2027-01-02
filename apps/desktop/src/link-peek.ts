import { useEffect, useState } from "react";
import { timeLeft } from "./Home";
import { ore, type Item, type Peek } from "./ore";
import { linkKey } from "../../../packages/core/src/link-key";

/** What a link will come in as, read while he is still in the add box or sheet (Tyler 2026-12-09: "Link · nfx.com" said
 *  nothing about the page): its title, author and length, or why it won't come in. Null while it reads, and for a link
 *  with nothing quick to read. The Mac's Add box and the iPhone's add sheet both show it. */
export function usePeek(url: string | null): Peek | null {
  const [got, setGot] = useState<{ url: string; peek: Peek | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const t = setTimeout(() => {
      ore<Peek | null>("peek", url).then(
        (peek) => live && setGot({ url, peek }),
        () => live && setGot({ url, peek: null }),
      );
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [url]);
  return url && got?.url === url ? got.peek : null;
}

/** "How to Move Fast · NFX · 6 min": what will come in, at the pace Home's Continue reading counts. */
export const peekLine = (p: Extract<Peek, { title: string }>) =>
  [p.title, p.author, p.words ? timeLeft({ words: p.words, type: p.type }, 0, true) : null].filter(Boolean).join(" · ");

/** The source already here from this link, as `ore add` finds it (a course's lessons aside): Add says so, and opens it. */
export function alreadyHere(url: string | null, items: Item[]): { item: Item; said: string } | null {
  const key = url && linkKey(url);
  const item = key ? items.find((i) => i.url && !i.course && !i.preview && linkKey(i.url) === key) : undefined;
  return item ? { item, said: `Already in ${item.archived_at ? "Archived" : item.status === "done" ? "Done" : "To read"}` } : null;
}
