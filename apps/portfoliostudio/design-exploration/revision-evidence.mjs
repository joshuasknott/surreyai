import sharp from 'sharp';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('./evidence/revision-2/',import.meta.url);
const file=s=>fileURLToPath(new URL(s,root));
const ids=['broadsheet','meridian','gallery'];
const rgb=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
const lum=c=>c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const contrast=JSON.parse(await readFile(file('contrast-styles.json'),'utf8')).map(({template,profile,styles})=>({template,profile,samples:styles.length,failures:styles.map(s=>{const [lo,hi]=[lum(rgb(s.color)),lum(rgb(s.bg))].sort((a,b)=>a-b);const ratio=(hi+.05)/(lo+.05),required=parseFloat(s.size)>=24||parseFloat(s.size)>=18.66&&parseFloat(s.weight)>=700?3:4.5;return {...s,ratio:Math.round(ratio*100)/100,required};}).filter(s=>s.ratio<s.required)}));
await writeFile(file('contrast-results.json'),JSON.stringify(contrast,null,2));
await mkdir(file('sheets/'),{recursive:true});
async function sheet(items,name,columns,width){
 const gap=24,caption=48,prepared=[];
 for(const item of items){const buffer=await sharp(file(item.file)).resize({width}).toBuffer();prepared.push({...item,buffer,metadata:await sharp(buffer).metadata()});}
 const rows=Math.ceil(items.length/columns),rowHeights=Array.from({length:rows},(_,r)=>Math.max(...prepared.slice(r*columns,(r+1)*columns).map(p=>p.metadata.height))+caption+gap);
 const layers=[];
 for(const [i,item]of prepared.entries()){
  const left=gap+(i%columns)*(width+gap),top=gap+rowHeights.slice(0,Math.floor(i/columns)).reduce((a,b)=>a+b,0);
  const title=Buffer.from(`<svg width="${width}" height="${caption}"><text x="0" y="30" font-family="Arial" font-size="22" fill="#202020">${item.label}</text></svg>`);
  layers.push({input:title,left,top},{input:item.buffer,left,top:top+caption});
 }
 await sharp({create:{width:columns*(width+gap)+gap,height:rowHeights.reduce((a,b)=>a+b,gap),channels:3,background:'#f1f2f3'}}).composite(layers).jpeg({quality:92}).toFile(file(`sheets/${name}.jpg`));
}
const pairs=[];
for(const id of ids){
 const before=await sharp(file(`${id}-before-desktop.jpg`)).metadata(),after=await sharp(file(`${id}-after-desktop.jpg`)).metadata();
 pairs.push({template:id,beforePixels:[before.width,before.height],afterPixels:[after.width,after.height]});
 await sheet([{file:`${id}-before-desktop.jpg`,label:`${id} / before`},{file:`${id}-after-desktop.jpg`,label:`${id} / revised`}],`${id}-comparison`,2,720);
 await sheet(['A','B','C','D','E','F'].map(p=>({file:`matrix/${id}-${p}-1440.jpg`,label:`${id} / Profile ${p}`})),`profiles-${id}`,2,720);
 await sheet(['A','B','C','D','E','F'].map(p=>({file:`matrix/${id}-${p}-390.jpg`,label:`${id} / Profile ${p}`})),`mobile-${id}`,3,375);
 await copyFile(file(`sheets/profiles-${id}.jpg`),file(`../sheets/profiles-${id}.jpg`));
}
await sheet(ids.map(id=>({file:`${id}-after-desktop.jpg`,label:`${id} / revised`})), 'collection',3,600);
await writeFile(file('comparisons.json'),JSON.stringify(pairs,null,2));
const cases=JSON.parse(await readFile(file('validation.json'),'utf8'));
console.log(JSON.stringify({cases:cases.length,layoutFailures:cases.filter(c=>c.errors.length),contrastStates:contrast.length,contrastSamples:contrast.reduce((n,r)=>n+r.samples,0),contrastFailures:contrast.filter(r=>r.failures.length),pairs},null,2));
