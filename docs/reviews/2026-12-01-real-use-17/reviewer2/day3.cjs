await ss();await shot('d2-end-settled');await p.keyboard.press('Enter');await p.keyboard.press('Meta+0');await p.waitForFunction(()=>!window.__ORE_PENDING);await shot('d2-home');
log('3–5 Keyboard-only','15 effective ratings, Later draft restored, edit Undo/Redo, review chat open/send/Esc and ending all completed without mouse. Goal notice missing after Redo; next ordinary rating announced it belatedly.');
await context.close();
day=3;
phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:'dark',deviceScaleFactor:2,timezoneId:'America/Los_Angeles'});phone.setDefaultTimeout(6000);
await phone.addInitScript('window.__TAURI_INTERNALS__ ??= {convertFileSrc:(p)=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}; Math.random=()=>0.1');
await phone.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));
await timed('Phone open',()=>phone.goto('http://localhost:1766/'),()=>phone.getByRole('button',{name:'Start review',exact:true}).waitFor(),phone);
await phone.getByRole('button',{name:'Start review',exact:true}).tap();await snap(phone);
