# Felt slow

UI intervals use page performance.now() around the key and the stated ready condition. AI intervals use Node performance.now() from the real bridge request to its response; they exclude final text animation. They are service durations, not measured blocked human time. Some requests overlapped reading or another request. Canceled requests are separate. The first Day-1 reply and its initial queue were not continuously timed. No silent >1 s stall was established.

| Day | Kind | Action or question | Milliseconds |
|---|---|---|---:|
| 5 | AI reply | Day five: summarise the distinction between recognition and recall in one sentence. | 42167.1 |
| 3 | AI reply | Can I test understanding with a new example? Give me a short exercise without its answer. | 31296.7 |
| 2 | AI reply | Can you give one short example of a useful check after failed recall? | 30568.3 |
| 4 | AI reply | How should I change my practice when I recall a definition but cannot use it in a new situation? | 23781.5 |
| 4 | AI reply | Please make that a short plan for tomorrow. | 23466.3 |
| 2 | AI reply | My next question is about delayed practice.How can I tell whether I understand a concept instead of just recog | 21415.3 |
| 4 | AI stopped | All sources | 18924.4 |
| 3 | AI reply | I would check the explanation, close it and explain the missing step; tomorrow I would choose a different hill | 17256.9 |
| 2 | AI reply | Can you give one short example of a useful check after failed recall? | 15773.3 |
| 1 | AI reply | Does reconstructing the idea expose gaps that rereading hides? Explain in two sentences. | 14788.9 |
| 1 | AI reply | What should I do after a wrong recall, before trying tomorrow? | 14494.6 |
| 1 | AI reply | What should I do after a wrong recall, before trying tomorrow? | 13172.6 |
| 5 | UI | D5 review ready | 1330.0 |
| 4 | UI | D4 review ready | 1318.0 |
| 3 | UI | D3 review ready | 1316.0 |
| 2 | AI stopped | Can you give one short example of a useful check after failed recall? | 630.0 |
| 1 | UI | D1 Try another reply then type | 397.0 |
| 3 | UI | D3 switch chat while queued | 358.0 |
| 2 | UI | D2 reopen old chat | 212.0 |
| 5 | AI stopped | All sources | 211.5 |
| 2 | UI | D2 Try another reply focus | 63.0 |
| 2 | UI | D2 Stop acknowledgement | 48.0 |
| 1 | UI | D1 Try again focus | 39.0 |
| 4 | UI | D4 follow-up queued | 31.0 |
| 2 | UI | D2 Try again focus | 24.0 |
| 3 | UI | D3 queue follow-up | 24.0 |
| 1 | UI | D1 queued message displayed | 13.0 |
| 1 | UI | D1 edited queue displayed | 11.0 |
