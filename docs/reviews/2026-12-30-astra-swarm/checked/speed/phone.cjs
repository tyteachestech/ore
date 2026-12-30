const {run}=require('./lab.cjs');
const route=async p=>{
 await p.emulateMedia({reducedMotion:'reduce'});

};
run(async({fresh,wait,record,settle,dump})=>{
 const {p}=await fresh();await settle(420);
 await p.evaluate(()=>by('.home-open',/^Retrieval-augmented/).click());await settle(450);
 for(let i=0;i<5;i++){
  await p.locator('.phone-tools .collected-chip').tap();await settle(220);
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
  await wait(100);await p.keyboard.press('Escape');await wait(160)
 }
},{route})
