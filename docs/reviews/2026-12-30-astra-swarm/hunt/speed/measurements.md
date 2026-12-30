# Frame and work measurements

All rows show five samples. Time is the median and full range in milliseconds. The work columns show medians through the frame. The JSONL files contain each observation, including the request logs. See [the report](report.md) for timing boundaries and the trial for each row.

| WebKit view | Step | Version | ms (min–max) | ore | React commits | Geometry reads | Resize entries | All five times |
|---|---|---|---:|---:|---:|---:|---:|---|
| Mac | article | stock | 95 (90–115) | 4 | 7 | 74 | 10 | 95, 110, 91, 115, 90 |
| Mac | article | trial | 108 (91–111) | 3 | 7 | 74 | 10 | 108, 92, 111, 109, 91 |
| Mac | confirm | stock | 142 (141–143) | 4 | 7 | 6 | 0 | 142, 142, 142, 141, 143 |
| Mac | confirm | trial | 89 (87–90) | 2 | 7 | 6 | 0 | 88, 90, 89, 87, 89 |
| Mac | deepScroll | stock | 5 (5–8) | 0 | 0 | 848 | 0 | 8, 7, 5, 5, 5 |
| Mac | deepScroll | trial | 3 (2–3) | 0 | 0 | 847 | 0 | 3, 2, 3, 2, 3 |
| Mac | diagramKey | stock | 15 (4–59) | 0 | 1 | 2 | 0 | 59, 4, 12, 17, 15 |
| Mac | diagramOpen | stock | 84 (81–104) | 0 | 2 | 8 | 1 | 104, 83, 81, 86, 84 |
| Mac | diagramOpen | trial | 41 (39–48) | 0 | 2 | 8 | 1 | 48, 41, 39, 41, 41 |
| Mac | diagramPan | stock | 10 (9–11) | 0 | 1 | 1 | 0 | 10, 10, 11, 9, 11 |
| Mac | diagramPan | trial | 15 (10–20) | 0 | 1 | 1 | 0 | 15, 20, 10, 15, 12 |
| Mac | done | stock | 19 (15–22) | 3 | 3 | 2 | 0 | 16, 20, 15, 22, 19 |
| Mac | done | trial | 18 (16–21) | 2 | 3 | 2 | 0 | 21, 18, 18, 19, 16 |
| Mac | dragBox | stock | 15 (6–19) | 0 | 1 | 3 | 0 | 6, 11, 17, 15, 19 |
| Mac | dragBox | trial | 16 (6–16) | 0 | 1 | 3 | 0 | 6, 16, 16, 16, 16 |
| Mac | edge | stock | 9 (7–17) | 0 | 3 | 9 | 3 | 17, 8, 12, 7, 9 |
| Mac | end | stock | 262 (258–272) | 4 | 5 | 10 | 2 | 268, 260, 262, 258, 272 |
| Mac | end | trial | 267 (255–272) | 4 | 4 | 10 | 2 | 272, 267, 271, 255, 258 |
| Mac | filterKey | stock | 24 (21–27) | 0 | 2 | 97 | 0 | 27, 25, 24, 22, 21 |
| Mac | filterKey | trial | 19 (16–21) | 0 | 2 | 97 | 0 | 16, 20, 17, 21, 19 |
| Mac | filterPaste | stock | 227 (226–229) | 2 | 3 | 93 | 0 | 227, 226, 229, 227, 229 |
| Mac | filterPaste | trial | 107 (106–109) | 1 | 3 | 93 | 0 | 108, 107, 107, 109, 106 |
| Mac | highlight | stock | 15 (12–21) | 1 | 3 | 34 | 7 | 21, 15, 12, 17, 13 |
| Mac | home | stock | 55 (42–63) | 1 | 3 | 0 | 0 | 42, 63, 61, 46, 55 |
| Mac | home | trial | 44 (38–60) | 1 | 3 | 0 | 0 | 60, 44, 38, 47, 42 |
| Mac | key | stock | 86 (85–90) | 2 | 5 | 11 | 0 | 90, 88, 86, 86, 85 |
| Mac | keyNext | stock | 88 (86–90) | 2 | 4 | 12 | 0 | 87, 88, 86, 88, 90 |
| Mac | launch | stock | 221 (217–226) | 4 | 6 | 15 | 1 | 226, 221, 218, 217, 223 |
| Mac | longKey | stock | 3 (3–16) | 0 | 0 | 76 | 0 | 16, 9, 3, 3, 3 |
| Mac | longKey | trial | 10 (3–12) | 0 | 0 | 76 | 0 | 7, 3, 12, 12, 10 |
| Mac | markKey | stock | 6 (4–17) | 0 | 1 | 6 | 1 | 6, 5, 17, 17, 4 |
| Mac | next | stock | 159 (158–170) | 2 | 5 | 22 | 0 | 159, 159, 170, 166, 158 |
| Mac | next | trial | 123 (119–124) | 2 | 4 | 18 | 0 | 122, 119, 124, 124, 123 |
| Mac | noteDrag | stock | 20 (20–22) | 0 | 1 | 4800 | 0 | 20, 20, 20, 22, 22 |
| Mac | noteDrag | trial | 14 (13–24) | 0 | 1 | 3204 | 0 | 16, 14, 14, 24, 13 |
| Mac | noteEdge10 | stock | 165 (164–166) | 0 | 10 | 24090 | 0 | 164, 166, 165, 165, 166 |
| Mac | noteEdge10 | trial | 166 (162–167) | 0 | 10 | 8130 | 0 | 162, 166, 165, 167, 167 |
| Mac | noteKey | stock | 4 (2–8) | 0 | 0 | 76 | 0 | 6, 2, 8, 4, 2 |
| Mac | noteKey | trial | 6 (3–16) | 0 | 0 | 76 | 0 | 16, 3, 7, 3, 6 |
| Mac | noteLeave | stock | 105 (95–123) | 1 | 3 | 0 | 0 | 123, 118, 101, 95, 105 |
| Mac | noteLeave | trial | 63 (44–65) | 1 | 3 | 0 | 0 | 48, 64, 65, 63, 44 |
| Mac | outline | trial | 1 (0–1) | 0 | 0 | 55 | 0 | 1, 1, 0, 1, 1 |
| Mac | palette | stock | 22 (22–24) | 0 | 2 | 6 | 2 | 22, 22, 24, 24, 22 |
| Mac | palette | trial | 21 (20–22) | 0 | 2 | 6 | 2 | 21, 21, 22, 21, 20 |
| Mac | passage | stock | 77 (68–90) | 1 | 4 | 14 | 1 | 90, 84, 75, 77, 68 |
| Mac | passage | trial | 29 (18–31) | 0 | 3 | 14 | 1 | 26, 31, 29, 31, 18 |
| Mac | paste | stock | 237 (231–240) | 1 | 6 | 22 | 4 | 240, 237, 231, 237, 239 |
| Mac | paste | trial | 89 (81–91) | 1 | 6 | 22 | 4 | 90, 81, 91, 89, 88 |
| Mac | picker | stock | 42 (34–52) | 2 | 2 | 8 | 1 | 52, 44, 38, 34, 42 |
| Mac | pointer | gate | 165 (162–166) | 2 | 5 | 19 | 0 | 162, 165, 166, 166, 165 |
| Mac | pointer | stock | 166 (161–168) | 2 | 5 | 19 | 0 | 161, 168, 166, 165, 166 |
| Mac | pointer | trial | 116 (115–129) | 2 | 5 | 15 | 0 | 126, 129, 116, 115, 115 |
| Mac | reopen | stock | 170 (167–174) | 4 | 1 | 6 | 1 | 174, 170, 167, 168, 171 |
| Mac | reveal | stock | 15 (14–16) | 1 | 3 | 14 | 1 | 15, 16, 16, 14, 15 |
| Mac | reveal | trial | 16 (14–17) | 0 | 3 | 14 | 1 | 16, 16, 17, 16, 14 |
| Mac | savePosition | stock | 33 (23–34) | 0 | 1 | 9004 | 0 | 34, 33, 34, 30, 23 |
| Mac | savePosition | trial | 0 (0–0) | 0 | 1 | 175 | 0 | 0, 0, 0, 0, 0 |
| Mac | scroll | stock | 2 (1–14) | 0 | 0 | 44 | 0 | 14, 2, 3, 1, 1 |
| Mac | scroll | trial | 1 (1–13) | 0 | 0 | 46 | 0 | 13, 1, 1, 1, 1 |
| Mac | searchKey | stock | 9 (8–9) | 0 | 3 | 6 | 2 | 9, 9, 8, 9, 9 |
| Mac | searchKey | trial | 9 (8–10) | 0 | 3 | 6 | 2 | 8, 9, 9, 10, 8 |
| Mac | skill | stock | 123 (101–130) | 7 | 10 | 34 | 5 | 130, 123, 125, 118, 101 |
| Mac | skill | trial | 107 (100–118) | 7 | 10 | 34 | 5 | 112, 118, 101, 100, 107 |
| Mac | sources | stock | 51 (43–61) | 0 | 3 | 42 | 0 | 43, 50, 61, 51, 61 |
| Mac | sources | trial | 48 (43–61) | 0 | 3 | 42 | 0 | 48, 48, 59, 43, 61 |
| Mac | undo | stock | 129 (127–131) | 3 | 7 | 4 | 0 | 127, 130, 129, 131, 129 |
| Mac | undo | trial | 65 (64–76) | 2 | 4 | 4 | 0 | 67, 76, 64, 65, 65 |
| Phone | allMatches | both | 87 (77–104) | 1 | 8 | 45 | 6 | 104, 77, 87, 88, 79 |
| Phone | allMatches | stage | 244 (233–252) | 1 | 8 | 45 | 6 | 252, 236, 246, 233, 244 |
| Phone | allMatches | stock | 226 (219–256) | 1 | 6 | 22 | 4 | 256, 223, 226, 219, 232 |
| Phone | article | stock | 89 (86–95) | 10 | 7 | 74 | 8 | 89, 88, 94, 95, 86 |
| Phone | article | trial | 80 (77–88) | 5 | 7 | 74 | 8 | 88, 80, 81, 79, 77 |
| Phone | confirm | stock | 59 (57–59) | 6 | 7 | 10 | 0 | 57, 59, 59, 58, 59 |
| Phone | deepScroll | stock | 3 (2–3) | 0 | 0 | 848 | 0 | 3, 3, 2, 3, 3 |
| Phone | deepScroll | trial | 2 (2–3) | 0 | 0 | 848 | 0 | 3, 2, 2, 2, 3 |
| Phone | diagramOpen | stock | 34 (33–36) | 0 | 3 | 10 | 1 | 34, 33, 33, 34, 36 |
| Phone | diagramOpen | trial | 51 (41–56) | 0 | 2 | 10 | 1 | 56, 48, 53, 41, 51 |
| Phone | diagramPan | stock | 11 (10–12) | 0 | 1 | 0 | 0 | 10, 11, 12, 11, 11 |
| Phone | diagramPan | trial | 19 (14–23) | 0 | 1 | 0 | 0 | 22, 18, 19, 23, 14 |
| Phone | edge | stock | 10 (9–15) | 0 | 3 | 8 | 3 | 15, 10, 10, 11, 9 |
| Phone | end | stock | 40 (39–41) | 3 | 4 | 12 | 2 | 40, 41, 39, 41, 40 |
| Phone | firstMatches | both | 27 (23–52) | 1 | 6 | 22 | 4 | 52, 26, 33, 27, 23 |
| Phone | firstMatches | stage | 177 (173–201) | 1 | 6 | 22 | 4 | 201, 175, 178, 173, 177 |
| Phone | firstMatches | stock | 226 (219–256) | 1 | 6 | 22 | 4 | 256, 223, 226, 219, 232 |
| Phone | highlight | stock | 318 (314–320) | 0 | 2 | 6 | 0 | 319, 318, 314, 320, 317 |
| Phone | highlight | trial | 15 (9–18) | 0 | 2 | 6 | 0 | 11, 18, 9, 15, 15 |
| Phone | home | stock | 57 (39–64) | 2 | 3 | 0 | 0 | 45, 39, 58, 64, 57 |
| Phone | home | trial | 59 (38–62) | 2 | 3 | 0 | 0 | 59, 59, 62, 60, 38 |
| Phone | keepTap | stock | 32 (31–34) | 1 | 6 | 44 | 6 | 34, 31, 34, 31, 32 |
| Phone | keepTap | trial | 32 (31–32) | 1 | 6 | 44 | 6 | 32, 32, 31, 32, 31 |
| Phone | keyNext | stock | 25 (25–27) | 2 | 4 | 2 | 0 | 26, 25, 25, 27, 25 |
| Phone | launch | stock | 521 (513–523) | 11 | 3 | 0 | 0 | 523, 521, 513, 513, 523 |
| Phone | longKey | stock | 4 (3–16) | 0 | 0 | 71 | 0 | 16, 8, 3, 3, 4 |
| Phone | longKey | trial | 3 (3–8) | 0 | 0 | 71 | 0 | 8, 4, 3, 3, 3 |
| Phone | markKey | stock | 8 (6–16) | 0 | 2 | 5 | 1 | 8, 6, 12, 16, 6 |
| Phone | moveUp | stock | 3 (2–4) | 0 | 1 | 47 | 0 | 4, 3, 3, 3, 2 |
| Phone | moveUp | trial | 3 (2–4) | 0 | 1 | 47 | 0 | 4, 3, 3, 3, 2 |
| Phone | newSelection | stock | 315 (311–316) | 0 | 2 | 6 | 0 | 315, 316, 316, 312, 311 |
| Phone | newSelection | trial | 14 (7–15) | 0 | 2 | 6 | 0 | 7, 14, 12, 15, 14 |
| Phone | next | stock | 164 (164–172) | 2 | 4 | 20 | 0 | 164, 166, 172, 164, 164 |
| Phone | noteKey | stock | 6 (3–15) | 0 | 0 | 71 | 0 | 15, 6, 6, 9, 3 |
| Phone | noteKey | trial | 7 (6–14) | 0 | 0 | 71 | 0 | 14, 6, 7, 7, 6 |
| Phone | noteLeave | stock | 404 (398–444) | 0 | 4 | 3 | 0 | 444, 402, 410, 398, 404 |
| Phone | noteLeave | trial | 327 (322–331) | 0 | 4 | 3 | 0 | 331, 324, 329, 322, 327 |
| Phone | outline | trial | 1 (1–1) | 0 | 0 | 55 | 0 | 1, 1, 1, 1, 1 |
| Phone | palette | stock | 35 (27–40) | 0 | 2 | 9 | 2 | 35, 38, 33, 27, 40 |
| Phone | palette | trial | 23 (23–24) | 0 | 2 | 9 | 2 | 23, 24, 23, 23, 23 |
| Phone | passage | stock | 27 (25–28) | 1 | 3 | 18 | 1 | 28, 27, 27, 28, 25 |
| Phone | paste | stage | 184 (174–210) | 1 | 6 | 22 | 4 | 210, 184, 194, 174, 177 |
| Phone | paste | stock | 257 (231–258) | 1 | 6 | 22 | 4 | 257, 231, 257, 258, 253 |
| Phone | paste | trial | 102 (86–135) | 1 | 6 | 22 | 4 | 135, 102, 107, 86, 99 |
| Phone | picker | stock | 40 (39–49) | 0 | 2 | 11 | 1 | 44, 39, 39, 40, 49 |
| Phone | pointer | stock | 174 (171–177) | 2 | 4 | 19 | 0 | 171, 175, 171, 174, 177 |
| Phone | pointer | trial | 120 (119–136) | 2 | 4 | 13 | 0 | 136, 120, 120, 120, 119 |
| Phone | reducedJump | stock | 343 (339–349) | 4 | 7 | 50 | 4 | 343, 349, 340, 346, 339 |
| Phone | reducedJump | trial | 40 (36–41) | 2 | 3 | 42 | 4 | 36, 37, 40, 41, 41 |
| Phone | reopen | stock | 287 (285–352) | 0 | 1 | 0 | 0 | 287, 285, 352, 312, 287 |
| Phone | reveal | stock | 17 (16–17) | 1 | 3 | 18 | 1 | 17, 16, 17, 17, 16 |
| Phone | savePosition | stock | 20 (20–21) | 0 | 1 | 9004 | 0 | 20, 20, 20, 20, 21 |
| Phone | savePosition | trial | 0 (0–1) | 0 | 1 | 175 | 0 | 1, 0, 0, 0, 1 |
| Phone | scroll | stock | 1 (1–2) | 0 | 0 | 44 | 0 | 2, 1, 1, 1, 1 |
| Phone | scroll | trial | 1 (1–2) | 0 | 0 | 44 | 0 | 1, 1, 1, 2, 1 |
| Phone | searchKey | stock | 20 (18–27) | 1 | 5 | 9 | 2 | 18, 22, 20, 27, 19 |
| Phone | searchKey | trial | 22 (13–33) | 1 | 5 | 9 | 2 | 33, 14, 29, 13, 22 |
| Phone | skill | stock | 82 (61–100) | 12 | 4 | 25 | 3 | 100, 82, 77, 82, 61 |
| Phone | skill | trial | 79 (62–84) | 12 | 4 | 25 | 3 | 79, 79, 62, 84, 74 |
| Phone | skills | stock | 12 (9–18) | 0 | 2 | 0 | 0 | 15, 18, 11, 12, 9 |
| Phone | skills | trial | 16 (11–21) | 0 | 2 | 0 | 0 | 16, 15, 21, 21, 11 |
| Phone | sources | stock | 46 (38–51) | 0 | 2 | 0 | 0 | 42, 46, 38, 51, 48 |
| Phone | sources | trial | 49 (34–53) | 0 | 2 | 0 | 0 | 53, 50, 36, 34, 49 |
| Phone | undo | stock | 25 (25–31) | 3 | 6 | 2 | 0 | 25, 26, 31, 25, 25 |

