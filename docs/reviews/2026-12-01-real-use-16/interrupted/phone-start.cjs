await ctx.close();
global.ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,colorScheme:'dark'});
global.phone=await ctx.newPage();phone.setDefaultTimeout(5000);
await phone.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
await phone.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));day=1;
await time('Phone D1 launch usable',async()=>{await phone.goto('http://localhost:1769/');await phone.getByRole('button',{name:'Start review',exact:true}).waitFor()});await snap(phone);
