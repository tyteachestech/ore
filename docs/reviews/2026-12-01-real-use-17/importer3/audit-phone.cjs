const phoneAudit=await page.evaluate(async()=>{
 const db=await new Promise((ok,no)=>{const r=indexedDB.open('ore-phone',1);r.onsuccess=()=>ok(r.result);r.onerror=no;});
 const all=await new Promise((ok,no)=>{let rows=[];const r=db.transaction('files','readonly').objectStore('files').openCursor();r.onsuccess=()=>{const c=r.result;if(!c)return ok(rows);const key=String(c.key),v=c.value;if(/\/doc\.md$|\.iphone\.jsonl$|\/notes\.md$/.test(key))rows.push({path:key,text:v?.text??null});else if(key.includes('/assets/'))rows.push({path:key,assetBytes:v?.text?.length??0});c.continue();};r.onerror=no;});db.close();return all;
});
fs.writeFileSync(out+'/phone-audit.json',JSON.stringify(phoneAudit,null,2));console.log(phoneAudit.map(x=>({path:x.path,chars:x.text?.length??x.assetBytes})));
