const fs=require('fs');
global.phoneAdd=async(file,title)=>{
 await page.tap('button[aria-label="Add a source"]');
 await timed('Phone Add → '+file.split('/').pop(),()=>page.getByLabel('File or photo').setInputFiles(file),()=>page.getByRole('button',{name:title,exact:true}).waitFor({timeout:45000}));
 await page.getByRole('button',{name:title,exact:true}).tap();await page.locator('.doc').waitFor();
};
global.phoneHome=async()=>{if(await page.getByRole('button',{name:'Back',exact:true}).isVisible())await page.getByRole('button',{name:'Back',exact:true}).tap();if(await page.getByRole('button',{name:'Open menu',exact:true}).isVisible()){await page.tap('button[aria-label="Open menu"]');await page.getByRole('button',{name:'Today',exact:true}).tap();}};
global.phoneRead=async(title)=>{await page.tap('button[aria-label="Search"]');const field=page.getByRole('combobox');await field.fill(title);await page.getByRole('option').filter({hasText:title}).first().tap();await page.locator('.doc').waitFor();};
global.phoneAudit=async(tag)=>{
 const data=await page.evaluate(async()=>{let db=await new Promise((r,j)=>{const q=indexedDB.open('ore-phone');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});let s=db.transaction('files','readonly').objectStore('files');let a=await new Promise(r=>{const q=s.getAllKeys();q.onsuccess=()=>r(q.result)});let files={};for(let k of a.filter(k=>/reviews\/|sessions\/|\/doc.md$|annotations/.test(k))){let v=await new Promise(r=>{const q=db.transaction('files','readonly').objectStore('files').get(k);q.onsuccess=()=>r(q.result)});if(v && typeof v==='object' && 'text' in v)v=v.text;if(v instanceof Uint8Array)v=new TextDecoder().decode(v);if(typeof v==='string')files[k]=/doc.md$/.test(k)?v.slice(0,500):v;}db.close();return files;});
 fs.writeFileSync(out+'/'+tag+'-phone-audit.json',JSON.stringify(data,null,2));console.log('Phone audit',Object.keys(data).length);
};
