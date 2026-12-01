global.pselect=async(phrase,end,kind='Highlight')=>{
 await page.evaluate(({phrase,end})=>{
 const root=document.querySelector('.doc'), w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let a,z;
 for(let n=w.nextNode();n;n=w.nextNode()){if(!a&&n.textContent.includes(phrase))a={n,i:n.textContent.indexOf(phrase)};if(n.textContent.includes(end||phrase))z={n,i:n.textContent.indexOf(end||phrase)+(end||phrase).length};if(a&&z)break;}
 if(!a||!z)throw Error('phrase absent');a.n.parentElement.scrollIntoView({block:'center'});const r=document.createRange();r.setStart(a.n,a.i);r.setEnd(z.n,z.i);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);document.dispatchEvent(new Event('selectionchange'));
 },{phrase,end});
 console.log('selection ready',await page.locator('.touch-highlight-bar').count());
};
global.phoneAudit=async label=>{
 const vals=await page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('ore-phone');r.onsuccess=()=>{const db=r.result;const s=db.transaction('files','readonly').objectStore('files');const all=[];const c=s.openCursor();c.onsuccess=()=>{const x=c.result;if(!x){db.close();resolve(all);return;}if(String(x.key).includes('annotations')||String(x.key).endsWith('doc.md'))all.push({path:String(x.key),value:x.value});x.continue();};c.onerror=reject;};r.onerror=reject;}));
 fs.writeFileSync(out+'/'+label+'.json',JSON.stringify(vals.filter(x=>x.path.includes('highlighter')||x.path.includes('release-')||x.path.includes('tool-week')),null,2));console.log('phone evidence saved',vals.length);
};
