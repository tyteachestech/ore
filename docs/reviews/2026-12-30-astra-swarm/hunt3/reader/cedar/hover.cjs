// node codex-out/reader/cedar/hover.cjs [light|dark]
// Stock seeded highlight and note, no changes to the source or library.
const {webkit}=require('playwright');
const theme=process.argv[2]||'light';
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:theme});
 try{
  const page=await context.newPage();page.setDefaultTimeout(6000);
  await page.addInitScript(()=>{window.__ORE_BRIDGE=2805});
  await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
  await page.addInitScript(t=>{localStorage.setItem('ore.page',t);localStorage.setItem('ore.theme',t)},theme);
  await page.goto('http://localhost:2804/');
  await page.getByRole('button',{name:/^All sources/}).click();
  await page.locator('main .row').filter({hasText:'أثر الاختبار'}).first().locator('.row-main > :first-child').click({position:{x:20,y:8}});
  await page.locator('.reader-scroll[data-whole]').first().waitFor();
  const line=page.locator('article.doc p').filter({hasText:'ممارسة الاسترجاع'}).first();
  await line.evaluate(p=>p.scrollIntoView({block:'center'}));await page.waitForTimeout(500);
  const at=await line.evaluate(p=>{
   const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
   while(w.nextNode()){
    const node=w.currentNode,i=node.data.indexOf('المعلومة');if(i<0)continue;
    const r=document.createRange();r.setStart(node,i);r.setEnd(node,i+8);
    const b=r.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]
   }
  });
  await page.mouse.move(...at);
  const tip=page.locator('.tip').filter({hasText:'Karpicke 2008'}).first();
  await tip.waitFor();
  const measure=async()=>tip.evaluate(el=>{
   const word=(s)=>{
    const n=el.firstChild,r=document.createRange(),i=n.data.indexOf(s);
    r.setStart(n,i);r.setEnd(n,i+s.length);const b=r.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top)];
   };
   return {bidi:getComputedStyle(el).unicodeBidi,arabic:word('هل'),english:word('Karpicke')};
  });
  const before=await measure();
  if(process.env.SHOTS)await page.screenshot({path:__dirname+'/hover-'+theme+'-before.png'});
  await page.addStyleTag({content:'.reader .tip { unicode-bidi: plaintext; }'});
  const trial=await measure();
  if(process.env.SHOTS)await page.screenshot({path:__dirname+'/hover-'+theme+'-after.png'});
  console.log({theme,before,trial});
  if(before.arabic[0]<before.english[0]&&trial.arabic[0]>trial.english[0])throw new Error('F1411: the Arabic question sits left of its English postscript');
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
