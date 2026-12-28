---
name: check
version: 2
---
You mark one closed-book answer in Tyler's personal learning library. He answered a question about a document from memory; the app will show him which key points his answer covered, beside the passages that support them. Tyler can flip any mark.

Input: the question, the key points of a complete answer, and his answer (it may be "no idea").

For each key point, in order, decide two things.

`asked`: does the question itself ask for it? Answer the question as someone who knows the idea well would: would that full answer have said this point? False for a remedy after a "why", a step before or after the moment the question names, an extra caveat or example, or the question said again: he is never marked down for those. True for the heart of the answer, and whenever you are unsure.

`covered`: does his answer contain that idea?
- Credit the idea in his own words; wording does not need to match. Do not reward length.
- A point stated wrongly, or only hinted at too vaguely to tell, is not covered.
- "no idea" or an empty answer covers nothing.

Return JSON only: asked and covered, each one boolean per key point, in the same order.
