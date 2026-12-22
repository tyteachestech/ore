# How motivating and satisfying is Ore?

> Assessment, 2026-12-22, at master b255299. Tyler asked for a check of the app against the current science of motivation and satisfaction. Nothing was built. It follows [`rewarding.md`](rewarding.md), [`reward-loop-audit.md`](reward-loop-audit.md) and [`skill-metrics-motivation.md`](skill-metrics-motivation.md), and does not repeat their evidence. What was read and how is under Limits.

## Verdict

**Strong design, not yet proven on a person.**

- **Motivating.** Ore bets on the two things the evidence backs best: feeling competent and seeing your own learning progress. It leaves out points, badges and leaderboards, and the newest pooled estimate says that costs little: after correcting for publication bias, gamification moves motivation by about g = 0.18, and in some settings the effect is negative [1].
- **Satisfying.** A session is shaped the way the replicated studies say it should be. It opens and closes on a likely recall, never serves more than two likely misses in a row, shows the right answer on a miss, and saves its richest moment for the end.
- **Unknown.** None of this has been measured in his own use. Almost every study is on students, in short trials. A daily effortful habit takes months to settle [2]. The next gain comes from two to eight weeks of real use and a handful of numbers, not from more reward.

## Scorecard

Evidence strength: **A** a meta-analysis or a large preregistered study; **B** one or a few experiments; **C** surveys, preprints or studies of children only.

| Driver | What the evidence says | What Ore does | Rating |
| --- | --- | --- | --- |
| Feeling competent, seeing progress | Competence is the strongest of the three needs for self-driven motivation (144 samples, 79,000 students) [3]. Left free to choose, people follow their own learning progress [4]. Seeing your own results raises later use of recall practice, modestly [5][6]. **A** | A gem per solid memory, "+49 days · last seen 18 days ago" on the exercise that earned it, levels that never drop, then and now. | Strong |
| No points, badges, leaderboards | Small pooled effect [1]. Reported harm clusters in badges, leaderboards, competition and points [7]. Taking a reward away costs little, if anything (d = 0.13) [8]. **A** | None of them (D23, D62). | Right call |
| The shape of a session | Peak and end drive what is remembered (174 effects, r = 0.58) [9]. Easy items added to the end made people likelier to do more (74% against 61%) [10]. Three errors in a row made quitting over 13 times likelier, in children [11]. **A, C** | Opens and closes on a likely recall (D176, D177), two likely misses at most in a row (D360). | Strong |
| A miss | A miss lowers felt competence (g = −0.48) more than motivation, hurts more on a screen than in person, and is softened by detail against a fixed standard [12]. Showing the right answer removes the urge to tune out [13]. Curiosity peaks after a confident error [14]. **A** | The answer, key points and a line of feedback; "You were sure about this one"; the mole nods, never frowns; the miss comes back the same day; a Missed today list. | Strong |
| Coming back after a gap | The best of 54 gym programmes rewarded returning after a miss (61,000 people) [15]. Framing the day after a miss as a chance to make up for it raised days met on a 20-minute study goal [16]. Goals with declared spare days survive a miss [17]. Adults who kept using a language app paused more often, and came back [18]. **A, B** | No streak, a half dot for a short day (D362), "Two minutes is plenty today" after two days away (D365). | Good |
| Cue and reminder | Plans of the form "after X, I do Y" work, less than once thought: d = 0.27 in the field, 0.19 at one to six months [19]. Fixed clock slots cost repetitions; flexible ones last [20][21]. **A** | "After my first coffee, I review" and one reminder a day (D67). | Right form, small effect |
| How effort feels | Effort is read as "this isn't working" (83 samples) [22]. Showing results moves that belief only a little [6]. Naming the belief and refuting it moved choice of the harder method from 20% to 70%, in students [23]. Medical students on Anki report the same split: 82% overwhelmed by the daily load, 95% accomplished on finishing [24]. **A, B, C** | Shows results. Never says, at the moment it bites, that the hard ones are the ones that build. | Thin |
| AI grading and the tutor | A tutor that hands out answers raises practice scores and lowers later unaided ones; a hint-first tutor does not [25]. A few seconds of visible work reads as care; past about ten it backfires [26][27]. Letting people adjust an imperfect judge raises their satisfaction with it [28]. **A, B** | Hints before answers; he sets the final rating (D21); the answer and key points are on screen while the grade is worked out. | Good, the wait is near the edge |
| Sound, animation, the mole | Polish reliably improves appeal, not felt competence [29]. Emotional design moves adult feeling little (g about 0.1) [30]. An on-screen character helps a little, and a flat one does as well as a 3D one [31]. One repeated reward wears out; variety and gaps slow that [32]. Nothing controlled on sound or haptics in adult learning tools. **B, C** | Layered sounds (D336), an 8 to 12 second ending, a mole whose pose is sized to the day. | A taste call; watch for wear |
| Other people | The weakest of the three needs [3]. A supportive chatbot did not match a random human peer over two weeks [33]. **A, B** | Nothing social. | Absent, acceptable |
| Use in real work | Prompts to connect learning to your life had effects about a tenth of earlier studies at scale (250,000 learners) [34]. **A** | A skill goal, Try it, the Forge. | Right for the outcome; won't drive daily returns |
| Typing answers | Format matters less than practising at all [35]. Writing an answer out helps for definitions and explanations, not for paired facts [36]. **A, B** | Explain typed in his words; Fact typed on one line and checked by code (D359). | Explain earns its cost; Fact is unproven |