## Reading the rows

The page timer starts at activation, before the requested action, or at navigation for launch. The endpoint is the first animation frame matching the result plus the task immediately after it. Times are rounded to whole milliseconds. A zero can mean less than half a millisecond. The JSONL rows include frame counts, the animation-frame timestamp and the largest gap up to the result where available. All ranges include the slowest run.

The work columns count command starts, React root commits, calls to instrumented DOM geometry APIs and ResizeObserver entries. A commit can contain many component renders. A geometry call can use a cached result. Neither column measures WebKit's internal layout passes. The probes exclude geometry reads inside the frame predicate. Page activity, including incidental polling, counts. An entry called `run` in a phone command log is a start. The name that appears separately is the command being serviced. Work moved ahead of a click falls outside its row.

`stock` is the supplied app with counters. `trial` changes one or more operations in memory. Compare only the action the experiment targets. `gate` changes the old question's remount alone. `stage` paints 16 result groups first. `both` also skips the paste delay. A trial that lost time, shifted work or failed equivalence is evidence against shipping it as written.

| Script | Rows and endpoints |
|---|---|
| `review.cjs`, `home.cjs` | `launch` clears local storage. `reopen` keeps saved Today after priming. Both end with a hit-testable Start review. `picker` ends at the first skill. `confirm` ends with an exercise ID and visible question. `reveal` ends on Hard and `passage` on the feedback caption from that same No idea press. `next` uses a click with detail 1. `keyNext` is a DOM click with detail 0. `undo` waits for the original question ID. `end` waits for the end screen after Leave review. |
| `pointer.cjs`, `done.cjs` | `pointer` and `key` start at capture of a trusted click, tap-generated click or keydown and end at a new visible question ID. `done` ends at Home after Done. |
| `nav.cjs` | `skills` is the phone tab. `skill` waits for the Learning editor plus a desk title on Mac. `noteKey` checks inserted text, `home` the Home action, `article` a visible paragraph. The separate `tail` includes commands through settling. |
| `search.cjs`, `full.cjs` | `sources` waits for a row. `filterKey` checks the list narrowed, `palette` checks input focus, `searchKey` the first local hit. `filterPaste` and `paste` check a matching snippet. The separate `firstMatches` and `allMatches` comparison checks the first matching snippet and all 189 mounted text hits on the same press. |
| `note.cjs`, `phone.cjs` | `longKey` checks a visible edit. `noteDrag` ends at the insertion line. `noteEdge10` measures ten edge-scroll steps together. `noteLeave` ends on Home or Skills. `moveUp` checks the new first paragraph. `reducedJump` ends at the usable note field. |
| `reader.cjs`, `mark.cjs`, `edge.cjs` | `highlight` is release to the Mac popup or phone bar. `newSelection` requires the Keep button. `keepTap` starts at pointerdown and ends at the popup field. `edge` requires both the moved handle and the target word in the accessible range. |
| `reader.cjs book` | `scroll` and `deepScroll` check the changed scroll offset at the first frame near the beginning and at 80%. Extra ten-frame series are in the raw logs. `savePosition` times only the synchronous block lookup through the stopped-offset write. Its work columns cover the interval after the first frame through the save. `outline` uses a second patch on top of the reading-place trial. |
| `typing.cjs` | `diagramKey` on Mac and `markKey` on both time the five letters in learn, one keydown through each visible field update. Use `diagram` for the Mac diagram label. |
| `diagrams.cjs`, `drag.cjs` | `diagramOpen` waits for the visible SVG and all 416 elements. `diagramPan` checks the changed viewBox. `dragBox` checks the moving layer's changed transform. |

Rebuild from the recorded samples with `node codex-out/speed/summary.cjs`. That script specifies which JSONL rows count, rejects incomplete groups and checks both devices' reading offsets and search order. It uses the complete Mac paste series in `mac.jsonl`, the Mac new-highlight series in `newmark.jsonl`, the editor drag series in `box2.jsonl` and the early key listener in `keyboard.jsonl`. The isolated trial for rating motion is `pointer`. The simpler `next` trial changes only the timeout. The phone Review script's trial mode has no settings or passage prefetch, so those duplicate controls are excluded.
