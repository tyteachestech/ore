setTimeout(()=>{console.error('deadline');process.exit(3)},56000).unref();
const {webkit}=require('playwright'),fs=require('fs');
const dir=(__dirname + (process.env.RUN==="2"?"/2":"/1"))+'/', log=console.log, pause=(p,ms=440)=>p.waitForTimeout(ms);
async function run(phone,fn,opt={}){
 const b=await webkit.connect('ws://[::1]:2360/',{timeout:4500});
 const ctx=await b.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:800},hasTouch:phone,isMobile:phone,deviceScaleFactor:2,colorScheme:opt.theme||'light'});
 const kill=setTimeout(async()=>{await ctx.close();await b.close();process.exit(2)},52000);
 try{
 const p=await ctx.newPage();
 p.setDefaultTimeout(3600);
 if(phone) await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }')
 else {await p.addInitScript('window.__ORE_BRIDGE = 2365');await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'})}
 await p.addInitScript(o=>{for(let [k,v] of Object.entries(o.storage||{}))localStorage.setItem(k,v);Object.assign(window,o.globals)},opt);
 p.on('pageerror',e=>console.error(e.message.slice(0,200)));
 if(opt.wire)await opt.wire(p);
 await p.goto('http://localhost:'+(phone?'2366':'2364')+'/',{waitUntil:'domcontentloaded',timeout:11000});
 await p.waitForSelector('button',{timeout:10000});await pause(p,680);
 await fn(p)
 } finally{clearTimeout(kill);await ctx.close();await b.close()}
}
const size=async(p,width,height,large,theme)=>{
 await p.setViewportSize({width,height});
 if(theme) await p.emulateMedia({colorScheme:theme});
 await p.evaluate(({large})=>{if(large!=null)document.documentElement.style.setProperty('--type',String(large?28/17:1))},{large});
 await pause(p);
}
const shot=async(p,name,clip)=>{await p.screenshot({path:dir+name+'.png',clip,timeout:3500})};
const controls=async p=>log(await p.evaluate(()=>[document.documentElement.outerHTML.slice(0,190),document.body.innerText.slice(0,550),...[...document.querySelectorAll('button,[role=button],input,textarea,[role=tab]')].filter(e=>e.offsetWidth).slice(0,38).map(e=>[e.className,e.ariaLabel||e.innerText.slice(0,30)].join(':'))]));
module.exports={run,log,dir,fs,pause,size,shot,controls};
const theme=async(p,t)=>{await p.evaluate(t=>window.dispatchEvent(new StorageEvent('storage',{key:'ore.theme',newValue:t})),t);await pause(p,300);if(await p.evaluate(()=>document.documentElement.dataset.theme)!==t)throw Error('theme')};
const trial=async(p,name,css,clip,measure,prep,colors=['light','dark'])=>{
 const result=[];
 for(let t of colors){
  await theme(p,t);
  for(let phase of ['before','after']){
   let style=phase==='after'?await p.addStyleTag({content:css}):null;
   await pause(p,180);if(prep)await prep(p,phase);
   const values=await p.evaluate(measure);
   result.push({t,phase,values});log(name,t,phase,JSON.stringify(values));
   await shot(p,name+'-'+t+'-'+phase,typeof clip==='function'?await clip(p):clip);
   if(style)await style.evaluate(e=>e.remove());
  }
 }
 fs.writeFileSync(dir+name+'-measure.json',JSON.stringify(result,null,2));
};
const tab=async(p,name)=>{await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name,exact:true}).tap();await pause(p)};
const skill=async(p,name='Learning')=>{await tab(p,'Skills');await p.locator('.phone-skills section button').filter({hasText:name}).first().tap();await p.waitForSelector('.sh-head');await pause(p,850)};
const rects=(selector)=>[...document.querySelectorAll(selector)].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return [e.className.baseVal||e.className,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),Math.round(r.right),s.fontSize,s.fontWeight]});
module.exports={...module.exports,theme,trial,tab,skill,rects};
