await mac.getByText('Learning',{exact:true}).first().click();
const ed=mac.locator('.ProseMirror');await ed.click();await mac.keyboard.press('Meta+ArrowDown');await mac.keyboard.press('ArrowDown');await mac.keyboard.press('Enter');
await paste('<details><summary>Before leaving</summary>\n\nWrite the next question.\n\n</details>\n\n<details><summary>On return</summary>\n\nRecall the last idea.\n\n</details>\n\n<details><summary>Example</summary>\n\nFirst example stays open.\n\n</details>\n\n<details><summary>Example</summary>\n\nSecond example stays closed.\n\n</details>');
await mac.locator('.toggle').nth(3).waitFor();await mac.locator('.toggle-caret').nth(0).click();await mac.locator('.toggle-caret').nth(3).click();console.log(await folds());await shot('d2-fold-before');
