global.phoneAudit=async(label)=>{
 const data=await phone.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('ore-phone');r.onsuccess=()=>{const db=r.result;const a=[];const q=db.transaction('files','readonly').objectStore('files').openCursor();q.onsuccess=()=>{const c=q.result;if(!c){db.close();return resolve(a)}const k=String(c.key);if(/\/(reviews|sessions)\//.test(k)||/skills\/learning\/notes.md$/.test(k)||/annotations.*jsonl$/.test(k)||/restart|rejoining/.test(k))a.push({path:k,value:c.value});c.continue()};q.onerror=()=>reject(q.error)}}));
 fs.writeFileSync(out+'/phone-'+label+'.json',JSON.stringify(data,null,2));console.log('phone audit',label,data.length);
};
