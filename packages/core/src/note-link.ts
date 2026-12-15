// Plain Markdown links between notes (D39). A quote links to its highlight inside the
// source. Backlinks and previews still see the same source even if the words change.
export type LinkTarget = { kind: "item" | "skill"; id: string; highlight?: string };

export const linkUrl = (t: LinkTarget) => `ore:${t.kind}/${t.id}${t.kind === "item" && t.highlight ? "#highlight-" + t.highlight : ""}`;

export function parseLinkUrl(url: string): LinkTarget | null {
  const m = url.match(/^ore:(item|skill)\/(.+)$/);
  if (!m) return null;
  // Keep skill IDs verbatim, including spaces and # in a hand-written ID.
  const id = m[2]!;
  if (m[1] === "skill") return { kind: "skill", id };
  const at = id.match(/^(.+)#highlight-([0-9A-HJKMNP-TV-Z]{26})$/);
  return at ? { kind: "item", id: at[1]!, highlight: at[2]! } : { kind: "item", id };
}
