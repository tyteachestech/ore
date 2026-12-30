// node codex-out/reader/delta/drawing.cjs mac|phone [light|dark]
const {webkit}=require('playwright');
const phone=process.argv[2]==='phone',colorScheme=process.argv[3]||'light';
const title='間隔反復の仕組みと忘却曲線について';
const body=Array.from({length:52},(_,j)=>'## Lesson '+(j+1)+'\n\n'+Array.from({length:40},(_,k)=>'Passage '+j+'-'+k+'. '+(k===1?'記憶 ':'')+'How does the testing effect change with the length of the gap between study and practice?').join('\n\n')).join('\n\n');
async function main(){
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:4000});
 const ctx=await b.newContext({colorScheme,...(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2})});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(4500);
  if(phone){
    await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
    await p.route('**/library.json',async r=>{
     const res=await r.fetch(), data=await res.json();
     const k=Object.keys(data).find(x=>x.endsWith('/doc.md')&&data[x]?.includes(title));
     if(!k)throw Error('Missing Japanese source');
     data[k]=data[k].split('\n---\n')[0]+'\n---\n'+body;
     await r.fulfill({response:res,json:data});
    });
  }else{
   await p.addInitScript('window.__ORE_BRIDGE = 2805');
   await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   await p.addInitScript(text=>{window.__ORE_REPLY={place:{},opened:{}};window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body:text,annotations:[],prequestions:[]})}},body);
  }
  await p.addInitScript('window.__ORE_HOLD_DRAW = true');
  await p.goto('http://localhost:'+(phone?2806:2804)+'/',{waitUntil:'domcontentloaded',timeout:10000});
  if(phone){
    await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).click();
    await p.locator('.phone-sources li button').filter({hasText:title}).first().click();
    await p.locator('button.read-sections').click();
    await p.locator('.sections-sheet button').filter({hasText:/^Lesson 39$/}).click();
  }else{
    await p.locator('.home-source .home-open').first().click();
    await p.locator('.outline-panel button').filter({hasText:/^Lesson 39$/}).evaluate(el=>el.click());
  }
  await p.locator('.doc p').filter({hasText:'Passage 38-1.'}).waitFor({state:'attached'});
  await p.waitForTimeout(500);
  if(phone)await p.locator('[aria-label="Find in source"]').first().click();
  else await p.keyboard.press('Meta+f');
  await p.locator('.find-bar input').fill('記憶');
  await p.waitForFunction(()=>CSS.highlights.get('find-on')?.size);
  await p.waitForTimeout(400);
  const now=()=>p.evaluate(()=>{
    const cur=[...CSS.highlights.get('find-on')][0];
    const box=cur.getBoundingClientRect(), parent=cur.startContainer.parentElement.closest('p');
    const s=document.querySelector('.reader-scroll');
    return {drawn:document.querySelectorAll('.slab[data-full]').length,all:document.querySelectorAll('.slab').length,
    current:parent?.textContent.slice(0,24),count:document.querySelector('.find-count').textContent,
    top:Math.round(box.top),scrollTop:s.scrollTop,
    visible:box.height>0&&box.top>0&&box.bottom<innerHeight};
  });
  const before=await now();console.log({before});
  await p.evaluate(()=>window.__ORE_HOLD_DRAW=false);
  await p.waitForSelector('.reader-scroll[data-whole]',{timeout:12500});
  await p.waitForTimeout(640);
  const after=await now();console.log({after});
  await p.locator('[aria-label="Next match"]').click();
  await p.waitForTimeout(360);
  const next=await now();console.log({next});
  if(before.visible&&!after.visible&&after.current!==before.current)process.exitCode=1;
 }finally{await ctx.close();await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=2});