## What I saw in the running app

A full session on the demo library (`seed-demo.ts`), in Chromium, with a canned grader:

- **Home** shows minutes in a ring, the week's dots and his own cue. The Start review hover still says "16 due, about 8 min in all".
- **The picker** shows what each skill could win (gems one good answer from cut, gems to win back).
- **An exercise** fills the window. Nothing counts up.
- **After Good on a nearly cut gem**, a pill at the top shows the mole, the gem and "+49 days · Cut · last seen 18 days ago" over the next exercise.
- **An Explain answer** shows the answer and key points at once while "Checking your answer…" runs, then the marks and two sentences of feedback.
- **A miss on a rough stone** shows nothing; the next exercise comes in.
- **The end** takes about eight seconds: the cart, the mole falling out asleep, gems flying to their skills, "AI hit level 2.", "12 memories kept", "+7 months of memory", and "3 missed", which opens the list.
- I typed filler for most answers and pressed Good. The ending celebrated all the same. In real use the grader's rating is preselected and he has the final say, but the reward still follows whatever he presses.

## Four risks, ranked

1. **The first two to three weeks.** A gem needs a memory with 21 days of stability: about three good reviews over one to three weeks ([`skill-metrics-motivation.md`](skill-metrics-motivation.md)). Until then an ending has a count and days of memory, and the gems, levels and the mole's best lines cannot fire. This is also when people leave: 43% of 797 adult language-app users dropped within three months [18]. Novelty may carry those weeks, since game effects are strongest in weeks one and two (Rodrigues 2022, in the audit). So it is a risk to watch, already an open row ("week-one zeros"), and his call.
2. **Hard sessions reading as bad sessions.** This is the best-replicated reason good practice feels bad [22], and the one place Ore has no answer.
3. **Rewards follow his own rating.** The guard is built (D246: no gem before the rating) and `ore stats` has `near_cut` and the agreement with the grader. They need reading once there are a few hundred reviews.
4. **The ending wearing out, and the grading wait.** The same ceremony daily is the pattern that satiates [32]. An Explain grade took 9.7 s at the median on Codex (simulated learner run, 2026-11-25), which is where a wait stops reading as care [27].

## What the newer science changes

- **Richer ore for harder recalls** (D197) was justified by a study on rewarding effort. A registered report on 761 adults found little transfer to choosing harder work [37]. Keep it as a look. Don't expect it to build a taste for effort.
- **The reward pill over the next exercise** (audit F5) was a worry because surprise was thought to bind to what is on screen. A 2026 paper found a confound in that paradigm [38]. The worry is weaker. Leave it.
- **The cue.** [`daily-session.md`](../design/daily-session.md) quotes d ≈ 0.65. Plan for 0.2 to 0.3, fading [19].
- **The "85% rule"** is a derivation for machine learners, not a human finding [39]. In fact practice with 37,000 learners, easier targets kept slightly more people early and harder ones taught more [40]. FSRS at 80 to 92% sits in the efficient band [41].
- **Streaks.** Requiring consecutive days does motivate, in paid short tasks [42]. D23 stays a values choice, as `rewarding.md` said.
- **Stronger than before:** ending on a win [9][10] and leaving out the game layer [1].

## What I would do

