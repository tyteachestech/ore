await c.close();
global.c=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,storageState:out+'/mac-state.json'});
global.p=await c.newPage();p.setDefaultTimeout(5000);
await p.addInitScript('window.__ORE_BRIDGE = 1768');
await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
day=4;await p.clock.setSystemTime(new Date('2026-12-04T08:00:00-08:00'));
await p.goto('http://localhost:1767/');await p.getByRole('button',{name:'Learning',exact:true}).first().waitFor();
