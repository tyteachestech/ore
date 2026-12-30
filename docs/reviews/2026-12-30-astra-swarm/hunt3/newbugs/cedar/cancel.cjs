// node codex-out/newbugs/cedar/cancel.cjs
// A/B control restores only the actual previous callback on the served module, never files on disk.
const { webkit } = require("playwright");
const {execFileSync}=require("node:child_process");
const assert = require("node:assert/strict");
const base=execFileSync("git",["show","4e4f32f9b:apps/desktop/src/phone/PhoneApp.tsx"],{encoding:"utf8"});
const prev=base.match(/onCreated=\{([^}]+)\}/)[1];
const timer=setTimeout(()=>process.exit(2),55000);
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const results=[];
 try {
  for (const variant of ["4e4f32f9b callback","HEAD"]){
   const p=await ctx.newPage();
   p.setDefaultTimeout(5000);
   let swapped=false;
   if(variant!=="HEAD") await p.route(/\/phone\/PhoneApp\.tsx(?:\?.*)?$/,async route=>{
     const response=await route.fetch();
     const src=await response.text();
     const body=src.replace(/onCreated:\s*madeSkill\b/,"onCreated: "+prev);
     swapped=body!==src;
     if(!swapped) console.log(src.match(/.{0,15}onCreated.{0,60}/g));
     await route.fulfill({response,body});
   });
   await p.addInitScript(()=>{
    window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};
    localStorage.setItem("ore-phone-place",JSON.stringify({tab:"sources",skill:null,openId:null,review:null}));
   });
   await p.goto("http://localhost:2803/",{waitUntil:"domcontentloaded",timeout:9500});
   await p.locator(".phone-sources li button").first().waitFor();
   if(variant!=="HEAD") assert(swapped,"old callback must load");
   await p.locator(".phone-tabs [aria-label=Search]").tap();
   const field=p.locator("[cmdk-input]");
   await field.fill("New skill");
   await p.getByRole("option",{name:/New skill/}).first().tap();
   await field.fill("Lichen symbiosis");
   await p.evaluate(()=>{
    window.hits=0;
    const held=new Promise(r=>window.release=r);
    const reread=new Promise(r=>window.reread=r);
    window.__ORE_SLOW={get skills(){return ++window.hits===1 ? held : reread}};
   });
   await p.getByRole("option",{name:/Create skill/}).tap();
   await p.waitForFunction(()=>window.hits===1);
   await p.locator(".palette-close").tap();
   await p.locator(".phone-tabs button").filter({hasText:"Today"}).tap();
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem("ore-phone-place")).tab==="today");
   await p.evaluate(()=>window.release());
   await p.waitForFunction(()=>window.hits>=2);
   await p.evaluate(()=>window.reread());
   await p.waitForFunction(()=>!window.__ORE_PENDING);
   const actual=await p.evaluate(()=>({
     place:JSON.parse(localStorage.getItem("ore-phone-place")),
     page:document.querySelector(".phone-skill h1")?.innerText||null
   }));
   console.log(variant,actual);
   results.push(actual.place.skill);
   if(!actual.place.skill){
     await p.locator(".phone-tabs button").filter({hasText:"Skills"}).tap();
     await p.locator(".phone-skills").getByText("Lichen symbiosis",{exact:true}).first().waitFor();
   }
   await p.close();
  }
  assert.deepEqual(results,[null,null],"A finished save pulled the learner away from Today after Cancel [F1482]");
 } finally {await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearTimeout(timer));
