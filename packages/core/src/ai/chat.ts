import { z } from "zod";
import { findAnnotation } from "../annotations.ts";
import { findCard, rubricProblem } from "../cards.ts";
import type { Library } from "../library.ts";
import type { AiStamp } from "../items.ts";
import { findVariant } from "../remix.ts";
import { chooseVendor, parseOutput, runChatTurn, vendorSchema } from "./adapter.ts";
import { retrieve } from "./ask.ts";
import { loadPrompt } from "./prompts.ts";

export const ChatOutput = z.strictObject({
  reply: z.string().min(1),
  card: z.strictObject({ question: z.string().trim().min(1), answer: z.string().trim().min(1), rubric: z.array(z.string().trim().min(1)) }).nullable(),
});

/** A session as "Ask about this" hands it out: `<vendor>:<id>`, so a follow-up after he switched AI (Settings › AI,
 *  ORE_AI) never asks one vendor to resume the other's session (Codex deep scan 2). A bare id is the current vendor's. */
const sessionOf = (s: string | undefined, vendor: string) => {
  const m = s?.match(/^(claude|codex):(.+)$/);
  return !s ? undefined : !m ? s : m[1] === vendor ? m[2] : undefined;
};

/** One message in "Ask about this" (D61), after he has answered the card (D34.3). The first turn
 *  sends the card, his answer and the passage; later turns pass `session` and only his message. A session
 *  from another vendor starts a new one, sent the card, his answer and the passage again.
 *  A proposed card is returned for him to apply (`ore card set`); nothing is written here, and no
 *  rating is suggested (D21). */
// On a variant (D66) the chat sees the variant he answered and the original, so "why is this the
// same idea?" has an answer.
export type AskProgress = { reply: string; session: string; ai: AiStamp };

export async function askAboutCard(lib: Library, cardRef: string, a: { message: string; answer?: string; session?: string; variant?: string; onProgress?: (p: AskProgress) => void }) {
  if (!a.message.trim()) throw new Error("message is empty");
  const card = findCard(lib, cardRef);
  const prompt = loadPrompt("chat");
  let message = a.message.trim();
  const vendor = chooseVendor(lib, "tutor");
  const session = sessionOf(a.session, vendor);
  const v = a.variant ? findVariant(lib, card.meta.id, a.variant) : null;
  const kind = v ? "prompt" : card.meta.kind;
  if (!session) {
    let passage: { source: string; text: string } | undefined;
    if (card.meta.annotation) {
      try {
        const { item, annotation } = findAnnotation(lib, card.meta.annotation);
        passage = { source: item.meta.title, text: annotation.exact };
      } catch {
        // the highlight is gone; the chat still has the card
      }
    }
    const shown = v ? { question: v.question, model_answer: v.answer, rubric: v.rubric } : { question: card.question, model_answer: card.answer, rubric: card.rubric };
    const original = v ? { original: { question: card.question, model_answer: card.answer, rubric: card.rubric, note: "He answered a new version of this exercise that tests the same idea in a new case." } } : {};
    const context = { ...shown, kind: kind === "prompt" ? "Explain" : "Fact", his_answer: a.answer?.trim() || "(no idea)", passage, ...original };
    message = `Exercise (JSON):\n${JSON.stringify(context, null, 2)}\n\nHis message:\n${message}`;
  }
  // What his library holds on what he asked, his notes and highlights among it, goes with every turn: left with only
  // the exercise, the chat told him it had searched and that his notes and their source did not exist.
  const held = retrieve(lib, a.message, 6).map((p) => ({ source: p.title, what: p.from === "note" ? "his note" : p.from === "highlight" ? "his highlight and its note" : p.from === "skill" ? "his note on a skill" : "the source's text", text: p.text.length > 700 ? `${p.text.slice(0, 700)}…` : p.text }));
  if (held.length) message += `\n\nFrom his library, for this message (JSON):\n${JSON.stringify(held, null, 2)}`;
  const onProgress = a.onProgress && ((p: { reply: string; session: string; model: string }) => a.onProgress!({
    reply: p.reply,
    session: `${vendor}:${p.session}`,
    ai: { vendor, model: p.model, prompt_version: prompt.version },
  }));
  const r = await runChatTurn(lib, { prompt: "chat", system: prompt.text, message, schema: vendorSchema(ChatOutput, vendor), session, cwd: lib.root, onProgress });
  const out = ChatOutput.parse(parseOutput(r.output));
  const proposal = out.card && !rubricProblem(kind, out.card.rubric) ? out.card : null;
  if (v && proposal && proposal.rubric.length !== v.rubric.length) {
    throw new Error(`This version keeps its ${v.rubric.length} key points. Ask to reword them in the same order.`);
  }
  return { card: card.meta.id, reply: out.reply, proposal, session: `${r.vendor}:${r.session}`, ai: { vendor: r.vendor, model: r.model, prompt_version: prompt.version } };
}
