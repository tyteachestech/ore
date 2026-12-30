// node codex-out/reader/delta/size.cjs mac|phone [light|dark] [control]
const {webkit}=require('playwright');
const phone=process.argv[2]==='phone',colorScheme=process.argv[3]||'light',control=process.argv[4]==='control';
const title='間隔反復の仕組みと忘却曲線について';
const line=i=>'| '+Array.from({length:11},(_,j)=>!j?(i?'صف '+i:'الطريقة'):i?String(i*1000+j):'اختبار'+j).join(' | ')+' |';
const table=[line(0),'|'+' --- |'.repeat(11),...Array.from({length:104},(_,i)=>line(i+1))].join('\n');
const body=[control?'':table,...Array.from({length:24},(_,i)=>'Passage '+i+'. A short example.')].join('\n\n');
async function main(){
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:4000});
 const ctx=await b.newContext({colorScheme,...(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2})});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(5600);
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
  await p.goto('http://localhost:'+(phone?2806:2804)+'/',{waitUntil:'domcontentloaded',timeout:10000});
  if(phone){
    await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).click();
    await p.locator('.phone-sources li button').filter({hasText:title}).first().click();
  }else await p.locator('.home-source .home-open').first().click();
  await p.locator('.reader-scroll[data-whole] .doc p').first().waitFor({state:'attached'});
  await p.waitForTimeout(520);
  if(!control){
    const edge=await p.locator('.doc table').first().evaluate(t=>{
      const r=t.getBoundingClientRect(),row=()=>t.querySelector('td').getBoundingClientRect(), col=()=>[row().left,row().right];
      const before=col();
      t.scrollLeft=-t.scrollWidth;
      const after=col(),sl=t.scrollLeft;
      t.scrollLeft=0;
      return {direction:getComputedStyle(t).direction,table:[r.left,r.right],before,after,sl};
    });console.log({edge});
    if(edge.direction==='rtl'&&edge.sl<0&&edge.after[0]>=edge.table[1]){console.log('row label disappeared');process.exitCode=1}
  }
  const target=p.locator('.doc p').filter({hasText:'Passage 5.'}).first();
  await target.evaluate(el=>{const s=el.closest('.reader-scroll');s.scrollTop+=el.getBoundingClientRect().top-s.getBoundingClientRect().top+1});
  await p.waitForTimeout(450);
  const check=()=>target.evaluate(el=>{
    const s=el.closest('.reader-scroll'),top=s.getBoundingClientRect().top;
    return {size:getComputedStyle(el).fontSize,y:Math.round(el.getBoundingClientRect().top-top),first:[...s.querySelectorAll('.doc p')].find(p=>p.getBoundingClientRect().bottom>top)?.textContent,place:Object.keys(localStorage).filter(k=>k.startsWith('ore.place.')).map(k=>localStorage[k].slice(0,60))};
  });
  const before=await check();
  if(phone)await p.getByRole('button',{name:'Text and page'}).click();
  for(let i=0;i<(phone?3:5);i++){
    if(phone)await p.getByRole('button',{name:'Larger text'}).click();
    else await p.keyboard.press('Meta+Equal');
    await p.waitForTimeout(250);
  }
  if(phone)await p.keyboard.press('Escape');
  await p.waitForTimeout(420);
  const after=await check();
  console.log({before,after});
  if(before.size===after.size||Math.abs(before.y)>4)throw Error('setup failed');
  if(Math.abs(before.y-after.y)>10){console.log('lost paragraph');process.exitCode=1;}
 }finally{await ctx.close();await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=2});
