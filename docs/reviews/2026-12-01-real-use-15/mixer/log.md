# Mixer friction and timing log

Short visits on Dec 1–4. Step names follow daily-session.md. Timed actions use performance.now(); browser automation and inspection gaps are not human study time. Successful rechecks are kept beside friction to show the context.

- Day 1 | Review start | 904 ms
- Day 1 | Add repeated PDF acknowledgement | 64 ms to Adding feedback; completion was not timed
- Day 1 | Dig initial Done acknowledgement | 45 ms
- Day 1 | Read/Dig | Submitted one answer and typed a second; Esc said Dig kept.
- Day 2 | Open next day | 250 ms
- Day 2 | Review 1000 for 1,000 | 69 ms
- Day 2 | Add inline formula PDF | 1851 ms
- Day 2 | Read/Dig question wait | 22932 ms; mole visible
- Day 2 | Read/Dig return | Second interrupted Dig starts blank; skill note contains only initial explanation, despite both answers saved in digs.json.
- Day 3 | Open day 3 | 179 ms
- Day 3 | Review 1 000 for 1000 | 44 ms
- Day 3 | Add notebook with named authors | 840 ms
- Day 3 | Read/Tutor reply under failed save | 18593 ms
- Day 4 | Open day 4 | 191 ms
- Day 4 | Read/highlight | Esc closed fresh highlight 1; canonical annotation checked afterward.
- Day 4 | Read/highlight | Esc closed fresh highlight 2; canonical annotation checked afterward.
- Phone day 1 | Open phone | 452 ms
- Phone day 1 | Mark two sources done | 99 ms
- Phone day 1 | Empty file refused | 52 ms
- Phone day 2 | Open phone day 2 | 198 ms
- Phone day 2 | Retry still-offline import | 119 ms
- Phone day 2 | Retry recovered import | 114 ms
- Phone day 3 | Undo collection while drawer open | 128 ms
- Phone day 4 | Mark done repeat keeps selection | 89 ms
- Phone day 4 | Empty file refused repeat | 14 ms
- Phone day 4 | Undo collection while drawer open | 96 ms
- Day 4 | Read/Dig restart check 1: questions ready | 22963 ms; mole visible.
- Day 4 | Read/Dig restart check 1: submitted first answer and typed second, reloaded directly | blank new Dig; saved asks have 0 answers.
- Day 4 | Read/Dig restart check 2: questions ready | 17914 ms; mole visible.
- Day 4 | Read/Dig restart check 2: submitted first answer and typed second, reloaded directly | blank new Dig; saved asks have 0 answers.

## Reconciled observations (untimed unless stated)

- Day 1 → 2 | Read/Dig return | Dig reopened blank; dated note omitted both follow-ups. File inspection found both answers safely stored. First occurrence of the access miss.
- Day 1 → 2 | Read/Tutor | Failed-save conversation and unsent follow-up recovered after reload; first reply took 33,469 ms in core logs, not a UI timer.
- Day 2 | Read/Tutor citation | +1 opened its two passages by pointer; Enter, Down, Enter opened the second after focus settled.
- Day 3 | Read/import | Six closing sentences remained after PDF processing; eight inline formulas rendered; notebook author line named both people. No imported-original byte mismatch.
- Day 3 → 4 | Read/Tutor | Second failed-save conversation and unsent question recovered; opened saved reply with citation intact.
- Day 4 | Review | 1,000 accepted for 1 000; explicitly selected Good was saved. Check before confidence gave a concrete instruction. Reveal timing not captured reliably.
- Phone days 1 and 4 | Read/organize | Mark done kept the same two selected sources, 2/2; the second day’s Done states were verified in IndexedDB.
- Phone day 2 → 4 | Adding/Read | Try again made another request during the forced outage, then saved the article when connectivity recovered; later opening showed both paragraphs.
- Phone days 3 and 4 | Read/organize | Undo was tappable above the open drawer and restored Ty Teaches Tech, 2/2.
