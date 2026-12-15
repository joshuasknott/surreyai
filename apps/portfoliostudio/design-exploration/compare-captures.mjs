import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'evidence');
const records=[];
for(const [id,kind] of [['margin','desktop'],['gallery','mobile'],['tessera','desktop']]){
 const source=path.join(root,'mockups',`${id}-${kind}.jpg`),current=path.join(root,'qa',`${id}-${kind}.jpg`);
 const metadata=await sharp(source).metadata(),w=kind==='mobile'?390:600,h=Math.round(metadata.height*w/metadata.width);
 const a=await sharp(source).resize(w,h).toBuffer(),b=await sharp(current).resize(w,h).toBuffer();
 const title=Buffer.from(`<svg width="${w*2+48}" height="44"><text x="16" y="28" font-family="Arial" font-size="16">${id}: saved mockup</text><text x="${w+32}" y="28" font-family="Arial" font-size="16">fresh rendered preview</text></svg>`);
 await sharp({create:{width:w*2+48,height:h+60,channels:3,background:'#eeeae1'}}).composite([{input:title,left:0,top:0},{input:a,left:16,top:44},{input:b,left:w+32,top:44}]).jpeg({quality:92}).toFile(path.join(root,'qa',`${id}-comparison.jpg`));
 const rawA=await sharp(source).raw().toBuffer(),rawB=await sharp(current).raw().toBuffer();
 records.push({id,kind,sourcePixels:[metadata.width,metadata.height],implementationPixels:[(await sharp(current).metadata()).width,(await sharp(current).metadata()).height],sameDecodedPixels:rawA.equals(rawB),comparisonPixels:[w*2+48,h+60]});
}
await writeFile(path.join(root,'qa','comparisons.json'),JSON.stringify(records,null,2));
const focusBox={left:300,top:105,width:800,height:430};
const focusA=await sharp(path.join(root,'mockups','margin-desktop.jpg')).extract(focusBox).toBuffer();
const focusB=await sharp(path.join(root,'qa','margin-desktop.jpg')).extract(focusBox).toBuffer();
await sharp({create:{width:1620,height:430,channels:3,background:'#e8e8e0'}}).composite([{input:focusA,left:0,top:0},{input:focusB,left:820,top:0}]).jpeg({quality:95}).toFile(path.join(root,'qa','margin-type-detail.jpg'));
console.log(JSON.stringify(records));
