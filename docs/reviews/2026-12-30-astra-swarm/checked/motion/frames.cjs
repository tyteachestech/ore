const {PNG,file,fs,theme,sleep}=require('./web.cjs');
const trial=process.argv.includes('trial'), capture=process.argv.includes('frames');
async function frame(p,clip,frames){
 if(!capture)return;
 const {x,y,width,height}=clip;
 frames.push(PNG.sync.read(await p.screenshot({clip:{x:Math.floor(x),y:Math.floor(y),width:Math.ceil(width),height:Math.ceil(height)}})));
}
function strip(name,frames){
 if(!capture)return;
 if(frames.length!==6)throw Error(frames.length+' frames');
 const w=frames[0].width,h=frames[0].height;const panel=new PNG({width:w*6+30,height:h});panel.data.fill(120);
 frames.forEach((f,i)=>PNG.bitblt(f,panel,0,0,w,h,i*(w+6),0));
 const stem=file(name+'-'+theme);let panelFile=stem+(trial?'-trial':'-base')+'.png';
 fs.writeFileSync(panelFile,PNG.sync.write(panel));
 if(!trial||!fs.existsSync(stem+'-base.png'))return;
 const base=PNG.sync.read(fs.readFileSync(stem+'-base.png'));
 const preview=new PNG({width:panel.width/2,height:h+5});preview.data.fill(120);
 for(const [row,pic] of [base,panel].entries())for(let y=0;y<h;y+=2)for(let x=0;x<pic.width;x+=2){
 let i=(y*pic.width+x)*4,o=((row*(h/2+5)+y/2)*preview.width+x/2)*4;
 for(let c=0;c<4;c++){preview.data[o+c]=Math.round((pic.data[i+c]+pic.data[i+c+4]+pic.data[i+c+pic.width*4]+pic.data[i+c+pic.width*4+4])/4)}
 }
 fs.writeFileSync(stem+'.png',PNG.sync.write(preview));
}
function guard(pass){if(!pass){console.error('RED');process.exitCode=1}else console.log('PASS')}
module.exports={frame,strip,trial,capture,guard}
