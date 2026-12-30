const {run,wait,phone,assert}=require('./kit.cjs');
const body=Array.from({length:200},(_,i)=>'Passage '+i+' 毎日１０分から始めましょう。 Reading practice can change how we remember. اختبر نفسك قبل أن تشعر أنك جاهز').join('\n\n');
run(async p=>{
 const a=p.locator('.doc p').filter({hasText:'Passage 10 '}).first();
 await a.evaluate(el=>{const s=el.closest('.reader-scroll');s.scrollTop+=el.getBoundingClientRect().top-s.getBoundingClientRect().top-16});await wait(p,540);
 const inspect=()=>a.evaluate(el=>{
   const css=getComputedStyle(el),s=el.closest('.reader-scroll');
   return {size:css.fontSize,spacing:css.lineHeight,face:css.fontFamily,width:el.clientWidth,theme:document.documentElement.dataset.page,top:el.getBoundingClientRect().top-s.getBoundingClientRect().top}
 });
 const before=await inspect();
 if(phone)await p.getByRole('button',{name:'Text and page'}).tap();
 else{await p.keyboard.press('Meta+Comma');await p.getByRole('tab',{name:'Reading',exact:true}).click()}
 const sheet=p.getByRole('dialog',{name:phone?'Text and page':'Settings'});
 await sheet.getByRole('button',{name:phone?'Larger text':'Bigger text'})[phone?'tap':'click']();
 for(const name of ['Loose',phone?'Narrow margins':'Narrow','Geist','Dark']){
   if(phone)await sheet.getByRole('radio',{name,exact:true}).tap();else await sheet.getByText(name,{exact:true}).first().click();await wait(p,180);
 }
 await p.keyboard.press('Escape');await wait(p,600);
 const after=await inspect();console.log({phone,before,after});
 assert.notEqual(after.size,before.size);assert.notEqual(after.spacing,before.spacing);
 assert.match(after.face,/Geist/i);assert.equal(after.theme,'dark');
 assert.ok(after.top<350&&after.top>-90);
},{body});
