import { Fragment, type MarkType, type Node as PmNode } from "@milkdown/kit/prose/model";

export type PasteTarget = { kind: "item" | "skill"; id: string; title: string };

const TYPED = /\[\[([^[\]\n]+)\]\]/g;

/** Pasted text that names a source or a skill as he would type it, `[[Title]]`, becomes the link typing makes
 *  (D39): pasted, it stayed literal brackets (real-use rounds 9 to 13). Only a title that is exactly one source's or
 *  skill's, whatever its capitals; anything else, and text in code, stays as pasted. */
export function linkTitles(f: Fragment, link: MarkType, targets: PasteTarget[]): Fragment {
  const by = new Map<string, PasteTarget | null>();
  for (const t of targets) {
    const k = t.title.trim().toLowerCase();
    by.set(k, by.has(k) ? null : t);
  }
  const out: PmNode[] = [];
  f.forEach((n) => {
    if (n.type.spec.code) return void out.push(n);
    if (!n.isText || n.marks.some((m) => m.type.spec.code || m.type === link)) return void out.push(n.isText ? n : n.copy(linkTitles(n.content, link, targets)));
    const text = n.text ?? "";
    let at = 0;
    for (const m of text.matchAll(TYPED)) {
      const t = by.get(m[1]!.trim().toLowerCase());
      if (!t) continue;
      if (m.index > at) out.push(n.cut(at, m.index));
      out.push(n.type.schema.text(t.title, [...n.marks, link.create({ href: `ore:${t.kind}/${t.id}` })]));
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push(at ? n.cut(at) : n);
  });
  return Fragment.fromArray(out);
}
