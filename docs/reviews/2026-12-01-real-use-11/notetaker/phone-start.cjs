await context.close();
global.context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,colorScheme:'dark'});context.setDefaultTimeout(6000);global.page=await context.newPage();global.phone=page;global.ed=page.locator('.ProseMirror');day=1;
await page.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
await time('Phone Day1 open',async()=>{await page.goto('http://localhost:1772/');await page.getByRole('button',{name:'Start review',exact:true}).waitFor({timeout:20000})});await snap();
