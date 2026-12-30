const {run}=require('./lab.cjs');
const route=async p=>{
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.route('**/library.json',async r=>{
  const res=await r.fetch(),data=await res.json();data['skills/learning/notes.md']='First paragraph\n\nSecond paragraph\n\nThird paragraph\n';
  await r.fulfill({response:res,json:data})
 })
};
run(async({fresh,wait,record,settle,dump})=>{
 const {p}=await fresh();await settle(420);
 await p.evaluate(()=>by('nav button',/^Skills/).click());await settle(260);
 await p.evaluate(()=>by('.phone-skills button',/^Learning/).click());await settle(540);
 await p.locator('.phone-skill-note .ProseMirror p').nth(1).tap();await wait(180);
 await p.locator('.kb-bar [aria-label="Block actions"]').tap();
 await p.locator('.action-sheet').getByRole('button',{name:'Move',exact:true}).tap();await wait(250);
 for(let i=0;i<5;i++){
  record(await p.evaluate(()=>measure('moveUp',()=>$('[aria-label="Move up"]').click(),()=>vis('.skill-note .ProseMirror p',false)&&$('.skill-note .ProseMirror p').textContent==='Second paragraph')),{i});
  await wait(150);await p.evaluate(()=>$('[aria-label="Move down"]').click());await wait(160)
 }
 await p.evaluate(()=>$('[aria-label="Done moving"]').click());await settle(210);
 await p.evaluate(()=>$('.phone-full .phone-back').click());await settle(380);
 await p.evaluate(()=>by('nav button',/^Today/).click());await settle(220);
 await p.evaluate(()=>by('.title.home-open',/^Retrieval-augmented/).click());await settle(450);
 for(let i=0;i<5;i++){
  await p.locator('.phone-tools .collected-chip').tap();await settle(380);
  const r=await p.evaluate(async()=>{
    const b=by('aside.mynotes button',/The key idea behind/);
    if(!vis(b))throw Error('no visible item in Collected');
    if($('.popup'))throw Error('popup in advance');
    let timers=0;const f=window.setTimeout;
    const r=await measure('reducedJump',()=>{
      window.setTimeout=(fn,ms,...a)=>f(fn,ms===320?(timers++,trial?0:ms):ms,...a);
      b.click();window.setTimeout=f
    },()=>vis('.popup .field'));
    return {...r,timers,transition:getComputedStyle($('.reader-pane')).transitionDuration}
  });record(r,{i});
  await wait(380);await p.keyboard.press('Escape');await wait(300)
 }
},{route})
