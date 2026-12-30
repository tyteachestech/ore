const fs=require('node:fs')
const [test,theme,extra]=process.argv.slice(2)
const dark=theme==='dark'
const times={yes:96,full:77,sleep:58,short:4,end:10,night:16,memory:22,add:25,reader:28,setup:40,switch:40,recap:40,debrief:41,again:48}
require('./walk.cjs')((times[test]||25)+(dark?(['setup','switch','debrief','recap','again'].includes(test)?1:3):0)+Number(extra||0),test==='night'?'23:59':'09:00',async({p,key,type,q,t,b,wait,now,jump,shot,text,dump,controls,save,idle,log,req,lib,out})=>{
await idle()
const check=(expected,name,observed)=>{log(expected?'PASS':'FAIL',name,JSON.stringify(observed));if(!expected)process.exitCode=1}
const need=(ok,name)=>{if(!ok)throw Error('setup: '+name)}
const start=async(button='.home-go')=>{
 await q(button).first().click()
 await q('.pick-row,.review-card,.checkin').first().waitFor()
 if(await q('.pick-row').count())await key('Enter')
 await q('.review-card,.checkin').first().waitFor()
 if(await q('.checkin').count())await b('Not yet').click()
 await q('.review-card').waitFor();await wait(410)
}
const idHere=()=>q('.review-card').getAttribute('data-id')
const reveal=async()=>{await key('Meta+Backspace');await q('.rate-1').waitFor();await wait(450)}
const rate=async n=>{await key(n);await wait(730);if(await q('.review-guard').count())await key(n);await wait(750)}
if(test==='short'||test==='full'){
 await start(test==='full'?'.home-go':'.home-quiet:text-is("2 minutes")')
 const id=await idHere();await jump(43);await reveal()
 const starts=()=>req.filter(x=>x.args[0]==='session'&&x.args[1]==='start').length, before=starts()
 await b(/Open in source/).click();await q('.doc-head').waitFor();await jump(80);await b(/Back to Review/).click()
 await wait(960);const graded=await q('.rate-3:visible').count(),newStarts=starts()-before
 check(graded&&(await idHere())===id&&!newStarts,'07 return',{id,graded,newStarts,checkin:await q('.checkin').count()})
 await shot('back');if(!graded)return
 if(test==='full'){await key('Escape');await wait(1000);return}
 await jump(128);await rate('3');await wait(720);await shot('after')
 check(await q('.end-day').count(),'07 timer',{screen:(await q('.review').innerText()).slice(0,275),calls:req.filter(x=>['session','review'].includes(x.args[0])).map(x=>x.args)})
 return
}
if(test==='end'){
 const fan=q('.skill-fan-q:visible')
 await q('.home-ask').hover();await wait(900)
 const questions=await q('.home-ask').allInnerTexts()
 log('hover',questions,await fan.count(),await q('.home-skill').count())
 await start('.home-ask');const id=await idHere()
 const over=await fan.count();await shot('over');await jump(29);await reveal();await rate('1');await key('Escape')
 await q('.end-day').waitFor();await wait(960)
 const a11y=await q('.end-day').ariaSnapshot()
 await shot('under')
 check(!over&&!await fan.count(),'12 preview',{id,over,end:await fan.count()})
 check(!a11y.includes('0 of 10 minutes'),'23 ring',{id,a11y,visible:await q('.end-day').innerText()})
 await q('.end-day [role=img]').evaluate(e=>e.setAttribute('aria-hidden','true'))
 log('trial',await q('.end-day').ariaSnapshot());await shot('quiet')
 return
}
if(test==='archive'){
 const msg=await q('.home-path').innerText()
 log('message',msg)
 await shot('home')
 check(!msg.includes('1 new exercise starts tomorrow'),'21 Home',{msg});return
}
if(test==='night'||test==='sleep'){
 await start()
 const id=await idHere()
 if(test==='sleep'){
 await q('.review-card .quiz-answer').first().fill('What I recall before leaving the Mac')
 await jump(86400);await p.evaluate(()=>window.dispatchEvent(new Event('ore:library-back')));await wait(1200)
 log('answer after returning',await q('.review-card .quiz-answer').first().inputValue());need(await idHere()===id,'same item')
 }else await jump(120)
 await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await reveal();await q('.rate-1').hover();await wait(630)
 const label=(await q('.day-label').first().innerText()).replaceAll('\n','')
 const loading=req.find(x=>x.args[0]==='due'&&x.answer?.first?.history?.next)?.answer.first.history.next
 await shot('forecast');await q('.rate-1').click();await wait(1200);await key('Escape');await wait(1300)
 const actual=fs.readdirSync(lib+'/reviews').filter(s=>s.startsWith('2027-')&&s.endsWith('.jsonl')).flatMap(s=>fs.readFileSync(lib+'/reviews/'+s,'utf8').trim().split('\n').map(JSON.parse)).filter(x=>x.card===id).at(-1)
 need(actual,'review write')
 save('result',{actual,label,loading});await shot('end')
 check(!(label==='today'&&new Date(actual.state_after.due).getDate()!==new Date(actual.ts).getDate()),'19 rollover',{id,label,loading,saved:actual.ts,due:actual.state_after.due,screen:(await q('.review').innerText()).slice(0,180)})
 return
}
const skill=async name=>{await q('.sidebar .side-item').filter({hasText:new RegExp('^'+name+'$')}).first().click();await q('.skill-page').waitFor();await wait(510)}
const tab=async name=>{if(await q('.desk-home:visible').count())await q('.desk-home').click();await q('.sh-name[data-to="'+name+'"]').click();await wait(470)}
const read=async title=>{await key('Meta+k');await q('[cmdk-input]').fill(title.split(' |')[0]);await q('[cmdk-item]').filter({hasText:title}).first().click();await q('.doc').waitFor();await wait(740);need((await text()).includes(title),'source open '+title)}
const title=test==='done'?"A beginner's guide to "+(dark?'curriculum sequencing':'building in public'):'Retrieval field '+theme+(extra||'')
const body='# '+title+'\n\nI asked the assistant to find yesterday’s project name in my notes. I tried the same prompt with retrieval off. Only the first answer named the project. The difference tells me what context retrieval supplied.\n\nThe simplest version is often good enough, and complexity should be earned.\n\nAsk for the exact words in the source to check the answer.\n\nControl code '+theme+(extra||'')+'.'
if(test==='add'){
 await skill('AI');await tab('Note');await read('Context windows | Full lecture')
 await key('Meta+n');const field=p.getByLabel('Link, file path or text');await field.fill(body)
 log('add',await q('.add-box').innerText());await field.press('Enter')
 const toast=q('.toast').filter({hasText:'Added'}).first();await toast.waitFor({timeout:8000});await shot('added')
 log('still reading',await q('.doc-head').allInnerTexts(),await toast.innerText())
 await toast.getByText('Show',{exact:true}).click();await wait(1050)
 const view=await q('.skill-page').getAttribute('data-view'), seen=await q('.skill-page').getByText(title,{exact:true}).filter({visible:true}).count()
 await shot('show')
 if(view!=='read')await tab('Reading')
 const inList=await q('.skill-page').getByText(title,{exact:true}).filter({visible:true}).count()
 await shot('list');need(inList,'shown in Reading')
 check(seen,'22 show',{title,view,seen,inList});return
}
if(test==='memory'){
 if(extra)await p.emulateMedia({reducedMotion:'reduce'});await start();await reveal()
 const dots=scope=>q(scope+' .memory-dot').evaluateAll(ds=>ds.map(x=>x.cy.baseVal.value))
 log('before',await dots('.timeline'));await q('.rate-2').click()
 const chip=q('.review-moment');await chip.waitFor()
 await chip.hover();await wait(1120)
 const cy=await dots('.review-moment');need(cy.length===4,'four points')
 check(cy[3]<=cy[2],'17 rendered',{cy,text:await chip.innerText()})
 await chip.screenshot({path:out+'base.png'})
 await chip.evaluate(e=>{
 const svg=e.querySelector('svg'),dots=svg.querySelectorAll('.memory-dot'), y=dots[2].cy.baseVal.value,was=dots[3].cy.baseVal.value
 dots[3].setAttribute('cy',y)
 for(const path of svg.querySelectorAll(':scope > .memory-fill,.memory-path[data-now]')){
 const d=path.getAttribute('d')
 path.setAttribute('d',d.replace(/C([^C]+?)(?=V|$)/,(_,s)=>{const v=s.split(' ');v[3]=v[5]=y;return 'C'+v.join(' ')}))
 }
 const scale=(24-y)/(24-was)
 const scaleY=y=>24-(24-y)*scale
 for(const path of svg.querySelectorAll('.memory-ahead path'))path.setAttribute('d',path.getAttribute('d').replace(/([ML][0-9.]+ )([0-9.]+)/g,(_,x,y)=>x+scaleY(Number(y))))
 const line=svg.querySelector('.memory-ahead line');line.setAttribute('y2',scaleY(Number(line.getAttribute('y2'))))
 })
 log('trial',await dots('.review-moment'));await chip.screenshot({path:out+'trial.png'})
 return
}
if(['keys','resize','ask','drag','quote','leave','finish','done'].includes(test)){
 const root=lib+'/items/2027/', dir=test==='done'?lib+'/items/2026/'+fs.readdirSync(lib+'/items/2026').find(x=>x.startsWith('a-beginner-s-guide-to-'+(dark?'curriculum-sequencing-':'building-in-public-')))+'/':root+fs.readdirSync(root).find(x=>x.startsWith(title.toLowerCase().replaceAll(' ','-')+'-'))+'/'
 const path=dir
 const ann=()=>fs.readFileSync(dir+'annotations.tys-mac.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x)).at(-1),doc=()=>fs.readFileSync(dir+'doc.md','utf8'),note=()=>fs.existsSync(dir+'notes.md')?fs.readFileSync(dir+'notes.md','utf8'):'',notes=note
 const select=async phrase=>{const xy=await p.evaluate(phrase=>{const w=document.createTreeWalker(document.querySelector('.doc'),NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){const i=n.data.indexOf(phrase);if(i<0)continue;n.parentElement.scrollIntoView({block:'center'});const r=new Range;r.setStart(n,i);r.setEnd(n,i+phrase.length);const a=Array.from(r.getClientRects()),z=a.at(-1);return [a[0].left+1,a[0].top+a[0].height/2,z.right-1,z.top+z.height/2]}},phrase);if(!xy)throw Error("phrase absent");await p.mouse.move(xy[0],xy[1]);await p.mouse.down();await p.mouse.move(xy[2],xy[3],{steps:8});await p.mouse.up();await p.getByRole('dialog',{name:'Highlight'}).waitFor()};
 await read(title)
 if(test==='keys'){
 need(doc().includes('prequestions:'),'real quiz')
 await t("Finish").click();await p.getByLabel("Free recall").waitFor();await t("Skip to questions").click();const answer=p.getByLabel("Your answer",{exact:true});await answer.fill("Run two fresh chats and withhold the notebook in one of them.");await jump(52);await key("Meta+j");const message=p.getByLabel('Message the tutor');await message.fill("What was your source for this?");await wait(350);log('focus',await p.evaluate(()=>document.activeElement.ariaLabel));await shot('typing');await message.press("Meta+Backspace");await wait(950);log("after", (await text()).slice(-550));log(req.filter(x=>x.args[0]==='prequestion').map(x=>x.args));await shot('typing-after'); 
 await wait(400)
 const wrong=doc().includes('after: no idea')
 check(!wrong,'04 tutor',{wrong,command:req.filter(x=>x.args[0]==='prequestion'),message:await message.inputValue(),answer:await answer.allTextContents()})
 save('saved',{doc:doc(),wrong});return
 }
 if(test==='resize'){
 const reader=q('.reader-scroll'),status=reader.locator('[role="status"][aria-live=polite][aria-atomic=true]');await reader.focus();const last='Ask for the exact words in the source to check the answer.';for(let i=0;i<8&&(await status.textContent())!==last;i++){await key("ArrowDown");await wait(75)}log('position',await status.textContent());await key('Shift+ArrowUp');await wait(140);log('both',await status.textContent());await key('h');const pop=p.getByRole('dialog',{name:'Highlight'});await pop.getByLabel("Note").fill("Use a control and check the quote.");await key("Enter");await pop.waitFor({state:'hidden'});await wait(860);const mark=()=>JSON.parse(fs.readFileSync(path+'annotations.tys-mac.jsonl','utf8').trim().split("\n").at(-1));const original=mark();log('before',original.exact,original.note);if(!original.note||!original.exact.includes(last))throw Error("setup");await p.evaluate(()=>window.__ORE_SLOW={annotate:10000});await key("h");await p.waitForFunction(()=>window.__ORE_HELD.includes('annotate'));const short=mark();log('resized',short.exact,short.note);await p.evaluate(()=>window.__ORE_SLOW={});await key('Escape');await key('Meta+z');await wait(330);await p.evaluate(()=>window.__ORE_RELEASE("annotate"));await wait(1250);const undone=mark();log('undo',undone.exact,undone.note,await q('.toast').allInnerTexts());await key('Meta+Shift+z');await wait(600);const redo=mark();save('resize',{original,short,undone,redo});log('redo',redo.exact,redo.note,await q('.toast').allInnerTexts());
 check(original.note===undone.note&&original.exact===undone.exact,'03 undo resize',{undone,redo});return
 }
 const chip=q('.tutor-chip:has([aria-label="Leave the selected words out"]) .tutor-chip-title')
 if(test==='ask'||test==='drag'){
 await p.route(/\/ore$/,async route=>{
 const request=route.request()
 if(request.method()!=='POST'||request.postDataJSON().args[0]!=='tutor')return route.continue()
 await route.fulfill({json:{reply:'The writer compared the results with and without access to notes.',citations:[],general:false,hint:false,exercise:null,card:null,ai:{vendor:'claude',model:'mock',prompt_version:'tutor@12'}}})
 })
 if(test==='drag'){
 const before="The simplest version",target="complexity should be earned.";await select(before);await wait(710);const box=await q('.grab-edge.end').boundingBox();const [x,y]=await p.evaluate(target=>{const walk=document.createTreeWalker(document.querySelector('.doc'),NodeFilter.SHOW_TEXT);for(let n=walk.nextNode();n;n=walk.nextNode()){const i=n.data.indexOf(target);if(i<0)continue;const r=new Range();r.setStart(n,i+target.length-1);r.setEnd(n,i+target.length);const b=r.getBoundingClientRect();return [b.right-1,b.top+b.height/2]}},target);await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(x,y,{steps:8});await p.mouse.up();await wait(860);const kept=await p.evaluate(()=>[...(CSS.highlights.get('hl-keep')??[])].map(r=>r.toString()));await key("Meta+j");await wait(760);const quote=await chip.innerText();log("saved",kept,"quote",quote);await shot("drag");const field=p.getByLabel("Message the tutor");await field.fill("What does this recommendation mean for a first prototype? Give one brief example.");const sent=p.waitForRequest(r=>r.postData()?.includes('"tutor","What does this recommendation'));await field.press('Enter');const args=(await sent).postDataJSON().args;log('typed',args.slice(0,6));save('drag',{before,kept,quote,args});
 need(kept.some(v=>v.endsWith(target))&&ann().exact.endsWith(target),'drag saved to file')
 check(args.some(x=>x.startsWith('--selected=')&&x.endsWith(target)),'08 resized',{quote,kept,args,disk:ann().exact});return
 }
 const phrase="Only the first answer named the project."
 await select(phrase);await key('Meta+j');await chip.waitFor();await wait(470)
 log('chip',await chip.innerText());await shot('selected')
 const sent=p.waitForRequest(r=>r.postData()?.includes('"tutor","Explain this simply"'))
 await b('Explain this simply').click();const args=(await sent).postDataJSON().args;await wait(670)
 check(args.includes('--selected='+phrase),'08 starter',{args,pending:await chip.count(),attached:await q('.ask-selected').count()})
 await shot('asked')
 need(!note(),'initially empty source note')
 const reply=q('[data-reply] p').first();await reply.waitFor();await idle();const line="A unique project name is my control "+(await now());await p.evaluate(()=>window.__ORE_SLOW={notes:18000});await reply.evaluate(x=>{const r=new Range();r.selectNodeContents(x);const s=getSelection();s.removeAllRanges();s.addRange(r)});await b("Into note").click();await p.waitForFunction(()=>window.__ORE_HELD.includes('notes'));await p.evaluate(()=>window.__ORE_SLOW={});await key('Meta+j');await wait(370);let ed=q('.ProseMirror:visible').last();await ed.click();await key('Meta+End');await key('Enter');await type(line);
for(let i=0;i<30&&!note().includes(line);i++)await wait(120);log("personal note",note());if(!note().includes(line))throw Error("setup: my note did not save");
await p.evaluate(()=>window.__ORE_RELEASE('notes'));const toast=q('.toast').filter({hasText:'Added to your note'});await toast.waitFor();await wait(700);const both=note();log("before undo",both);if(!both.includes(line)||!both.includes("From the tutor"))throw Error("setup: expected both");await shot('both');await toast.getByRole("button",{name:"Undo"}).click();await idle();await wait(680);log("after undo",note());await shot('lost');save("proof-"+line.split(' ').pop(),{line,both,after:note()});
 check(note().includes(line),'01 undo',{line,both,after:note()});return
 }
 if(test==='leave'||test==='finish'||test==='done'){
 const fired=[];p.on('request',r=>{if(r.url().endsWith('/ore')&&r.method()==='POST'&&r.postDataJSON().args[0]==='enrich')fired.push(r.postDataJSON().args)})
 const status=()=>doc().match(/^status:.*/m)[0],original=status()
 need(original!=='status: done','fresh finish')
 let before
 if(test==='leave'||test==='done'){
 await q(".reader-scroll").focus();await key('Alt+Meta+p');await wait(640);log("control",await q('.toast').allInnerTexts(),doc().match(/^pinned:.*/m)?.[0]);await select(test==='done'?'Most people get '+(dark?'curriculum sequencing':'building in public')+' wrong':'Ask for the exact words');await key('1');await wait(530);await key('Escape');await wait(620);
 before=ann()
 need(before.marks?.includes('card'),'Key point')
 await t('Finish').click();await b("Just mark done").click()
 }else{
 await t("Finish").click();await p.getByLabel("Free recall").waitFor();await p.evaluate(()=>window.__ORE_FAIL={recall:"disk full"});const words="A withheld notebook makes the control leg useful.";await p.getByLabel('Free recall').fill(words);await jump(90);await t("Continue").click();await b("Mark done without saving").waitFor();log("error",await q('.toast').allInnerTexts());await b("Mark done without saving").click();await t("Source finished").waitFor();await wait(680);const claim=await q(".quiz-made-list").innerText();log("claim",claim,"notes",notes());await shot('unsaved');const missing=!doc().includes(words)&&!notes().includes(words);
 check(!missing||!claim.includes('saved'),'11 receipt',{missing,claim,words});save('bypass',{claim,words,doc:doc(),note:note()})
 }
 await t('Source finished').waitFor();await wait(850);await shot('receipt')
 need(status()==='status: done','write finished')
 const enrich=()=>req.filter(x=>x.args[0]==='enrich').length
 if(test==='done')await q('.quiz').getByText('Done',{exact:true}).click();else await key('Meta+0')
 await wait(1150);log('after leaving',status(),await q('.quiz').count(),enrich(),await q('.toast').allInnerTexts())
 await key('Meta+z');await wait(1430)
 const undo=ann();const calls=req.filter(x=>['status','enrich','annotate'].includes(x.args[0])).map(x=>x.args)
 const detail={fired,original,status:status(),before,undo,calls,toast:await q('.toast').allInnerTexts()}
 save('undo',detail);await shot('undo')
 check(status()!=='status: done'&&(!before||undo.marks?.includes('card')),'05 navigation '+test,detail)
 return
 }
}
const course=dark?'Teaching':'AI'
const plan='Compare answers with and without notes in '+course, next='Ask for the exact words in '+course, words='The control was clear, but I missed the second project in '+course+'.'
const findTry=id=>{
 for(const x of fs.readdirSync(lib+'/items/2027')){
 const f=lib+'/items/2027/'+x+'/annotations.tys-mac.jsonl'
 if(!fs.existsSync(f))continue
 const a=fs.readFileSync(f,'utf8').trim().split('\n').map(JSON.parse).filter(a=>a.id===id).at(-1)
 if(a)return a
 }}
const ten=async()=>{await q('.desk-recall:visible').click();await b('Ten minutes, guided').click();await q('.ten-seg').first().waitFor();await wait(480)}
if(test==='setup'){
 await skill(course);await tab('Note')
 const ed=q('.skill-note .ProseMirror').first();await ed.click()
 if(!(await ed.innerText()).trim()){
 await p.keyboard.type('## Retrieval');await key('Enter');await type('Try once without notes. Then give it yesterday’s notes and compare the answer.')
 await key('Enter');await p.keyboard.type('## Counterexamples');await key('Enter');await type('A plausible invented name can sound just as convincing.')
 await wait(1500);await idle()
 }
 log('note',await ed.innerText());await tab('Tries')
 if(!await q('.desk-row[data-kind=try]').filter({hasText:plan}).count()){
 await b('Add something to try').click()
 await p.getByLabel('I’ll…',{exact:true}).fill(plan);await p.getByLabel('When…',{exact:true}).fill('I run the demo')
 await key('Enter');await wait(780)}
 await q('.desk-row[data-kind=try]').filter({hasText:plan}).first().click();await wait(390)
 if(await b('Try this now').count()){await b('Try this now').click();await wait(590)}
 const id=await q('.desk-one').getAttribute('data-try')
 log('new',id,findTry(id));save('plan',{id,course,plan});return
}
if(test==='switch'||test==='recap'){
 await skill(course);await tab('Note');await ten()
 const guided=await q('.desk-recalling').innerText()
 log('guided',guided);need(guided.includes('Retrieval'),'initial part')
 if(test==='switch'){
 await tab('Reading');await q('.desk-recall:visible').click();await b(/Counterexamples/).click();await wait(660)
 const screen=await q('.desk-recalling').innerText();await shot('picked')
 await key('Escape');await wait(520);const after=await q('.desk-recalling').allInnerTexts();await shot('escape')
 check(!screen.includes('Stop')&&screen.includes('Counterexamples'),'13 explicit choice',{screen,after});return
 }
 const id=JSON.parse(fs.readFileSync(__dirname+'/setup-'+theme+'-plan.json')).id
 await b('Skip to Your try').click();await wait(480)
 need((await q('.ten-try').innerText()).includes(plan),'plan')
 await b('Save').click();await q('.recap-did').waitFor();await wait(860)
 const saved=findTry(id);need(saved.uses?.length===1,'first use')
 await key('Meta+z');await wait(1350)
 const after=findTry(id),ui=await q('.recap-did').allInnerTexts(),toast=await q('.toast').allInnerTexts();await shot('undo')
 await key('Meta+Shift+z');await wait(1000);const redone=findTry(id)
 await key('Meta+z');await wait(1000)
 const cleared=findTry(id)
 save('recap',{saved,after,ui,redone,cleared})
 check(!ui.join().includes('Logged'),'16 recap',{before:saved.uses?.length,undo:after.uses?.length??0,ui,toast,redo:redone.uses?.length,undoAgain:cleared.uses?.length??0});return
}
if(test==='debrief'||test==='again'){
 const again=test==='again'
 const chosen=await p.evaluate(()=>JSON.parse(localStorage.getItem('ore.path')||'{}').plan)
 const own=JSON.parse(fs.readFileSync(__dirname+'/setup-'+theme+'-plan.json'))
 const target=again&&chosen?chosen:own.id
 const name=findTry(target)?.note?.endsWith('AI')?'AI':'Teaching'
 const before=findTry(target)
 need(before,'known plan')
 if(again){
 await skill(name);log('overview',await q('.sh-plan').allInnerTexts());await tab('Note')
 await ten();log('plan steps',await q('.ten-seg .lb').allInnerTexts())
 await key('Meta+r')
 }else await q('.home-go').click()
 await q('.pick-row,.checkin,.review-card').first().waitFor()
 if(await q('.pick-row').count())await key('Enter')
 const panel=q('.checkin');await panel.waitFor()
 const id=await panel.getAttribute('data-try'),prompt=await panel.innerText()
 log('asked',prompt,{chosen,target,id});need(id===target,'expected check-in')
 await shot('asked')
 if(again){
 const prior=before.uses?.at(-1)?.reflection;need(prior,'prior saved use')
 check(prompt.includes(prior),'24 before Yes',{id,prior,prompt})
 await panel.evaluate((e,line)=>{
 const el=document.createElement('p');el.className='try-last';el.textContent='Last time · '+line;el.id='trial';e.querySelector('.try-did-actions').before(el)
 },prior);await shot('trial');await p.evaluate(()=>document.querySelector('#trial').remove())
 await b('Not yet').click();await q('.review-card').waitFor();await key('Escape');await wait(990)
 const step=b('Skip to Your try'),offered=await step.count()
 if(offered)await step.click()
 await wait(650);const second=await q('.desk-recalling').innerText()
 await shot('returned');const asked=await p.evaluate(()=>localStorage.getItem('ore.try-asked'))
 save('again',{id,prompt,prior,offered,second,asked})
 need(!offered||second.includes(before.note),'same plan')
 check(!second.includes('Did it come up?'),'09 asked twice',{offered,second,asked})
 if(offered)check(prompt.includes(prior)||!second.includes(prior),'24 context comparison',{lastTime:await q('.try-last').allInnerTexts()})
 return
 }
 need(!before.uses?.length,'fresh try')
 await jump(24);await b('Yes, I used it').click();await q('.try-did textarea').first().waitFor();await wait(400)
 const yes=findTry(id);need(yes.uses?.length===1,'one initial use')
 await q('.try-did textarea').first().fill(words);await q('.try-did textarea').last().fill(next);await wait(540)
 await shot('interrupt');await panel.getByText('Start review').click();await q('.review-card').waitFor();await key('Escape');await wait(1050)
 if(await q('.review:visible').count())await key('Escape')
 await skill(course);await tab('Tries')
 const opened=q('.desk-one')
 await opened.waitFor();await wait(660)
 need((await opened.getAttribute('data-try'))===id,'same try in Tries')
 const form=p.getByRole('textbox',{name:'What happened'}),resume=await form.count()?await form.inputValue():''
 await shot('tries')
 if(resume===words){await form.press('Enter');await wait(1100)}
 const after=findTry(id)
 const detail={before,yes,after,resume,tries:await opened.innerText()}
 save('result',detail)
 check(after.uses?.length===1&&after.uses[0].ts===yes.uses[0].ts&&after.uses[0].reflection===words&&after.note===next,'06 saved once',{note:after.note,uses:after.uses,resume,ui:detail.tries})
 return
}
if(test==='yes'){
 await q('.home-go').click()
 await q('.pick-row,.checkin').first().waitFor()
 if(await q('.pick-row').count())await key('Enter')
 const panel=q('.checkin');await panel.waitFor();const id=await panel.getAttribute('data-try')
 const before=findTry(id),prior=before.uses.at(-1).reflection
 const prompt=await panel.innerText();need(prior,'prior words')
 await b('Yes, I used it').click();await panel.locator('.try-did textarea').first().waitFor();await wait(640)
 const after=findTry(id),used=await panel.innerText()
 await shot('after');need(after.uses?.length===before.uses.length+1&&used.includes(prior),'prior after use')
 check(prompt.includes(prior),'24 Yes',{id,prompt,used,nBefore:before.uses.length,nAfter:after.uses.length})
 return
}
throw Error("unknown case")
},theme)
