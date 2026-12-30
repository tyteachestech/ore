// Copy output captured locally from WebKit ClipboardItem, with no system clipboard access.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
const phone=process.argv.includes('phone');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/');
 const ctx=await browser.newContext({deviceScaleFactor:2,...(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800}})});
 try {
   const p=await ctx.newPage();
   p.setDefaultTimeout(6500);
   const body='Study *retrieval practice* in [東京](https://example.invalid/cities/tokyo) and القاهرة daily.';
   if(phone) await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
   else {
     await p.addInitScript('window.__ORE_BRIDGE=2805');
     await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
     await require("./mock.cjs")(p);
     await p.addInitScript(body=>{window.__ORE_REPLY={place:{}};window.__ORE_FAIL={highlight:"mock missing"};window.__ORE_EDIT={show:d=>({...d,body,annotations:[]})}},body);
   }
   await p.addInitScript(()=>{
     Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
       async write([item]){window.copied={text:await(await item.getType('text/plain')).text(),html:await(await item.getType('text/html')).text()}},
       async writeText(text){window.copied={text}}
     }});
   });
   await p.goto(phone?'http://localhost:2806/':'http://localhost:2804/',{waitUntil:'domcontentloaded'});
   if(phone){
     await p.getByRole('button',{name:'Add a source',exact:true}).first().tap();
     await p.locator('.add-link .field').fill('Cities for practice\n\n'+body);
     await p.locator('.add-link').getByRole('button',{name:'Add',exact:true}).first().tap();
   }else{
     await p.getByRole('button',{name:/^(All sources|Sources)\b/i}).first().click();
     await p.getByText('أثر الاختبار:',{exact:false}).first().click();
   }
   const para=p.locator('.doc p').filter({hasText:'retrieval practice'}).first();
   await para.waitFor(); await p.waitForTimeout(600);
   const selected=await para.evaluate((el,phone)=>{
     const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes=[];
     for(let n=walk.nextNode();n;n=walk.nextNode())nodes.push(n);
     const first=nodes.find(n=>n.data.includes('practice')),last=nodes.find(n=>n.data.includes('القاهرة'));
     getSelection().setBaseAndExtent(first,first.data.indexOf('practice'),last,last.data.indexOf('القاهرة')+'القاهرة'.length);
     const text=String(getSelection()),b=getSelection().getRangeAt(0).getBoundingClientRect();
     if(!phone)el.dispatchEvent(new MouseEvent('mouseup',{detail:1,bubbles:true,clientX:b.right,clientY:b.top+4}));
     return text;
   },phone);
   if(phone)await p.locator('.touch-highlight button.keep').tap();
   await p.locator('.grab-edge.start').waitFor();
   await p.waitForTimeout(400);
   if(phone)await p.locator('button[aria-label="Copy with source"]').first().tap();
   else await p.keyboard.press('Meta+c');
   await p.waitForFunction(()=>window.copied);
   const result=await p.evaluate(()=>({...window.copied,pasted:window.copied.html?new DOMParser().parseFromString(window.copied.html,'text/html').querySelector('blockquote p')?.textContent:null}));
   console.log({phone,selected,...result});
   assert.equal(selected,'practice in 東京 and القاهرة');
   assert.equal(result.pasted,selected,'The pasted quote should contain the selected words, free of unmatched formatting and link syntax');
 }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
