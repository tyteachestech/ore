const {webkit}=require('playwright'), fs=require('fs'),path=require('path');
async function run(fn,phone=process.argv[2]==='p'){
 const b=await webkit.connect('ws://[::1]:2460/',{timeout:5000});
 const timer=setTimeout(()=>process.exit(124),50000);
 try{
 const device=phone?'p':'m',c=await b.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:2,hasTouch:phone,isMobile:phone,colorScheme:'light',reducedMotion:'reduce'});
 const p=await c.newPage();p.setDefaultTimeout(7000);
 if(phone)await p.addInitScript(()=>window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) });
 else {await p.addInitScript(()=>window.__ORE_BRIDGE=2462);await p.addInitScript({path:path.resolve("apps/desktop/scripts/mock/tauri.js")})}
 p.on("pageerror",e=>console.error("ERR",e.message.slice(0,150)));
 const wait=(n=380)=>p.waitForTimeout(n), l=s=>p.locator(s).first(),get=t=>p.getByText(t,{exact:true}).first(),act=async (s,n)=>{const a=typeof s==='string'?l(s):s;await(phone?a.tap():a.click());await wait(n)},key=async(k,n)=>{await p.keyboard.press(k);await wait(n)}, body=async(n=1000)=>console.log((await l('body').innerText()).slice(0,n)),ev=(f,a)=>p.evaluate(f,a),
 dump=async(s='button,input,textarea,[role=button]',n=44)=>console.log((await ev(([s,n])=>[...document.querySelectorAll(s)].filter(x=>x.getBoundingClientRect().height>0).slice(0,n).map(x=>{const {x:a,y:b,width:w,height:h}=x.getBoundingClientRect();return [x.tagName.toLowerCase()+'.'+x.className,(x.getAttribute('aria-label')||x.placeholder||x.innerText||'').replace(/\s+/g,' ').slice(0,68),[a,b,w,h].map(Math.round).join(',')].join(' ')}),[s,n])).join('\n')),
 theme=async t=>{await p.emulateMedia({colorScheme:t});await wait(140);if(await ev(()=>document.documentElement.dataset.theme)!==t){await ev(t=>window.dispatchEvent(new StorageEvent('storage',{key:'ore.theme',newValue:t})),t);await wait(130)}if(await ev(()=>document.documentElement.dataset.theme)!==t)throw Error('theme')},
 shot=async(name,both=true)=>{if(!phone)await p.mouse.move(1,1);await wait(200);for(const t of both?['light','dark']:['light']){await theme(t);await p.screenshot({path:path.join(__dirname,device+'-'+name+'-'+t+'.png')})}if(both)await theme('light')},
 home=async()=>{await p.goto('http://localhost:'+(phone?2463:2461)+'/',{timeout:9500});await wait(1150)};
 await home();await fn({p,phone,device,fs,path,home,wait,l,get,act,key,ev,body,dump,theme,shot});
 await c.close()
 }finally{await b.close();clearTimeout(timer)}
}
module.exports=run;
