// node codex-out/reader/delta/find.cjs mac|phone [wide|ime|many] [light|dark]
const {webkit}=require('playwright');
const phone=process.argv[2]==='phone', mode=process.argv[3] || 'wide', colorScheme=process.argv[4] || 'light';
const title='間隔反復の仕組みと忘却曲線について';
const cells=(last)=>'| '+[...Array.from({length:13},(_,i)=>'Interval'+(i+1)),last].join(' | ')+' |';
const body=mode==='many' ? Array(2800).fill('Here we see the same example repeated. '.repeat(10)).join('\n\n') :
 ['## 記憶','忘却 one','忘却 two','忘却 three',
 cells('Result')+'\n|'+ ' --- |'.repeat(14)+'\n'+cells('検証点'),
 '```python\nitems = [' + '1234567, '.repeat(22) + '"المعيار"]\n```'].join('\n\n');
async function main(){
 const browser=await webkit.connect('ws://[::1]:2800/',{timeout:3500});
 const ctx=await browser.newContext({colorScheme,...(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2})});
 const timer=setTimeout(async()=>{console.error('limit');await ctx.close();await browser.close();process.exit(2)},47000)
 try{
 const p=await ctx.newPage();p.setDefaultTimeout(5500);
 p.on('pageerror',e=>console.log('WebKit',e.message));
 if(phone){
   await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
   await p.route('**/library.json',async r=>{
     const res=await r.fetch(), data=await res.json();
     const k=Object.keys(data).find(x=>x.endsWith('/doc.md')&&data[x].includes(title));
     if(!k)throw Error("Japanese article not in seed");
     data[k]=data[k].split('\n---\n')[0]+'\n---\n'+body;
     await r.fulfill({response:res,json:data});
   });
 }else{
   await p.addInitScript('window.__ORE_BRIDGE = 2805');
   await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   await p.addInitScript(text=>{window.__ORE_REPLY={place:{},opened:{}};window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body:text,annotations:[],prequestions:[]})}},body);
 }
 await p.goto('http://localhost:'+(phone?2806:2804)+'/',{waitUntil:'domcontentloaded',timeout:12000});
 const src=p.locator('.home-source .home-open').filter({hasText:title}).first();
 await p.locator('.home-source .home-open').first().waitFor();
 if(await src.count())await src.click();
 else if(!phone)await p.locator('.home-source .home-open').first().click();
 else {
   await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).click();
   await p.locator('.phone-sources li button').filter({hasText:title}).first().click();
 }
 await p.locator('.reader-scroll[data-whole] .doc p').first().waitFor({state:'attached',timeout:18000});
 await p.waitForTimeout(500);
 if(phone)await p.locator('[aria-label="Find in source"]').first().click();
 else await p.keyboard.press('Meta+f');
 const input=p.locator('.find-bar input'), count=p.locator('.find-count');
 let bad=0;
 if(mode==='wide'){
  for(const q of ['検証点','المعيار']){
   await input.fill(q);
   await p.waitForFunction(q=>[...(CSS.highlights.get('find-on')||[])].some(x=>x.toString()===q),q);
   await p.waitForTimeout(300);
   const state=await p.evaluate(()=>{
     const r=[...CSS.highlights.get('find-on')][0],box=r.getBoundingClientRect();
     const pane=r.startContainer.parentElement.closest('table,code'),b=pane.getBoundingClientRect();
     return {q:r.toString(),count:document.querySelector('.find-count').textContent,clip:[b.left,b.right],match:[box.left,box.right],scrollLeft:pane.scrollLeft,hidden:box.left>b.right||box.right<b.left};
   });console.log(state);if(state.hidden)bad++;
  }
 }else if(mode==='ime'){
   await input.fill('忘却');
   await count.waitFor();await p.waitForTimeout(250);
   for(const [key,isComposing] of [['ArrowDown',true],['Enter',false],['Escape',true]]){
     const before=await count.innerText();
     const prevented=await input.evaluate((el,{key,isComposing})=>{
       const e=new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key,code:key,isComposing});
       Object.defineProperty(e,'keyCode',{value:229});
       return !el.dispatchEvent(e);
     },{key,isComposing});
     await p.waitForTimeout(120);
     const after=await count.count()?await count.innerText():'closed';
     console.log({key,isComposing,keyCode:229,prevented,before,after});
     if(prevented||before!==after)bad++;
   }
 }else if(mode==='many'){
   const n=body.split('e').length-1;
   const limit=await p.evaluate(n=>{try{new Highlight(...Array(n-1).fill(document.createRange()));return ''}catch(e){return String(e)}},n);
   console.log({length:body.length,matches:n,limit});
   if(!limit)throw Error('Trial count below WebKit argument limit');
   await input.fill('e');await p.waitForTimeout(2600);
   const result=await p.evaluate(()=>({reader:!!document.querySelector('.reader'),count:document.querySelector('.find-count')?.textContent,painted:CSS.highlights.get('find')?.size,body:document.body.innerText.slice(0,120)}));
   console.log(result);
   if(!result.reader||!result.painted)bad++;
 }
 if(bad){console.log('Failed',bad,'checks');process.exitCode=1}
 }finally{clearTimeout(timer);await ctx.close();await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=2});
