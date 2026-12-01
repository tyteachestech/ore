// Close the Mac page before the phone journey, retain its context and local storage.
await context.close();
global.context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:"dark",deviceScaleFactor:2});
global.phone=await context.newPage();

await phone.setViewportSize({width:390,height:844});phone.setDefaultTimeout(7000);
await phone.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
await phone.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));await phone.goto('http://localhost:1775/');await phone.locator('.phone').waitFor();console.log((await phone.locator('body').innerText()).slice(0,7000));
