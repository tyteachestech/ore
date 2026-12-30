// Isolate the regression with just the base Open in source callback (4e4f32f9b:phone/PhoneApp.tsx:1210).
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await webkit.connect('ws://[::1]:2800/',{timeout:5000});
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  ctx.setDefaultTimeout(6500);
  const runs=[];
  try {
    for (const base of [true,false]) {
      const p=await ctx.newPage();
      await p.addInitScript(()=>{
        window.__TAURI_INTERNALS__ ??= { convertFileSrc: p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here")) };
        localStorage.clear();
      });
      let replaced=false;
      if(base) await p.route(/\/src\/phone\/PhoneApp\.tsx(?:\?.*)?$/,async route=>{
        const res=await route.fetch(), js=await res.text();
        const body=js.replace(/setReviewing\(\{\s*\.\.\.reviewing,\s*paused:\s*\{\s*before:\s*openId,\s*exercise\s*\}\s*\}\);/,'endReview();');
        replaced=(body!==js);
        await route.fulfill({response:res,body});
      });
      await p.goto('http://localhost:2803/');
      await p.locator('.home-ask').first().tap();
      assert.equal(replaced,base,'control replaced the correct callback');
      await p.getByRole('button',{name:'No idea',exact:true}).tap();
      const open=p.getByRole('button',{name:/Open in source/});
      await open.evaluate(el=>el.scrollIntoView({block:'center'}));
      await open.tap();
      const place=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('ore-phone-place')));
      const origin=(await place()).openId;
      await p.locator('.phone-reader .reader-scroll[data-whole]').waitFor();
      await p.locator('.phone-tools .phone-note-tool').tap();
      const note=p.locator('.phone-reader [contenteditable=true]').first();
      await note.tap();
      await p.keyboard.press('Meta+ArrowDown');
      await p.keyboard.type(' See [[Learn');
      await p.getByRole('option').filter({hasText:'Learning'}).first().tap();
      const link=note.getByRole('link',{name:'Learning',exact:true}).last();
      await link.tap();
      await p.locator('.phone-skill .sh-name[data-to=Reading]').waitFor();
      const other=p.locator('.phone-skill .sh-cover:not([data-id="'+origin+'"])').first();
      const id=await other.getAttribute('data-id');
      await other.tap();
      await p.locator('.phone-reader .reader-scroll[data-whole]').waitFor();
      assert.equal((await place()).openId,id);
      await p.locator('.phone-source .phone-back').tap();
      await p.locator('.phone-source').waitFor({state:'detached'});
      await p.waitForTimeout(320);
      const result=await p.evaluate(()=>({
        stack:[...document.querySelectorAll('.phone-full')].map(el=>({page:el.querySelector('.review')?'review':'skill',inert:el.inert})),
        skillActive:!!document.querySelector('.phone-full:not([inert]) .phone-skill'),
        reviewActive:!!document.querySelector('.phone-full:not([inert]) .review'),
        saved:JSON.parse(localStorage.getItem('ore-phone-place'))
      }));
      console.log(base?'base callback':'HEAD',{origin,id,...result});
      runs.push(result);
      await p.close();
    }
  } finally {await ctx.close(); await browser.close();}
  assert.ok(runs[0].skillActive);
  assert.ok(runs[1].skillActive,'Back from the linked skill’s second source skipped Learning and went straight to Review');
})().catch(e=>{console.error(e);process.exitCode=1});
