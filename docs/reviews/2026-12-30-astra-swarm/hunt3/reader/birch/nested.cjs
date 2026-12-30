// D86. Compare traversal in a tight nested list against the identical list with blank lines.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/');
 const ctx=await browser.newContext({deviceScaleFactor:2,viewport:{width:1280,height:800}});
 try {
   const results=[];
   for(const loose of [true,false]){
     const p=await ctx.newPage();
     p.setDefaultTimeout(6500);
     await p.addInitScript('window.__ORE_BRIDGE=2805');
     await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
     const lines=['Before','Choose a city','東京','القاهرة','After'];
     const body='Before\n\n'+['- Choose a city','  - 東京','  - القاهرة'].join(loose?'\n\n':'\n')+'\n\nAfter';
     await p.addInitScript(body=>{window.__ORE_REPLY={place:{}};window.__ORE_EDIT={show:d=>({...d,body,annotations:[]})}},body);
     await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded'});
     await p.getByRole('button',{name:/^(All sources|Sources)\b/i}).first().click();
     await p.getByText('أثر الاختبار:',{exact:false}).first().click();
     const reader=p.locator('.reader-scroll');
     await reader.locator('.doc li li').first().waitFor();
     await p.waitForTimeout(460);
     await reader.focus();
     const status=reader.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
     for(let i=0;i<8&&(await status.textContent())!=='Before';i++){
       await p.keyboard.press('ArrowUp');await p.waitForTimeout(55);
     }
     assert.equal(await status.textContent(),'Before');
     const steps=['Before'];
     for(let i=0;i<6&&steps.at(-1)!=='After';i++){
       await p.keyboard.press('ArrowDown');await p.waitForTimeout(55);
       steps.push(await status.textContent());
     }
     const parent=reader.locator('.doc li').first();
     results.push({loose,html:await parent.innerHTML(),expected:lines,steps});
     await p.close();
   }
   console.log(JSON.stringify(results,null,2));
   for(const {steps,expected} of results)assert.deepEqual(steps,expected,'A parent bullet should be keyboard selectable before its children');
 }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
