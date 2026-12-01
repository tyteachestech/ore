log('Phone Read → notebook | The same raw $\\bar{x}=(2.5+1.5)/2=2.0$ formula appears on phone; 0 rendered math nodes.');
await phoneHome();await phoneAdd(out+'/inputs/river-log.xlsx','River Calibration Log');await snap('phone-d2-spreadsheet');
await phoneHome();await phoneAdd(out+'/inputs/field-book.epub','A Field Book of Remembering');await snap('phone-d2-epub');
await page.locator('.doc a.fn').first().tap();await snap('phone-d2-footnote');
await page.tap('button[aria-label="Find in source"]');console.log(await page.locator('input').evaluateAll(es=>({p:es.placeholder,a:es.getAttribute('aria-label')})));await show();
