# Felt slow

Host `performance.now()` around each action. Undo/Redo rows include a deliberate 450 ms observation pause; they are not measured product waits. The duplicate-name 11 ms sample ends before validation and is invalid as completion latency. No first-paint benchmark or silent wait >1 second is established. Driver timeouts are excluded.

| Day | Action | Recorded ms | Basis |
|---|---|---:|---|
| 1 | Mac initial Home | 946 | action to observed result |
| 1 | Undo phone create | 595 | includes 450 ms deliberate pause |
| 1 | Undo phone rename | 567 | includes 450 ms deliberate pause |
| 1 | Redo phone rename | 556 | includes 450 ms deliberate pause |
| 2 | Undo phone bulk pin | 552 | includes 450 ms deliberate pause |
| 1 | Redo phone create | 545 | includes 450 ms deliberate pause |
| 2 | Redo phone bulk pin | 539 | includes 450 ms deliberate pause |
| 2 | Undo phone move to Craft | 528 | includes 450 ms deliberate pause |
| 2 | Undo phone collection reorder | 528 | includes 450 ms deliberate pause |
| 2 | Redo phone collection reorder | 523 | includes 450 ms deliberate pause |
| 2 | Redo phone file pair | 519 | includes 450 ms deliberate pause |
| 2 | Redo phone bulk archive | 517 | includes 450 ms deliberate pause |
| 2 | Redo phone bulk importance | 514 | includes 450 ms deliberate pause |
| 2 | Undo phone bulk importance | 509 | includes 450 ms deliberate pause |
| 2 | Undo phone bulk archive | 505 | includes 450 ms deliberate pause |
| 2 | Undo phone file pair | 502 | includes 450 ms deliberate pause |
| 2 | Redo phone collection rename | 501 | includes 450 ms deliberate pause |
| 4 | Undo phone reorder skill | 499 | includes 450 ms deliberate pause |
| 2 | Redo phone move to Craft | 494 | includes 450 ms deliberate pause |
| 2 | Undo collection reorder | 492 | includes 450 ms deliberate pause |
| 1 | Redo phone color | 491 | includes 450 ms deliberate pause |
| 1 | Undo phone color | 488 | includes 450 ms deliberate pause |
| 2 | Undo phone collection rename | 488 | includes 450 ms deliberate pause |
| 4 | Redo archive skill | 487 | includes 450 ms deliberate pause |
| 4 | Redo phone delete collection | 486 | includes 450 ms deliberate pause |
| 1 | Undo move skill to Craft | 483 | includes 450 ms deliberate pause |
| 3 | Undo delete skill keep sources | 482 | includes 450 ms deliberate pause |
| 4 | Undo phone palette new skill | 482 | includes 450 ms deliberate pause |
| 4 | Redo phone reorder skill | 480 | includes 450 ms deliberate pause |
| 2 | Undo collection rename | 478 | includes 450 ms deliberate pause |
| 4 | Undo phone delete collection | 477 | includes 450 ms deliberate pause |
| 4 | Redo phone palette new skill | 476 | includes 450 ms deliberate pause |
| 3 | Undo phone new collection | 474 | includes 450 ms deliberate pause |
| 1 | Undo rename | 473 | includes 450 ms deliberate pause |
| 1 | Redo move skill to Craft | 472 | includes 450 ms deliberate pause |
| 3 | Redo phone new collection | 472 | includes 450 ms deliberate pause |
| 1 | Undo bulk importance | 470 | includes 450 ms deliberate pause |
| 3 | Undo phone restore pair | 470 | includes 450 ms deliberate pause |
| 4 | Undo row restore | 470 | includes 450 ms deliberate pause |
| 3 | Redo phone restore pair | 467 | includes 450 ms deliberate pause |
| 1 | Redo rename | 465 | includes 450 ms deliberate pause |
| 1 | Undo color | 465 | includes 450 ms deliberate pause |
| 1 | Redo file two | 465 | includes 450 ms deliberate pause |
| 3 | Redo delete skill keep sources | 464 | includes 450 ms deliberate pause |
| 4 | Undo retry bulk archive | 464 | includes 450 ms deliberate pause |
| 4 | Redo palette file source | 464 | includes 450 ms deliberate pause |
| 4 | Undo palette unpin | 464 | includes 450 ms deliberate pause |
| 2 | Redo collection rename | 463 | includes 450 ms deliberate pause |
| 4 | Undo palette edit rename | 463 | includes 450 ms deliberate pause |
| 4 | Undo palette remove previous skill | 463 | includes 450 ms deliberate pause |
| 4 | Redo palette remove previous skill | 463 | includes 450 ms deliberate pause |
| 1 | Redo color | 462 | includes 450 ms deliberate pause |
| 1 | Redo bulk importance | 462 | includes 450 ms deliberate pause |
| 3 | Redo new collection with skill | 462 | includes 450 ms deliberate pause |
| 3 | Undo palette move skill | 462 | includes 450 ms deliberate pause |
| 4 | Redo row restore | 462 | includes 450 ms deliberate pause |
| 4 | Undo palette source importance | 462 | includes 450 ms deliberate pause |
| 2 | Redo palette restore | 461 | includes 450 ms deliberate pause |
| 4 | Redo palette unpin | 461 | includes 450 ms deliberate pause |
| 1 | Undo file two | 460 | includes 450 ms deliberate pause |
| 2 | Redo collection reorder | 460 | includes 450 ms deliberate pause |
| 2 | Undo archive pair | 460 | includes 450 ms deliberate pause |
| 3 | Undo palette skill importance | 460 | includes 450 ms deliberate pause |
| 3 | Redo palette skill importance | 460 | includes 450 ms deliberate pause |
| 4 | Redo palette edit rename | 460 | includes 450 ms deliberate pause |
| 4 | Undo palette file source | 460 | includes 450 ms deliberate pause |
| 1 | Undo bulk pin | 459 | includes 450 ms deliberate pause |
| 1 | Redo bulk pin | 459 | includes 450 ms deliberate pause |
| 2 | Undo palette restore | 459 | includes 450 ms deliberate pause |
| 3 | Undo new collection with skill | 459 | includes 450 ms deliberate pause |
| 4 | Redo retry bulk archive | 459 | includes 450 ms deliberate pause |
| 2 | Redo archive pair | 458 | includes 450 ms deliberate pause |
| 3 | Redo palette move skill | 458 | includes 450 ms deliberate pause |
| 4 | Undo archive skill | 458 | includes 450 ms deliberate pause |
| 4 | Redo palette source importance | 458 | includes 450 ms deliberate pause |
| 1 | Mac initial Home | 393 | action to observed result |
| 4 | Failed bulk archive feedback | 324 | action to observed result |
| 1 | Rename skill | 314 | action to observed result |
| 1 | Create skill | 301 | action to observed result |
| 1 | Phone create skill | 175 | action to observed result |
| 3 | Older move toast Undo | 100 | action to observed result |
| 1 | File two sources | 39 | action to observed result |
| 2 | Rename Craft to existing Life | 11 | invalid completion endpoint |
