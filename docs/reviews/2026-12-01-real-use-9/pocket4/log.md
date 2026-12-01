- Day 1 | Step 6 / skill note | Wrote a paragraph, two-item list, toggle and source link; reload retained all writing and returned to the note. Link opened in 123 ms; Back returned directly to the open skill note (F1001 held). Keyboard was a viewport proxy only.
- Day 1 | Any time / Forge | Reload while composing a new try returned to Learning rather than Forge; required Forge then + (2 taps) to recover writing.
- Day 1 | Any time / Forge | Reflection survived reload, but reload again returned to Learning. Three taps (Forge, try, I did it) were needed to find the retained writing. 2/2 reloads lost the active Forge location.
- Day 1 | Step 6 / Dig | Interrupted explanation survived reload and was saved in the dated skill note; no AI grading was claimed. Forge try and reflection also persisted (F1067 held). No review ratings were made: 0 credited review minutes.
- Day 2 | Any time / Sources | Pin and unpin, Move to Done and back, file under Learning and remove all saved. Bulk move, filing, archive each restored both rows with Undo. Single archive survived background proxy/reload and Restore returned the source.
- Day 2 | Any time / Settings | walking the dog was lost after background proxy and reload without Enter/blur; goal 15 and new limit 5 survived.
- Day 2 | Any time / Settings | after my morning walk was also lost after reload: 2/2 unsaved daily-plan drafts.
- Day 2 | Any time / Settings | Every visible row exercised: minutes, weekdays, new exercises, daily plan, reminder/time, sounds, voice. Enter-saved plan and 08:30 time survived reload; iCloud correctly says this copy is not in iCloud. Native notification delivery and audio not verified.
- Day 2 | Any time / Search | A phrase from the Dig note found Learning in 188 ms and Return opened the note. Reload closed search and dropped the query; 2 taps plus retyping needed, writing itself retained.
- Day 3 | Step 6 / Feed | Follow draft survived reload. Controlled original RSS showed Today and Yesterday correctly; Later selection and preview survived reload. Downward swipe closed view sheet; unfollowing the last feed kept Later accessible (F982 held).
- Day 3 | Step 6 / note | Toggle arrow only answers over 14.3 x 18.2 pt. A tap 15 pt below its center missed twice (second after reload); center tap worked each time. Repeat unchanged at 164 ms; two extra precision taps.
- Day 3 | Any time / Forge | Day 3 repeat: reopening Forge then reloading again returned to Learning; third confirmed route reset. Reload ready 567 ms.
- Day 3 | Step 2 / open | Final Today reads 0 of 15 min. No ratings or review-session logs were written in the three-day run. Both exercise files touched by source organization match their seed bytes again.

## Recorded action intervals over 100 ms

These completion measurements do not establish an absent first response within 100 ms. The toggle miss above is independently confirmed by unchanged state.

- Day 1 | Any time / measured action | locator('.ProseMirror a') | 123 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('button', { name: 'Sources', exact: true }) | 371 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('menuitem', { name: 'Unpin', exact: true }) | 261 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('menuitem', { name: 'Move to Done', exact: true }) | 344 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('menuitem', { name: 'Skills', exact: true }) | 260 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('menuitem', { name: 'Skills', exact: true }) | 275 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('menuitemcheckbox', { name: 'Learning', exact: true }) | 359 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('button', { name: 'Skills', exact: true }) | 238 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('button', { name: 'Archive', exact: true }).last() | 241 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('button', { name: 'Archive', exact: true }) | 353 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('button', { name: 'Settings', exact: true }) | 367 ms to the stated endpoint.
- Day 2 | Any time / measured action | getByRole('button', { name: 'Search', exact: true }) | 108 ms to the stated endpoint.
- Day 3 | Any time / measured action | locator('.phone-full').last().locator('button').first() | 129 ms to the stated endpoint.
- Day 3 | Any time / measured action | getByRole('button', { name: 'Feed', exact: true }) | 355 ms to the stated endpoint.
- Day 3 | Any time / measured action | getByRole('menuitem', { name: 'Unfollow Pocket practice', exact: true }) | 240 ms to the stated endpoint.
- Day 3 | Any time / measured action | getByRole('button', { name: 'Learning', exact: true }) | 431 ms to the stated endpoint.
- Day 3 | Any time / measured action | getByRole('button', { name: 'Forge', exact: true }) | 115 ms to the stated endpoint.
- Day 3 | Any time / measured action | getByRole('button', { name: 'Settings', exact: true }) | 370 ms to the stated endpoint.
- Day 3 | Any time / measured action | getByRole('button', { name: 'Today', exact: true }) | 394 ms to the stated endpoint.
- Day 2 | Any time / measured action | Search note phrase to Learning result | 188 ms to the stated endpoint.
- Day 3 | Any time / measured action | Reload Forge to usable Learning page (wrong destination) | 567 ms to the stated endpoint.
- Day 3 | Any time / measured action | Off-center toggle tap and 150 ms observation; unchanged | 164 ms to the stated endpoint.

## Coverage limits

- Day 1–3 use one retained WebKit context and phone page, with temporary blank second pages only for background/return proxies. Browser visibility and OS background/lock are not equivalent. Native keyboard, safe-area insets, edge-back arbitration and haptics were unavailable.
- No native simulator, external servers, real AI, cross-device sync, review session, or scheduling change was run. No diagram was encountered in the supplied notes; the phone block menu exposed no diagram creation item.
- Daily writing snapshots: day1-audit.json and day2-audit.json. Day3-summary.json reconciles final source metadata, notes, Feed and settings. Card-check.json shows the two exercised draft files identical to the seed after organization/Undo.
- Search query reset on reload was observed once; it is not a confirmed finding. Other small-box control samples were not reported without checking their expanded hit areas and actual interaction.
