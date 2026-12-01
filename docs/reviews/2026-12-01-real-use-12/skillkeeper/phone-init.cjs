global.c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:'dark',deviceScaleFactor:2});
global.phone=await c.newPage();
await phone.setViewportSize({width:390,height:844});
await phone.emulateMedia({colorScheme:'dark'});
await phone.addInitScript('window.__TAURI_INTERNALS__ ??= {convertFileSrc: p => "/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}');
await phone.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));
await phone.goto('http://localhost:1769/');
console.log((await phone.locator('body').ariaSnapshot()).slice(0,5000));
