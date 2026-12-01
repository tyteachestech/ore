globalThis.add=async function (input,label=input.split('/').pop()){
 if(!await page.getByRole('textbox',{name:'Link, file path or text',exact:true}).isVisible())await page.keyboard.press('Meta+n');
 await page.getByRole('textbox',{name:'Link, file path or text',exact:true}).fill(input);
 const t=performance.now();await page.getByRole('textbox',{name:'Link, file path or text',exact:true}).press('Enter');
 await new Promise(r=>setTimeout(r,120)); const feedback=(await page.locator('body').innerText()).slice(-650);
 try{await page.getByRole('textbox',{name:'Link, file path or text',exact:true}).waitFor({state:'hidden',timeout:55000});timing('Add '+label,performance.now()-t,feedback);}
 catch(e){timing('Add '+label+' pending/error',performance.now()-t,feedback);}
 await snap();
}
globalThis.home=async function (){await page.getByRole('button',{name:'Home',exact:true}).click();}
globalThis.search=async function (title){await page.keyboard.press('Meta+k');await page.getByRole('combobox').fill(title);await new Promise(r=>setTimeout(r,500));await snap();}
globalThis.selectText=async function (phrase){const yes=await page.evaluate(phrase=>{const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode()){const i=n.textContent.indexOf(phrase);if(i>=0&&n.parentElement.getBoundingClientRect().width){n.parentElement.scrollIntoView({block:'center'});const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+phrase.length);getSelection().removeAllRanges();getSelection().addRange(r);n.parentElement.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));return true;}}return false;},phrase);console.log('selected',yes);await new Promise(r=>setTimeout(r,300));}
globalThis.audit=async function (label){let docs=[];function walk(p){for(const e of fs.readdirSync(p,{withFileTypes:true})){let f=p+'/'+e.name;if(e.isDirectory())walk(f);else if(e.name==='doc.md'){const t=fs.readFileSync(f,'utf8');docs.push({path:f.slice(LIB.length+1),head:t.split('---')[1],chars:t.length,body:t.slice(t.indexOf('\n---',4)+4, t.indexOf('\n---',4)+500)});}}}walk(LIB+'/items');fs.writeFileSync(OUT+'/'+label+'-audit.json',JSON.stringify(docs,null,2));console.log(docs.map(x=>({path:x.path,head:x.head,chars:x.chars})));}
globalThis.markFinish=async function(phrase){
 await page.getByRole('button',{name:'Finish',exact:true}).waitFor();
 if(phrase){await page.getByText(phrase,{exact:false}).first().waitFor();await selectText(phrase);await page.getByRole('button',{name:'Key point',exact:true}).click();await page.keyboard.press('Escape');}
 await page.getByRole('button',{name:'Finish',exact:true}).click();await page.getByRole('textbox',{name:'Free recall'}).waitFor();
 if(await page.getByRole('button',{name:'Just mark done',exact:true}).isVisible())await page.getByRole('button',{name:'Just mark done',exact:true}).click();
 else await page.getByRole('button',{name:'Skip',exact:true}).click();
 await page.getByRole('button',{name:'Done',exact:true}).waitFor({timeout:25000});await shot('d'+day+'-finished-'+(phrase||'source').slice(0,15).replace(/[^a-zA-Z]/g,'_'));
 await page.getByRole('button',{name:'Done',exact:true}).click();await page.getByRole('button',{name:'+ Add',exact:true}).waitFor();
};
