// node codex-out/reader/delta/covered.cjs [light|dark]
const {webkit}=require("playwright");
const body=['## Test yourself','| Question | Answer |\n| --- | --- |\n| Memory | 記憶 |\n| Echo | 反響 |',...Array(35).fill('Recall the answer before you check the table.')].join('\n\n');
async function main(){
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:4000});
 const ctx=await b.newContext({colorScheme:process.argv[2]||'light',viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(5000);
  await p.addInitScript('window.__ORE_BRIDGE = 2805');
  await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
  await p.addInitScript(text=>{
    window.__ORE_REPLY={place:{},opened:{}};
    window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body:text,annotations:[],prequestions:[]})};
  },body);
  await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded',timeout:10000});
  await p.locator('.home-source .home-open').first().click();
  await p.locator('.reader-scroll[data-whole] .doc table').waitFor();
  await p.waitForTimeout(450);
  await p.locator('.doc th').last().hover();
  await p.locator('.doc th').last().locator('button.col-cover').click();
  await p.locator('.doc td.covered').first().waitFor();
  await p.locator('.doc table').evaluate(el=>{
    const s=el.closest('.reader-scroll');s.focus({preventScroll:true});
    s.scrollTop+=el.getBoundingClientRect().top-s.getBoundingClientRect().top-s.clientHeight/3+6;
  });
  await p.waitForTimeout(300);
  let leaks=0;
  for(let i=0;i<7;i++){
    await p.keyboard.press('ArrowDown');
    await p.waitForTimeout(110);
    const status=await p.evaluate(()=>{
      const live=document.querySelector('.reader-scroll > [role=status]');
      return {announced:live.textContent,live:live.getAttribute('aria-live'),hidden:!!live.closest('[aria-hidden=true],[hidden],[inert]'),covered:[...document.querySelectorAll('td.covered')].map(c=>({word:c.textContent,label:c.getAttribute('aria-label')}))};
    });
    console.log(status);
    if(!status.hidden&&status.covered.some(c=>status.announced.includes(c.word)))leaks++;
  }
  console.log('Covered answers exposed by Reader live region',leaks);
  if(leaks)process.exitCode=1;
 }finally{await ctx.close();await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=2});
