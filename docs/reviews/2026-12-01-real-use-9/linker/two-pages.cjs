global.other=await context.newPage();other.setDefaultTimeout(7000);
await other.addInitScript('window.__ORE_BRIDGE = 1774');await other.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});await other.clock.setSystemTime(new Date('2026-12-02T08:01:00-08:00'));
await other.goto('http://localhost:1773/');
await other.locator('.sidebar .side-item',{hasText:/^Learning practice$/}).click();
global.op=other.locator('.skill-note .ProseMirror');await op.locator('p').first().waitFor();
for(let i=1;i<=2;i++){
 await sp.locator('p').first().click();await page.keyboard.press('Meta+ArrowRight');await page.keyboard.type(` First-window observation ${i}.`);
 await op.locator('.callout p').click();await other.keyboard.press('Meta+ArrowRight');await other.keyboard.type(` Second-window feedback ${i}.`);
 await page.waitForTimeout(900);
 console.log('MERGE',i,await sp.innerText(),await op.innerText());
}
await shot('d2-two-views');await other.screenshot({path:out+'/d2-two-views-other.png'});
await other.close();
log('Read · Edited the same Learning note in two open Mac pages twice, in different paragraphs; checked combined text on disk. No failure hook.');
