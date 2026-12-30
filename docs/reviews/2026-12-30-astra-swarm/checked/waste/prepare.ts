import * as fs from "node:fs"; import assert from "node:assert/strict"
const read=s=>fs.readFileSync(s,'utf8')
const base=read("apps/desktop/src/Code.tsx")
const tok=read("apps/desktop/src/code-tokens.ts").replaceAll("export ","")
const snippet=base.slice(base.indexOf("function colour("),base.indexOf("/** A code block in a source"))
 .replace("void loadLowlight()","return loadLowlight()").replace("blocks.set(code, byKind);","return byKind;").replace("repaint();","")
const patch=snippet.replace("byKind.set(t.kind, [...(byKind.get(t.kind) ?? []), r]);","const prev=byKind.get(t.kind);if(prev)prev.push(r);else byKind.set(t.kind,[r]);")
assert.notEqual(patch,snippet)
const t=new Bun.Transpiler({loader:'ts'})
fs.writeFileSync(import.meta.dir+'/range-code.json',JSON.stringify([t.transformSync(tok+snippet),t.transformSync(tok+patch)]))
const built=await Bun.build({entrypoints:[Bun.resolveSync("lowlight",process.cwd()+"/apps/desktop")],target:"browser"})
if(!built.success)throw built.logs
await Bun.write(import.meta.dir+"/low.js",built.outputs[0])
