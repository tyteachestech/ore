// From repo root. Reverts only Search's Start review callback for the control (git show 4e4f32f9b:apps/desktop/src/phone/PhoneApp.tsx:1660).
const {webkit} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await webkit.connect('ws://[::1]:2800/', {timeout:5000});
  const ctx = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  ctx.setDefaultTimeout(8500);
  const runs = [];
  try {
    for (const base of [true,false]) {
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        window.__TAURI_INTERNALS__ ??= { convertFileSrc: p => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) };
        localStorage.setItem("ore-phone-place",JSON.stringify({tab:"sources",skill:null,openId:null,review:null}));
        localStorage.removeItem("ore.today");
      });
      let replaced = false;
      if (base) await page.route(/\/src\/phone\/PhoneApp\.tsx(?:\?.*)?$/, async route => {
        const res = await route.fetch();
        const js = await res.text();
        const body = js.replace(/run:\s*askReview\b/,'run: () => setReviewing({pick: null, run: 0})');
        replaced = body !== js;
        await route.fulfill({response:res,body});
      });
      await page.goto('http://localhost:2803/');
      await page.locator('.phone-which').waitFor();
      assert.equal(replaced,base,'intercepted the Search command for the base control');
      await page.locator('.phone-tabs [aria-label="Search"]').tap();
      await page.locator('[cmdk-input]').fill('Start review');
      await page.evaluate(() => {
        const wait = new Promise(ok => window.releaseToday = ok);
        window.lookups = 0;
        window.__ORE_SLOW = { get today() {window.lookups++; return wait;} };
      });
      await page.getByRole('option',{name:'Start review',exact:true}).tap();
      await page.waitForTimeout(2300);
      const row = await page.evaluate(() => ({
        lookups:window.lookups,
        dialog:[...document.querySelectorAll('[role=dialog]')].map(x=>x.getAttribute("aria-label")),
        working:[...document.querySelectorAll('.working, [role=status]')].filter(x=>x.getClientRects().length).map(x=>x.textContent),
        review:!!document.querySelector('.review, .review-pick'),
        sources:document.querySelector(".phone-tabs [aria-current=page]")?.textContent
      }));
      await page.evaluate(()=>window.releaseToday());
      await page.locator('.review, .review-pick').first().waitFor();
      row.after = await page.locator('.review, .review-pick').first().getAttribute('aria-label');
      console.log(base?'base callback':'HEAD',row);
      runs.push(row);
      await page.close();
    }
  } finally { await ctx.close(); await browser.close(); }
  assert.ok(runs[0].review);
  assert.ok(runs[1].lookups,'held a real today reply');
  assert.ok(runs[1].review || runs[1].working.length,'Search → Start review left Sources idle for >2s, no session, picker or loading status');
})().catch(e=>{console.error(e);process.exitCode=1});
