// Only read snapshots maintained by the intake suite. No network.
import {htmlToDoc} from "../../packages/core/src/ingest/web.ts";
import {refusal} from "../../packages/core/src/ingest/check.ts";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
globalThis.fetch = async () => { throw Error("offline") };
let seed=123026;
const rnd=(n:number)=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)>>>8)%n;
const samples=[
 ["blog-images","https://lilianweng.github.io/posts/2023-06-23-agent/","LLM Powered Autonomous Agents","Test model answer idea review and plan"],
 ["docs-python","https://docs.python.org/3/tutorial/classes.html","9. Classes","Some simple generators can be coded succinctly"],
 ["docs-mdn","https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures","Closures","However, redefining the prototype is not recommended."],
 ["wikipedia","https://en.wikipedia.org/wiki/Spaced_repetition","Spaced repetition","less frequent box"],
 ["essay","https://paulgraham.com/greatwork.html","How to Do Great Work","[^29]: It may be review level"]
];
for (let i=samples.length-1;i>0;i--){const j=rnd(i+1); [samples[i],samples[j]]=[samples[j],samples[i]];}
for(const [file,url,title,end] of samples){
 const html=readFileSync(join(import.meta.dir,"../../packages/core/test/fixtures/intake/web",file+".html"),"utf8");
 const d=await htmlToDoc(html,url); assert.equal(d.title,title);assert(d.markdown.includes(end),file);
}
let checks=0;
for(let i=0;i<16;i++){
 const n=rnd(10000), title="Migration routes "+n, extra="The birds reach a different wetland on each stop of their migration. ".repeat(4+rnd(4));
 const blocks=["<h2>Flight data "+n+"</h2><p>"+extra+"</p>",'<img alt="Map" src="https://example.org/map'+n+'.png">',"<table><tr><th>Site</th><th>Count</th></tr><tr><td>Reservoir</td><td>"+(n+29)+"</td></tr></table>","<pre><code>let count = "+n+"</code></pre>"];
 for(let j=3;j>0;j--){let k=rnd(j+1);[blocks[j],blocks[k]]=[blocks[k],blocks[j]]}
 const html="<html><head><title>"+title+"</title></head><body><article><h1>"+title+"</h1><p>"+extra+"</p>"+blocks.join("\n")+"<p>Final stop "+n+". "+extra+"</p></article></body></html>";
 const d=await htmlToDoc(html,"https://example.org/trip"+n);
 assert.equal(d.title,title);for(const token of ["Flight data "+n,"map"+n+".png","Reservoir",String(n+29),"let count = "+n,"Final stop "+n])assert(d.markdown.includes(token),JSON.stringify({token,md:d.markdown}));
 const why=refusal(["Just a moment","Sign in","Empty"][rnd(3)],"Unavailable ".repeat(rnd(45)),"example.org");
 assert(why && /browser|paste/.test(why),why??"no reason"); checks++;
}
console.log({snapshots:samples.length,whole:checks,refusedWithNextStep:checks});
