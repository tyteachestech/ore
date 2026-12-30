# Recheck samples at 9898cc360

Durations are in milliseconds. Each line gives the five samples in run order, their median and their range. The file holds the per-event command log and rendering counters. The 0 ms book values are rounded. Slide removal is timed by a DOM observer. It precedes the first frame with the next question.

| File | Step | Samples | Median | Range |
|---|---|---|---:|---:|
| [pm1b](pm1b.jsonl) | pointer | 163, 164, 167, 163, 166 | 164 | 163–167 |
| [pm1t](pm1t.jsonl) | pointer | 129, 114, 134, 115, 114 | 115 | 114–134 |
| [pm2b](pm2b.jsonl) | pointer | 161, 166, 168, 165, 165 | 165 | 161–168 |
| [pm2t](pm2t.jsonl) | pointer | 128, 115, 129, 117, 115 | 117 | 115–129 |
| [pi1b](pi1b.jsonl) | pointer | 169, 164, 166, 164, 166 | 166 | 164–169 |
| [pi1t](pi1t.jsonl) | pointer | 124, 120, 118, 120, 121 | 120 | 118–124 |
| [pi2b](pi2b.jsonl) | pointer | 164, 165, 167, 167, 167 | 167 | 164–167 |
| [pi2t](pi2t.jsonl) | pointer | 128, 118, 120, 118, 119 | 119 | 118–128 |
| [sd1b](sd1b.jsonl) | slide | 164, 169, 162, 166, 161 | 164 | 161–169 |
| [sd1b](sd1b.jsonl) | slide detached | 158, 158, 155, 158, 156 | 158 | 155–158 |
| [sd1t](sd1t.jsonl) | slide | 125, 120, 121, 128, 118 | 121 | 118–128 |
| [sd1t](sd1t.jsonl) | slide detached | 119, 113, 116, 116, 113 | 116 | 113–119 |
| [sd2b](sd2b.jsonl) | slide | 170, 161, 159, 159, 165 | 161 | 159–170 |
| [sd2b](sd2b.jsonl) | slide detached | 160, 154, 153, 153, 156 | 154 | 153–160 |
| [sd2t](sd2t.jsonl) | slide | 126, 123, 121, 119, 128 | 123 | 119–128 |
| [sd2t](sd2t.jsonl) | slide detached | 120, 116, 116, 113, 117 | 116 | 113–120 |
| [re1b](re1b.jsonl) | confirm | 141, 141, 132, 144, 136 | 141 | 132–144 |
| [re1b](re1b.jsonl) | reveal | 15, 15, 16, 15, 16 | 15 | 15–16 |
| [re1b](re1b.jsonl) | passage | 79, 97, 73, 80, 79 | 79 | 73–97 |
| [re1t](re1t.jsonl) | confirm | 86, 84, 91, 87, 94 | 87 | 84–94 |
| [re1t](re1t.jsonl) | reveal | 13, 15, 15, 13, 13 | 13 | 13–15 |
| [re1t](re1t.jsonl) | passage | 24, 28, 30, 20, 29 | 28 | 20–30 |
| [re2b](re2b.jsonl) | confirm | 138, 148, 137, 151, 137 | 138 | 137–151 |
| [re2b](re2b.jsonl) | reveal | 15, 14, 15, 16, 15 | 15 | 14–16 |
| [re2b](re2b.jsonl) | passage | 81, 74, 75, 71, 75 | 75 | 71–81 |
| [re2t](re2t.jsonl) | confirm | 93, 85, 86, 90, 99 | 90 | 85–99 |
| [re2t](re2t.jsonl) | reveal | 13, 17, 13, 15, 14 | 14 | 13–17 |
| [re2t](re2t.jsonl) | passage | 28, 17, 22, 20, 26 | 22 | 17–28 |
| [se1b](se1b.jsonl) | highlight | 316, 313, 314, 310, 315 | 314 | 310–316 |
| [se1t](se1t.jsonl) | highlight | 9, 10, 8, 11, 10 | 10 | 8–11 |
| [se2b](se2b.jsonl) | highlight | 311, 307, 314, 311, 310 | 311 | 307–314 |
| [se2t](se2t.jsonl) | highlight | 15, 14, 9, 11, 11 | 11 | 9–15 |
| [mk1b](mk1b.jsonl) | newSelection | 309, 311, 309, 309, 316 | 309 | 309–316 |
| [mk1b](mk1b.jsonl) | keepTap | 33, 29, 28, 30, 34 | 30 | 28–34 |
| [mk1t](mk1t.jsonl) | newSelection | 12, 10, 15, 16, 7 | 12 | 7–16 |
| [mk1t](mk1t.jsonl) | keepTap | 32, 28, 34, 29, 31 | 31 | 28–34 |
| [mk2b](mk2b.jsonl) | newSelection | 309, 315, 310, 309, 312 | 310 | 309–315 |
| [mk2b](mk2b.jsonl) | keepTap | 30, 31, 32, 30, 29 | 30 | 29–32 |
| [mk2t](mk2t.jsonl) | newSelection | 15, 7, 16, 11, 12 | 12 | 7–16 |
| [mk2t](mk2t.jsonl) | keepTap | 27, 31, 28, 33, 28 | 28 | 27–33 |
| [cj1b](cj1b.jsonl) | reducedJump | 344, 338, 335, 335, 333 | 335 | 333–344 |
| [cj1t](cj1t.jsonl) | reducedJump | 44, 37, 35, 30, 33 | 35 | 30–44 |
| [cj2b](cj2b.jsonl) | reducedJump | 340, 340, 335, 334, 334 | 335 | 334–340 |
| [cj2t](cj2t.jsonl) | reducedJump | 38, 35, 27, 32, 34 | 34 | 27–38 |
| [sm1b](sm1b.jsonl) | filterPaste | 233, 232, 231, 224, 227 | 231 | 224–233 |
| [sm1b](sm1b.jsonl) | paste | 235, 234, 234, 247, 235 | 235 | 234–247 |
| [sm1t](sm1t.jsonl) | filterPaste | 109, 108, 110, 105, 114 | 109 | 105–114 |
| [sm1t](sm1t.jsonl) | paste | 89, 97, 91, 95, 92 | 92 | 89–97 |
| [sm2b](sm2b.jsonl) | filterPaste | 232, 228, 230, 232, 231 | 231 | 228–232 |
| [sm2b](sm2b.jsonl) | paste | 237, 253, 235, 244, 245 | 244 | 235–253 |
| [sm2t](sm2t.jsonl) | filterPaste | 110, 107, 111, 115, 116 | 111 | 107–116 |
| [sm2t](sm2t.jsonl) | paste | 88, 93, 96, 109, 91 | 93 | 88–109 |
| [si1b](si1b.jsonl) | paste | 278, 245, 234, 235, 243 | 243 | 234–278 |
| [si1t](si1t.jsonl) | paste | 141, 112, 106, 111, 112 | 112 | 106–141 |
| [si1a](si1a.jsonl) | paste | 201, 172, 176, 179, 176 | 176 | 172–201 |
| [si2b](si2b.jsonl) | paste | 278, 241, 240, 246, 246 | 246 | 240–278 |
| [si2t](si2t.jsonl) | paste | 142, 112, 109, 108, 112 | 112 | 108–142 |
| [si2a](si2a.jsonl) | paste | 206, 173, 177, 172, 178 | 177 | 172–206 |
| [fu1b](fu1b.jsonl) | firstMatches | 270, 240, 237, 234, 233 | 237 | 233–270 |
| [fu1b](fu1b.jsonl) | allMatches | 270, 240, 237, 234, 232 | 237 | 232–270 |
| [fu1a](fu1a.jsonl) | firstMatches | 202, 173, 177, 174, 172 | 174 | 172–202 |
| [fu1a](fu1a.jsonl) | allMatches | 266, 246, 252, 239, 242 | 246 | 239–266 |
| [fu1t](fu1t.jsonl) | firstMatches | 53, 27, 26, 25, 27 | 27 | 25–53 |
| [fu1t](fu1t.jsonl) | allMatches | 115, 90, 86, 93, 93 | 93 | 86–115 |
| [fu2b](fu2b.jsonl) | firstMatches | 269, 241, 238, 235, 232 | 238 | 232–269 |
| [fu2b](fu2b.jsonl) | allMatches | 269, 241, 238, 235, 232 | 238 | 232–269 |
| [fu2a](fu2a.jsonl) | firstMatches | 201, 172, 174, 172, 171 | 172 | 171–201 |
| [fu2a](fu2a.jsonl) | allMatches | 265, 244, 238, 241, 236 | 241 | 236–265 |
| [fu2t](fu2t.jsonl) | firstMatches | 52, 27, 27, 25, 25 | 27 | 25–52 |
| [fu2t](fu2t.jsonl) | allMatches | 115, 96, 89, 92, 85 | 92 | 85–115 |
| [bm1b](bm1b.jsonl) | scroll | 6, 10, 2, 1, 1 | 2 | 1–10 |
| [bm1b](bm1b.jsonl) | savePosition | 19, 19, 20, 20, 21 | 20 | 19–21 |
| [bm1t](bm1t.jsonl) | scroll | 13, 1, 1, 3, 1 | 1 | 1–13 |
| [bm1t](bm1t.jsonl) | savePosition | 1, 1, 1, 1, 0 | 1 | 0–1 |
| [bm2b](bm2b.jsonl) | scroll | 15, 1, 1, 1, 1 | 1 | 1–15 |
| [bm2b](bm2b.jsonl) | savePosition | 19, 20, 19, 19, 18 | 19 | 18–20 |
| [bm2t](bm2t.jsonl) | scroll | 2, 2, 16, 1, 1 | 2 | 1–16 |
| [bm2t](bm2t.jsonl) | savePosition | 1, 0, 0, 0, 0 | 0 | 0–1 |
| [bi1b](bi1b.jsonl) | scroll | 1, 1, 1, 1, 1 | 1 | 1–1 |
| [bi1b](bi1b.jsonl) | savePosition | 20, 19, 18, 19, 20 | 19 | 18–20 |
| [bi1t](bi1t.jsonl) | scroll | 2, 1, 1, 2, 1 | 1 | 1–2 |
| [bi1t](bi1t.jsonl) | savePosition | 0, 1, 1, 1, 0 | 1 | 0–1 |
| [bi2b](bi2b.jsonl) | scroll | 1, 1, 1, 1, 1 | 1 | 1–1 |
| [bi2b](bi2b.jsonl) | savePosition | 21, 20, 20, 20, 20 | 20 | 20–21 |
| [bi2t](bi2t.jsonl) | scroll | 2, 1, 1, 1, 0 | 1 | 0–2 |
| [bi2t](bi2t.jsonl) | savePosition | 1, 1, 0, 0, 0 | 0 | 0–1 |
| [nm1b](nm1b.jsonl) | noteLeave | 98, 95, 96, 92, 89 | 95 | 89–98 |
| [nm1t](nm1t.jsonl) | noteLeave | 33, 33, 35, 36, 27 | 33 | 27–36 |
| [nm2b](nm2b.jsonl) | noteLeave | 91, 88, 88, 88, 88 | 88 | 88–91 |
| [nm2t](nm2t.jsonl) | noteLeave | 28, 29, 32, 31, 34 | 31 | 28–34 |
| [ni1b](ni1b.jsonl) | noteLeave | 69, 69, 69, 67, 68 | 69 | 67–69 |
| [ni1t](ni1t.jsonl) | noteLeave | 22, 22, 22, 23, 21 | 22 | 21–23 |
| [ni2b](ni2b.jsonl) | noteLeave | 73, 68, 69, 71, 74 | 71 | 68–74 |
| [ni2t](ni2t.jsonl) | noteLeave | 23, 22, 22, 22, 22 | 22 | 22–23 |
| [dg1b](dg1b.jsonl) | diagramOpen | 105, 92, 90, 89, 89 | 90 | 89–105 |
| [dg1t](dg1t.jsonl) | diagramOpen | 53, 43, 41, 39, 41 | 41 | 39–53 |
| [dg2b](dg2b.jsonl) | diagramOpen | 103, 87, 90, 87, 90 | 90 | 87–103 |
| [dg2t](dg2t.jsonl) | diagramOpen | 53, 43, 40, 32, 40 | 40 | 32–53 |

