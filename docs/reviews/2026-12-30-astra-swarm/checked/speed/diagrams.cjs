const {run,phone,trial}=require('./lab.cjs');
run(async({fresh,record,settle,wait,dump})=>{
 const {p}=await fresh();await settle(360);
 if(phone){await p.evaluate(()=>by('nav button',/^Skills/).click());await settle(200)}
 await p.evaluate(()=>by(mobile?'.phone-skills button':'.sidebar .side-main',/^Learning/).click());await p.locator('.sh-name[data-to="Note"]').click();await p.waitForSelector('.skill-note .ProseMirror');await settle(500);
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
  await p.evaluate(()=>$('.focus [aria-label="Back to the note"]').click());await wait(200)
 }
})
