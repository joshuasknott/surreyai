import {categories} from './fixtures.mjs';
export const labels={education:'Education',experience:'Experience',projects:'Projects',volunteering:'Leadership & volunteering',skills:'Skills',interests:'Interests',achievements:'Achievements'};
export const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeUrl(value){try{const u=new URL(value,'http://127.0.0.1:5199');return ['https:','http:','mailto:'].includes(u.protocol)?value:'';}catch{return '';}}
export function analyse(profile){
 const counts=Object.fromEntries(categories.map(c=>[c,profile[c].length]));
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 const images=profile.projects.filter(e=>e.image).length;
 const substantial=counts.experience+counts.projects+counts.volunteering+counts.achievements;
 const richness=Object.fromEntries(categories.map(c=>[c,profile[c].reduce((n,e)=>n+Math.min(e.description.length/240,1)+(e.url&&safeUrl(e.url).length ? 0.5 : 0)+(e.image ? 0.5 : 0),0)]));
 const score=Object.fromEntries(categories.map(c=>[c,Math.min(counts[c],5)*({education:1.3,experience:1.8,projects:1.9,volunteering:1.5,skills:.25,interests:.2,achievements:1.6}[c])+Math.min(profile[c].reduce((n,e)=>n+e.description.length,0)/500,2)]));
 if(substantial<3)score.education+=8;
 if(images)score.projects+=3;
 const order=categories.filter(c=>counts[c]).sort((a,b)=>score[b]-score[a]);
 return {counts,total,images,order,substantial,richness};
}
export function recommend(p,eligibleIds){
 const a=analyse(p),base={margin:3,broadsheet:2,meridian:2,ledger:2,tessera:1,signal:1,gallery:0,commonplace:2,folio:2,monograph:1,outline:1,atelier:1};
 if(a.substantial<3){base.margin+=8;base.atelier+=3;base.broadsheet+=3;}
 if(a.counts.projects>=3){base.meridian+=5;base.signal+=4;base.outline+=3;}
 if(a.counts.experience>=3){base.ledger+=7;base.monograph+=4;}
 if(a.richness.projects>=3){base.meridian+=2;base.signal+=1;base.outline+=1;}
 if(a.richness.experience>=3){base.ledger+=2;base.monograph+=1;}
 if(a.counts.volunteering){base.broadsheet+=4;base.tessera+=3;}
 if(a.images){base.gallery+=12;base.atelier+=5;}
 if(p.achievements.some(e=>e.tags.some(t=>/publication|presentation/i.test(t)))){base.folio+=8;base.commonplace+=5;}
 const allRanked=Object.entries(base).sort((a,b)=>b[1]-a[1]);
 const eligible=eligibleIds?.length?allRanked.filter(([id])=>eligibleIds.includes(id)):allRanked;
 const ranked=eligible.length?eligible:allRanked;
 const research=p.achievements.some(e=>e.tags.some(t=>/publication|presentation/i.test(t)));
 return {id:ranked[0][0],reason:a.images?'Supplied visual work can carry an image-led layout.':a.substantial<3?'Education and a short work record benefit from a strong introduction and generous reading space.':research?'Research and publications benefit from clearly labelled, readable records.':a.counts.experience>=3?'Several roles benefit from a clear career sequence with expandable detail.':a.counts.volunteering?'Leadership, experience and study benefit from equal editorial weight.':a.counts.projects>=3?'Several substantial projects suit a clear introduction and a prominent project stream.':'This content mix benefits from clear section hierarchy and adaptable records.',ranked};
}
export function sectionsFor(f,options={}){
 const a=analyse(f.profile);let order=[...a.order];
 // Composition defaults remain subordinate to an explicit user order.
 const templateLead=options.concept==='ledger'&&a.counts.experience>=3?'experience':options.concept==='monograph'&&a.counts.experience>=3?'experience':options.concept==='folio'&&f.profile.achievements.some(e=>e.tags.some(t=>/publication|presentation/i.test(t)))?'achievements':null;
 if(templateLead&&!options.order?.length)order=[templateLead,...order.filter(k=>k!==templateLead)];
 if(options.order?.length)order=[...new Set([...options.order.filter(k=>order.includes(k)),...order])];
 if(options.lead && order.includes(options.lead))order=[options.lead,...order.filter(k=>k!==options.lead)];
 return order.filter(k=>!options.hidden?.includes(k)).map(key=>({key,label:f.labels?.[key]||labels[key],items:f.profile[key]}));
}
const tags = values=>values.length?`<ul class="tags">${values.map(t=>`<li>${escape(t)}</li>`).join('')}</ul>`:'';
function prose(text){
 if(!text)return '';
 if(text.length<=470)return `<p class="description">${escape(text)}</p>`;
 const sentence=text.slice(0,280).match(/^.{60,}?[.!?](?:\s|$)/s)?.[0]?.trim();
 const end=text.lastIndexOf(' ',260),excerpt=sentence||text.slice(0,end>100?end:260)+'…';
 return `<p class="description excerpt">${escape(excerpt)}</p><details class="long-text"><summary>Read full description</summary><p class="description">${escape(text)}</p></details>`;
}
function item(e,i,opts){
 const image=opts.images!==false&&e.image?`<figure><img src="${escape(e.image)}" alt="${escape(e.imageAlt)}"><figcaption>Synthetic image fixture</figcaption></figure>`:'';
 return `<article class="record ${image?'has-media':'no-media'}" data-entry="${escape(e.id)}"><span class="record-number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>${image}<div class="record-date">${e.date?escape(e.date):''}</div><div class="record-copy"><h3>${e.url&&safeUrl(e.url)?`<a href="${escape(safeUrl(e.url))}" target="_blank" rel="noopener noreferrer">${escape(e.title)} <span aria-hidden="true">↗</span></a>`:escape(e.title)}</h3>${e.subtitle?`<p class="subtitle">${escape(e.subtitle)}</p>`:''}${prose(e.description)}${tags(e.tags)}</div></article>`;
}
function section(s,i,opts){
 const compact=['skills','interests'].includes(s.key)&&s.items.every(e=>!e.description&&!e.subtitle&&!e.image&&!e.date&&!e.url&&!e.tags.length);
 const records=compact?`<ul class="word-list">${s.items.map(e=>`<li data-entry="${escape(e.id)}">${escape(e.title)}</li>`).join('')}</ul>`:s.items.map((e,j)=>item(e,j,opts));
 const content=Array.isArray(records)?(records.length>4&&!opts.expanded?records.slice(0,4).join('')+`<details class="more-records"><summary>Show ${records.length-4} more ${escape(s.label.toLowerCase())} entries</summary>${records.slice(4).join('')}</details>`:records.join('')):records;
 return `<section id="${s.key}" class="section section-${s.key} ${compact?'word-section':''}" data-category="${s.key}"><header class="section-heading"><span class="section-number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><h2>${escape(s.label)}</h2></header><div class="records">${content}</div></section>`;
}
export function renderPortfolio(concept,f,opts={}){
 const p=f.profile,sections=sectionsFor(f,{...opts,concept:concept.id}),name=escape(p.name),links=p.links.filter(l=>safeUrl(l.url));
 const nav=`<nav class="section-nav" aria-label="Portfolio sections">${sections.map((s,i)=>`<a href="#${s.key}"><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span>${escape(s.label)}</a>`).join('')}</nav>`;
 const contact=(p.email||links.length)?`<div class="contact-links">${p.email?`<a href="mailto:${escape(p.email)}">${escape(p.email)}</a>`:''}${links.map(l=>`<a href="${escape(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${escape(l.label)} ↗</a>`).join('')}</div>`:'';
 const hero=`<header class="hero"><div class="hero-identity">${p.location?`<p class="location">${escape(p.location)}</p>`:''}<h1>${name}</h1>${p.headline?`<p class="headline">${escape(p.headline)}</p>`:''}${p.photo&&opts.images!==false?`<img class="portrait" src="${escape(p.photo)}" alt="${name}">`:''}</div><div class="hero-context">${prose(p.bio)}${contact}</div>${nav}</header>`;
 const body=sections.map((s,i)=>section(s,i,opts)).join('');
 return `<div class="portfolio t-${concept.id} ${concept.revision>=2?'revised':''} ${concept.revision===3?'edition-three':''} ${p.name.length>25?'long-name':''} ${sections[0]?.items.length>=3?'dense-lead':''} ${opts.density==='compact'?'compact':''} ${!p.projects.some(e=>e.image)||opts.images===false?'text-only':''}" data-concept="${concept.id}"><a class="skip-link" href="#portfolio-content">Skip to content</a><div class="site-top"><a href="#top" class="site-name">${name}</a><span>Personal portfolio</span></div><main id="top" class="portfolio-layout">${hero}<div id="portfolio-content" class="portfolio-sections" tabindex="-1">${body}</div></main>${contact?`<footer class="portfolio-footer"><p>Get in touch.</p>${contact}</footer>`:`<footer class="portfolio-footer"><span>${name}</span><a href="#top">Back to top ↑</a></footer>`}<aside class="fixture-label">Fictional profile ${escape(f.id)} · Design exploration only</aside></div>`;
}
