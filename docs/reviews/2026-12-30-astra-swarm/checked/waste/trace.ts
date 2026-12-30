// Only count calls at the program boundary. Does not count kernel I/O or SQLite internals.
import {mock} from 'bun:test'
import * as fs from 'node:fs'
import { Database } from 'bun:sqlite'
import {basename} from 'node:path'
const root = process.env.ORE_LIBRARY!
if(!root.startsWith(import.meta.dir+'/inventory-'))throw Error(root)
const ops = {read:0,bytes:0,write:0,wbytes:0,stat:0,exists:0,dirs:0,json:0,yaml:0,sql:0,rows:0}
const counts:any={}, lines:any={}
const orig={...fs}, copy={...fs}
for(const name of ['readFileSync','writeFileSync','appendFileSync','statSync','existsSync','readdirSync']){
  copy[name]=function(path,...args){
    const result=orig[name](path,...args)
    if(typeof path==='string' && path.startsWith(root+'/')){
      if(name==='readFileSync'){
        ops.read++;ops.bytes+=Buffer.byteLength(result)
        const file=basename(path).replace(/^[0-9A-Z]{26}\.md$/, 'exercise.md')
        counts[file]=(counts[file]??0)+1
      }
      else if(name==='appendFileSync'||name==='writeFileSync'){ops.write++;ops.wbytes+=Buffer.byteLength(args[0])}
      else if(name==='statSync')ops.stat++
      else if(name==='existsSync')ops.exists++
      else ops.dirs++
    }
    return result
  }
}
mock.module('node:fs',()=>copy)
const jp=JSON.parse, yp=Bun.YAML.parse
JSON.parse=(...args)=>{ops.json++;return jp(...args)}
Bun.YAML.parse=(...args)=>{ops.yaml++;return yp(...args)}
process.on('exit',code=>{orig.appendFileSync(process.env.RESULT!, JSON.stringify({cmd:process.argv.slice(2).join(' '),trial:process.env.TRIAL??'base',code,...ops,counts,lines})+'\n')})
const seen=new WeakSet()
for(const creator of ['prepare','query']){
 const orig=Database.prototype[creator]
 Database.prototype[creator]=function(sql,...args){
   const stmt=orig.call(this,sql,...args)
   if(seen.has(stmt)) return stmt
   seen.add(stmt)
   for(const method of ['all','get','values','run']){
     const fn=stmt[method]
     if(!fn) continue
     stmt[method]=function(...params){
       const x=fn.apply(this,params)
       ops.sql++
       const key=sql.replace(/\s+/g,' ').slice(0,120)
       if(!lines[key])lines[key]=[0,0]
       const n=method==='run'?0:method==='get'?Number(x!=null):x.length
       ops.rows+=n; lines[key][0]++;lines[key][1]+=n
       return x
     }
   }
   return stmt
 }
}
// In-memory copies. Use the same loader on both runs, and keep its reads outside the scratch library.
Bun.plugin({name:'trial',setup(build){
 build.onLoad({filter:/packages\/(core\/src\/(db|today|study|cards)|cli\/src\/cmd-study)\.ts$/},({path})=>{
   let s=orig.readFileSync(path,'utf8')
   function change(before,after){
     if(!s.includes(before))throw Error('missing '+before)
     s=s.replace(before,after)
   }
   if(process.env.TRIAL==='patch'){
     if(path.endsWith('/cmd-study.ts')){
       change('const cards = listCards(lib).filter(', 'const cards = listCards(lib, item).filter(')
       change('  checkAiModel,','  openForReview, checkAiModel,')
       change('const index = openIndex(lib);\n      try {\n        // A skill page', 'const index = f.skill ? openForReview(lib) : openIndex(lib);\n      try {\n        // A skill page')
     }else if(path.endsWith('/cards.ts')){
       change('import { localMarkdownNames','import { fileStamp, localMarkdownNames')
       change('path: z.string(), mtime:', 'path: z.string(), stamp: z.string().optional(), mtime:')
       change('const fingerprint = { path, mtime:', 'const fingerprint = { path, stamp: fileStamp(stat), mtime:')
       change('if (had && had.mtime', 'if (had?.meta && had.stamp === fingerprint.stamp && had.mtime')
     }else if(path.endsWith('/db.ts')){
       change('function openForReview(', 'export function openForReview(')
       const i=s.indexOf('    const indexed = new Set(this.db.query',s.indexOf('unindexedDocs()'))
       change(s.slice(i,s.indexOf('  }\n',i)),`    return this.db.query("select path from files where kind = 'doc' and path not in (select path || '/doc.md' from sources where indexed = 1 and path is not null)").all().map(r=>join(this.lib.root,r.path));\n`)
     }else if(path.endsWith('/today.ts')){
       change('only?: string): Map<string, Annotation[]>', 'only?: string, items = index.items()): Map<string, Annotation[]>')
       change('for (const item of index.items())','for (const item of items)')
       change('const tries = shownTries(index);','const tries = shownTries(index,undefined,inputs.selected.items.values());')
     }else{
       change('[row], cards, reviews, w, peak','[row], cards, reviews, w, peak, items')
       change('skills, total, cards, reviews, w, peak:', 'skills, total, cards, reviews, w, items, peak:')
       change('shownTries(index, skill).get', 'shownTries(index, skill, items).get')
     }
   }
   return {contents:s,loader:'ts'}
 })
}})
if(process.env.STAMP){
 const Real=Date
 globalThis.Date=class extends Real {
   constructor(...args){if(args.length)super(...args);else super(+process.env.STAMP*1000)}
 } as any
}
