const {webkit}=require('playwright'),path=require('node:path');
const root=__dirname;
async function run(test, mode='light'){
 const timeout=setTimeout(()=>{console.error('Timeout');process.exit(2)},55500);
 const browser=await webkit.connect("ws://[::1]:2360/",{timeout:4000});
 let ctx;
 try{
 ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:mode});
 const p=await ctx.newPage();p.setDefaultTimeout(3000); p.on("pageerror",e=>console.log("pageerror",String(e).slice(0,180)));
 await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
 const sleep=n=>p.waitForTimeout(n), loc=q=>p.locator(q), b=(name,where=p)=>where.getByRole("button",{name,exact:true});
 const tap=async(s,t=465)=>{await (typeof s==='string' ? b(s) : s).tap();await sleep(t)};
 const tab=s=>tap(b(s,p.getByRole('navigation',{name:'Library'})));
 const size=async n=>{await p.evaluate(n=>document.documentElement.style.setProperty("--type",String(n)),n);await sleep(300)};
 const shot=async name=>{await sleep(190);await p.screenshot({path:path.join(root,mode+'-'+name+'.png')})};
 const key=async height=>{await p.evaluate(k=>{if(k)Object.defineProperty(visualViewport,'height',{configurable:true,value:innerHeight-k});else delete visualViewport.height;visualViewport.dispatchEvent(new Event("resize"))},height);await sleep(350)};
 const see=async()=>console.log(await p.evaluate(()=>[new Date().toString(),document.documentElement.dataset.theme,document.documentElement.style.cssText,document.body.innerText.slice(-850),[...document.querySelectorAll("button,input,textarea,[contenteditable=true],[role=button]")].filter(x=>x.offsetWidth>0&&!x.closest("[inert]")).map(x=>(x.getAttribute("aria-label")||x.placeholder||x.innerText||x.className).toString().slice(0,50))]));
 const day=async(d,minutes=0)=>{await p.clock.setSystemTime(new Date(2026,11,30+d,10,minutes));await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));await sleep(650)};
 await p.goto('http://localhost:2363/',{waitUntil:'domcontentloaded',timeout:8500});await p.locator("button:visible").first().waitFor({timeout:7500});await sleep(700);
 try{await test({p,sleep,loc,b,tap,tab,size,shot,see,key,day,mode})}catch(e){await see();await shot('error');throw e}
 }finally{await ctx?.close();await browser.close();clearTimeout(timeout)}
}
module.exports=run;
if(require.main===module)run(async({p,b,tap,tab,sleep,loc,shot,size,key,see,day})=>{for(let arg of process.argv.slice(3)){
let [k,...v]=arg.split(':');v=v.join(':');
await ({tab,shot,key:()=>key(+v),sleep:()=>sleep(+v),size:()=>size(+v),day:()=>day(+v),see,tap,css:q=>tap(loc(q).first()),text:x=>tap(p.getByText(x,{exact:true}).first()),fill:x=>p.keyboard.insertText(x),press:x=>p.keyboard.press(x),dom:async x=>console.log((await loc(x).first().evaluate(e=>e.outerHTML)).slice(0,1200)),reload:async()=>{await p.reload();await sleep(950)}})[k](v)
}},process.argv[2]);
