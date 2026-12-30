// node codex-out/reader/delta/audio-find.cjs [light|dark]
const {webkit}=require('playwright');
const title='بودكاست التعلّم';
const q='数式';
const lines=Array.from({length:46},(_,i)=>(i===31?q+' ':'' )+'Example number '+(i+1)+'. How do we recall words we studied last month?');
const body=lines.map((s,i)=>'[00:'+String(i).padStart(2,'0')+'] '+s).join('\n\n');
async function main(){
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:4000});
 const ctx=await b.newContext({colorScheme:process.argv[2]||'light',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(5200);
  await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
  await p.route('**/library.json',async r=>{
   const res=await r.fetch(), data=await res.json();
   const k=Object.keys(data).find(x=>x.endsWith('/doc.md')&&data[x]?.includes(title)&&data[x].includes('retrieval practice'));
   if(!k)throw Error('Expected the mixed Arabic podcast from seed-intl');
   data[k]=data[k].split('\n---\n')[0]+'\n---\n'+body;
   const cues=Object.keys(data).find(x=>x.startsWith(k.slice(0,-6))&&x.endsWith('.vtt'));
   if(cues)data[cues]='WEBVTT\n\n'+lines.map((s,i)=>'00:00:'+String(i).padStart(2,'0')+'.000 --> 00:00:'+String(i+1).padStart(2,'0')+'.000\n'+s).join('\n\n')+'\n';
   await r.fulfill({response:res,json:data});
  });
  await p.goto('http://localhost:2806/',{waitUntil:'domcontentloaded',timeout:10000});
  await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).click();
  await p.locator('.phone-sources li button').filter({hasText:title}).first().click();
  await p.locator('.reader-scroll[data-whole] .doc p').first().waitFor();
  await p.locator('.player-pin .player.audio').waitFor();
  await p.waitForTimeout(450);
  await p.locator('[aria-label="Find in source"]').first().click();
  await p.locator('.find-bar input').fill(q);
  await p.waitForFunction(q=>[...(CSS.highlights.get('find-on')||[])].some(x=>x.toString()===q),q);
  await p.waitForTimeout(300);
  const check=()=>p.evaluate(()=>{
   const r=window.foundRange??=[...CSS.highlights.get('find-on')][0].cloneRange();
   const b=r.getBoundingClientRect(),e=document.elementFromPoint((b.right+b.left)/2,(b.top+b.bottom)/2);
   const bounds=s=>{const item=document.querySelector(s);if(!item)return null; const b=item.getBoundingClientRect();return [b.top,b.bottom]};
   return {word:r.toString(),match:[b.top,b.bottom],player:bounds('.player-pin'),tools:bounds('.phone-tools'),find:bounds('.find-bar'),chip:bounds('.comeback'),height:window.innerHeight,hit:e?.className,visible:!!e?.closest('.doc')};
  });
  const during=await check();
  await p.locator('[aria-label="Close find"]').click();
  await p.waitForTimeout(400);
  const after=await check();
  console.log({during,after});
  if(!after.visible||!during.visible||during.match[0]>during.player[0])process.exitCode=1;
 }finally{await ctx.close();await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=2});
