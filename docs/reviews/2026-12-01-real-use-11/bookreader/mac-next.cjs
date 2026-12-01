await openbook('River Measurements - 320 Pages');await find('Field page 041');await closefind();
await p.locator('.doc').evaluate(doc=>{let ps=[...doc.querySelectorAll('p')],next=ps.find(e=>e.textContent.startsWith('Field page 041.')),prev=ps[ps.indexOf(next)-1];let r=document.createRange();r.setStart(prev.firstChild,Math.max(0,prev.firstChild.textContent.length-82));r.setEnd(next.firstChild,60);let s=getSelection();s.removeAllRanges();s.addRange(r);next.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}))});
await p.getByRole('dialog',{name:'Highlight',exact:true}).getByRole('textbox',{name:'Note',exact:true}).fill('The page break does not change the requirement to keep the original evidence.');await p.keyboard.press('Enter');await p.waitForTimeout(500);await shot('d2-pdf-page-boundary');audit();
fs.appendFileSync(out+'positions.jsonl',JSON.stringify({day,event:'PDF before overnight',visible:await visible()})+'\n');
day=3;await p.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));await p.reload();await p.getByRole('button',{name:'Home',exact:true}).waitFor();await openbook('River Measurements - 320 Pages');
fs.appendFileSync(out+'positions.jsonl',JSON.stringify({day,event:'PDF after overnight',visible:await visible()})+'\n');
console.log('DAY3 READY');
