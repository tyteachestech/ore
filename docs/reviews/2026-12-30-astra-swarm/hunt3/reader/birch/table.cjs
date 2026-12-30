// Reader D86. In-memory GFM source on a live Mac Reader. Stop writes before the bridge.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
const theme=process.argv.includes("dark")?"dark":"light";
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/');
 const ctx=await browser.newContext({colorScheme:theme,deviceScaleFactor:2,viewport:{width:1280,height:800}});
 try {
   const p=await ctx.newPage();
   p.setDefaultTimeout(6500);
   await p.addInitScript('window.__ORE_BRIDGE=2805');
   await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
     await require("./mock.cjs")(p);
   const row=key=>'|'+Array.from({length:28},(_,i)=>key?key+String(i+1).padStart(2,'0'):'---').join('|')+'|';
   const body=[row('Measure'),row(''),row('SampleA'),row('SampleB'),row('SampleC')].join('\n');
   await p.addInitScript(body=>{window.__ORE_REPLY={place:{}};window.__ORE_FAIL={highlight:"mock missing"};window.__ORE_EDIT={show:d=>({...d,body,annotations:[]})}},body);
   await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded'});
   await p.getByRole('button',{name:/^(All sources|Sources)\b/i}).first().click();
   await p.getByText('أثر الاختبار:',{exact:false}).first().click();
   const table=p.locator('.doc table').first();
   await table.waitFor();await p.waitForTimeout(650);
   await p.locator('.reader-scroll').first().focus();
   const rect=()=>p.locator('.focus-box').boundingBox();
   await p.keyboard.press('ArrowDown');
   await p.locator('.focus-box').waitFor();
   const first=await rect();
   const boxes=[];
   for(let i=0;i<18;i++){
     await p.keyboard.press('ArrowDown');
     await p.waitForTimeout(35);
     boxes.push(await rect());
   }
   const before=await table.evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,scrollLeft:el.scrollLeft,scrollWidth:el.scrollWidth}));
   await p.keyboard.press('h');
   await p.locator('.grab-edge.start').waitFor({state:"attached"});
   const info=await table.evaluate(el=>{
     const text=document.querySelector('.grab-edge.start').getAttribute('aria-valuetext');
     const cell=[...el.querySelectorAll('td,th')].find(e=>e.textContent.trim()===text);
     if(!cell)throw Error('Expected highlighted cell, got '+text);
     const b=cell.getBoundingClientRect();
     return {text,left:b.left,right:b.right,scrollLeft:el.scrollLeft};
   });
   console.log({theme,first,last:boxes.at(-1),distinctBoxes:new Set(boxes.map(b=>JSON.stringify(b))).size,before,info});
   assert.ok(info.left<before.right && info.right>before.left,"H selected a cell that was completely out of sight in the table when I pressed H.");
 } finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
