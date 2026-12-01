globalThis.add = async function(input,label){
 await p.keyboard.press('Escape');await p.keyboard.press('Meta+n');let field=p.getByRole('textbox',{name:'Link, file path or text'});await field.waitFor();await field.fill(input);
 const result=await timed('Add '+label,async()=>{await field.press('Enter');await field.waitFor({state:'hidden',timeout:60000});await p.locator('.doc').waitFor({timeout:30000});});
 note('Read/add: '+label+' opened; see timings.');console.log((await p.locator('body').innerText()).slice(0,1400));
};
globalThis.audit=async function(label){
 const docs=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(e.name==='doc.md'){const text=fs.readFileSync(f,'utf8');const fm=text.split('---')[1];docs.push({path:path.relative(LIB,f),title:fm?.match(/^title: (.*)$/m)?.[1],status:fm?.match(/^status: (.*)$/m)?.[1],captured:fm?.match(/^captured_at: (.*)$/m)?.[1],finished:fm?.match(/^finished_at: (.*)$/m)?.[1],words:text.split(/\s+/).length,headings:(text.match(/^#{1,6} /gm)||[]).length,tableRows:(text.match(/^\|/gm)||[]).length});}}}walk(LIB+'/items');fs.writeFileSync(OUT+'/d'+day+'-audit.json',JSON.stringify({day,label,docs},null,2));console.log(docs);
};
globalThis.reimport=async function(label){await p.getByRole('button',{name:'Source actions',exact:true}).click();console.log(await p.getByRole('menu').innerText());};