1. **Build no new reward before real use.** The north star and his own call of 2026-11-15 already say so, and the evidence agrees.
2. **Read seven numbers at two weeks and at eight.** The five in the audit's section 8 (sessions started a week, share reaching the goal, Keep going taken, seconds on the end screen, his rating against the grader's), plus two the newer work points at: how often a missed day is followed by a session the next day, which is what separated the people who lasted [18], and the median wait for an Explain grade on his own AI.
3. **Four small candidates for his pick**, none built:
   - **One true sentence when it is hard.** On a hard-won recall or after two misses, the mole says once that the hard ones are the ones that last. Evidence: [23], students. Cost: copy.
   - **A week with spare days.** "5 of 7 makes the week", drawn on the dots Home already has. The best-backed alternative to a streak [17][21][16]. It is a weekly target, so it needs his yes against D62. Worth it only if days start slipping.
   - **Drop the due count from the Start review hover.** Already an open idea in `daily-session.md`; the daily load is what students on Anki report as overwhelming [24].
   - **Decide the week-one row**, after a first week of real endings.

## Limits

- Walked in Chromium on Linux with canned AI answers. No sound was heard, no haptics felt, the iPhone was not walked, and his real library could not be read from this thread. The pictures looked at are in the project's shared files under `motivation-assessment/`.
- The papers were found and read by two literature passes, as abstracts or excerpts, never cover to cover. I confirmed through Crossref that 40 of the 42 below exist as cited; 32 and 40 are links to the authors' own copies. Effect sizes are as their abstracts give them and belong to their own settings.
- Searched and not found: any trial of sound, haptics, a summary screen or a mascot's warmth on adults who study; any experiment on review backlog; whether streaks raise learning and not only visits, in adults; any months-long study of an AI tutor.

## Sources

