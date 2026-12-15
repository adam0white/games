import {unpack} from './traces.js';
// Black-box observation of text and paint calls. Gates correspond to NOTES.md.
// Only the first four stage names are expected in this walk. Also forbid the rest.
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {page as reload,watch,watchPress} from './harness.mjs';
import {key} from './storage.js';
import {observeLoad,readPage} from './attention.mjs';
import {schedule} from './schedule.mjs';
import {budget} from './house-budget.mjs';
import {newcomer,strong} from './newcomer.mjs';
import {cards,motions} from './unlock.js';
import {gifts,view} from './sim.js';
import {words as W} from './text.js';
const guards = [
  ['wick',/\bwicks\b|buy the light/i], ['cloth',/\bCloth\b|Screen · [0-9]/], ['seats',/\bseats\b/i],
  ['reels',/\breels?\b/i], ['compare',/compare takes/i], ['waiting',/waiting alone/i],
  ['counter',/\becho(?:es)?\b/i], ['thread',/\bthread\b/i],
  ['flow',/×|\/(?:s|min)\b|per second|\d[kK]\b/],
  ['production',/\b(production|bank)\b|play the windows/i], ['forecast',/\b(encore|applause)\b|take a bow/i],
  ['hard',/hard windows|faster rings/i], ['auto',/pause (?:wicks|lights?)|resume (?:wicks|lights?)/i], ['buyer',/auto (?:wicks|lights?)/i],
  ['trick',/\btricks?\b/i], ['stars',/\bstars?\b|★/i],
  ['order',/order set/i], ['specialty',/specialty/i], ['tour',/\b(loft|square)\b/i],
  ['orders',/\b(?:standing )?orders?\b/i], ['tourChoice',/\b(tour|venues?|bookings?|loft|square)\b/i],
  ['class',/\bschool\b/i], ['school',/\b(apprentices?|pupils?)\b/i],
  ['open',/\bopening(?: night)?s?\b/i],
  ...W.stageNames.slice(1).map((name,i)=>[i+2,new RegExp('\\b'+name+'\\b',['Bird','Bite','Street','Towns'].includes(name)?'i':'')])
];
// Only the actual locked labels and the post-School feature title may
// preview these words. Remove one visible occurrence per named element.
// Other occurrences, canvas labels and speech still fail the original gate.
function previews(page,get,run){
  let parts;
  function allow(el,label){
    if(el.hidden || el.textContent!==label)return;
    const i=(parts??page.parts).indexOf(label);
    if(i<0)return;
    parts??=page.parts.slice();
    parts.splice(i,1);
  }
  const drawer=get('drawer').open;
  if(drawer && !get('ladder').hidden){
    for(const [rung,n] of [['tour',1],['school',2]]){
      if(get(rung).dataset.locked!=='yes')continue;
      allow(get('deal'+rung),W.frame.rungs[rung]);
      const need=W.frame.requires(W.frame.finished(W.stageNames[n]));
      allow(get('threshold'+rung),rung==='tour'?need+W.frame.dot+W.frame.tourGoal(W.number(view(run.company).forecasts.tour.requirement)):need);
    }
  }
  if(run?.company?.schools && !drawer && !get('house').hidden && !get('cover').hidden){
    const o=run.company.cover;
    if(o)allow(get('cover'),W.passage.cover+W.frame.dot+W.helpers[o.job-1].split(' ').at(-1));
  }
  return parts?{...page,parts}:page;
}
function forbidden(page,met,reached) {
  let all=[...page.parts,...page.spoken].join('\n');
  all=all.replace(/^0 echoes$|^echoes$/gm,'');
  // Only the columns and operators in the required receipt are allowed before flow.
  if(met.includes('result'))all=all.replace(/^(?:\d+ grade × \d+ listeners(?: × \d+(?:\.5)? Prop levels \+ 1)? = \d+ echoes(?: · Step (?:10|[1-9]) of 10 · (?:Score \d+ for the next grade|Top grade!))?|×)$/gm,'echoes');
  if(met.includes('tourChoice'))all=all.replaceAll('Night watchman','');
  all=all.replaceAll('A watchman joins after your first tour.','');
  if(reached>=2)all=all.replaceAll(W.partLock[2],'').replaceAll(W.partGoal[1],'').replace(/(echoes to )Tour\b/g,'$1');
  if(reached>=3)all=all.replaceAll(W.partLock[3],'').replaceAll(W.partGoal[2],'').replace(/(echoes to )School\b/g,'$1');
  if(met.includes('trick'))all=all.replaceAll(W.introAids.trick,'');
  // The narrative uses the ordinary nouns bird and thread before those
  // controls exist. Exempt only the exact published sentences.
  for(const [id,lines] of Object.entries(W.beats)){
    const part=W.stageNames.findIndex(n=>n.toLowerCase()===id)+1;
    if(part?part<=reached:id.startsWith('helper')?Number(id.slice(6))<=reached:met.includes('forecast'))
      for(const line of lines)all=all.replaceAll(line,'');
  }
  if(met.includes('encore'))all=all.replaceAll(W.introduces.tour,'');
  if(met.includes('tour'))all=all.replaceAll(W.introduces.school,'');
  if (met.includes('forecast')) all=all.replaceAll(W.newBird,'');
  if (met.includes('trick')) all=all.replaceAll(W.purpose.trick,'');
  return guards.filter(([key,re])=>(typeof key==='number' ? reached<key : !met.includes(key)) && re.test(all));
}
const controls = {stars:'stars',curtain:'forecast',playNext:'production',moonTale:'retake',partTitle:'bird',begin:'moon', fresh:'return', settings:'moon', perform:'production', retake:'retake',
  challenge:'hard',trick:'trick',threadButton:'thread',assign:'compare',cancel:'compare',
  wicks:'wick',cloth:'cloth',seats:'seats',auto:'buyer',nell:'copy',
  encore:'forecast',tour:'tourChoice',school:'class',open:'open',planOrder:'orders',
  loft:'tour',square:'tour',go:'result',retry:'result',bank:'windows',
  ...Object.fromEntries(Object.keys(W.rig).map(k=>[k,k]))};
