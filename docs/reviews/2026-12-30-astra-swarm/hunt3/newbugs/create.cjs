// Sources remains the destination when a skill creation returns after leaving Search. The earlier callback is from 4e4f32f9b:phone/PhoneApp.tsx:1684.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/',{timeout:4500});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 ctx.setDefaultTimeout(6000);
 const rows=[];
 try {
   for(const base of [true,false]) {
     const p=await ctx.newPage();
     await p.addInitScript(()=>{
       window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};
       localStorage.clear();
     });
     p.on('pageerror',e=>console.log(e.message));let replaced=false;
     if(base) await p.route(/\/src\/phone\/PhoneApp\.tsx(?:\?.*)?$/,async route=>{
       const res=await route.fetch(),js=await res.text();
       const body=js.replace(/onCreated:\s*madeSkill\b/, 'onCreated:(s)=>(void refresh(), setSkill(s.id))');
       replaced=body!==js;
       await route.fulfill({response:res,body});
     });
     await p.goto('http://localhost:2803/');
     await p.locator('.phone-tabs button').filter({hasText:'Skills'}).tap();
     await p.locator('.phone-skills section button').filter({hasText:'Learning'}).first().waitFor();
     assert.equal(replaced,base);
     await p.locator('.phone-tabs [aria-label=Search]').tap();
     const input=p.locator('[cmdk-input]');
     await input.fill('New skill');
     await p.locator('[cmdk-item]').filter({hasText:'New skill'}).first().tap();
     await input.fill(base?'Cognitive cartography':'Literary cartography');
     await p.evaluate(()=>{
       const write=new Promise(ok=>window.releaseWrite=ok);
       const list=new Promise(ok=>window.releaseList=ok);
       window.reads=0;
       window.__ORE_SLOW={get skills(){return ++window.reads===1?write:list;}};
     });
     await p.locator('[cmdk-item]').filter({hasText:'Create skill'}).first().tap();
     await p.waitForFunction(()=>window.reads===1);
     await p.locator('.palette-close').tap();
     await p.locator('.phone-tabs button').filter({hasText:'Sources'}).tap();
     await p.locator('.phone-which').waitFor();
     await p.evaluate(()=>window.releaseWrite());
     await p.waitForFunction(()=>window.reads>=2||!window.__ORE_PENDING); console.log('reads',await p.evaluate(()=>window.reads));
     await p.waitForTimeout(240);
     await p.evaluate(()=>window.releaseList());
     await p.waitForTimeout(750);
     const state=await p.evaluate(()=>({
       place:JSON.parse(localStorage.getItem('ore-phone-place')),
       sourcesActive:!!document.querySelector('.phone-shell:not([inert]) .phone-which'),
       opened:document.querySelector('.phone-skill .skill-name')?.textContent
     }));
     console.log(base?'base callback':'HEAD',state);
     rows.push(state);
     await p.close();
   }
 } finally {await ctx.close();await browser.close();}
 assert.ok(rows[0].sourcesActive);
 assert.ok(rows[1].sourcesActive,'a late Search skill save took over Sources');
})().catch(e=>{console.error(e);process.exitCode=1});
