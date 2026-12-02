console.log('STATUS',await page.locator('body').innerText().then(t=>t.slice(-1100)));console.log('INFLIGHT',await page.evaluate(()=>window.__ORE_INFLIGHT));
