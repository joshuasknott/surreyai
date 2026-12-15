import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('./evidence/',import.meta.url);
const rgb=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
const lum=c=>c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const results=JSON.parse(await readFile(new URL('contrast-styles.json',root),'utf8')).map(({template,styles})=>({template,failures:styles.map(s=>{const [lo,hi]=[lum(rgb(s.color)),lum(rgb(s.bg))].sort((a,b)=>a-b);const ratio=(hi+.05)/(lo+.05),required=parseFloat(s.size)>=24||parseFloat(s.size)>=18.66&&parseFloat(s.weight)>=700?3:4.5;return {...s,ratio:Math.round(ratio*100)/100,required};}).filter(s=>s.ratio<s.required)}));
await writeFile(new URL('contrast-results.json',root),JSON.stringify(results,null,2));
console.log(JSON.stringify(results.filter(r=>r.failures.length),null,2));
