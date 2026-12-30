// Compare the 4e4f32f9b Open in source callback with HEAD on separate in-memory phone libraries.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await webkit.connect('ws://[::1]:2800/',{timeout:5000});
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  ctx.setDefaultTimeout(5500);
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
      const id=await p.locator('.review-card').getAttribute('data-id');
      const q=await p.locator('.review-q').innerText();
      await open.tap();
      await p.locator('.phone-reader .reader-scroll[data-whole]').waitFor();
      async function exercises(){
        await p.getByRole('button',{name:'Source actions'}).tap();
        await p.getByRole('button',{name:/Edit exercises/}).tap();
        await p.locator('.exercise-row,.exercises-none').first().waitFor();
      }
      const row=p.locator('.exercise-row').filter({hasText:q});
      const close=()=>p.locator('.exercises').getByRole('button',{name:'Close',exact:true}).tap();
      await exercises();
      assert.equal(await row.count(),1,JSON.stringify({q,rows:await p.locator('.exercise-q').allInnerTexts()}));
      // Both versions support the contextmenu event. On HEAD a half-second hold sends it.
      await row.click({button:'right'});
      await p.waitForTimeout(380);
      await p.getByRole('menuitem',{name:'Retire exercise'}).tap();
      await row.waitFor({state:'detached'});
      await close();
      await exercises();
      assert.equal(await row.count(),0,'retired exercise is absent in a fresh editor');
      await close();
      await p.locator('.phone-source .phone-back').tap();
      await p.locator('.phone-source').waitFor({state:'detached'});
      await p.waitForTimeout(300);
      if(base) await p.locator('.home-ask').first().tap();
      const after=await p.locator('.review-card').getAttribute('data-id');
      const result={id,q,after,retiredStillShown:after===id,rateButtons:await p.locator('.review-rate button:enabled').count()};
      if(!base && after===id) {
        await p.locator('button.rate-1').tap();
        await p.waitForTimeout(450);
        result.notice=await p.getByText(/retired elsewhere/).first().textContent({timeout:1200}).catch(()=>null);
      }
      console.log(base?'base callback':'HEAD',result);
      runs.push(result);
      await p.close();
    }
  } finally {await ctx.close(); await browser.close();}
  assert.equal(runs[0].retiredStillShown,false);
  assert.equal(runs[1].retiredStillShown,false,'Review still asks for a rating on the exercise retired in its own passage');
})().catch(e=>{console.error(e);process.exitCode=1});
