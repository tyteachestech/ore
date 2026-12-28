// Pictures for the month library's sources (seed-month.ts), drawn as SVG so nothing is copied: what a video, a PDF, a
// book or an article's own share picture would have left (D77).
const G:any={plum:["#3b2742","#f08fc0","#f7e9f1"],ink:["#1f2c46","#7fb2ff","#e9f0fb"],moss:["#1f3a30","#5fd0a0","#e6f5ee"],clay:["#4a2a20","#f59a6a","#fbece4"],sand:["#ecdfc6","#b0602f","#2c241a"],mist:["#d5e0e4","#2e7480","#1b2a2e"]};
const r=(x:number,y:number,w:number,h:number,f:string,rx=0,o=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${o<1?` opacity="${o}"`:""}/>`,c=(x:number,y:number,q:number,f:string,o=1)=>`<circle cx="${x}" cy="${y}" r="${q}" fill="${f}"${o<1?` opacity="${o}"`:""}/>`,p=(d:string,f:string,o=1)=>`<path d="${d}" fill="${f}"${o<1?` opacity="${o}"`:""}/>`,s=(d:string,f:string,w=10,o=1)=>`<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o<1?` opacity="${o}"`:""}/>`;
const num=(n:string,f:string)=>`<text x="34" y="236" font-family="Geist,sans-serif" font-weight="700" font-size="112" letter-spacing="-5" fill="${f}">${n}</text>`;
type S=(a:string,b:string,n:string)=>string;
const SCENE:Record<string,S>={
 pause:(a,b)=>r(112,62,58,146,a,10)+r(206,62,58,146,a,10)+[0,1,2].map(i=>c(326+i*42,135,11,b,1-i*.32)).join(""),
 seats:(a,b)=>[0,1,2].map(y=>[0,1,2,3,4,5].map(x=>x===4&&y===1?c(90+x*60,75+y*60,25,a):c(90+x*60,75+y*60,17,b,.2)).join("")).join(""),
 lens:(a,b,n)=>r(262,-20,170,330,b,8,.13)+[0,1,2,3,4].map(i=>r(286,34+i*34,i%2?84:122,9,b,4,.32)).join("")+c(362,122,58,a)+c(362,122,42,"var(--g)")+s("M404 165L446 208",a,18)+num(n,b),
 fork:(a,b,n)=>s("M250 300V206C250 150 330 160 330 92V40",a,16)+s("M250 206C250 160 414 180 414 92V74",b,16,.25)+p("M302 58L330 14L358 58Z",a)+num(n,b),
 line:(a,b,n)=>[[270,92],[316,48],[362,132],[408,78]].map(([x,h],i)=>r(x!,196-h!,32,h!+100,i===2?a:b,6,i===2?1:.2)).join("")+s("M250 120H462",a,6)+num(n,b),
 eyes:(a,b,n)=>[[300,96,20],[402,96,34]].map(([x,y,q])=>c(x!,y!,42,b)+c(x!+6,y!,q!,"var(--g)")).join("")+s("M284 178H318M372 178H436",a,12)+num(n,b),
 cards:(a,b)=>`<g transform="rotate(-9 200 140)">${r(112,58,150,170,b,12,.22)}</g><g transform="rotate(7 280 140)">${r(214,50,150,170,a,12)}<text x="289" y="166" text-anchor="middle" font-family="Geist,sans-serif" font-weight="700" font-size="96" fill="var(--g)">?</text></g>`,
 steps:(a,b)=>[0,1,2,3].map(i=>r(84+i*80,196-i*42,72,120+i*42,i===3?"none":b,6,.22+i*.1)).join("")+`<rect x="327" y="73" width="66" height="230" rx="6" fill="none" stroke="${a}" stroke-width="6" stroke-dasharray="4 14" stroke-linecap="round"/>`,
 speech:(a,b)=>r(84,56,190,104,b,18,.22)+p("M112 150V196L158 152Z",b,.22)+r(216,104,190,104,a,18)+p("M378 196V240L332 202Z",a),
 slots:(a,b)=>[0,1,2,3].map(i=>r(66+i*90,96,74,78,i<3?a:"none",10,1-i*.22)).join("")+`<rect x="339" y="99" width="68" height="72" rx="8" fill="none" stroke="${b}" stroke-width="6" opacity=".5"/>`,
 wave:(a,b)=>[30,64,110,150,90,130,58,96,40,72,28].map((h,i)=>r(74+i*31,135-h/2,14,h,i<5?a:b,7,i<5?1:.28)).join(""),
 loop:(a,b)=>s("M152 170A88 88 0 1 1 240 223",a,18)+p("M116 150L152 204L192 154Z",a)+c(240,135,26,b),
};
const still=()=>r(0,0,480,270,"#20242c")+r(28,24,286,190,"#12141a",10)+[[52,52,96,"#7fb2ff"],[52,78,150,"#e9e9ee"],[72,104,118,"#f0c674"],[72,130,164,"#e9e9ee"],[52,156,74,"#7fb2ff"]].map(([x,y,w,f])=>r(x as number,y as number,w as number,9,f as string,4,.85)).join("")+r(134,152,3,18,"#f3f3f5")+c(388,134,40,"#d9a27c")+p("M346 128C340 78 436 74 430 128C418 104 366 104 346 128Z","#3a261d")+p("M312 270C314 206 346 186 388 186C430 186 466 206 468 270Z","#c9553f");
const page=()=>r(0,0,480,270,"#c9c6be")+r(92,22,296,300,"#fbfaf6")+`<g font-family="Charter,Georgia,serif" font-weight="700" font-size="29" fill="#1c1b19"><text x="122" y="70">The critique</text></g><text x="122" y="94" font-family="Charter,Georgia,serif" font-style="italic" font-size="15" fill="#57534a">How studios talk about unfinished work</text>`+[0,1,2,3,4,5,6,7].map(i=>r(122,118+i*17,i%4===3?90:112,6,"#b9b5aa")+r(246,118+i*17,i%4===1?84:112,6,"#b9b5aa")).join("");
const book=()=>r(0,0,480,270,"#2a2d33")+r(158,18,166,234,"#e9b949",4)+r(158,18,11,234,"#c9982f",4)+`<g font-family="Geist,sans-serif" font-weight="700" font-size="24" fill="#221a08" letter-spacing="-.5"><text x="184" y="64">Plan a</text><text x="184" y="94">lesson</text><text x="184" y="124">backwards</text></g>`+s("M296 212H194M216 190L192 212L216 234","#221a08",8);
const REAL:any={still,page,book};
/** svg text of a source's picture. pic: "still" | "page" | "book" | "<scene>/<ground>[/number]". */
export function picture(pic:string){const [k,g,n=""]=pic.split("/"),real=REAL[k!],[bg,a,b]=G[g!]??G.ink,body=real?real():r(0,0,480,270,bg)+(SCENE[k!]??(console.error("no scene",k),()=>""))(a,b,n),mid:any={fork:-92,line:-116,eyes:-120,lens:-100};
 return `<svg viewBox="0 0 480 270" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="--g:${bg};display:block;width:100%;height:100%">${n||!mid[k!]?body:`${r(0,0,480,270,bg)}<g transform="translate(${mid[k!]} ${k==="eyes"?16:0})">${body}</g>`}</svg>`}
