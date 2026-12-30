// A reopened two-section highlight carries anchor, as ore show returns from anchorAnnotations.
// Resize it in Reader using the same keyboard path as the F111 journey. No file changes.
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
   const line='Practice in 京都 and القاهرة.';
   const body='## Introduction\n\nWords here.\n\n## Exercises\n\n'+line;
   await p.addInitScript(body=>{
     window.__ORE_REPLY={place:{},annotate:{}};
     window.__ORE_FAIL={highlight:"must resize the existing highlight"};
     window.__ORE_EDIT={show:d=>{
       const start=body.indexOf("Words here"),end=body.length;
       return {...d,body,annotations:[{id:"proof",item:d.id,status:"open",intent:"card",rev:1,ts:new Date().toISOString(),exact:body.slice(start),start,end,prefix:body.slice(0,start),suffix:"",anchor:{start,end,method:"position"}}]};
     }};
     const api=window.__TAURI_INTERNALS__,invoke=api.invoke;
     api.invoke=(cmd,payload)=>{
       if(cmd==="ore" && payload.args[0]==="annotate")window.resizeArgs=payload.args;
       return invoke(cmd,payload);
     };
   },body);
   await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded'});
   await p.getByRole('button',{name:/^(All sources|Sources)\b/i}).first().click();
   await p.getByText('أثر الاختبار:',{exact:false}).first().click();
   const reader=p.locator('.reader-scroll');
   await reader.locator('.doc p').filter({hasText:line}).waitFor(); await p.waitForTimeout(550);
   await reader.focus();
   const status=reader.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
   for(let i=0;i<8&&(await status.textContent())!==line;i++){await p.keyboard.press('ArrowDown');await p.waitForTimeout(60);}
   assert.equal(await status.textContent(),line);
   await p.keyboard.press('h');
   await p.waitForFunction(()=>!!window.resizeArgs);
   const args=await p.evaluate(()=>window.resizeArgs);
   assert.ok(args.includes('--exact='+line));
   assert.equal(Number(args[args.indexOf('--start')+1]),body.indexOf(line));
   await p.keyboard.press('Escape');
   const tab=p.getByRole('tab',{name:'Collected'});
   if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
   const section=p.locator('.cp-section').filter({hasText:line});
   await section.waitFor();
   const heading=await section.locator('h3').textContent();
   console.log({args,heading,actual:await section.innerText(),expected:'Exercises'});
   assert.equal(heading,'Exercises','A resized highlight must be filed where its remaining text begins.');
 }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
