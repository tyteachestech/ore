const {run,phone,trial}=require('./lab.cjs');
const route=async p=>{
 await p.route(phone?'**/src/skill/DiagramFocus.tsx*':'**/assets/DiagramFocus-*.js',async r=>{
  let res=await r.fetch(),body=await res.text();
  const index=body.indexOf('focus-el'),from=body.lastIndexOf(phone?'els.map(':'e.map(',index),to=body.indexOf(phone?'ring &&':'H&&',index);
  if(index<0||from<0||to<0||!body.slice(from,to).trim().endsWith(','))console.error('no pan patch',body.slice(index-250,index+770));
  else body=body.slice(0,from)+'(window.holdDrawing && window.drawing || (window.drawing='+body.slice(from,to).trim().slice(0,-1)+')),'+body.slice(to);
  await r.fulfill({response:res,body})
 })
};
run(async({fresh,record,settle,wait,dump})=>{
 const {p}=await fresh();await settle(360);
 if(phone){await p.evaluate(()=>by('nav button',/^Skills/).click());await settle(200)}
 await p.evaluate(()=>by(mobile?'.phone-skills button':'.sidebar .side-main',/^Learning/).click());await settle(500);
 await p.evaluate(()=>{
  const elements=Array.from({length:208},(_,i)=>{
   const x=i%26*204,y=Math.floor(i/26)*96;
   return [{id:'b'+i,type:'rectangle',x,y,width:164,height:48},{id:'l'+i,type:'text',x:x+32,y:y+12,width:100,height:25,text:'Concept '+i,fontSize:20,lineHeight:1.25,containerId:'b'+i,textAlign:'center'}]
  }).flat();
  window.scene={elements,files:{}};
  const proto=CanvasRenderingContext2D.prototype,old=proto.measureText;
  proto.measureText=function(t){window.textCalls++;return old.call(this,t)};
  window.fire=()=>dispatchEvent(new CustomEvent('ore:diagram-open',{detail:{name:'study',dom:$('.skill-note .ProseMirror'),scene,byKey:true,edit(){}}}));
 });
 for(let i=-1;i<5;i++){
  const row=await p.evaluate(async i=>{
   window.textCalls=0;window.holdDrawing=false;window.drawing=null;
   let matched=0;const min=Math.min;
   Math.min=function(...a){
    const m=min(...a);
    if(a.length!==3||a[0]!==876/5264||a[1]!==630/720||a[2]!==1.4)return m;
    matched++;Math.min=min;const want=13/m;
    return trial&&i>=0?13/(want-Math.ceil((want-42/1.25)*2)/2):m
   };
   const r=await measure('diagramOpen',fire,()=>vis('.focus-art',false)&&all('.focus-el').length===416);
   Math.min=min;
   const art=$('.focus-art').innerHTML;
   if(i<0)window.firstArt=art;
   if(art!==window.firstArt||(!mobile&&matched!==1))throw Error('art or scale differs '+matched);
   return {...r,matched,textCalls,bytes:art.length,patched:!!window.drawing}
  },i);
  if(i>=0)record(row,{i});
  await wait(350);
  const pan=await p.evaluate(async()=>{
   window.holdDrawing=trial;
   const el=$('.focus-stage'),svg=$('.focus-art'),v=svg.getAttribute('viewBox');
   const fire=(type,x)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerId:1,clientX:x,clientY:290,pointerType:mobile?'touch':'mouse'}));
   el.setPointerCapture=()=>{};fire('pointerdown',170);
   const r=await measure('diagramPan',()=>fire('pointermove',210),()=>v!==svg.getAttribute('viewBox'));
   const after=svg.getAttribute('viewBox');fire('pointerup',210);
   return {...r,v,after,patched:!!window.drawing}
  });if(i>=0)record(pan,{i});
  await wait(110);await p.evaluate(()=>$('.focus [aria-label="Back to the note"]').click());await wait(200)
 }
},{route})
