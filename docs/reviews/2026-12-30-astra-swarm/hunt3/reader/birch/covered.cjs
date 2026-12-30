// D200: keep answers covered until Show. Measures the actual live region, not a VoiceOver process.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/');
 const ctx=await browser.newContext({deviceScaleFactor:2,viewport:{width:1280,height:800}});
 try {
   const p=await ctx.newPage();
   p.setDefaultTimeout(6500);
   await p.addInitScript('window.__ORE_BRIDGE=2805');
   await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   const body='| Country | Capital |\n|---|---|\n| Japan | Tokyo |\n| Egypt | Cairo |\n| Peru | Lima |\n| Germany | Berlin |';
   await p.addInitScript(body=>{window.__ORE_REPLY={place:{}};window.__ORE_EDIT={show:d=>({...d,body,annotations:[]})}},body);
   await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded'});
   await p.getByRole('button',{name:/^(All sources|Sources)\b/i}).first().click();
   await p.getByText('أثر الاختبار:',{exact:false}).first().click();
   const reader=p.locator('.reader-scroll');
   const cover=reader.locator('.doc th').filter({hasText:'Capital'}).getByRole('button',{name:'Cover this column'});
   await cover.waitFor();await p.waitForTimeout(650);
   await reader.locator('.doc th').filter({hasText:'Capital'}).hover();
   await cover.click();
   const cells=reader.locator('.doc td.covered');
   assert.equal(await cells.count(),4);
   const answers=await cells.allTextContents();
   await reader.focus();
   const status=reader.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
   assert.ok(!await status.evaluate(el=>el.closest('[aria-hidden="true"],[inert],[hidden]')));
   const announced=[];
   for(let i=0;i<12;i++){
     await p.keyboard.press('ArrowDown');await p.waitForTimeout(65);
     const current=await status.textContent();
     if(announced.at(-1)!==current)announced.push(current);
   }
   const exposed=announced.filter(word=>answers.includes(word));
   console.log({answers,announced,exposed,stillCovered:await cells.count()});
   assert.equal(await cells.count(),4);
   assert.equal(exposed.length,0,'The live status for keyboard reading must not reveal covered answers.');
 }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
