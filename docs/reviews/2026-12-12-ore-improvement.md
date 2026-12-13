# Ore improvement checklist

Baseline [build 937](https://github.com/tyteachestech/ore/commit/3a00680c). The first three rounds were [#758](https://github.com/tyteachestech/ore/pull/758), [#761](https://github.com/tyteachestech/ore/pull/761) and [#766](https://github.com/tyteachestech/ore/pull/766). A check means the named behavior has a regression test. Physical checks have their own row.

| Goal | What to verify | Evidence or next check |
|---|---|---|
| [x] Imports | A slow web import leaves reading available | #758, phone reader journey |
| [ ] Sync and recovery | Each note gets a chance to keep its newest conflict. Sign-in and unreadable history show the right status. | #767 covers F1303 and F1304. Verify a real offline conflict with two isolated devices. |
| [x] Session ending | Everyday results stay quiet. Milestones take the spotlight. | #758, end-screen tests |
| [x] Evidence of learning | Then and now shows the milestone. Compare answers reveals both attempts at the same question. | #758, #768, today and end-screen tests |
| [x] Goal-aware questions | A skill’s goal reaches practice variants. | #758, remix tests |
| [ ] Mac controls | Menu availability, focus, shortcuts, undo and text input work across windows. | #766 covers menu boundaries and composition. The Mac test build handled the skill picker’s arrow keys, Escape, focus return and Review settings. Check the installed app across windows with a keyboard. |
| [ ] iPhone usability | Review, Reader and Forge work with large text, a keyboard and VoiceOver. | #766 covers multiline input. Test hardware and screen reader. |
| [ ] Speed | Meet the [Mac interaction targets](../guides/bench.md) and iPhone stress budgets. | Check F931 and F956 on hardware. See baseline below. |
| [ ] Interruption recovery | Quit during a draft save, interrupt a sync and resume without lost or repeated edits. | #761 and #766 cover simulated interruptions. Repeat on isolated devices. |
| [x] Visual polish | Compare Home, Sources, Reader, Review, Forge and Settings on both sizes. | Compared all six on an isolated library in WebKit at 1280×820 and 390×844. #771 covers session entry and New beside the reading time. Hardware checks remain separate. |
| [x] Practice beyond recall | Rehearse moves from explanation to a new situation, an obstacle and a real attempt. | #761, rehearsal tests. An attempt remains self-reported. |
| [ ] Gestures and haptics | Cancelling a gesture leaves controls usable. Feedback follows successful saves. | #766 covers cancellation. Check actual touch and haptic timing. |
| [ ] Device verification | Record the exact build, Mac bundle verification, hardware results and any exceptions. | Confirmed build 943 (#772) on Mac and iPhone. The installed Mac app passed strict signature verification after build 942 failed it. #768 passed launch and return in iOS 27.0 and 27.2 simulators. Hands-on iPhone checks remain open. |

## Performance baseline

The [build 937 WebKit stress check](https://github.com/tyteachestech/ore/actions/runs/49040793321) passed with known exceptions. Its iPhone Sources result was 1,747 ms against 1,000 ms. Launch measured 3,225 ms against 3,000 ms and opening a review with 3,000 due took 2,357 ms against 2,000 ms. Opening the 6 MB book measured 1,770 ms against 2,000 ms. These are browser benchmark results. Keep physical phone timings separate.

The [Mac speed check](../guides/bench.md) on 5490a12f (#772) used 10,000 exercises with 9,530 due. The first launch after building took 2,315 ms, over the 1,500 ms target. The macOS scan before the app started took 946 ms of that time. The next four launches took 1,213, 1,232, 1,174 and 1,232 ms. Across all five rounds, the slowest skill picker took 75 ms, article 85 ms, first question 483 ms and next question 108 ms. All four interactions met their targets. The first launch remains a miss.

The installed helper in build 943 ran more slowly than the one in the Mac test app. On a disposable library with 10,000 exercises, five alternating reads after an initial pair gave median times of 396 ms for Today and 268 ms for the starting queue. Giving only the local helper [the permission Bun needs for just-in-time compilation](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.cs.allow-jit) lowered those times to 204 and 175 ms. The results matched. These are command timings. The first-launch result above still stands.

## Design decisions

- Confirmed in the December 11–12 design review. Keep A for everyday sessions and B’s warm spotlight for rare milestones. Present substantially different interactions before committing to major changes.
- Keep the [daily session principles](../design/daily-session.md). Reward recall and application. A missed day costs nothing. A rating must be honest and the next exercise must be ready without waiting.
- December 12 feedback. Try a brief cue during review and a spotlight at the end for a rare recall. Leave answer comparisons out of automatic rewards. Only bring two attempts together when comparing them teaches something specific. Tyler chose to keep the existing Then and now milestone and hide both answers until he selects Compare answers.
- Keep the reward independent of how someone answers. Both answers stay hidden until requested. Speaking is on hold. Diagrams and a conversation with Mole are ideas for a future design review.
- Evaluate the chosen cue by whether a learner notices what improved, can continue without interruption and comes back voluntarily. Check later recall on the same skill separately from enjoyment.
- December 12 layout choice (D417). Tyler picked Start review beside progress on both screens. In the iOS 27.2 simulator a tap opened the skill picker. After a rating, Keep going returned to review and ending the session updated Today. Check speech output and haptics on a physical phone.
