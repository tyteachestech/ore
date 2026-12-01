global.select=async function(phrase,endPhrase){
const box=await page.evaluate(({phrase,endPhrase})=>{
 const walk=document.createTreeWalker(document.querySelector('.doc'),NodeFilter.SHOW_TEXT);let first,last;
 for(let n=walk.nextNode();n;n=walk.nextNode()){if(!first&&n.data.includes(phrase))first={n,i:n.data.indexOf(phrase)};if(first&&n.data.includes(endPhrase||phrase)){last={n,i:n.data.indexOf(endPhrase||phrase)+(endPhrase||phrase).length};break}}
 if(!first||!last)throw Error('phrase absent');first.n.parentElement.scrollIntoView({block:'center'});const r=document.createRange();r.setStart(first.n,first.i);r.setEnd(last.n,last.i);const rs=[...r.getClientRects()];return {x1:rs[0].left+1,y1:rs[0].top+rs[0].height/2,x2:rs.at(-1).right-1,y2:rs.at(-1).top+rs.at(-1).height/2};
},{phrase,endPhrase});await page.mouse.move(box.x1,box.y1);await page.mouse.down();await page.mouse.move(box.x2,box.y2,{steps:10});await page.mouse.up();await page.waitForTimeout(400);console.log('selected:',await page.evaluate(()=>getSelection().toString()));};
global.inspect=async()=>console.log(await page.locator('button,[role=tab],input,textarea').evaluateAll(es=>es.filter(e=>e.getBoundingClientRect().height).map(e=>({tag:e.tagName,role:e.getAttribute('role'),text:e.textContent?.slice(0,60),aria:e.getAttribute('aria-label'),placeholder:e.getAttribute('placeholder')}))));
global.home=()=>page.getByRole('button',{name:'Home',exact:true}).click();