function early(buttons,known) { return buttons.filter(id=>controls[id]&&!known.has(controls[id])); }
const baseline=[[16,34],[65,100],[17,45],[17,45],[58,101],[68,125],[57,98],[17,45],[58,103],[58,123]];
const stamp=t=>Math.floor(t/3600)+':'+String(Math.floor(t/60)%60).padStart(2,'0');
export async function disclosure(minutes=120, fast=false) {
  const house=budget(), lessons=schedule();
  const {measure,maxima}=observeLoad(), seen={}, samples={}, errors={}, echoes=[], strips={};
  let t=0, solo=true, first=false, hired, share, active='', previousRest=0, previousClick=-1;
  const known=new Set(), turns=[], guests=[], starts=[], moments=[];
  let uses=0;
  // Use actual button dispatch as the oracle, independent of eligibility and persisted flags.
  const gestures=new Set(), observed=new WeakSet(), resumes=new Map();
  let slots,footer,injected=false;
  const fixed=['curtain','stars','library','settings'];
  function watchInput(get) {
    get('unfold').addEventListener('click',()=>{
      const id=get('unfold').dataset.page;
      assert.ok(active===id && !known.has(id),'unannounced or duplicate '+id);
      known.add(id); turns.push(id);active='';
    });
    for(const id of [...Object.keys(controls),'spot','resume','close','reset']) {
      if(!get(id)) continue;
      get(id).addEventListener('click',()=>uses++);
    }
    get('stage').addEventListener('pointerup',()=>uses++);
  }
  function fault(label,details) {
    if (!errors[label]) console.error('FAIL',label,stamp(t),JSON.stringify(details));
    errors[label]??=stamp(t);
  }
  // A take may run for minutes without a write. Inspect current progress
  // and request the serialised checkpoint only at a disclosure boundary.
  watch((get,labels,_stored,run,snapshot)=>{
    if(!t) watchInput(get);
    for (const child of get('pupils').children) if(!observed.has(child)) {
      observed.add(child);
      child.addEventListener('pointerup',()=>uses++);
      child.addEventListener('keydown',()=>uses++);
    }
    const d=get('stage').dataset, met=d.met.split(' ').filter(Boolean), now=stamp(t);
    if(d.moment && (d.moment!==moments.at(-1)?.id || +d.momentAt!==moments.at(-1)?.tick)){
      const tick=+d.momentAt;
      assert.ok(!moments.length || tick-moments.at(-1).tick>=20*60,JSON.stringify([moments.at(-1),d.moment,tick]));
      assert.doesNotMatch(d.moment,/^face|^counter|^flow/);
      moments.push({id:d.moment,tick,play:stamp(tick),walk:now});
    }
    if(get('scene').open){
      const script=Object.values(W.chapters).find(([title])=>title===get('sceneName').textContent);
      const line=get('sceneLine').textContent;
      if(get('sceneName').textContent===W.frame.opening && !script?.slice(1).includes(line)){
        assert.equal(get('scene').dataset.chapter,'open');
        assert.match(line,[
          /sparks · ~[0-9.]+.*a show at (?:[0-9]+\/100|a fair telling)$/,
          /sparks? · (needs|next at) .*record.*all parts ×[0-9.]+ for good$/,
          /^Spend this part’s .* echo(?:es)? and .* sparks?\. Props stay.$/
        ][Number(get('scene').dataset.panel)]);
      }else assert.ok(script?.slice(1).includes(line));
      return;
    }
    const page=measure(get,labels);
    house.page(get,labels,page);
    if(minutes>=16)lessons.observe(t,get,labels,page);
    for (const id of met) if(id!=='bought' && !known.has(id)) {
      assert.ok(cards[id]);
      if (id.startsWith('face')) guests.push(id);
      known.add(id); turns.push(id);
    }
    if (run && !get('paper').hidden && run.unlocked) assert.equal(new Set(run.unlocked).size,run.unlocked.length);
    if (t===0) {
      assert.ok(!get('begin').hidden && !get('title').hidden && get('paper').hidden && !get('theatre').inert);
      assert.ok(forbidden({...page,spoken:['×2']},[],1).some(([key])=>key==='flow'));
      assert.deepEqual(early(['trick','school'],known),['trick','school']);
    }
    if (!get('card').hidden && t<54000) {
      const limit=first && now!==seen.result?20:12;
      if (page.core>limit) fault('result'+limit,page.parts);
    }
    if (t<54000 && get('house').hidden) {
      for (const [label,cap] of Object.entries({frame:10,teaching:18,trade:28,reason:16,receipt:5,beat:3,navigation:2,graph:12,goal:9,join:8,formula:20,story:10,lesson:12}))
        if(page.extras[label]>cap) fault(label,page.parts);
    }
    const reached=Math.max(1,...W.stageNames.map((name,i)=>known.has(name.toLowerCase())?i+1:0));
    const extra=early(page.buttons,known);
    if(extra.length) fault('controls',extra);
    assert.deepEqual(met.filter(k=>k!=='bought'),turns,'out-of-order unlock at '+now);
    if(!get('unfold').hidden) {
      const id=get('unfold').dataset.page, {reason,rest}=get('paper').dataset;
      if(!active) {
        assert.ok(!known.has(id) && cards[id] && +rest>previousRest, id);
        assert.ok(uses>previousClick,'two cards at one rest '+id);
        previousRest=+rest;
        previousClick=uses;
        active=id;
        starts.push([now,id]);
        if(id.startsWith('face')) guests.push(id);
        if(run?.screen==='play' && run.mode!=='learn') {
          const scene=unpack(JSON.parse(snapshot())).scene;
          assert.ok(reason==='ready' && !scene.t || reason==='result' && scene.phase==='score',id+' interrupted '+run.mode);
        }
        assert.ok(['arrival','lesson','ready','result','house','ticket','curtain','handoff','purchase','choice','rig','class','record'].includes(reason),reason);
        if(reason==='result') assert.ok(run.screen==='result' || unpack(JSON.parse(snapshot())).scene.phase==='score');
        if(reason==='house') assert.equal(run.screen,'house');
        if(reason==='lesson') assert.equal(run.mode,'learn');
      }
      assert.equal(id,active);
      assert.ok(get('spot').hidden && get('card').hidden && get('house').hidden && get('thread').hidden);
      assert.equal(get('prize').textContent,cards[id].name);
      assert.equal(get('what').textContent,cards[id].line??cards[id].what);
      assert.ok(get('theatre').inert);
      if(!t) {
        assert.deepEqual(early(['trick','school'],known),['trick','school']);
        assert.ok(forbidden(readPage(get,['Tour']),met,reached).length);
        assert.ok(forbidden({...page,spoken:['Bird']},met,reached).length);
      }
      t++;
      return;
    }
    if(!get('spot').hidden) {
      assert.ok(known.has(d.prompt)&&!get('guideHand').hidden && get('theatre').inert);
      if(!gestures.has(d.prompt) && ['face1','flow','bird_breeze','specialty'].includes(d.prompt)) {
        const raw=snapshot(), body=unpack(JSON.parse(raw));
        assert.equal(body.run.fold.phase,'use');
        assert.equal(body.run.fold.id,d.prompt);
        resumes.set(d.prompt,new Map([[key,raw],]));
      }
      gestures.add(d.prompt);
    }
    if(!get('splice').hidden) {
      assert.ok(known.has(d.prompt) && d.prompt.includes('_'));
      assert.doesNotMatch(get('cue').textContent,/undefined|NaN/);
    }
    if(get('drawer').open && !get('ladder').hidden){
      const name=get('ladder').dataset.target;
      assert.ok(known.has({encore:'forecast',tour:'tourChoice',school:'class'}[name]),name);
    }
    if(!get('payoff').hidden) assert.ok(known.has('copy'));
    if(!get('card').hidden) assert.ok(known.has('result'));
    if(d.guide && d.motion!=='' && d.job==='moon' && !get('cues').hidden) assert.ok(known.has(motions[+d.motion]));
    if(!get('schoolPanel').hidden && !get('house').hidden) assert.ok(known.has('pupils'));
    if(!get('wallet').hidden){
      footer??=fixed.map(get);
      footer.forEach((el,i)=>{
        assert.equal(el,get(fixed[i]));
        assert.ok(!el.classList.contains('primary'));
      });
      slots??=[...get('wallet').children];
      assert.equal(slots.length,9);
      const revealed=slots.map((slot,i)=>{
        assert.equal(slot,get('wallet').children[i]);
        assert.equal(slot.dataset.slot,['echoes','rate','listeners','applause','bookings','helpers','stars','records','sparks'][i]);
        if(slot.dataset.blank)assert.ok(slot.children.every(c=>!c.textContent));
        return !slot.dataset.blank;
      });
      assert.ok(!revealed[0]||known.has('counter'));
      assert.ok(!revealed[2]||known.has('counter'));
      assert.ok(!revealed[3]||known.has('forecast'));
      assert.ok(!revealed[4]||known.has('tourChoice'));
      assert.ok(!revealed[5]||known.has('pupils'));
      assert.ok(!revealed[6]||known.has('stars'));
      assert.ok(!revealed[7]||known.has('open'));
      const marks=get('marks').children.map(m=>m.textContent);
      assert.equal(marks.length,4);
      if(marks[1])assert.ok(known.has('bird'));
      if(marks[2])assert.ok(known.has('pupils'));
      if(marks[3])assert.ok(run.company.auto.encore);
      if(!get('library').hidden)assert.ok(run?.chapters.length);
      if(!get('house').hidden)assert.equal(!get('stock').hidden,get('house').dataset.page==='stage'&&known.has('wick'));
    }
    for(const [key,re] of forbidden(previews(page,get,run),met,reached)) {
      if(!errors[key]) fault(key,[...page.parts,...page.spoken].filter(x=>re.test(x)));
    }
    if (!injected) {
      injected=true;
      const button=get('begin'), label=button.textContent, was=button.hidden, parent=get('title').hidden;
      button.hidden=get('title').hidden=false;
      button.textContent='School';
      assert.ok(forbidden(readPage(get,[]),met,reached).length);
      button.textContent=label; button.hidden=was;get('title').hidden=parent;
      assert.ok(forbidden(readPage(get,['Tour']),met,reached).length);
      assert.ok(forbidden({...page,spoken:['Bird']},met,reached).length);
    }
    for(const k of met) if(k) seen[k]??=now;
    if(!get('card').hidden && !first) { first=true; seen.result=now; }
    if(first && get('card').hidden) solo=false;
    if(d.scene==='title') {
      assert.deepEqual(page.buttons,['begin','settings']);
      assert.ok(get('marks').hidden && get('house').hidden && get('begin').classList.contains('primary'));
      assert.deepEqual([get('lead').textContent,get('last').textContent].join(' '),W.title);
      assert.ok(get('place').textContent && get('settingsWord').textContent===W.settings && page.words-1<=15 && page.items-1<=6 && !get('wallet').getAttribute('aria-label'));
    }
    // Count the mandatory three lesson lines separately. Measure the
    // controls and instruments against their original limits.
    let lines=0,words=0;
    if(!get('coach').hidden){
      for(const [id,budget] of [['beatStory',14],['actionCue',16],['scoreRule',12],['showFlight',2],['skip',2],['padKey',12]]){
        const el=get(id);if(el.hidden)continue;
        const n=el.textContent.match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)?.length??0;
        assert.ok(n>0 && n<=budget,id+' '+el.textContent);
        words+=n;lines++;
      }
    }
    if(solo && !first && d.scene!=='title' && (page.n-lines-Number(!get('pauseTake').hidden)>5 || page.words-words>10)) fault('first',page.parts);
    if(t<18000 && get('card').hidden && get('house').hidden && d.scene!=='replay' && (page.items-lines>9 || page.core-words>20)) fault('five',page.parts);
    if(d.echo && echoes.length < +d.echo) {
      assert.ok(+d.echo>echoes.length);
      while(echoes.length+1<+d.echo) echoes.push({n:echoes.length+1,when:now,seen:'same payment'});
      const n=+d.echo, next=gifts.findIndex(x=>x>=n);
      echoes.push({n,when:now,seen:'credited',gain:gifts[next]===n?W.gifts[next]:W.gifts[next]+' in '+(gifts[next]-n)});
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
  // Catch an immediate purchase before the next animation frame.
  watchPress(get=>lessons.shop(t,get));
  try { result=await newcomer(false,12,fast?strong:undefined,fast,minutes); } finally { watch(null);watchPress(null); }
  console.table(moments);
  if(minutes>=120)assert.ok(moments.length>=5);
  if(minutes>=16)lessons.verify();
  console.table(starts.slice(0,12));
  if(!fast) console.table(baseline.slice(0,minutes).map(([n,w],i)=>({minute:i+1,before:n+'/'+w,now:maxima[i].elements+'/'+maxima[i].words})));
  console.table(echoes);
  console.log('Reveal',seen,'Thread',strips,'Nell vs best',samples,'Personal share',share);
  if(minutes>=10 || fast) assert.equal(echoes.length,19);
  if(minutes>=120) console.log('Page milestones',Object.fromEntries(Object.entries(result.times).map(([k,v])=>[k,stamp(v)])));
  if(minutes>=120) {
    console.log(result.row.check);
    assert.deepEqual(guests,W.guests.map((_,i)=>'face'+(i+1)));
    for (const k of [...guests,'groups','crowd','bird_breeze','bird_beat','bite_drop','bite_swing','lamp_give','lamp_side']) {
      assert.ok(known.has(k),k);
      assert.ok(!gestures.has(k),'gratuitous gesture '+k);
      assert.equal(turns.filter(id=>id===k).length,1);
    }
    for(const [a,b] of [['counter','wick'],['wick','copy'],['copy','forecast'],['counter','stars'],['stars','bird'],['bird','pupils']])assert.ok(turns.indexOf(a)>=0 && turns.indexOf(a)<turns.indexOf(b),a+' before '+b);
    assert.ok(known.has('opening') && result.times.lamp_take);
    assert.equal(resumes.size,0);
    console.log('PASS guests, links, specialty without forced gestures');
    assert.ok(result.ok,JSON.stringify({...result.row,bonus:result.row.bonus.slice(0,100)}));
  }
  const forced=result.cards.filter(([t])=>t<54000);
  assert.ok(forced.filter(([t])=>t<6000).length<=2);
  for(let i=1;i<forced.length;i++) assert.ok(forced[i][0]-forced[i-1][0]>=3600,JSON.stringify(forced));
  assert.deepEqual(errors,{});
  if(minutes>=120) assert.ok(t>=432000 && share>0 && share<1);
  if(minutes>=120) house.reportWalk(fast?'Strong':'Newcomer');
  console.log('PASS disclosure through',minutes,'minutes at 60 Hz');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await disclosure(Number(process.argv[2])||120, process.argv.includes('--fast'));

// Independent thresholds. For each entry, the action immediately before
// the threshold must leave the aid locked, even in an old, rich company.
import {disclosureTest} from './teaching-check.mjs';
disclosureTest();
import {aids as unlocks} from './guide.js';
function aidDisclosure(){
  const rows={
    pay:['receipts',3],pace:['shows',2],recovery:['manual.encore',1],
    buyer:['company.bands.0',1],trick:['company.encores',1],watch:['company.tours',1],
    verdict:['receipts',1],timing:['shows',1],pupils:['company.schools',1],
    compare:['company.jobs.0.takes.length',2],sections:['company.job',8],
    repeatencore:['manual.encore',1],repeattour:['manual.tour',1],repeatschool:['manual.school',3],repeatopen:['manualOpen.1',3]
  };
  assert.deepEqual(Object.keys(rows).sort(),Object.keys(unlocks).sort());
  for(const [id,[path,required]] of Object.entries(rows)){
    const run={job:1,manualOpen:{1:3},rounds:5,buys:3,shows:2,receipts:5,manual:{encore:1,tour:1,school:1,open:1},
      company:{encores:1,completed:8,job:8,choices:3,tours:1,schools:1,bands:[1],auto:{},jobs:[{takes:[{},{}]}]}};
    const pieces=path.split('.'), field=pieces.pop(), object=pieces.reduce((o,k)=>o[k],run);
    object[field]=required-1;
    assert.equal(unlocks[id](run),false,'too early: '+id);
    object[field]=required;
    assert.ok(unlocks[id](run) && W.introAids[id],id);
    assert.deepEqual(run.company.auto,{});
    if(id==='repeatencore'){
      // Waiting for an uninstalled third part must not block the one- and
      // two-part fallback hosts. Keep the manual Bow on every build.
      for(const count of [1,2,3]){
        Object.assign(run.company,{solo:count===1,pair:count===2,completed:count,encores:1});
        run.manual.encore=0;
        assert.equal(unlocks[id](run),false);
        run.manual.encore=1;
        assert.ok(unlocks[id](run) && unlocks.trick(run));
        run.company.completed=count-1;
        assert.equal(unlocks[id](run),false);
      }
    }
    if(id==='buyer'){run.company.bands=[0];assert.ok(!unlocks[id](run));}

  }
  console.log('PASS',Object.keys(rows).length,'aid gates with negative controls');
}
aidDisclosure();
