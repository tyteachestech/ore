# Felt slow

These are action-to-observed-completion intervals measured with performance.now(), not continuous UI-blocking measurements. Bulk intervals finish when the page has no pending CLI calls; the list normally changes optimistically sooner. Each bulk measurement includes a 100 ms observation after the Playwright action returns. Search intervals include the recorded 300/400 ms debounce allowances. Drag intervals include deliberate pointer pauses; the two controlled failed drags also include a screenshot. Earlier exploratory drag/Undo labels describe attempted actions, not proof that a source moved. The successful short-list control is explicitly named.

| Day | Milliseconds | Action |
|---|---:|---|
| 2 | 12861 | D2 Undo file 50 Teaching |
| 4 | 12792 | D4 Restore Learning assignments |
| 4 | 12437 | D4 Undo archive 50 for queue check |
| 4 | 11947 | D4 Remove Learning from 50 |
| 4 | 11922 | D4 Redo remove Learning 50 |
| 2 | 11857 | D2 Undo file 50 Learning |
| 2 | 11838 | D2 File 50 Teaching |
| 2 | 11379 | D2 Redo file 50 Teaching |
| 2 | 11319 | D2 File 50 Learning |
| 4 | 11255 | D4 Undo remove Learning 50 |
| 4 | 11210 | D4 Archive 50 after failed write |
| 2 | 10812 | D2 Redo move 50 Done |
| 2 | 10811 | D2 Redo file 50 Learning |
| 2 | 10723 | D2 Move 50 Done |
| 2 | 10425 | D2 Undo move 50 Done |
| 4 | 8938 | D4 Archive 50 fails on 21 |
| 1 | 6629 | D1 Undo archive 50 |
| 1 | 6582 | D1 Redo archive 50 |
| 1 | 5939 | D1 Restore 50 |
| 1 | 5817 | D1 Redo restore 50 |
| 1 | 5529 | D1 Archive 50 |
| 1 | 5328 | D1 Undo restore 50 |
| 3 | 3516 | D3 File course Workshop |
| 3 | 3296 | D3 Undo course filing |
| 3 | 3106 | D3 Redo course filing |
| 3 | 1094 | D3 Drop external Markdown |
| 2 | 1082 | D2 Redo one importance |
| 2 | 1071 | D2 One unpin |
| 3 | 1037 | D3 New Workshop skill |
| 3 | 1021 | Controlled long-list source drag 1 (failed; includes pauses and screenshot) |
| 3 | 1002 | Controlled long-list source drag 2 (failed; includes pauses and screenshot) |
| 4 | 991 | D4 Source drag short list control |
| 4 | 889 | D4 Rate Good and Leave |
| 3 | 887 | D3 Delete populated Teaching keep sources |
| 1 | 864 | Rate Good and leave |
| 3 | 860 | D3 Pointer reorder AI |
| 1 | 858 | Day 1 launch |
| 2 | 846 | D2 File one Learning |
| 3 | 793 | D3 Next course lesson |
| 3 | 756 | D3 Delete collection |
| 3 | 734 | D3 Older move Undo 1 |
| 4 | 722 | D4 Archive one |
| 3 | 716 | D3 Archive course |
| 3 | 703 | D3 New collection and Facilitation skill |
| 4 | 697 | D4 Save rename after failure |
| 2 | 694 | D2 Redo rename one |
| 3 | 689 | D3 Drag visible title onto AI |
| 1 | 679 | Review selection |
| 2 | 676 | D2 Legacy unpin 1 |
| 2 | 675 | D2 Recover legacy pin 2 |
| 2 | 671 | D2 One pin |
| 2 | 670 | D2 Legacy unpin 2 |
| 2 | 669 | D2 Recover legacy pin 1 |
| 3 | 665 | D3 Pointer drag source Workshop |
| 4 | 656 | D4 Restore one |
| 2 | 652 | D2 Redo second filing |
| 4 | 649 | D4 Undo repeated rename |
| 3 | 643 | D3 Redo delete Teaching |
| 4 | 620 | D4 Redo repeated rename |
| 4 | 615 | Day 4 reload |
| 2 | 598 | D2 Undo second filing |
| 2 | 592 | D2 Undo one importance |
| 2 | 586 | D2 Undo rename one |
| 3 | 554 | D3 Undo actual skill drag |
| 3 | 553 | D3 Open course introduction |
| 3 | 544 | D3 Undo delete Teaching |
| 3 | 534 | D3 Undo new Facilitation |
| 3 | 527 | D3 Redo collection rename |
| 2 | 526 | D2 One importance Focus |
| 3 | 526 | D3 Restore Teaching again |
| 3 | 497 | D3 Older move Undo 2 |
| 3 | 488 | D3 Move Workshop collection |
| 3 | 486 | D3 Undo source drag |
| 3 | 485 | D3 Redo course archive |
| 2 | 476 | Day 2 reload |
| 2 | 459 | D2 Rename one |
| 2 | 449 | D2 File one Teaching |
| 3 | 448 | D3 Redo new Facilitation |
| 4 | 445 | D4 Redo archive one |
| 3 | 444 | D3 Rename Practice collection |
| 2 | 442 | D2 Redo one filing |
| 3 | 437 | D3 Restore course again |
| 3 | 434 | D3 Redo source drag |
| 3 | 431 | D3 Move AI Craft |
| 3 | 430 | D3 Undo course archive |
| 4 | 427 | D4 Undo restore one |
| 4 | 419 | D4 Undo successful source drag |
| 1 | 416 | Search body Researchers found the effect |
| 3 | 412 | Day 3 reload |
| 3 | 412 | D3 Redo actual skill drag |
| 4 | 412 | D4 Redo successful source drag |
| 2 | 411 | D2 Undo pin |
| 2 | 411 | D2 Redo pin |
| 3 | 409 | D3 Undo skill drag |
| 3 | 406 | D3 Undo collection rename |
| 3 | 406 | D3 Redo delete collection |
| 2 | 405 | D2 Undo one filing |
| 3 | 403 | D3 Undo delete collection |
| 3 | 403 | D3 Redo skill drag |
| 3 | 400 | D3 Undo Workshop move |
| 4 | 398 | D4 Undo archive one |
| 3 | 391 | D3 Redo Workshop move |
| 1 | 390 | Day 1 launch |
| 3 | 389 | D3 Restore collection again |
| 4 | 385 | D4 Redo restore one |
| 2 | 383 | D2 Undo unpin |
| 1 | 336 | Open All sources |
| 1 | 332 | Search title agent memory |
| 2 | 284 | D2 Legacy undo unpin 1 |
| 2 | 278 | D2 Legacy undo unpin 2 |
| 3 | 272 | D3 Rate Again |
| 2 | 122 | D2 Redo unpin |
| 3 | 114 | D3 Drag AI above Learning |
| 3 | 102 | D3 Drag source onto Workshop |
| 2 | 77 | D2 Check answer |
| 1 | 67 | Start review |
| 4 | 65 | D4 Filter Skill AI |
| 4 | 64 | D4 Filter Kind Article |
| 1 | 58 | Skill AI filter |
| 4 | 57 | D4 Filter Skill No skill |
| 4 | 53 | D4 Filter Kind Text |
| 3 | 51 | D3 Show course lessons |
| 4 | 50 | D4 Filter Author Maya Patel |
| 1 | 48 | AI plus author Sam filter |
| 4 | 44 | D4 Filter Kind Video |
| 1 | 43 | Check Fact answer |
| 4 | 43 | D4 Filter Author Ana Ruiz |
| 4 | 42 | D4 Filter Kind PDF |
| 4 | 41 | D4 Filter Kind Snippet |
| 4 | 39 | D4 Filter Kind Book |
| 4 | 39 | D4 Filter Author Lena Fischer |
| 4 | 38 | D4 Filter Skill Learning |
| 1 | 35 | Kind Article filter |
| 4 | 35 | D4 Filter Author J. Chen |
| 4 | 34 | D4 Filter Author Sam Okafor |
| 4 | 29 | D4 Failed rename |
