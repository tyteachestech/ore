const fs=require('fs'),path=require('path');
module.exports=async()=>{
 const note=p.locator('.note-editor [contenteditable=true]').first();await note.click({position:{x:8,y:8}});await p.keyboard.press('Meta+ArrowDown');await p.keyboard.press('Enter');await p.keyboard.type('/diagram');await p.waitForTimeout(150);await p.keyboard.press('Enter');await p.locator('.draw').waitFor();
 await p.getByRole('button',{name:'Type a map',exact:true}).click();await p.getByLabel('Links, one per line').fill('Recall -> Feedback\nFeedback -> Memory');await p.keyboard.press('Meta+Enter');await p.locator('.diagram-name').fill('concurrent-map');await p.locator('.diagram-name').press('Enter');await p.waitForTimeout(600);await p.locator('.diagram-done').click();await p.locator('.diagram').waitFor({state:'detached'});
 global.diagramPath=path.join(process.cwd(),'codex-out/libs/regress4/items/2026/the-testing-effect-why-retrieval-beats-rereading-01M8RP36R32Z761CQ72KSKBNVE/diagrams/concurrent-map.excalidraw');
 global.scene=()=>JSON.parse(fs.readFileSync(diagramPath));global.brief=()=>scene().elements.filter(e=>e.type!=='text').map(({id,type,text,x,y,width,height,strokeColor,backgroundColor})=>({id,type,text,x,y,width,height,strokeColor,backgroundColor}));
 global.q=await ctx.newPage();await q.addInitScript('window.__ORE_BRIDGE=1762');await q.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});await q.clock.setSystemTime(new Date('2026-12-02T08:10:00-08:00'));await q.goto('http://localhost:1761/');
 await q.locator('.note-diagram').filter({has:q.locator('[aria-label]')}).count();
 for(const page of [p,q]){await page.locator('.note-diagram[aria-label="Diagram concurrent-map, click to edit"]').click();await page.locator('.draw').waitFor();}
 global.pick=async(page,label)=>{await page.getByRole('button',{name:'Select',exact:true}).click();const el=page.locator('.draw-canvas text').filter({hasText:new RegExp('^'+label+'$')}).first();await el.click();};
 global.renameNode=async(page,label,next)=>{await pick(page,label);await page.locator('.draw-canvas text').filter({hasText:new RegExp('^'+label+'$')}).first().dblclick();await page.getByLabel('Text',{exact:true}).fill(next);await page.keyboard.press('Escape');};
 return {saved:brief(),svg:await p.locator('.draw-canvas').innerHTML()};
};
