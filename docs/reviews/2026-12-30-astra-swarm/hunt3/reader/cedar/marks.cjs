// node codex-out/reader/cedar/marks.cjs
// Two distinct marks on one Arabic line at the largest reading size, with Note open.
const {webkit}=require('playwright');
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const page=await context.newPage();page.setDefaultTimeout(6500);
  await page.addInitScript(()=>{window.__ORE_BRIDGE=2805});
  await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
  await page.addInitScript(()=>{
    localStorage.setItem('ore.size','26');localStorage.setItem('ore.width','wide');
    localStorage.setItem('ore.mynotes','open');localStorage.setItem('ore.sidetab','note');
    window.__ORE_EDIT={show:r=>{
      if(!r.title?.includes('أثر الاختبار'))return r;
      r.annotations=['ممارسة الاسترجاع','سحب المعلومة'].map((exact,i)=>{
        const start=r.body.indexOf(exact),intent=i?'question':'card',end=start+exact.length;
        return {...r.annotations[i],intent,marks:[intent],exact,start,end,prefix:r.body.slice(Math.max(0,start-16),start),suffix:r.body.slice(end,end+16),anchor:{start,end},note:i?'ماذا اختبر؟':'سؤال جديد'};
      });
      return r;
    }};
  });
  await page.goto('http://localhost:2804/');
  await page.getByRole('button',{name:/^All sources/}).click();
  await page.locator('main .row').filter({hasText:'أثر الاختبار'}).first().locator('.row-main > :first-child').click({position:{x:20,y:8}});
  await page.locator('.reader-scroll[data-whole]').first().waitFor();
  await page.locator('.mynotes .ProseMirror').first().waitFor();
  const marks=page.locator('.marks .mark-icon');
  await marks.nth(1).waitFor({state:'attached'});
  await page.locator('article.doc p').first().evaluate(p=>p.scrollIntoView({block:'center'}));
  await page.waitForTimeout(550);
  const measure=async()=>page.evaluate(()=>{
    const clip=document.querySelector('.reader-scroll').getBoundingClientRect(),doc=document.querySelector('article.doc').getBoundingClientRect();
    return {gutter:doc.left-clip.left,marks:[...document.querySelectorAll('.marks .mark-icon')].map(m=>{
      const r=m.getBoundingClientRect(),icon=m.querySelector('svg').getBoundingClientRect();
      return {name:m.getAttribute('aria-label'),y:r.top,buttonStart:r.left-clip.left,iconEnd:icon.right-clip.left,clickable:m.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    })};
  });
  const before=await measure();console.log(before);
  await page.getByRole('button',{name:'Hide side panel'}).click();await page.waitForTimeout(650);
  const after=await measure();console.log(after);
  const [a,b]=before.marks;
  if(Math.abs(a.y-b.y)>4||!a.clickable)throw new Error('misaligned sample');
  if(!b.clickable&&b.iconEnd<0)throw new Error('The second mark is outside the scroll pane');
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
