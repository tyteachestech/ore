const {run,wait,phone,mode,assert,titleJP}=require('./kit.cjs');
const lines=Array.from({length:20},(_,i)=>'Solve $$x+'+(10+i)+'=37$$.');
const equation=mode==='equation';
const body=equation?lines.map(s=>'- '+s).join('\n'):[
 '## Study','今日は begin ممارسة',
 '- item one\n- item 二',
 '| Word | Meaning |\n| --- | --- |\n| اختبار | test |',
 '```js\nlet x = 3;\n```',
 'Use $$y=x+1$$ ثم finish now.'].join('\n\n');
run(async p=>{
 const expect=equation?lines[7]:body.slice(body.indexOf('今日は'),body.indexOf(' ثم')+3);
 const first=equation?'.doc li:nth-child(8)':'.doc p';
 const ps=p.locator(first);
 await ps.first().evaluate(el=>el.scrollIntoView({block:'center'}));await wait(p);
 const display=await p.evaluate(({first,equation,phone})=>{
   const a=document.querySelector(first),z=equation?a:document.querySelectorAll('.doc p')[1];
   const r=document.createRange();
   r.setStart(a.firstChild,0);
   if(equation){let end=z.lastChild;while(end.lastChild)end=end.lastChild;r.setEnd(end,end.length)}else r.setEnd(z.lastChild,z.lastChild.data.indexOf('ثم')+2);
   getSelection().removeAllRanges();getSelection().addRange(r);
   const b=r.getBoundingClientRect();
   if(!phone)a.dispatchEvent(new MouseEvent('mouseup',{detail:1,bubbles:true,altKey:true,clientX:b.right,clientY:b.top+5}));
   return r.toString();
 },{first,equation,phone});
 if(phone)await p.locator('.touch-highlight button.keep').tap();
 await p.locator('.popup').waitFor();await wait(p,600);
 const got=await p.evaluate(async({phone,title})=>{
   if(!phone)return window.requests.filter(a=>a[0]==='highlight').map(x=>x.find(a=>a.startsWith('--exact='))?.slice(8));
   const {run}=await import('/src/phone/core.ts');
   const row=(await run(['ls','--json'],null)).find(a=>a.title===title);
   return (await run(['show',row.id,'--annotations','--json'],null)).annotations.map(x=>x.exact);
 },{phone,title:titleJP});
 console.log({phone,display,expect,got});
 assert.ok(got.includes(expect),'selection mapped to wrong words');
},{body});
