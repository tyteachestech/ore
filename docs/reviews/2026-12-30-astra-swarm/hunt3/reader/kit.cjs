// Use the assigned WebKit context and only the two assigned app pages.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
const phone=process.argv[2]==='phone', mode=process.argv[3],titleAR='أثر الاختبار:',titleJP='間隔反復の仕組みと忘却曲線について';
const wait=(p,n=450)=>p.waitForTimeout(n);
async function open(p,title){
 const nav=phone?p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}):p.getByRole('button',{name:/^All sources/});
 await nav[phone?'tap':'click']();
 const row=p.locator(phone?'.phone-sources li button':'main .row').filter({hasText:title}).first();
 await row.waitFor();await wait(p,260);await row[phone?'tap':'click']();
 await p.waitForSelector('.reader-scroll .doc :is(p,li)',{state:'attached'});await wait(p,610);
}
async function run(fn,opts={}){
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:4000});
 const c=await b.newContext({deviceScaleFactor:2,colorScheme:'light',...(phone?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:800}})});
 const timer=setTimeout(async()=>{await c.close();await b.close();process.exit(3)},50000);
 try{
 const p=await c.newPage();p.setDefaultTimeout(5300);
 p.on('pageerror',e=>console.log('page error',e.message.slice(0,130)));
 const {body,title=titleJP}=opts;
 if(phone){
 await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
 if(body)await p.route('**/library.json',async r=>{
   const res=await r.fetch(),data=await res.json();
   const k=Object.keys(data).find(k=>k.endsWith('/doc.md')&&data[k].includes(title));
   assert.ok(k);data[k]=data[k].split('\n---\n')[0]+'\n---\n'+body+'\n';
   for(const file of Object.keys(data))if(file.startsWith(k.slice(0,-6)+'annotations.'))delete data[file];
   await r.fulfill({response:res,json:data});
 });
 }else{
 await p.addInitScript('window.__ORE_BRIDGE = 2805');
 await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 await p.addInitScript(body=>{
 window.__ORE_REPLY={opened:{},place:{}};
 window.__ORE_HOLD={highlight:['manual','manual','manual'],annotate:['manual','manual','manual']};
 window.__ORE_EDIT={show:r=>{window.original=r;return body?{...r,body,annotations:[],prequestions:[]}:r}};
 const t=window.__TAURI_INTERNALS__,call=t.invoke.bind(t);window.requests=[];
 t.invoke=(cmd,o)=>{if(cmd==='ore')window.requests.push(o.args);return call(cmd,o)};
 },body);
 }
 if(opts.init)await opts.init(p);
 await p.goto('http://localhost:'+(phone?2806:2804)+'/',{waitUntil:'domcontentloaded',timeout:10500});
 await open(p,title);
 await fn(p);
 }finally{clearTimeout(timer);await c.close();await b.close()}
}
async function scheme(p,t){await p.evaluate(t=>window.dispatchEvent(new StorageEvent('storage',{key:'ore.theme',newValue:t})),t);await wait(p,350);assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),t)}
module.exports={run,wait,scheme,phone,mode,titleAR,titleJP,open,assert};
