const compact=[];const rated=new Set(events.filter(e=>e.args[0]==='review').map(e=>e.args[1]));
for(const e of events){const a=e.args,d=e.data;let data;if(a[0]==='review')data=d;else if(a[0]==='today')data={active_ms:d.active_ms,goal_ms:d.goal_ms,due:d.due,new_today:d.new_today};else if(a[0]==='session'&&a[1]==='end')data={id:d.id,ts:d.ts,reviews:d.reviews,kept:d.kept,missed:d.missed};else if(a[0]==='due'&&Array.isArray(d))data={total:d.length,rated:d.filter(x=>rated.has(x.id)).map(x=>({id:x.id,due:x.due,relearn:x.relearn}))};else continue;compact.push({day:e.day,args:a,data});}
fs.writeFileSync(out+'/bridge-audit.json',JSON.stringify(compact,null,2));
await page.waitForFunction(()=>!window.__ORE_PENDING);await page.close();await ctx.close();
ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,colorScheme:'dark'});
page=await ctx.newPage();page.setDefaultTimeout(5000);
await page.addInitScript('window.__TAURI_INTERNALS__ ??= {convertFileSrc:(p)=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}');
await page.clock.setSystemTime(new Date('2026-12-04T08:00:00-08:00'));
await page.goto('http://localhost:1772/');
