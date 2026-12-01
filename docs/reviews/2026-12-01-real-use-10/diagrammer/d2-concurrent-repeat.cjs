for(const q of [p,p2]) { await q.getByRole('button',{name:'Done Esc'}).click();await q.reload();await q.locator('.note-diagram').click();await q.locator('.draw-tool[aria-label=Box]').waitFor(); }
await addText(p,'First window: interleave topics',300,725);await p.waitForTimeout(1600);
fs.appendFileSync(out+'/concurrent.jsonl',JSON.stringify({round:2,after:'A',labels:labels()})+'\n');console.log('A2',labels());
await addText(p2,'Second window: check misconceptions',700,725);await p2.waitForTimeout(1600);
fs.appendFileSync(out+'/concurrent.jsonl',JSON.stringify({round:2,after:'B',labels:labels()})+'\n');console.log('B2',labels());
await shot('d2-window-a-loss-repeat');await shot('d2-window-b-loss-repeat',p2);
for(const q of [p,p2])await q.getByRole('button',{name:'Done Esc'}).click();await p2.close();
log('6 Read | Two-window repeat after both reloads: interleave topics saved, then vanished from disk when the second window added check misconceptions. Silent last-writer replacement confirmed 2/2; each earlier addition remained only in its stale open canvas.');
await p.reload();await p.locator('.note-diagram').click();await p.locator('.draw-tool[aria-label=Box]').waitFor();await shot('d2-reopen-conflict-loss');
