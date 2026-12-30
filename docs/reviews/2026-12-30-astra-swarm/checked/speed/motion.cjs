const {run}=require('./lab.cjs');
const route=async p=>{
 await p.emulateMedia({reducedMotion:'reduce'});

};
run(async({fresh,wait,record,settle,dump})=>{
 const {p}=await fresh();await settle(420);
 await p.evaluate(()=>by('.home-open',/^Retrieval-augmented/).click());await settle(450);
 for(let i=0;i<2;i++){
  const colorScheme=i===0?'light':'dark';
  await p.emulateMedia({reducedMotion:'reduce',colorScheme});
  await wait(150);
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
  const field=p.locator('.popup .field').first();
  await field.tap();
  if(!await field.evaluate(x=>x.contains(document.activeElement))) throw Error('no focus');
  await wait(380);
  if(!await p.evaluate(()=>vis('.popup .field')&&$('.popup .field').contains(document.activeElement))) throw Error('field moved');
  console.log('field holds focus',await p.evaluate(()=>[document.documentElement.dataset.theme,document.documentElement.dataset.page]));
  await p.screenshot({path:__dirname+'/jump-'+colorScheme+(r.ms<180?'-fast':'-slow')+'.png'});
  await p.keyboard.press('Escape');await wait(160)
 }
},{route})
