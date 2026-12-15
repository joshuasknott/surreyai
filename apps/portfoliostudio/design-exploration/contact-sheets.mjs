import sharp from 'sharp';
import {mkdir} from 'node:fs/promises';
import {concepts} from './catalog.mjs';
const root=new URL('./evidence/',import.meta.url);
const path=u=>decodeURIComponent(u.pathname).replace(/^\/(\w:)/,'$1');
await mkdir(new URL('sheets/',root),{recursive:true});
const xml=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
async function sheet(items,name,{columns=3,width=460,height=320}={}){
 const gap=24,caption=40,rows=Math.ceil(items.length/columns),outputWidth=columns*(width+gap)+gap;
 const prepared=[];for(const item of items){const buffer=await sharp(path(new URL(item.file,root))).resize(width,height,{fit:'inside'}).toBuffer();prepared.push({buffer,metadata:await sharp(buffer).metadata()});}
 const rowHeights=Array.from({length:rows},(_,row)=>Math.max(...prepared.slice(row*columns,(row+1)*columns).map(p=>p.metadata.height))+caption+gap);
 const outputHeight=rowHeights.reduce((a,b)=>a+b,gap);
 const layers=[];
 for(const [i,item]of items.entries()){
  const left=gap+(i%columns)*(width+gap),top=gap+rowHeights.slice(0,Math.floor(i/columns)).reduce((a,b)=>a+b,0);
  const {buffer,metadata}=prepared[i];
  layers.push({input:buffer,left,top});
  layers.push({input:Buffer.from(`<svg width="${width}" height="${caption}"><text x="0" y="27" font-family="Arial" font-size="18" fill="#263b2d">${xml(item.label)}</text></svg>`),left,top:top+metadata.height});
 }
 await sharp({create:{width:outputWidth,height:outputHeight,channels:3,background:'#f8f7f3'}}).composite(layers).jpeg({quality:88}).toFile(path(new URL(`sheets/${name}.jpg`,root)));
}
for(let i=0;i<2;i++){
 await sheet(concepts.slice(i*6,i*6+6).map(c=>({file:`mockups/${c.id}-desktop.jpg`,label:`${c.name} / ${c.sample}`})),`desktop-${i+1}`);
 await sheet(concepts.slice(i*6,i*6+6).map(c=>({file:`mockups/${c.id}-mobile.jpg`,label:`${c.name} / ${c.sample}`})),`mobile-${i+1}`,{width:260,height:563});
 await sheet(concepts.slice(i*6,i*6+6).map(c=>({file:`mockups/${c.id}-full.jpg`,label:`${c.name} / full page`})),`full-${i+1}`,{width:360,height:1400});
}
await sheet(concepts.map(c=>({file:`mockups/${c.id}-desktop.jpg`,label:c.name})),'collection');
for(const c of concepts)await sheet(['A','B','C','D','E','F'].map(p=>({file:`matrix/${c.id}-${p}-1440.jpg`,label:`${c.name} / Profile ${p}`})),`profiles-${c.id}`);
console.log('Contact sheets created from actual browser captures.');
