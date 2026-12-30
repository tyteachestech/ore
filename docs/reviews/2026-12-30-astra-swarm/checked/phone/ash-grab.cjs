// Playwright WebKit's touch API cannot drag. Feed the page's real pointer handler
// through Playwright's mouse and mirror that path to its touch-based navigator.
const {webkit}=require('playwright');
const assert = require('node:assert/strict');
const trial=process.argv.includes('trial'), theme=process.argv.includes('dark')?'dark':'light';
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2360/");
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:theme});
 try{
   const p=await ctx.newPage();
   p.setDefaultTimeout(4200);
   await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
   await p.goto('http://localhost:2363/', {waitUntil:'domcontentloaded', timeout:10000});
   const button=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
   await button('Add a source').tap();
   await p.locator('.add-link .field').fill('Practising chess\n\nLook at the position before finding a move. Check if the plan can withstand a forcing reply and look again on the next turn.');
   await button('Add',p.locator('.add-link')).tap();
   const para=p.locator('.doc p').filter({hasText:'Look at the position'}).first();
   await para.waitFor();
   await p.waitForTimeout(680);
   await para.evaluate(el=>{
      const t=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();
      getSelection().setBaseAndExtent(t,0,t,t.length);
   });
   await p.locator('.touch-highlight button.keep').tap();
   const edge=p.locator('.grab-edge.start');
   await edge.waitFor();
   await p.waitForTimeout(450);
   const point=await edge.evaluate((el,trial)=>{
      const b=el.getBoundingClientRect(), x=Math.floor(b.left+b.width/2), y=Math.round(b.top-4);
      if(document.elementFromPoint(x,y)!==el) throw Error('Drag should start on the knob itself');
      if(trial) el.addEventListener('touchstart',e=>e.stopPropagation(),{once:true});
      window.goTouch=(name,dx)=>{
        const t={identifier:1,clientX:x+dx,clientY:y,pageX:x+dx,pageY:y,target:el};
        const e=Object.assign(new Event('touch'+name,{bubbles:true,cancelable:true}),{touches:name==='end'?[]:[t],changedTouches:[t]});
        el.dispatchEvent(e);
      };
      return {x,y,initial:el.getAttribute('aria-valuetext'), hitWidth:[...Array(50)].filter((_,i)=>document.elementFromPoint(x-25+i,y)===el).length};
   },trial);
   console.log({point,trial,theme});
   const shot=async suffix=>p.screenshot({path:__dirname+'/ash-grab-'+(trial?'trial':'observed')+'-'+theme+'-'+suffix+'.png'});
   await shot('before');
   await p.mouse.move(point.x,point.y);
   await p.mouse.down();
   await p.evaluate(()=>goTouch('start',0));
   for(const dx of [20,50,85,120,155,185]) {
     await p.mouse.move(point.x+dx,point.y);
     await p.evaluate(n=>goTouch('move',n),dx);
     await p.waitForTimeout(25);
   }
   console.log('during',await p.evaluate(()=>({transform:document.querySelector('.phone-reader')?.style.transform, passage:document.querySelector('.grab-edge.start')?.getAttribute('aria-valuetext')})));
   await shot('during');
   await p.mouse.up();
   await p.evaluate(()=>goTouch('end',185));
   await p.waitForTimeout(700);
   await shot('after');
   const result=await p.evaluate(()=>({reader:!!document.querySelector('.phone-reader'), passage:document.querySelector('.grab-edge.start')?.getAttribute('aria-valuetext')}));
   console.log('after',result);
   assert.ok(result.reader,'Shortening a highlight must not navigate Back.');
   assert.ok(result.passage&&result.passage!==point.initial,'Shortening a highlight must move its first word.');
 } finally {
   await ctx.close();
   await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
