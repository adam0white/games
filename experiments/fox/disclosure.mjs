// Black-box observation of text and paint calls. Gates correspond to NOTES.md.
// Only the first four stage names are expected in this walk. Also forbid the rest.
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {watch} from './harness.mjs';
import {observeLoad,readPage} from './attention.mjs';
import {newcomer,strong} from './newcomer.mjs';
import {gifts} from './sim.js';
import {words as W} from './text.js';
const guards = [
  ['wick',/\bwicks\b/i], ['cloth',/\bCloth\b/], ['seats',/\bseats\b/i],
  ['reels',/\breels?\b/i], ['compare',/compare takes/i], ['waiting',/waiting alone/i],
  ['counter',/\becho(?:es)?\b/i], ['copy',/\bthread\b/i],
  ['flow',/×|\/s\b|per second|\d[kK]\b/],
  ['production',/\b(production|bank)\b|play the windows/i], ['forecast',/\b(encore|applause)\b|take a bow/i],
  ['trick',/\btricks?\b/i], ['stars',/\bstars?\b|★/i],
  ['orders',/\b(?:standing )?orders?\b/i], ['tourChoice',/\b(tour|venues?|bookings?|loft|square)\b/i],
  ['class',/\bschool\b/i], ['school',/\b(apprentices?|pupils?)\b/i],
  ['open',/\bopening(?: night)?s?\b/i],
  ...W.stageNames.slice(1).map((name,i)=>[i+2,new RegExp('\\b'+name+'\\b',['Bird','Bite','Street','Towns'].includes(name)?'i':'')])
];
function forbidden(page,met,reached) {
  const all=[...page.parts,...page.spoken].join('\n');
  return guards.filter(([key,re])=>(typeof key==='number' ? reached<key : !met.includes(key)) && re.test(all));
}
const baseline=[[16,34],[65,100],[17,45],[17,45],[58,101],[68,125],[57,98],[17,45],[58,103],[58,123]];
const stamp=t=>Math.floor(t/3600)+':'+String(Math.floor(t/60)%60).padStart(2,'0');
export async function disclosure(minutes=120, fast=false) {
  const {measure,maxima}=observeLoad(), seen={}, samples={}, errors={}, echoes=[], strips={};
  let t=0, run, last, solo=true, first=false, hired, share;
  function fault(label,details) {
    if (!errors[label]) console.error('FAIL',label,stamp(t),JSON.stringify(details));
    errors[label]??=stamp(t);
  }
  watch((get,labels,raw)=>{
    if(raw!==last && raw?.startsWith('{"')) {
      last=raw;
      run=JSON.parse(raw).run;
    }
    const d=get('stage').dataset, met=d.met.split(' '), now=stamp(t);
    const page=measure(get,labels);
    const reached=Math.max(+d.played,met.includes('lamp')?4:met.includes('tour')?3:met.includes('encore')?2:1);
    const rail=get('rail').children.filter(c=>c.dataset.stage);
    if(met.includes('copy') && !get('progress').hidden) {
      assert.equal(rail.filter(c=>c.dataset.stage!=='curtain').length,+d.played);
      assert.ok(rail.length<=+d.played+1);
    }
    for(const [key,re] of forbidden(page,met,reached)) {
      if(!errors[key]) fault(key,[...page.parts,...page.spoken].filter(x=>re.test(x)));
    }
    if (!t) {
      const button=get('begin'), label=button.textContent;
      button.textContent='School';
      assert.ok(forbidden(readPage(get,[]),met,reached).length);
      button.textContent=label;
      assert.ok(forbidden(readPage(get,['Tour']),met,reached).length);
      assert.ok(forbidden({...page,spoken:['Bird']},met,reached).length);
    }
    for(const k of met) if(k) seen[k]??=now;
    if(!get('card').hidden && !first) { first=true; seen.result=now; }
    if(first && get('card').hidden) solo=false;
    if(solo && (page.n>3 || page.words>8)) fault('first',page.parts);
    if(t<18000 && (page.n>5 || page.words>14)) fault('five',page.parts);
    if(d.echo && echoes.length < +d.echo) {
      assert.equal(+d.echo,echoes.length+1);
      const n=+d.echo, next=gifts.findIndex(x=>x>=n);
      echoes.push({n,when:now,seen:'face + answering knock',gain:gifts[next]===n?W.gifts[next]:W.gifts[next]+' in '+(gifts[next]-n)});
    }
    if(!get('progress').hidden && !met.includes('copy')) fault('early strip',page.parts);
    if(t%3600===0 && [1,5,12,30].includes(t/3600)) {
      strips[t/3600]=get('progress').hidden?'none':get('rail').children.filter(c=>c.dataset.stage).map(c=>c.dataset.stage).join(' ');
    }
    const j=run?.company.jobs[0].student;
    if(j) hired??=t;
    const minute=t/3600, after=(t-hired)/3600;
    for(const [k,m] of [['start',minute],['Nell',after]]) if([1,3,10,30].includes(m))
      samples[k+' +'+m]=j?[j.quality,j.best].map(x=>(x*100).toFixed(1)).join(' / '):'—';
    if(minute===60) share=run.company.personal/run.company.lifetime;
    t++;
  });
  let result;
  try { result=await newcomer(false,12,fast?strong:undefined,fast,minutes); } finally { watch(null); }
  if(!fast) console.table(baseline.slice(0,minutes).map(([n,w],i)=>({minute:i+1,before:n+'/'+w,now:maxima[i].elements+'/'+maxima[i].words})));
  console.table(echoes);
  console.log('Reveal',seen,'Thread',strips,'Nell vs best',samples,'Personal share',share);
  if(minutes>=10 || fast) assert.equal(echoes.length,19);
  if(minutes>=120) console.log('Page milestones',Object.fromEntries(Object.entries(result.times).map(([k,v])=>[k,stamp(v)])));
  if(minutes>=120) assert.ok(result.ok,JSON.stringify(result.row));
  assert.deepEqual(errors,{});
  if(minutes>=120) assert.ok(t>=432000 && share>0 && share<1);
  console.log('PASS disclosure through',minutes,'minutes at 60 Hz');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await disclosure(Number(process.argv[2])||120, process.argv.includes('--fast'));