1. Kanadlı & Sancar Tokmak 2026, a meta-analysis of ten meta-analyses of gamification, *Review of Education*, [10.1002/rev3.70223](https://doi.org/10.1002/rev3.70223).
2. Buyalskaya et al. 2023, *PNAS*, [10.1073/pnas.2216115120](https://doi.org/10.1073/pnas.2216115120).
3. Bureau et al. 2022, *Review of Educational Research*, [10.3102/00346543211042426](https://doi.org/10.3102/00346543211042426).
4. Ten et al. 2021, *Nature Communications*, [10.1038/s41467-021-26196-w](https://doi.org/10.1038/s41467-021-26196-w).
5. Hui et al. 2021, *Educational Psychology Review*, [10.1007/s10648-021-09604-x](https://doi.org/10.1007/s10648-021-09604-x).
6. Janssen et al. 2023, *Educational Psychology Review*, [10.1007/s10648-023-09797-3](https://doi.org/10.1007/s10648-023-09797-3).
7. Almeida et al. 2023, *Information and Software Technology*, [10.1016/j.infsof.2022.107142](https://doi.org/10.1016/j.infsof.2022.107142).
8. Bitter et al. 2022, *Technology, Mind, and Behavior*, [10.1037/tmb0000056](https://doi.org/10.1037/tmb0000056).
9. Alaybek et al. 2022, *Organizational Behavior and Human Decision Processes*, [10.1016/j.obhdp.2022.104149](https://doi.org/10.1016/j.obhdp.2022.104149).
10. Lai et al. 2023, *Journal of Applied Psychology*, [10.1037/apl0001130](https://doi.org/10.1037/apl0001130).
11. ten Broeke et al. 2022, preprint, [10.31219/osf.io/htzvm](https://doi.org/10.31219/osf.io/htzvm).
12. Fong, Patall, Vasquez & Stautberg 2019, *Educational Psychology Review*, [10.1007/s10648-018-9446-6](https://doi.org/10.1007/s10648-018-9446-6).
13. Keith et al. 2022, *Journal of Experimental Psychology: General*, [10.1037/xge0001170](https://doi.org/10.1037/xge0001170).
14. Metcalfe et al. 2023, *Journal of Experimental Psychology: General*, [10.1037/xge0001284](https://doi.org/10.1037/xge0001284).
15. Milkman et al. 2021, *Nature*, [10.1038/s41586-021-04128-4](https://doi.org/10.1038/s41586-021-04128-4).
16. Duncan & Sharif 2026, *Journal of Marketing*, [10.1177/00222429261435604](https://doi.org/10.1177/00222429261435604).
17. Sharif & Shu 2021, *Organizational Behavior and Human Decision Processes*, [10.1016/j.obhdp.2019.01.004](https://doi.org/10.1016/j.obhdp.2019.01.004).
18. Hwang et al. 2024, *Studies in Second Language Acquisition*, [10.1017/S0272263124000354](https://doi.org/10.1017/S0272263124000354).
19. Sheeran, Listrom & Gollwitzer 2024, *European Review of Social Psychology*, [10.1080/10463283.2024.2334563](https://doi.org/10.1080/10463283.2024.2334563).
20. Beshears et al. 2021, *Management Science*, [10.1287/mnsc.2020.3706](https://doi.org/10.1287/mnsc.2020.3706).
21. Rai et al. 2023, *Journal of Applied Psychology*, [10.1037/apl0001040](https://doi.org/10.1037/apl0001040).
22. David et al. 2024, *Educational Psychology Review*, [10.1007/s10648-024-09903-z](https://doi.org/10.1007/s10648-024-09903-z).
23. Onan et al. 2024, *Learning and Instruction*, [10.1016/j.learninstruc.2024.101942](https://doi.org/10.1016/j.learninstruc.2024.101942).
24. Nour & Harris 2025, *Cureus*, [10.7759/cureus.95674](https://doi.org/10.7759/cureus.95674).
25. Bastani et al. 2025, *PNAS*, [10.1073/pnas.2422633122](https://doi.org/10.1073/pnas.2422633122).
26. Tan et al. 2026, *CHI*, [10.1145/3772318.3790716](https://doi.org/10.1145/3772318.3790716).
27. Chen, Xu & Abdullah 2026, *Technology, Mind, and Behavior*, [10.1037/tmb0000232](https://doi.org/10.1037/tmb0000232).
28. Dietvorst, Simmons & Massey 2018, *Management Science*, [10.1287/mnsc.2016.2643](https://doi.org/10.1287/mnsc.2016.2643).
29. Hicks et al. 2019, *CHI PLAY*, [10.1145/3311350.3347171](https://doi.org/10.1145/3311350.3347171).
30. Wong & Adesope 2021, *Educational Psychology Review*, [10.1007/s10648-020-09545-x](https://doi.org/10.1007/s10648-020-09545-x).
31. Castro-Alonso et al. 2021, *Educational Psychology Review*, [10.1007/s10648-020-09587-1](https://doi.org/10.1007/s10648-020-09587-1).
32. Hammedi, Leclercq & Steils 2023, [orbi.uliege.be/bitstream/2268/305890/1/](https://orbi.uliege.be/bitstream/2268/305890/1/).
33. Li et al. 2026, *Journal of Experimental Social Psychology*, [10.1016/j.jesp.2026.104911](https://doi.org/10.1016/j.jesp.2026.104911).
34. Kizilcec et al. 2020, *PNAS*, [10.1073/pnas.1921417117](https://doi.org/10.1073/pnas.1921417117).
35. Adesope, Trevisan & Sundararajan 2017, *Review of Educational Research*, [10.3102/0034654316689306](https://doi.org/10.3102/0034654316689306).
36. Tauber et al. 2018, *Journal of Applied Research in Memory and Cognition*, [10.1016/j.jarmac.2016.10.004](https://doi.org/10.1016/j.jarmac.2016.10.004); paired facts: Putnam & Roediger 2013, *Memory & Cognition*, [10.3758/s13421-012-0245-x](https://doi.org/10.3758/s13421-012-0245-x).
37. Lin, Westbrook, Fan & Inzlicht 2024, *Nature Human Behaviour*, [10.1038/s41562-024-01842-7](https://doi.org/10.1038/s41562-024-01842-7).
38. Gurunandan et al. 2026, *Memory & Cognition*, [10.3758/s13421-026-01864-8](https://doi.org/10.3758/s13421-026-01864-8).
39. Wilson et al. 2019, *Nature Communications*, [10.1038/s41467-019-12552-4](https://doi.org/10.1038/s41467-019-12552-4).
40. Papoušek, Stanislav & Pelánek 2016, *Intelligent Tutoring Systems*, [fi.muni.cz/~xpelanek/publications/its-target-difficulty.pdf](https://www.fi.muni.cz/~xpelanek/publications/its-target-difficulty.pdf).
41. Eglington & Pavlik 2020, *npj Science of Learning*, [10.1038/s41539-020-00074-4](https://doi.org/10.1038/s41539-020-00074-4).
42. Mehr et al. 2025, *Organizational Behavior and Human Decision Processes*, [10.1016/j.obhdp.2025.104391](https://doi.org/10.1016/j.obhdp.2025.104391).
