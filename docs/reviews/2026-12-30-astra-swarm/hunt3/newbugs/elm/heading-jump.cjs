// Only the Learning note in this page's in-memory snapshot is substituted. No library write.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/',{timeout:4500});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 ctx.setDefaultTimeout(6000);
 const tests=['## Warm up','## [Working memory](https://example.org/wiki/Memory_(psychology))','## Salt &amp; water','## **Plain control**'];
 const lines='Learning transfers best with a variety of examples.\n\n'.repeat(26);
 const text=tests.map(h=>h+'\n\n'+lines).join('');
 let fails=0;
 try {
    const p=await ctx.newPage();
    await p.addInitScript(()=>{
       window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};
       localStorage.setItem("ore-phone-place",JSON.stringify({tab:"skills",skill:"learning",skillSub:"note",openId:null,review:null}));
    });
    await p.route('**/library.json*',async route=>{
       const response=await route.fetch(), body=await response.json();
       body['skills/learning/notes.md']=text;
       await route.fulfill({response,json:body});
    });
    await p.goto('http://localhost:2803/');
    const note=p.locator('.phone-skill-note .note-editor');
    await note.getByText('Plain control',{exact:true}).first().waitFor();
    const scroller=p.locator('.phone-page.phone-skill');
    for (const i of [1,2,3]) {
       await scroller.evaluate(el=>el.scrollTop=0);
       await p.getByRole('button',{name:'Contents',exact:true}).tap();
       const row=p.locator('.phone-parts button').nth(i);
       const label=await row.innerText();
       await row.tap();
       await p.locator('.phone-parts').waitFor({state:'detached'});
       await p.waitForTimeout(550);
       // 4e4f32f9b:SkillPage.tsx:227–245 indexes the on-page headings and calls scrollIntoView directly.
       const read=simulateBase=>p.locator('.skill-page.pocket').evaluate((box,{i,simulateBase})=>{
         const h=box.querySelectorAll('.note-editor :is(h1,h2,h3)')[i];
         if(simulateBase) h.scrollIntoView({block:'start'});
         return {text:h.textContent, y:h.getBoundingClientRect().top};
       },{i,simulateBase});
       const head=await read(false),base=await read(true);
       console.log({input:tests[i],label,head,base});
       assert.ok(base.y>=0&&base.y<400,'base should reach heading');
       if(i===3)assert.ok(head.y>=0&&head.y<400,'plain control should still work');
       if(head.y>=844)fails++;
    }
 } finally {await ctx.close();await browser.close();}
 assert.equal(fails,0,'missed jumps to ordinary Markdown headings');
})().catch(e=>{console.error(e);process.exitCode=1});
