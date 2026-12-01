# Felt slow — every measured wait

Real milliseconds measured with `performance.now()`. Action times end at the named usable state and include Playwright actionability waits. They are not measurements of silence. Service-only measurements come from the mock’s own monotonic timer. The first Explain’s 40 ms measurement stopped at answer reveal; its actual grade service time is separately listed as 10,745 ms. Background work did not block Home. Deliberate 4.5/8.5-second observation pauses and driver/selector errors are excluded.

| Day | Action / endpoint | ms |
|---:|---|---:|
| 10 | Finish background enrichment (service only) | 39,883 |
| 10 | Reader key-point generation (background service only) | 20,132 |
| 10 | Recall feedback (service only) | 17,703 |
| 21 | Check prompt → feedback | 14,448 |
| 17 | Check prompt → feedback | 13,954 |
| 9 | Check prompt → feedback | 13,900 |
| 20 | Check prompt → feedback | 12,393 |
| 17 | Check prompt → feedback | 11,932 |
| 2 | Check card → feedback | 11,688 |
| 19 | Check prompt → feedback | 11,411 |
| 14 | Check prompt → feedback | 11,103 |
| 21 | Check prompt → feedback | 10,911 |
| 9 | Explain grade service time (first grade) | 10,745 |
| 19 | Check prompt → feedback | 10,383 |
| 14 | Check prompt → feedback | 9,924 |
| 20 | Check prompt → feedback | 9,408 |
| 14 | Check card → feedback | 9,121 |
| 10 | First reader quiz check (service only) | 8,465 |
| 10 | Reader quiz second check → settled feedback | 6,737 |
| 15 | Picker Start → exercise | 2,918 |
| 17 | Picker Start → exercise | 2,507 |
| 21 | Picker Start → exercise | 2,359 |
| 12 | Picker Start → exercise | 1,864 |
| 20 | Picker Start → exercise | 1,853 |
| 11 | Picker Start → exercise | 1,851 |
| 8 | Add evaluation → saved | 1,845 |
| 15 | Daily reload → Home | 1,644 |
| 7 | Picker Start → exercise | 1,364 |
| 19 | Picker Start → exercise | 1,364 |
| 13 | Picker Start → exercise | 1,344 |
| 9 | Picker Start → exercise | 1,342 |
| 19 | Picker Start → exercise | 1,341 |
| 21 | Leave review → ending | 1,340 |
| 8 | Picker Start → exercise | 1,339 |
| 7 | Picker Start → exercise | 1,337 |
| 14 | Picker Start → exercise | 1,337 |
| 8 | Add concurrency → saved | 1,335 |
| 16 | Picker Start → exercise | 1,335 |
| 18 | Picker Start → exercise | 1,334 |
| 21 | Picker Start → exercise | 1,334 |
| 9 | Picker Start → exercise | 1,328 |
| 10 | Picker Start → exercise | 1,325 |
| 14 | Picker Start → exercise | 1,323 |
| 20 | Daily reload → Home | 1,089 |
| 17 | Daily reload → Home | 1,076 |
| 19 | Daily reload → Home | 1,023 |
| 21 | Daily reload → Home | 992 |
| 18 | Rate Again → next exercise | 987 |
| 17 | Rate Good → next exercise | 946 |
| 18 | Leave review → ending | 863 |
| 17 | Leave review → ending | 855 |
| 20 | Leave review → ending | 851 |
| 8 | Add retrieval → saved | 847 |
| 8 | Add feedback → saved | 843 |
| 2 | Picker Start → exercise | 842 |
| 21 | Leave review → ending | 842 |
| 9 | Leave review → ending | 841 |
| 19 | Leave review → ending | 840 |
| 12 | Leave review → ending | 839 |
| 7 | Leave review → ending | 837 |
| 14 | Leave review → ending | 837 |
| 1 | Picker Start review | 835 |
| 8 | Add retrieval-systems → saved | 835 |
| 9 | Leave review → ending | 834 |
| 15 | Leave review → ending | 834 |
| 13 | Leave review → ending | 833 |
| 8 | Add caching → saved | 831 |
| 10 | Leave review → ending | 831 |
| 11 | Picker Start → exercise | 831 |
| 17 | Leave review → ending | 831 |
| 12 | Leave review → ending | 830 |
| 2 | Leave review → ending | 829 |
| 7 | Leave review → ending | 829 |
| 11 | Leave review → ending | 829 |
| 16 | Leave review → ending | 829 |
| 8 | Add cues → saved | 828 |
| 8 | Add spacing → saved | 827 |
| 14 | Leave review → ending | 827 |
| 8 | Leave review → ending | 826 |
| 1 | Leave review → ending | 825 |
| 1 | Picker Start → exercise | 822 |
| 15 | Rate Good → next exercise | 717 |
| 17 | End Done → Home | 609 |
| 14 | Daily reload → Home | 606 |
| 21 | Rate Good → next exercise | 601 |
| 20 | Rate Good → next exercise | 588 |
| 12 | Daily reload → Home | 559 |
| 11 | Daily reload → Home | 522 |
| 16 | End Done → Home | 520 |
| 9 | End Done → Home | 512 |
| 9 | Rate Again → next exercise | 511 |
| 17 | End Done → Home | 490 |
| 19 | Rate Good → next exercise | 476 |
| 13 | Daily reload → Home | 467 |
| 20 | Rate Good → next exercise | 465 |
| 9 | Daily reload → Home | 454 |
| 10 | Daily reload → Home | 434 |
| 21 | End Done → Home | 419 |
| 16 | Daily reload → Home | 414 |
| 19 | Rate Good → next exercise | 398 |
| 7 | Rate Again → next exercise | 387 |
| 2 | Daily reload → Home | 385 |
| 3 | Daily reload → Home | 385 |
| 17 | Rate Again → next exercise | 381 |
| 8 | Daily reload → Home | 358 |
| 7 | Daily reload → Home | 356 |
| 17 | Rate Good → next exercise | 353 |
| 19 | End Done → Home | 351 |
| 14 | Rate Good → next exercise | 350 |
| 2 | Rate Good → next exercise | 349 |
| 12 | End Done → Home | 346 |
| 14 | Rate Good → next exercise | 343 |
| 18 | End Done → Home | 343 |
| 10 | Finish recall → next stage | 336 |
| 18 | Rate Again → next exercise | 326 |
| 2 | Rate Again → next exercise | 310 |
| 13 | End Done → Home | 310 |
| 7 | End Done → Home | 309 |
| 20 | End Done → Home | 305 |
| 9 | Rate Again → next exercise | 304 |
| 21 | Rate Good → next exercise | 304 |
| 21 | Rate Good → next exercise | 299 |
| 7 | End Done → Home | 293 |
| 7 | Rate Again → next exercise | 293 |
| 8 | Rate Again → next exercise | 292 |
| 10 | End Done → Home | 291 |
| 12 | Rate Again → next exercise | 291 |
| 12 | Rate Good → next exercise | 291 |
| 16 | Rate Again → next exercise | 288 |
| 2 | Rate Again → next exercise | 284 |
| 2 | Rate Good → next exercise | 284 |
| 19 | Rate Good → next exercise | 281 |
| 12 | Rate Again → next exercise | 280 |
| 14 | Rate Good → next exercise | 279 |
| 3 | Open Continue reading source | 278 |
| 13 | Rate Again → next exercise | 278 |
| 2 | End Done → Home | 276 |
| 9 | Rate Good → next exercise | 276 |
| 12 | End Done → Home | 276 |
| 14 | End Done → Home | 276 |
| 7 | Rate Again → next exercise | 274 |
| 9 | Rate Again → next exercise | 274 |
| 21 | Rate Again → next exercise | 274 |
| 11 | End Done → Home | 273 |
| 2 | Rate Good → next exercise | 272 |
| 21 | Rate Again → next exercise | 271 |
| 9 | End Done → Home | 270 |
| 14 | End Done → Home | 270 |
| 16 | Rate Again → next exercise | 270 |
| 2 | Rate Again → next exercise | 269 |
| 9 | Rate Good → next exercise | 267 |
| 12 | Rate Again → next exercise | 263 |
| 7 | Rate Again → next exercise | 262 |
| 2 | Rate Again → next exercise | 261 |
| 9 | Rate Good → next exercise | 261 |
| 8 | Rate Again → next exercise | 259 |
| 18 | Rate Good → next exercise | 259 |
| 21 | End Done → Home | 258 |
| 2 | Rate Again → next exercise | 257 |
| 7 | Rate Good → next exercise | 257 |
| 16 | Rate Again → next exercise | 257 |
| 12 | Rate Good → next exercise | 256 |
| 2 | Rate Again → next exercise | 254 |
| 9 | Rate Again → next exercise | 254 |
| 16 | Rate Again → next exercise | 254 |
| 2 | Rate Again → next exercise | 253 |
| 7 | Rate Good → next exercise | 252 |
| 11 | Rate Good → next exercise | 251 |
| 14 | Rate Good → next exercise | 251 |
| 8 | End Done → Home | 249 |
| 14 | Rate Again → next exercise | 249 |
| 2 | Rate Good → next exercise | 246 |
| 21 | Home Start review → picker | 246 |
| 2 | Rate Again → next exercise | 245 |
| 16 | Rate Good → next exercise | 242 |
| 1 | No idea → answer | 241 |
| 1 | End Done → Home | 236 |
| 7 | No idea → answer | 236 |
| 21 | No idea → answer | 234 |
| 17 | No idea → answer | 232 |
| 1 | No idea → answer | 230 |
| 9 | No idea → answer | 228 |
| 13 | Failed rating → visible error | 227 |
| 7 | No idea → answer | 226 |
| 1 | End Done → Home | 215 |
| 19 | Rate Good → next exercise | 212 |
| 18 | Rate Good → next exercise | 211 |
| 10 | Rate Again → next exercise | 196 |
| 8 | Rate Again → next exercise | 193 |
| 2 | Rate Good → next exercise | 192 |
| 9 | Rate Again → next exercise | 189 |
| 2 | Rate Again → next exercise | 188 |
| 17 | Rate Again → next exercise | 187 |
| 17 | Rate Good → next exercise | 186 |
| 10 | Rate Good → next exercise | 182 |
| 1 | Rate Good → next exercise | 180 |
| 19 | Rate Again → next exercise | 180 |
| 20 | Rate Again → next exercise | 179 |
| 13 | Rate Again → next exercise | 176 |
| 21 | Rate Good → next exercise | 176 |
| 11 | Rate Good → next exercise | 175 |
| 17 | Rate Again → next exercise | 175 |
| 2 | Rate Good → next exercise | 173 |
| 7 | Rate Good → next exercise | 172 |
| 7 | Rate Again → next exercise | 172 |
| 17 | Rate Again → next exercise | 172 |
| 21 | Rate Good → next exercise | 172 |
| 7 | Rate Good → next exercise | 171 |
| 1 | Rate Again → next exercise | 170 |
| 2 | Rate Again → next exercise | 170 |
| 7 | Rate Good → next exercise | 167 |
| 10 | Rate Good → next exercise | 167 |
| 2 | Rate Good → next exercise | 166 |
| 16 | Rate Good → next exercise | 166 |
| 15 | Home Start review → picker | 165 |
| 11 | Rate Good → next exercise | 164 |
| 2 | Rate Again → next exercise | 162 |
| 2 | Rate Good → next exercise | 161 |
| 2 | Rate Good → next exercise | 161 |
| 2 | Rate Good → next exercise | 161 |
| 17 | Home Start review → picker | 159 |
| 2 | Rate Good → next exercise | 158 |
| 1 | Rate Again → next exercise | 155 |
| 1 | Rate Again → next exercise | 152 |
| 1 | Rate Again → next exercise | 152 |
| 1 | Rate Good → next exercise | 152 |
| 2 | Rate Again → next exercise | 151 |
| 2 | Rate Good → next exercise | 148 |
| 2 | Rate Good → next exercise | 141 |
| 19 | Home Start review → picker | 135 |
| 12 | Home Start review → picker | 132 |
| 9 | No idea → answer | 131 |
| 7 | Home Start review → picker | 127 |
| 8 | Home Start review → picker | 125 |
| 14 | Home Start review → picker | 125 |
| 19 | Home Start review → picker | 125 |
| 9 | No idea → answer | 122 |
| 18 | Home Start review → picker | 121 |
| 16 | Home Start review → picker | 119 |
| 9 | Home Start review → picker | 118 |
| 10 | Home Start review → picker | 115 |
| 9 | Home Start review → picker | 113 |
| 11 | Home Start review → picker | 113 |
| 13 | Home Start review → picker | 113 |
| 2 | Home Start review → picker | 112 |
| 20 | Home Start review → picker | 103 |
| 14 | Home Start review → picker | 86 |
| 18 | No idea → answer | 83 |
| 1 | Home Start review → picker | 81 |
| 11 | Home Start review → picker | 81 |
| 7 | Home Start review → picker | 76 |
| 21 | Home Start review → picker | 75 |
| 1 | No idea → answer | 74 |
| 12 | Check recalled answer → feedback | 69 |
| 15 | Check recalled answer → feedback | 69 |
| 2 | Check recalled answer → feedback | 65 |
| 19 | Check recalled answer → feedback | 65 |
| 2 | No idea → answer | 63 |
| 10 | Check recalled answer → feedback | 62 |
| 2 | No idea → answer | 61 |
| 11 | Check recalled answer → feedback | 61 |
| 19 | No idea → answer | 59 |
| 9 | No idea → answer | 57 |
| 2 | Check recalled answer → feedback | 56 |
| 9 | Check recalled answer → feedback | 56 |
| 2 | Check recalled answer → feedback | 52 |
| 18 | Check recalled answer → feedback | 51 |
| 20 | No idea → answer | 51 |
| 8 | No idea → answer | 49 |
| 11 | Check recalled answer → feedback | 49 |
| 17 | Check recalled answer → feedback | 49 |
| 7 | Check recalled answer → feedback | 48 |
| 11 | Check recalled answer → feedback | 48 |
| 21 | Check recalled answer → feedback | 48 |
| 2 | Check recalled answer → feedback | 47 |
| 21 | Check recalled answer → feedback | 47 |
| 1 | Leave review → ending | 46 |
| 7 | Check recalled answer → feedback | 45 |
| 16 | Check recalled answer → feedback | 45 |
| 17 | No idea → answer | 45 |
| 17 | No idea → answer | 45 |
| 7 | Check recalled answer → feedback | 44 |
| 13 | No idea → answer | 44 |
| 14 | Check recalled answer → feedback | 44 |
| 18 | Check recalled answer → feedback | 44 |
| 21 | Check recalled answer → feedback | 44 |
| 1 | Check recalled answer → feedback | 43 |
| 2 | Check recalled answer → feedback | 43 |
| 2 | Check recalled answer → feedback | 43 |
| 16 | Check recalled answer → feedback | 43 |
| 7 | No idea → answer | 42 |
| 19 | Check card → feedback | 42 |
| 7 | Check recalled answer → feedback | 41 |
| 10 | Check recalled answer → feedback | 41 |
| 2 | Check recalled answer → feedback | 40 |
| 2 | Check recalled answer → feedback | 40 |
| 7 | Check recalled answer → feedback | 40 |
| 9 | Explain Check → answer reveal (not grade completion) | 40 |
| 12 | Check recalled answer → feedback | 40 |
| 2 | Check recalled answer → feedback | 39 |
| 7 | No idea → answer | 39 |
| 7 | No idea → answer | 39 |
| 2 | No idea → answer | 38 |
| 17 | No idea → answer | 38 |
| 2 | Check recalled answer → feedback | 37 |
| 16 | No idea → answer | 37 |
| 16 | No idea → answer | 37 |
| 9 | No idea → answer | 36 |
| 10 | No idea → answer | 36 |
| 16 | No idea → answer | 36 |
| 18 | No idea → answer | 36 |
| 21 | No idea → answer | 36 |
| 2 | No idea → answer | 35 |
| 2 | No idea → answer | 35 |
| 2 | No idea → answer | 35 |
| 2 | No idea → answer | 35 |
| 2 | No idea → answer | 35 |
| 2 | Check recalled answer → feedback | 35 |
| 8 | No idea → answer | 35 |
| 8 | No idea → answer | 35 |
| 12 | No idea → answer | 35 |
| 16 | No idea → answer | 35 |
| 2 | No idea → answer | 34 |
| 2 | No idea → answer | 34 |
| 2 | No idea → answer | 34 |
| 2 | No idea → answer | 34 |
| 1 | Fact Check → Reading status (not grade completion) | 33 |
| 2 | Check recalled answer → feedback | 33 |
| 14 | No idea → answer | 33 |
| 1 | No idea → answer | 26 |
| 12 | No idea → answer | 26 |
