import sharp from 'sharp';
import {readFile,writeFile,mkdir,copyFile,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {concepts} from './catalog.mjs';
const root=new URL('./evidence/revision-3/',import.meta.url),file=s=>fileURLToPath(new URL(s,root));
const revised=concepts.filter(c=>c.revision===3),exists=async f=>access(file(f)).then(()=>true,()=>false);
await mkdir(file('sheets/'),{recursive:true});
const xml=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
async function sheet(items,name,columns,width,maxHeight){
 const gap=24,caption=46,prepared=[];
 for(const item of items){const buffer=await sharp(file(item.file)).resize({width,height:maxHeight,fit:'inside'}).toBuffer();prepared.push({...item,buffer,metadata:await sharp(buffer).metadata()});}
 const rows=Math.ceil(items.length/columns),rowHeights=Array.from({length:rows},(_,r)=>Math.max(...prepared.slice(r*columns,(r+1)*columns).map(p=>p.metadata.height))+caption+gap),layers=[];
 for(const [i,item]of prepared.entries()){
  const left=gap+(i%columns)*(width+gap),top=gap+rowHeights.slice(0,Math.floor(i/columns)).reduce((a,b)=>a+b,0);
  const title=Buffer.from(`<svg width="${width}" height="${caption}"><text x="0" y="30" font-family="Arial" font-size="22" fill="#202020">${xml(item.label)}</text></svg>`);
  layers.push({input:title,left,top},{input:item.buffer,left,top:top+caption});
 }
 await sharp({create:{width:columns*(width+gap)+gap,height:rowHeights.reduce((a,b)=>a+b,gap),channels:3,background:'#f1f2f3'}}).composite(layers).jpeg({quality:92}).toFile(file(`sheets/${name}.jpg`));
}
const pairs=[];
for(const c of revised){
 const id=c.id,before=await sharp(file(`${id}-before-desktop.jpg`)).metadata(),after=await sharp(file(`${id}-after-desktop.jpg`)).metadata();
 pairs.push({template:id,profile:c.sample,cssViewport:[1440,1000],beforePixels:[before.width,before.height],afterPixels:[after.width,after.height]});
 await sheet([{file:`${id}-before-desktop.jpg`,label:`${c.name} / before`},{file:`${id}-after-desktop.jpg`,label:`${c.name} / revised`}],`${id}-comparison`,2,720);
 if(await exists(`matrix/${id}-F-1440.jpg`)&&await exists(`matrix/${id}-A-1440.jpg`)){
  await sheet(['A','B','C','D','E','F'].map(p=>({file:`matrix/${id}-${p}-1440.jpg`,label:`${c.name} / Profile ${p}`})),`profiles-${id}`,2,720);
  await sheet(['A','B','C','D','E','F'].map(p=>({file:`matrix/${id}-${p}-390.jpg`,label:`${c.name} / Profile ${p}`})),`mobile-profiles-${id}`,3,375);
  await copyFile(file(`sheets/profiles-${id}.jpg`),file(`../sheets/profiles-${id}.jpg`));
 }
 for(const mode of ['desktop','mobile','full'])if(await exists(`${id}-after-${mode}.jpg`))await copyFile(file(`${id}-after-${mode}.jpg`),file(`../mockups/${id}-${mode}.jpg`));
}
for(let i=0;i<3;i++){
 const set=revised.slice(i*3,i*3+3);
 await sheet(set.map(c=>({file:`${c.id}-after-desktop.jpg`,label:c.name})),`desktop-${i+1}`,3,600);
 await sheet(set.map(c=>({file:`${c.id}-after-mobile.jpg`,label:c.name})),`mobile-${i+1}`,3,375);
 if(await exists(`${set[0].id}-after-full.jpg`))await sheet(set.map(c=>({file:`${c.id}-after-full.jpg`,label:c.name})),`full-${i+1}`,3,480,1800);
}
await sheet(revised.map(c=>({file:`${c.id}-after-desktop.jpg`,label:c.name})),'collection',3,520);
await sheet(concepts.map(c=>({file:`../mockups/${c.id}-desktop.jpg`,label:c.name})),'all-twelve',3,520);
// Equal, unscaled source-pixel crops make the changed type hierarchy inspectable.
for(const stage of ['before','after'])await sharp(file(`margin-${stage}-desktop.jpg`)).extract({left:250,top:130,width:900,height:450}).toFile(file(`margin-type-${stage}.jpg`));
await sheet([{file:'margin-type-before.jpg',label:'Margin / previous type scale'},{file:'margin-type-after.jpg',label:'Margin / revised type scale'}],'type-comparison',2,900);
await writeFile(file('comparisons.json'),JSON.stringify(pairs,null,2));
if(await exists('contrast-styles.json')){
 const rgb=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
 const lum=c=>c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const contrast=JSON.parse(await readFile(file('contrast-styles.json'),'utf8')).map(({template,profile,styles})=>({template,profile,samples:styles.length,failures:styles.map(s=>{const [lo,hi]=[lum(rgb(s.color)),lum(rgb(s.bg))].sort((a,b)=>a-b);const ratio=(hi+.05)/(lo+.05),required=parseFloat(s.size)>=24||parseFloat(s.size)>=18.66&&parseFloat(s.weight)>=700?3:4.5;return {...s,ratio:Math.round(ratio*100)/100,required};}).filter(s=>s.ratio<s.required)}));
 await writeFile(file('contrast-results.json'),JSON.stringify(contrast,null,2));
 console.log(JSON.stringify({contrastStates:contrast.length,samples:contrast.reduce((n,r)=>n+r.samples,0),failures:contrast.filter(r=>r.failures.length)},null,2));
}
if(await exists('validation.json')){const cases=JSON.parse(await readFile(file('validation.json'),'utf8'));console.log(JSON.stringify({cases:cases.length,failures:cases.filter(r=>r.errors.length)},null,2));}
console.log('Updated round-three comparison boards.');
