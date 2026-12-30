// Production Vite configuration, no server and no dist writes. The transforms only affect the in-memory source.
import { realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const w = import.meta.dir
const root = resolve(w,'../../apps/desktop')
const phone = process.env.ORE_PHONE === '1'
const mode = process.argv[2] ?? 'base'
process.env.ORE_SOUNDS = w+'/no-sounds'
delete process.env.ORE_PHONE_LIBRARY
delete process.env.ORE_PREVIEW
process.argv.push('build')
const {build} = await import(root+'/node_modules/vite/dist/node/index.js')
const postcss = createRequire(realpathSync(root+'/node_modules/vite/package.json'))('postcss')
let removed = 0
const plugin = {
 name:'scratch-only', enforce:'pre',
 transform(code:string,id:string){
   if(mode==='css' && /src\/(styles|retro)\.css$/.test(id)){
     const css = postcss.parse(code)
     css.walkRules((r:any)=>{
       if(r.selectors.every((s:string)=>(phone?/^:root:not\(\.phone\)/:/^(?::root)?\.phone(?=[\s.:#\[>+~]|$)/).test(s.trim()))){
         ++removed
         r.remove()
       }
     })
     return css.toString()
   }
   if(mode==='editor' && /src\/skill\/(SkillDesk|useDrawingFocus)\.tsx$/.test(id))
     return 'const DIAGRAM_OPEN = "ore:diagram-open";\n'+code.replace('import { DIAGRAM_OPEN, type DiagramOpened', 'import type { DiagramOpened').replace(', type NoteEditorHandle', ', NoteEditorHandle')
   if(mode==='editor' && id.endsWith('/src/Notes.tsx')){
     // Wait for both reads, so “ready” still implies an editor can mount.
     return code.replace('import { NoteEditor, type LinkTarget, type NoteEditorHandle', 'import type { LinkTarget, NoteEditorHandle')
       .replace('type MyNotes = {', 'type Editor = typeof import("./editor/NoteEditor").NoteEditor; type MyNotes = { Editor: Editor|null;')
       .replace('const [dir, setDir]', 'const [Editor, setEditor] = useState<Editor|null>(null); const [dir, setDir]')
       .replace('queue(() => ore<Notes>("notes", ...key.split(" "))).then(\n      (r) => {\n        if (!live) return;\n        setDir(r.dir);',
         'Promise.all([queue(() => ore<Notes>("notes", ...key.split(" "))), import("./editor/NoteEditor")]).then(\n      ([r,m])=>{\n        if (!live) return; setEditor(()=>m.NoteEditor); setDir(r.dir);')
       .replace('() => ({ text, dir, error, retry, version','() => ({ Editor, text, dir, error, retry, version')
       .replace('[text, dir, error, retry, version','[Editor, text, dir, error, retry, version')
       .replace('if (notes.text === null || notes.dir === null)', 'const NoteEditor=notes.Editor; if (!NoteEditor || notes.text === null || notes.dir === null)')
   }
   if(mode==='orphan' && id.endsWith('/src/retro.css')){
     const css=postcss.parse(code)
     css.walkRules(r=>{
        if([99,101,102,106,108,117,125,126,172,327,328,329,330,352,353,354,384].includes(r.source.start.line)){
          assert.match(r.selector,/\.(skill-card|skill-col|card-title|try-passage|try-round|try-card|skill-rail)\b/)
          ++removed
          r.remove()
        }
     })
     return css.toString()
   }
   if(mode==='appearance' && id.endsWith('/src/phone/PhoneApp.tsx'))return code.replace('\nfollowAppearance();','\nif(import.meta.env.VITE_PHONE==="1") followAppearance();').replace('\naddEventListener("pointerdown"', '\nif(import.meta.env.VITE_PHONE==="1") addEventListener("pointerdown"')
 }
}
const built = await build({root,configLoader:'native',cacheDir:w+'/vcache',envFile:false,logLevel:'error',plugins:[plugin],build:{write:false,reportCompressedSize:false,outDir:w+'/unused'}})
const output = built.output
const chunks = output.filter((f:any)=>f.type==='chunk')
const css = output.filter((f:any)=>f.fileName.endsWith('.css'))
const start = chunks.find((c:any)=>c.isEntry)
const byName = (name:string) => chunks.find((c:any)=>c.fileName===name)
const initial = new Set([start])
if(phone) for(const name of start.dynamicImports) if(/\/(main|core)-/.test(name)) initial.add(byName(name))
for(const c of initial)for(const name of c.imports)if(byName(name))initial.add(byName(name))
const styles = new Set([...initial].flatMap(c=>[...c.viteMetadata.importedCss]))
const jsBytes = (list:any[])=>list.reduce((n,c)=>n+Buffer.byteLength(c.code),0)
const content = [...initial].map(c=>c.code).join('\n')
const summary = {phone,mode,removed,js:jsBytes([...initial]),allJS:jsBytes(chunks),css:css.filter(c=>styles.has(c.fileName)).reduce((n,c)=>n+Buffer.byteLength(c.source),0),
 systemDark:content.split('system_dark').length-1,editor:[...initial].some(c=>c.moduleIds.some(id=>id.endsWith('/editor/NoteEditor.tsx'))),start:[...initial].map(c=>c.fileName)}
const file=w+'/'+(phone?'phone':'mac')+'-'+mode
writeFileSync(file+'.json',JSON.stringify({summary,styles:[...styles],chunks:chunks.map(c=>({file:c.fileName,bytes:jsBytes([c]),imports:c.imports,dynamic:c.dynamicImports,modules:c.moduleIds.map(id=>id.replace(process.cwd(),''))}))},null,2))
console.log(summary)
if(phone)assert.ok([...initial].some(c=>c.moduleIds.some(id=>id.endsWith('main.tsx'))))
assert.ok(summary.css>0)
assert.equal(summary.editor,mode!=='editor')
assert.ok(chunks.some(c=>c.moduleIds.some(id=>id.endsWith('/editor/NoteEditor.tsx'))))
if(mode==='orphan'){
 assert.equal(removed,17)
 for(const c of chunks)assert.doesNotMatch(c.code,/\b(skill-card|skill-col|card-head|card-title|try-passage|try-round|try-card|skill-rail)\b/)
}
if(!phone && mode==='base') writeFileSync(w+'/mac-content.js',content)
if(mode==='base'||mode==='editor'||mode==='css'){
  const {mkdirSync}=await import("node:fs")
  mkdirSync(file+'/assets',{recursive:true})
  for(const c of output) if(c.fileName==='index.html'||/^assets\/[^/]+\.(css|js|woff2?|wasm)$/.test(c.fileName))
    writeFileSync(file+'/'+c.fileName,c.type==='chunk'?c.code:c.source)
}
