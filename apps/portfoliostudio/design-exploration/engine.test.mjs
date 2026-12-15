import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtures,getFixture,categories} from './fixtures.mjs';
import {concepts} from './catalog.mjs';
import {analyse,recommend,sectionsFor,renderPortfolio,safeUrl} from './engine.mjs';

test('every design preserves every supplied record across the six profiles',()=>{
 for(const c of concepts)for(const f of fixtures){
  const before=JSON.stringify(f),html=renderPortfolio(c,f);
  for(const key of categories){
   assert.equal(html.includes(`data-category="${key}"`),f.profile[key].length>0,`${c.id}/${f.id}/${key}`);
   for(const entry of f.profile[key])assert.equal(html.split(`data-entry="${entry.id}"`).length-1,1,`${c.id}/${f.id}/${entry.id}`);
  }
  assert.equal(JSON.stringify(f),before,'rendering must not modify reviewed CV data');
 }
});
test('a sparse CV has no manufactured projects, links, contact, imagery or achievements',()=>{
 for(const c of concepts){const html=renderPortfolio(c,getFixture('A'));for(const absent of ['section-projects','section-achievements','<img','mailto:','target="_blank"'])assert.ok(!html.includes(absent),`${c.id}: ${absent}`);}
 assert.equal(analyse(getFixture('A').profile).order[0],'education');
});
test('explicit order and visibility override ranking without losing source entries',()=>{
 const f=getFixture('F'),before=JSON.stringify(f);
 const order=sectionsFor(f,{order:['skills','education'],hidden:['projects']}).map(s=>s.key);
 assert.deepEqual(order.slice(0,2),['skills','education']);assert.ok(!order.includes('projects'));assert.equal(JSON.stringify(f),before);
});
test('recommendations use evidence distribution, not a degree name',()=>{
 for(const f of fixtures){const p=structuredClone(f.profile),expected=recommend(p).id;p.education.forEach(e=>e.title='A different degree');p.headline='A different subject';assert.equal(recommend(p).id,expected);}
 assert.deepEqual(fixtures.map(f=>recommend(f.profile).id),['margin','meridian','broadsheet','folio','gallery','ledger']);
 for(const f of fixtures)assert.ok(['broadsheet','meridian','gallery'].includes(recommend(f.profile,['broadsheet','meridian','gallery']).id),'the suggested design must be available in the selected collection');
 const sparseProjects=getFixture('B').profile; sparseProjects.projects.forEach(e=>{e.description='';e.url='';});
 const richer=structuredClone(sparseProjects);richer.projects.forEach(e=>{e.description='Detailed reviewed source information. '.repeat(10);});
 assert.ok(recommend(richer).ranked.find(([id])=>id==='meridian')[1]>recommend(sparseProjects).ranked.find(([id])=>id==='meridian')[1]);
});
test('image omission never reserves an image element',()=>{
 for(const c of concepts){const html=renderPortfolio(c,getFixture('E'),{images:false});assert.ok(!html.includes('<img'));assert.ok(html.includes('text-only'));}
});
test('composition defaults give career and publication records prominence, with user override',()=>{
 assert.equal(sectionsFor(getFixture('F'),{concept:'ledger'})[0].key,'experience');
 assert.equal(sectionsFor(getFixture('D'),{concept:'folio'})[0].key,'achievements');
 assert.equal(sectionsFor(getFixture('F'),{concept:'ledger',order:['skills']})[0].key,'skills');
 assert.equal(sectionsFor(getFixture('A'),{concept:'ledger'})[0].key,'education');
});
test('long text and additional records remain available in labelled disclosures',()=>{
 const f=getFixture('F',true),html=renderPortfolio(concepts[0],f);
 assert.ok(html.includes('Read full description'));assert.ok(html.includes('Show 4 more experience entries'));
 assert.ok(html.includes(f.profile.education[0].description));assert.ok(!html.includes('mailto:'));
 for(const key of categories)for(const e of f.profile[key])assert.equal(e.date,'');
});
test('text is escaped and unsafe link schemes cannot become clickable',()=>{
 const f=getFixture('A');f.profile.name='<script>alert(1)</script>';f.profile.education[0].title='<img onerror=alert(1)>';f.profile.education[0].url='javascript:alert(1)';
 const html=renderPortfolio(concepts[0],f);assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('href="javascript:'));
 assert.equal(safeUrl('data:text/html,hello'),'');assert.equal(safeUrl('https://example.com'),'https://example.com');
});
test('all categories empty still yields an identity without empty headings',()=>{
 const f=getFixture('A');for(const c of categories)f.profile[c]=[];
 for(const c of concepts){const html=renderPortfolio(c,f);assert.ok(html.includes('Samira Ellis'));assert.ok(!html.includes('data-category='));}
});
