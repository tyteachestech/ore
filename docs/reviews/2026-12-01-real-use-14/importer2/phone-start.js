await p.close();await ctx.close();
ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:'dark',deviceScaleFactor:2});
phone=await ctx.newPage();phone.setDefaultTimeout(6000);
await phone.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
await phone.clock.setSystemTime(new Date('2026-12-07T08:00:00-08:00'));await phone.goto('http://localhost:1763/');await phone.getByRole('button',{name:'Add a source',exact:true}).waitFor();await snap(phone);console.log(await phone.locator('button').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')||e.innerText)));
