await page.close();await context.close();
context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
phone=page=await context.newPage();page.setDefaultTimeout(12000);
await page.addInitScript('window.__TAURI_INTERNALS__ ??= {convertFileSrc:(p)=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}');
day=1;await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));await page.goto('http://localhost:1763/');await snap();
