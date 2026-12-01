log('D2 correction: moved source note settled after leaving editor; sentence saved='+fs.readFileSync(note,'utf8').includes('Still writing after the move'));
const skillFile=lib+'/skills.yaml';fs.writeFileSync(skillFile,fs.readFileSync(skillFile,'utf8').replace('name: Habits','name: Daily Habits'));await wake();log('D2 Read: text-editor skills.yaml rename shown='+await page.getByRole('button',{name:'Daily Habits',exact:true}).count());
for(let trial=1;trial<=2;trial++){
 const from=lib+'/skills/habits',to=lib+'/skills/habits-renamed';
 fs.renameSync(from,to);await wake();await snap('d2-skill-folder-renamed-'+trial);
 log('D2 Read skill folder rename '+trial+': old note visible='+((await page.locator('body').innerText()).includes('Week 14'))+'; old path recreated='+fs.existsSync(from));
 fs.renameSync(to,from);await wake();log('D2 Read skill folder restoration '+trial+': original note visible='+((await page.locator('body').innerText()).includes('Week 14')));
}
const ed=page.locator('[contenteditable=true]').first();console.log('editable',await ed.count());
await ed.click();await page.keyboard.press('Meta+End');await page.keyboard.insertText(' An unfinished thought about walking.');
fs.mkdirSync(lib+'/skills/moved',{recursive:true});fs.renameSync(lib+'/skills/habits',lib+'/skills/moved/habits');await wake();await page.waitForTimeout(1200);await snap('d2-skill-moved-draft');
log('D2 Read skill folder moved while writing: original recreated='+fs.existsSync(lib+'/skills/habits')+'; moved original still present='+fs.existsSync(lib+'/skills/moved/habits/notes.md'));
if(fs.existsSync(lib+'/skills/habits')){fs.renameSync(lib+'/skills/habits',lib+'/skills/recreated-habits');}
fs.renameSync(lib+'/skills/moved/habits',lib+'/skills/habits');await wake();
fs.writeFileSync(out+'/d2-audit.json',JSON.stringify({today:await ore(['today']),due:await ore(['due']),source_note:fs.readFileSync(note,'utf8')},null,2));
