// What leaves a tutor chat as text: a reply, or the whole chat.
import type { TutorTurn } from "./Tutor";

/** A reply's words without the [n] markers of its sources (the pills), and only those: `arr[0]` in a reply stays. */
export function replyText(t: Pick<TutorTurn, "reply" | "steps" | "citations">): string {
  const cited = new Set((t.citations ?? []).map((c) => String(c.n)));
  return [t.reply, ...(t.steps ?? []).map((x, i) => `${i + 1}. ${x}`)].join("\n\n").replace(/\s?\[(\d+)\](?!\()/g, (m, n: string) => (cited.has(n) ? "" : m));
}
/** A chat as Markdown: each question as a quote, its reply, and what the reply cites. */
export function chatText(c: { title: string; turns: TutorTurn[] }): string {
  const sources = (t: TutorTurn) => [...new Set((t.citations ?? []).map((x) => ("url" in x ? `[${x.title}](${x.url})` : x.title)))];
  return [
    `# ${c.title}`,
    ...c.turns.flatMap((t) => [
      [...(t.selected ? [`“${t.selected}”`] : []), t.message].join("\n").split("\n").map((l) => `> ${l}`).join("\n"),
      ...(t.reply ? [replyText(t)] : []),
      ...(t.reply && sources(t).length ? [`Sources: ${sources(t).join(" · ")}`] : []),
    ]),
  ].join("\n\n") + "\n";
}
