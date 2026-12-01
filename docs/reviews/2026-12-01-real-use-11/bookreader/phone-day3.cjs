eval(fs.readFileSync(out+'phone-helpers.cjs','utf8'));
log('6 Read, iPhone: immediate reload after Find lost PDF destinations twice: pages 181 and 191 both returned to page 041. F1026 reload path, 2/2. Re-finding later took 1,045 ms.');
fs.appendFileSync(out+'positions.jsonl',JSON.stringify({day,device:'Phone',event:'PDF settled before day3',visible:await visible()})+'\n');
day=3;await p.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));await p.reload();await p.waitForTimeout(600);fs.appendFileSync(out+'positions.jsonl',JSON.stringify({day,device:'Phone',event:'PDF after day3',visible:await visible()})+'\n');
await openbook('Field Notebook — 320 Pages');await find('Field page 041');await closefind();await p.locator('.reader-scroll').evaluate(e=>e.scrollBy(0,350));await p.waitForTimeout(250);let before=await visible();await p.tap('button[aria-label="Text and page"]');console.log('AA',await p.locator('[role=dialog]').allTextContents());await shot('phone-d3-reading-options');
console.log('CONTROLS',await p.locator('[role=dialog] button').evaluateAll(es=>es.map(e=>[e.textContent,e.getAttribute('aria-label')])));global.phoneSizeBefore=before;