## Additional controls

These observations are separate from the five-sample timings. Short-note rows are ordered as current → trial by round.

| Control | Observations |
|---|---|
| [key1](key1.jsonl) | 89 ms (detail 0), 89 ms (detail 0), 88 ms (detail 0), 81 ms (detail 0), 82 ms (detail 0) |
| [click1](click1.jsonl) | 84 ms (detail 0), 84 ms (detail 0), 88 ms (detail 0), 82 ms (detail 0), 88 ms (detail 0) |
| [key2](key2.jsonl) | 91 ms (detail 0), 82 ms (detail 0), 88 ms (detail 0), 88 ms (detail 0), 98 ms (detail 0) |
| [click2](click2.jsonl) | 88 ms (detail 0), 82 ms (detail 0), 89 ms (detail 0), 82 ms (detail 0), 84 ms (detail 0) |
| [end1](end1.jsonl) | End at 189 rows selected 189 of 189, next End 189, End at 189 rows selected 189 of 189, next End 189 |
| [end2](end2.jsonl) | End at 16 rows selected 16 of 189, next End 189, End at 16 rows selected 16 of 189, next End 189 |
| [mv1](mv1.jsonl) | The key idea in 310 ms, The key idea in 309 ms |
| [mv2](mv2.jsonl) | The key idea in 15 ms, The key idea in 9 ms |
| [j1](j1.jsonl) | jump 339 ms, jump 336 ms |
| [j2](j2.jsonl) | jump 36 ms, jump 36 ms |
| [tm1b](tm1b.jsonl) | 37 ms (8 conversions, 8 pulls), 35 ms (8 conversions, 8 pulls) |
| [tm1t](tm1t.jsonl) | 31 ms (0 conversions, 8 pulls), 31 ms (0 conversions, 8 pulls) |
| [tm2b](tm2b.jsonl) | 36 ms (8 conversions, 8 pulls), 36 ms (8 conversions, 8 pulls) |
| [tm2t](tm2t.jsonl) | 32 ms (0 conversions, 8 pulls), 32 ms (0 conversions, 8 pulls) |
| [ti1b](ti1b.jsonl) | 26 ms (6 conversions, 6 pulls), 25 ms (6 conversions, 6 pulls) |
| [ti1t](ti1t.jsonl) | 22 ms (0 conversions, 6 pulls), 21 ms (0 conversions, 6 pulls) |
| [ti2b](ti2b.jsonl) | 27 ms (6 conversions, 6 pulls), 28 ms (6 conversions, 6 pulls) |
| [ti2t](ti2t.jsonl) | 21 ms (0 conversions, 6 pulls), 22 ms (0 conversions, 6 pulls) |
