const {run}=require('./lab.cjs');
run(async({fresh,record,phone,trial,wait,settle,dump})=>{
 for(let i=0;i<(process.argv.includes('one')?1:5);i++){
  const {p,launch}=await fresh();const rec=row=>record(row,{i});
  rec(launch);await settle(440);
  await p.evaluate(()=>{
   window.press=el=>{if(!vis(el)||el.disabled)throw Error('cannot press '+el?.outerHTML.slice(0,100));const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('click',{detail:1,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}))};
   if(mobile)return;
   const T=window.__TAURI_INTERNALS__,orig=T.invoke;
   const fetchOne=args=>orig('ore',{args,job:null,stdin:null});
   const ahead=new Map();
   window.early=args=>{const f=fetchOne(args);f.catch(()=>{});ahead.set(args.join(' '),f)};
   window.proof=[];
   T.invoke=async (cmd,o)=>{
    if(cmd!=='ore')return orig(cmd,o);
    const a=o.args,k=a.join(' ');
    if(trial&&ahead.has(k)){const r=ahead.get(k);ahead.delete(k);proof.push(['used',k]);return r}
    const res=orig(cmd,o);
    const d=await res;
    if(a[0]==='due'&&d?.first)window.first=d.first;
    if(a[0]==='card'&&a[1]==='show'){(window.cards??={})[a[2]]=d;if(d.id===first?.id)proof.push(['same',Object.keys({...first,...d}).filter(k=>JSON.stringify(d[k])!==JSON.stringify(first[k]))])}
    if(a[0]==='show')proof.push(['show',d?.body?.length]);
    return d
   }
  });
  rec(await p.evaluate(()=>measure('picker',()=>press(by('.home button',/^Choose skills/)),()=>vis('.review-pick .pick-row'))));
  if(trial&&!phone)await p.evaluate(()=>early(['settings']));
  await settle(650);
  rec(await p.evaluate(()=>measure('confirm',()=>press($('.review-pick .home-go')),()=>id())));
  await settle(230);
  if(!phone)console.log('exercise',await p.evaluate(()=>[window.first?.kind,window.first?.id,id(),window.first?.item,Object.keys(window.cards||{}),commands.slice(-7)]));
  if(trial&&!phone)await p.evaluate(()=>early(['show',window.first?.item||window.cards?.[id()]?.item||(()=>{throw Error("need current item")})()]));
  await settle(160);
  for(const row of await p.evaluate(()=>{
   window.firstId=id();if($('.review-passage'))throw Error('premature passage');
   return Promise.all([measure('reveal',()=>{},()=>vis('.review .rate-2')),measure('passage',()=>press(by('.review button',/^No idea/)),()=>vis('.review-passage figcaption button'))])
  }))rec(row);
  await settle(120);
  rec(await p.evaluate(()=>({name:'verified',ms:0,proof,before:commands.filter(x=>['settings','show'].includes(x.cmd.split(' ')[0])),caption:$('.review-passage figcaption').textContent,exercise:id()})));
  await p.evaluate(()=>$('[aria-label="Leave review"]').click());await settle(360)
 }
})
