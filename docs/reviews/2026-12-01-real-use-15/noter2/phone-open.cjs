await page.close();await ctx.close();
phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:'dark',deviceScaleFactor:2});phone.setDefaultTimeout(7000);
await phone.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');await phone.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));
await timed('Phone initial open',async()=>{await phone.goto('http://localhost:1766/');await phone.getByText('The Testing Effect: Why Retrieval Beats Rereading',{exact:true}).waitFor()});await snap(phone);
