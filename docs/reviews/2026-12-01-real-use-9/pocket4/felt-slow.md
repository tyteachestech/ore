# Felt slow

All retained completion intervals, slowest first. Host `performance.now()` surrounds the tap call, or the named readiness check. Tap timings include Playwright actionability/animation waits and do not measure the first visual acknowledgement. Selector errors, intentional pauses, screenshots, and harness setup are excluded. No confirmed silent wait above one second was observed.

| Day | Action / endpoint | ms |
|---|---|---:|
| 3 | Reload Forge to usable Learning page (wrong destination) | 567 |
| 3 | getByRole('button', { name: 'Learning', exact: true }) | 431 |
| 3 | getByRole('button', { name: 'Today', exact: true }) | 394 |
| 2 | getByRole('button', { name: 'Sources', exact: true }) | 371 |
| 3 | getByRole('button', { name: 'Settings', exact: true }) | 370 |
| 2 | getByRole('button', { name: 'Settings', exact: true }) | 367 |
| 2 | getByRole('menuitemcheckbox', { name: 'Learning', exact: true }) | 359 |
| 3 | getByRole('button', { name: 'Feed', exact: true }) | 355 |
| 2 | getByRole('button', { name: 'Archive', exact: true }) | 353 |
| 2 | getByRole('menuitem', { name: 'Move to Done', exact: true }) | 344 |
| 2 | getByRole('menuitem', { name: 'Skills', exact: true }) | 275 |
| 2 | getByRole('menuitem', { name: 'Unpin', exact: true }) | 261 |
| 2 | getByRole('menuitem', { name: 'Skills', exact: true }) | 260 |
| 2 | getByRole('button', { name: 'Archive', exact: true }).last() | 241 |
| 3 | getByRole('menuitem', { name: 'Unfollow Pocket practice', exact: true }) | 240 |
| 2 | getByRole('button', { name: 'Skills', exact: true }) | 238 |
| 2 | Search note phrase to Learning result | 188 |
| 3 | Off-center toggle tap and 150 ms observation; unchanged | 164 |
| 3 | locator('.phone-full').last().locator('button').first() | 129 |
| 1 | locator('.ProseMirror a') | 123 |
| 3 | getByRole('button', { name: 'Forge', exact: true }) | 115 |
| 2 | getByRole('button', { name: 'Search', exact: true }) | 108 |
| 3 | getByRole('button', { name: 'Open menu' }) | 100 |
| 3 | getByRole('button', { name: 'Open menu' }) | 98 |
| 1 | getByRole('button', { name: 'Learning', exact: true }).first() | 95 |
| 3 | getByRole('button', { name: 'Open menu' }) | 76 |
| 1 | getByRole('button', { name: 'Done', exact: true }) | 69 |
| 3 | getByRole('button', { name: 'Your note', exact: true }) | 65 |
| 1 | getByRole('button', { name: 'Your note', exact: true }) | 58 |
| 1 | getByRole('button', { name: 'Forge', exact: true }) | 58 |
| 2 | getByRole('button', { name: 'Open menu' }) | 55 |
| 1 | getByRole('button').filter({ hasText: /^Explain retrieval without my notes/ }) | 52 |
| 1 | locator('.phone-full').last().locator('button').first() | 52 |
| 1 | getByRole('button', { name: 'Dig', exact: true }) | 52 |
| 2 | getByRole('button', { name: /^Building Effective Agents/ }) | 49 |
| 1 | getByRole('button', { name: 'Forge', exact: true }) | 48 |
| 1 | getByRole('button', { name: 'I did it', exact: true }) | 48 |
| 1 | getByRole('button', { name: 'Add', exact: true }) | 47 |
| 2 | getByRole('menuitem', { name: 'Move to To read', exact: true }) | 47 |
| 2 | locator('#weekdays') | 43 |
| 1 | getByRole('button', { name: 'Again', exact: true }) | 42 |
| 2 | locator('.phone-full').last().locator('button').first() | 42 |
| 2 | getByRole('button', { name: 'Search', exact: true }) | 42 |
| 1 | getByRole('button', { name: 'I did it', exact: true }) | 41 |
| 1 | locator('[role=option]').filter({ hasText: /^Toggle>$/ }) | 39 |
| 3 | getByRole('button', { name: 'Collapse or expand' }) | 39 |
| 1 | getByRole('button', { name: 'Add something to try' }) | 38 |
| 2 | getByRole('button', { name: /^Building Effective Agents/ }) | 37 |
| 3 | getByRole('button', { name: 'Follow', exact: true }) | 37 |
| 3 | getByRole('button', { name: 'Back', exact: true }) | 37 |
| 1 | getByRole('button', { name: 'Explain retrieval without my notes After morning coffee' }) | 35 |
| 2 | getByRole('menuitem', { name: 'Archive', exact: true }) | 35 |
| 3 | getByRole('button', { name: 'Collapse or expand' }) | 35 |
| 2 | getByRole('checkbox', { name: 'Teaching', exact: true }) | 33 |
| 2 | getByRole('button', { name: /^Building Effective Agents/ }) | 33 |
| 2 | getByRole('menuitemcheckbox', { name: 'Learning', exact: true }) | 32 |
| 2 | getByRole('button', { name: /^Lecture 4/ }) | 32 |
| 2 | getByRole('button', { name: /^Lecture 4/ }) | 32 |
| 2 | getByRole('radiogroup', { name: 'New exercises a day', exact: true }).getByRole('radio', { name: '5', exact: true }) | 32 |
| 2 | locator('#reminder') | 32 |
| 2 | locator('.phone-full').last().locator('button').first() | 32 |
| 1 | getByRole('button', { name: 'Forge', exact: true }) | 31 |
| 1 | getByRole('button', { name: 'What could you show you can do?', exact: true }) | 31 |
| 2 | getByRole('button', { name: 'Select', exact: true }) | 31 |
| 2 | locator('#voice') | 31 |
| 3 | locator('.phone-full').last().locator('button').first() | 31 |
| 3 | getByRole('button', { name: 'Follow', exact: true }) | 31 |
| 3 | getByRole('menuitem', { name: 'Read later', exact: true }) | 31 |
| 2 | getByRole('menuitem', { name: 'Pin to top', exact: true }) | 30 |
| 2 | getByRole('button', { name: 'Undo', exact: true }).last() | 30 |
| 2 | getByRole('button', { name: /^Lecture 4/ }) | 30 |
| 2 | getByRole('radiogroup', { name: 'Minutes a day', exact: true }).getByRole('radio', { name: '15', exact: true }) | 30 |
| 1 | getByRole('button', { name: 'Dig', exact: true }) | 29 |
| 2 | getByRole('button', { name: 'Undo', exact: true }).last() | 29 |
| 2 | getByRole('menuitem', { name: 'Restore', exact: true }) | 29 |
| 3 | getByRole('button', { name: 'Feed view: Later' }) | 28 |
| 2 | getByRole('button', { name: 'Undo', exact: true }).last() | 27 |
| 3 | getByRole('button', { name: 'Open menu' }) | 27 |
| 3 | locator('.phone-full').last().locator('button').first() | 27 |
| 2 | getByRole('button', { name: 'Open menu' }) | 26 |
| 3 | getByRole('button', { name: 'Feed view: Recent' }) | 25 |
| 3 | locator('.phone-full').last().locator('button').first() | 25 |
| 1 | locator('.phone-full').last().locator('button').first() | 24 |
| 2 | getByRole('button', { name: 'Mark done', exact: true }) | 24 |
| 2 | getByRole('button', { name: 'Select', exact: true }) | 24 |
| 2 | locator('#sounds') | 23 |
| 1 | getByRole('button', { name: 'Back', exact: true }) | 22 |
| 3 | locator('.phone-full').last().locator('button').first() | 22 |
| 1 | getByRole('button', { name: 'Add something to try' }) | 21 |
| 2 | getByRole('button', { name: 'Open menu' }) | 19 |
| 1 | locator('.phone-full').last().locator('button').first() | 18 |
| 1 | getByRole('button', { name: 'What could you show you can do?', exact: true }) | 18 |
| 1 | getByRole('option').filter({ hasText: 'The Testing Effect: Why Retrieval Beats Rereading' }) | 17 |
| 3 | getByRole('button', { name: /^A pause before checking/ }) | 17 |
| 2 | getByRole('button', { name: 'Select', exact: true }) | 16 |
| 3 | getByText('Later', { exact: true }) | 15 |
