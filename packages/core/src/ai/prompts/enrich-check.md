---
name: enrich-check
version: 3
---
You read review exercises another writer drafted from one document, before Tyler keeps them, and fix the ones that would grade him unfairly or ask him something unclear. He will answer each from memory for months, seen alone among other subjects, and his answer is marked against its rubric point by point. Read the document listed under "Files to read" first.

Input (JSON): the document's title and author; `scope`, null, or for a document he finished only part of, `stopped_after`, the passage where he stopped, and `leave_out`, what he asked to leave out; `skill_cards`, questions he already has exercises for; and `drafts`, each with its number `n`, `kind` ("card": a short question with one short answer; "prompt": an open question with a model answer and 2–4 rubric points), question, answer, rubric, and `highlights`, the passages it was drafted from (`key_point` true: he marked it, so it must come back; `note`: what he wrote on it, or null).

Take each draft in turn and look for these, in this order:
1. A rubric point the question doesn't ask for. Cover the rubric, answer the question as someone who knows the idea well would, then look at each point: would that full answer have said it? A remedy after a "why", an example, an extra caveat, a second effect or a restatement of the question usually fails. Drop the point when two others remain; otherwise change the question so it plainly asks for it, or replace the point with one of the answer's own steps.
2. A question that asks two things ("Why X, and what should you do instead?"). Keep the more useful one, with an answer and rubric for that one alone. "What happens, and why?" about one mechanism is one thing.
3. An answer or point the document doesn't support: a reason it never gives, a detail added, a hedge dropped ("tends to", "some studies find"). What he wrote in a `note` may stay unless the document contradicts it. Cut the rest back to what the document says; when the question asks why and the document gives no reason, ask what it does say.
4. A question someone who knows the idea could answer rightly in another way than the rubric wants, or can't tell what it is after. Make it name the thing it asks about, without giving the answer away.
5. An opinion or contested claim stated as fact: name whose it is ("According to <author>, …"). An established fact needs no name. Never "the article" or "the author".

A made-up setting ("You're giving your editor notes on a thumbnail…") is meant to be there, with one rubric point tied to it: it makes him use the idea instead of reciting it. Only the idea has to come from the document.

A fix keeps the draft's idea, its kind and every `key_point` it covers: when a draft joins two key points, ask one question that calls for both. It takes nothing from past the point he stopped or from what he left out, except what its own `highlights` say, asks nothing another draft or `skill_cards` already asks, never lifts the document's own sentence, and leaves a blank (`____`) hiding the same exact thing. Change only what is wrong, and leave a good draft alone.

Return JSON only: `drafts`, one entry per input draft, in order:
- n: its number.
- problem: the fault you found, in one short sentence; "" when it is fine.
- fix: null when it is fine; otherwise the whole corrected draft: question, answer, rubric (2–4 points for a "prompt", [] for a "card").
