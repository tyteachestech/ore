const {run,sleep}=require('./web.cjs');
run(async open=>{
 const p=await open();
 await p.evaluate(()=>{
  window.titles=[];const orig=Element.prototype.animate;
  Element.prototype.animate=function(...a){
    if(this.matches('.doc-opening h1,.doc-head h1,.row .title'))titles.push(this.matches('h1')?'head':'row');
    return orig.apply(this,a)
  };
 });
 const row=p.locator('.row .title:has-text("Retrieval")').first(),head=p.locator('.doc-head h1');
 const back=p.locator('button[aria-label="Back"]').first();
 await p.getByRole('button',{name:/^All sources/}).first().click();await row.waitFor();
 await row.click();await head.waitFor();await sleep(930);
 await back.click();await row.waitFor();await sleep(520);
 console.log('pointer',await p.evaluate(()=>titles.splice(0)));
 await p.emulateMedia({reducedMotion:'reduce'});
 await row.click();await head.waitFor();await sleep(200);
 await back.click();await row.waitFor();await sleep(180);
 console.log('reduced',await p.evaluate(()=>titles.splice(0)));
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.keyboard.press('Meta+BracketRight');await head.waitFor();await sleep(180);
 console.log('keyboard',await p.evaluate(()=>titles.splice(0)));
});
