// node codex-out/reader/cedar/follow.cjs [mac|phone]
// Synthetic 55-line transcript paired with the existing one-minute Lecture 4 audio.
// The two inputs are changed in page responses only. Uses the app's own decoder, seek and follow.
const {webkit}=require('playwright');
const phone=process.argv[2]==='phone',title='Lecture 4';
const lines=Array.from({length:55},(_,i)=>'Passage '+i+' 効果');
const mmss=n=>'00:'+String(n).padStart(2,'0');
const body=lines.map((s,i)=>'['+mmss(i)+'] '+s).join('\n\n');
const vtt='WEBVTT\n\n'+lines.map((s,i)=>'00:'+mmss(i)+'.000 --> 00:'+mmss(i+1)+'.000\n'+s).join('\n\n')+'\n';
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/');
 const context=await browser.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const page=await context.newPage();page.setDefaultTimeout(6500);
  if(phone){
   await page.addInitScript(()=>{window.__TAURI_INTERNALS__??={convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error('no Tauri here'))}});
   await page.route('**/library.json',async r=>{
    const response=await r.fetch(),data=await response.json();
    for(const [k,v] of Object.entries(data)) if(k.endsWith('doc.md')&&v?.includes('Today we look at why testing yourself')){
     data[k]=v.replace(/^(---\r?\n[\s\S]*?\r?\n---\r?\n)[\s\S]*$/,'$1\n'+body+'\n');
     data[k.replace(/doc.md$/,'transcript.vtt')]=vtt;
    }
    await r.fulfill({response,json:data});
   });
   await page.goto('http://localhost:2806/');
   await page.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
   const rows=page.locator('.phone-sources li button');await rows.first().waitFor();
   const row=rows.filter({hasText:title}).first();
   if(!await row.count()) await page.locator('.phone-which button[aria-pressed=false]').tap();
   await row.tap();
  }else{
   await page.addInitScript(()=>{window.__ORE_BRIDGE=2805});
   await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   await page.addInitScript(({body,lines})=>{window.__ORE_EDIT={show:r=>({...r,body,audio:{...r.audio,words:lines.flatMap((s,i)=>s.split(' ').map((w,j)=>[i+j/3,w]))}})}},{body,lines});
   await page.goto('http://localhost:2804/');
   await page.getByRole('button',{name:/^All sources/}).click();
   await page.locator('main .row').filter({hasText:title}).first().locator('.row-main > :first-child').click({position:{x:20,y:8}});
  }
  await page.locator('.reader-scroll[data-whole]').first().waitFor();
  await page.locator('article.doc p.tp').nth(54).waitFor();
  await page.locator('.player.audio .time').filter({hasText:'1:00'}).waitFor();
  const act=async loc=>phone?loc.tap():loc.click();
  const seek=async label=>{await act(page.getByRole('button',{name:label,exact:true}));await page.waitForTimeout(900)};
  const state=async()=>page.evaluate(()=>{
   const text=document.querySelector('.player.audio .time').innerText.trim();
   const n=Number(text.match(/^0:(\d+)/)?.[1]);
   const t=document.querySelectorAll('article.doc p.tp')[n].getBoundingClientRect();
   const pane=document.querySelector('.reader-scroll'),player=document.querySelector('.player.audio').getBoundingClientRect();
   const area=pane.getBoundingClientRect();
   return {text,readTop:pane.scrollTop,targetY:Math.round(t.y),inView:t.top>=area.top&&t.bottom<=area.bottom&&(t.bottom<=player.top||t.top>=player.bottom),back:!!document.querySelector('.back-current')};
  });
  await seek('Forward 30 seconds');
  const first=await state();console.log({first});
  if(!first.inView||first.readTop<=100)throw new Error('initial +30 should follow');
  await page.locator('.reader-scroll').evaluate((el,phone)=>{
   if(phone)el.dispatchEvent(new Event('touchstart'));
   else el.dispatchEvent(new WheelEvent('wheel',{deltaY:-800}));
   el.scrollTop=0;
   if(phone){el.dispatchEvent(new Event('touchmove'));el.dispatchEvent(new Event('touchend'))}
  },phone);
  await page.locator('.back-current').first().waitFor();
  console.log({scrolled:await state()});
  await seek('Back 15 seconds');
  const back=await state();
  await seek('Forward 30 seconds');
  const forward=await state();
  const s=await page.locator('.player.audio .scrub').boundingBox();
  if(phone)await page.touchscreen.tap(s.x+s.width/2,s.y+s.height/2);
  else await page.mouse.click(s.x+s.width/2,s.y+s.height/2);
  await page.waitForTimeout(900);
  const scrub=await state();
  if(scrub.back){await act(page.locator('.back-current').first());await page.waitForTimeout(900)}
  const control=await state();
  console.log({phone,back,forward,scrub,control});
  if(!control.inView||!back.text.startsWith('0:15')||!forward.text.startsWith('0:45')||!scrub.text.startsWith('0:30'))throw new Error('check recording or control');
  if([back,forward,scrub].some(x=>!x.inView||x.back))throw new Error('D49: skip buttons or scrubber left the current line out of sight');
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
