# Felt slow — all retained intervals

Action intervals use performance.now(). CLI intervals run from request observation to response completion. Overlapping UI/CLI samples must not be summed. No repeated silent interval over one second or unacknowledged press over 100 ms was established. A slow completion alone does not establish silent feedback. Failed locator timeouts are excluded.

| Day | ms | Measurement | Qualification |
|---|---:|---|---|
| 4 | 13,932 | CLI grade 01M8PKDK6PH814XN7V0CVWP4DP | Bridge timing, excludes rendering. |
| 4 | 13,754 | Ask library about saved source note | Recorded action boundary; includes automation dispatch. |
| 4 | 12,687 | CLI tutor Where is my copper compass reminder? Quote my note and cite it. | Bridge timing, excludes rendering. |
| 4 | 12,184 | CLI grade 01M8PKDK6PH814XN7V0CVWP4DP | Bridge timing, excludes rendering. |
| 1 | 11,895 | Tutor quotes own note | Recorded action boundary; includes automation dispatch. |
| 1 | 11,494 | CLI tutor Quote my copper compass reminder from my source note and cite it. | Bridge timing, excludes rendering. |
| 4 | 10,367 | Skill tutor quotes own note | Stop control gone; final text animation completed later, not separately timed. |
| 4 | 10,243 | CLI grade 01M8QT0PWDKW744SB8B5MR8PW9 | Bridge timing, excludes rendering. |
| 4 | 10,169 | Typed Fact late grader after No idea | Overlaps CLI grade; learner had already chosen No idea. |
| 1 | 2,028 | Phone initial Home | Recorded action boundary; includes automation dispatch. |
| 1 | 1,828 | Again and immediate Escape to ending (1200ms injected) | Recorded action boundary; includes automation dispatch. |
| 1 | 1,790 | N during note load (1500ms injected) | Recorded action boundary; includes automation dispatch. |
| 2 | 1,771 | Drawing Done with 1200 ms injected save delay | Recorded action boundary; includes automation dispatch. |
| 3 | 1,478 | Phone start review | Includes Home button and review chooser. |
| 1 | 985 | Day 1 initial Home | Startup samples; repeated harness connections, not three ordinary visits. |
| 2 | 926 | Scrolled source drag to sidebar | Recorded action boundary; includes automation dispatch. |
| 2 | 896 | Phone start review | Includes Home button and review chooser. |
| 1 | 519 | Undo archive with edited note open | Includes a fixed 500 ms observation pause; not pure app latency. |
| 1 | 396 | Day 1 initial Home | Startup samples; repeated harness connections, not three ordinary visits. |
| 1 | 369 | Open RAG source | Reader opening boundary; full content readiness not separately timed. |
| 1 | 364 | Day 1 initial Home | Startup samples; repeated harness connections, not three ordinary visits. |
| 3 | 291 | Home Try again (1500ms injected) | Trying again acknowledgement only; not full recovery. |
| 3 | 222 | CLI dig recall-experiment | Bridge timing, excludes rendering. |
| 4 | 211 | CLI dig --ready | Bridge timing, excludes rendering. |
| 3 | 184 | CLI dig --ready | Bridge timing, excludes rendering. |
| 2 | 180 | CLI dig --ready | Bridge timing, excludes rendering. |
| 2 | 151 | Phone add text to usable reader | Recorded action boundary; includes automation dispatch. |
| 4 | 128 | Phone day 4 chooser to usable question | Recorded action boundary; includes automation dispatch. |
| 4 | 49 | Explain answer Check to rating choices | INVALID as grading latency: manual rating choices appear before feedback. |
| 1 | 23 | N opens source note | Recorded action boundary; includes automation dispatch. |
| 4 | 4 | Explain completed grade | INVALID as grading latency: feedback was already present. |
