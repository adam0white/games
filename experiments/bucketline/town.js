import { utcDay } from '../kit/daily.js';
import { names } from './people.js';
import { face } from './faces.js';
import { memoryMood } from './moments.js';
import { works, sites, firstWatch } from './sim.js';
import { allowed, price, chapters } from './community.js';
import { memories, stories } from './stories.js';
import { goals, rank, streak } from './ledger.js';
import { label } from './words.js';

const $=id=>document.getElementById(id);
const text=(id,value)=>$(id).textContent=value;
function add(parent,tag,content) {
  const el=document.createElement(tag);
  el.textContent=content;
  parent.append(el);
  return el;
}
function button(parent,id,content,fn) {
  const b=add(parent,'button',content);
  b.id=id;
  b.onclick=fn;
  return b;
}
const signed=n=>n>0?'+'+n:String(n);
const fact=(t,id)=>label(t,'hit',id);
export function dailyRecord(t,d) {
  const today=utcDay(), {current,best}=streak(d.ledger,today);
  return t('dailyStats',{n:current,best,points:d.best[today]??'—'});
}
export function bonuses(t,s) {
  if (!s.prep) return '';
  return [s.tool!=='plain'?t(s.tool):'',...s.prep.works.map(w=>t(w)),...(s.favours??[]).map(i=>names[i]+' · '+t('favour')),
    ...(s.prep.covers??[]).map(i=>names[i]+' · '+t('cover')),s.prep.drill?t('drill')+(s.drilled?' ✓':''):''].filter(Boolean).join(' · ');
}

function collected(l,i) {
  return stories[i].filter(([id],k)=>id?l.book[i].includes(id):k<l.visits[i]);
}
export function snapshot(l) {
  return {rank:rank(l)[0],goals:l.goals.slice(),pending:l.pending.slice(),pages:sites.map(i=>collected(l,i))};
}
function story(el,i,line,heading='',mood='calm') {
  const card=add(el,'div','');
  card.className='story';
  card.append(face(i,mood,44));
  const body=add(card,'div','');
  if (heading) add(body,'b',heading);
  add(body,'p',line);
}
export function achievements(id,t,lang,before,l) {
  const el=$(id), tr=Number(lang==='tr');
  el.replaceChildren();
  if (!before) return;
  if (rank(l)[0]>before.rank) add(el,'h3',t('rankUp',{name:rank(l)[1+tr]})).className='promotion';
  for (const key of l.goals) if (!before.goals.includes(key))
    add(el,'p','★ '+t('ledger')+' · '+goals[key][tr]).className='badge';
  for (const key of l.pending) if (!before.pending.includes(key))
    add(el,'p','☆ '+goals[key][tr]+' · '+t('banked'));
  for (const i of sites) for (const row of collected(l,i)) {
    if (!before.pages[i].includes(row))
      story(el,i,row[tr+1],names[i]+' · '+t('newStory'),memoryMood({last:row[0]}));
  }
}

export function changes(t,result,{moods,beats}) {
  const el=$('changes');
  el.replaceChildren();
  el.hidden=!result;
  if (!result) return;
  add(el,'b',t('villageChanges'));
  for (const beat of beats) add(el,'p',beat.text).className='dispatch';
  for (const [i,events] of result.facts.entries()) {
    const lines=[];
    for (const key of ['home','goat','scorch','shed','kept','broken','override','rescue','collapse']) {
      if (events[key]) lines.push(fact(t,key)+(events[key]>1?' ×'+events[key]:''));
    }
    if (result.delta[i]) lines.push(signed(result.delta[i]));
    if (!lines.length) {
      const key=['spare','barrel','river','watchRoof','screen','pump','line','safe'].find(k=>events[k]);
      if (key) lines.push(fact(t,key));
    }
    const row=add(el,'div','');
    row.append(face(i,moods[i]));
    add(row,'b',names[i]);
    add(row,'span',lines.join(' · '));
  }
}

const icons={
  well:'M4 14L20 4L36 14ZM9 14V27M31 14V27M20 14V21M16 20H24V26H16ZM5 27H35V36H5ZM5 31H35M14 27V31M25 31V36',
  tower:'M6 14L20 3L34 14ZM9 14H31V22H9ZM16 14V22M24 14V22M12 22L8 36M28 22L32 36M12 22L32 36M28 22L8 36M5 36H35',
  bell:'M17 8V6A3 3 0 0 1 23 6V8M6 30C14 25 4 8 20 8S26 25 34 30ZM16 30A4 5 0 0 0 24 30M4 12L2 17M36 12L38 17',
};
function workIcon(id) {
  const icon=document.createElement('i');
  icon.setAttribute('aria-hidden','true');
  icon.innerHTML='<svg width="40" height="40" viewBox="0 0 40 40" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[id]+'"/></svg>';
  return icon;
}
export function showTown({t,lang,d,v,tab,dry,board,buttonText,select,buy,pending,over,survived}) {
  const tr=lang==='tr'?1:0, l=d.ledger;
  document.title=t('title');
  text('title',dry?t('season'):t('town'));
  text('eyebrow',rank(l)[1+tr]+' · '+l.goals.length+'/'+Object.keys(goals).length);
  text('budget',over?t('seasonEnd'):t('nights',{n:v.evenings}));
  text('switchMode',t(dry?'town':'season'));
  $('seasonInfo').hidden=!dry;
  if (dry) text('seasonInfo',t('survived',{n:survived,best:l.dryBest})+' · '+t('dryRule'));
  text('continue',buttonText);
  text('dailyRecord',dailyRecord(t,d));
  const lead=firstWatch(board.seed);
  text('nextWatch',over ? '' : [pending?t('queued'):'',board.turn?'':t('watchRule',{name:names[lead],n:board.trust[lead]}),
    bonuses(t,board)].filter(Boolean).join(' · '));
  const panel=$('panel');
  panel.setAttribute('aria-label',sites.includes(tab)?names[tab]:t(tab));
  panel.replaceChildren();
  $('tabs').replaceChildren();
  for (const id of ['people','works','ledger']) {
    const b=button($('tabs'),'tab'+id,t(id),()=>select(id));
    b.setAttribute('aria-pressed',String(tab===id || (id==='people' && sites.includes(tab))));
  }
  const legacy=dry && d.dry && d.dry.v!==2;
  const memory=(p,i)=>p.last?memories[p.last][tr]:t('intro'+i);
  function action(id,i,parent=panel) {
    const b=button(parent,'do'+id,t(id),()=>buy(id,i));
    if (i!==undefined) {
      b.textContent=id==='thanks'?t(id):t(id+'Title')+' · '+t('once');
      let effect=id;
      if (id==='thanks') effect=v.debt.includes(i)?'thanksEffect':'noEffect';
      if (legacy) effect=id==='rebuild'?'oldRepair':'oldVisit';
      add(b,'span',t(effect));
      b.className='choice';
    }
    b.disabled=over || !allowed(v,id,i,legacy);
    return b;
  }
  if (tab==='people') {
    if (!over && (v.evenings || v.helpers.length)) {
      const hints=[v.evenings?t('tonight'):'',v.helpers.length?t('freeThanks'):''];
      add(panel,'p',hints.join(' ').trim());
    }
    for (const [i,p] of v.people.entries()) {
      const b=button(panel,'neighbour'+i,'',()=>select(i));
      b.className='neighbour';
      b.append(face(i,memoryMood(p),36));
      const detail=add(b,'div',''), title=add(detail,'b',names[i]);
      const line=memory(p,i);
      add(detail,'span',line);
      const tags=[];
      if (v.favours.includes(i)) tags.push(t('favour'));
      if (v.covers.includes(i)) tags.push(t('cover'));
      if (v.debt.includes(i)) tags.push(t('hurt'));
      if (v.restored.includes(i)) tags.push(t('restored'));
      if (p.damage.length) tags.push(t('repairs'));
      if (i===lead && !over && !board.turn) tags.push(t('watchName'));
      if (tags.length) add(title,'small',tags.join(' · '));
      const word=t('standing'+p.standing);
      const level=add(b,'em',word);
      const meter=add(level,'meter','');
      meter.max=4;
      meter.value=p.standing;
      meter.setAttribute('aria-hidden','true');
      b.setAttribute('aria-label',[names[i],line,word,t('standing',{n:p.standing}),...tags].join(' · '));
    }
  } else if (tab==='works') {
    const drill=action('drill');
    drill.textContent=t('drill')+' · '+(v.drill?'✓':t('once'));
    add(drill,'span',t('drillEffect'));
    if (v.drill) drill.className='built';
    const row=add(panel,'div','');
    row.className='works';
    for (const id of works) {
      const b=action(id,undefined,row), done=v.works.includes(id);
      const active=!pending && !over && board.prep?.works.includes(id);
      b.textContent='';
      b.append(workIcon(id));
      add(b,'b',t(id));
      add(b,'small',done?'✓ '+t(active?'activeWork':'waitingWork'):t('cost',{n:price(id)}));
      add(b,'span',t(id+'Effect'));
      if (done) b.className='built';
    }
    if (!v.workEligible) add(panel,'p',t('winFirst'));
    add(panel,'p',t('permanent'));
    if (!dry) add(panel,'p',t('gearRule'));
  } else if (tab==='ledger') {
    add(panel,'p',t('chapterRule'));
    for (const [id,copy] of Object.entries(goals)) {
      const won=l.goals.includes(id);
      const row=add(panel,'p',(won?'★ ':'☆ ')+copy[tr]);
      row.className=won?'built':'';
      const status=add(row,'span',t(won?'known':l.pending.includes(id)?'banked':'pending'));
      if (!l.pending.includes(id)) status.className='sr';
    }
    // The ledger keeps pages from past seasons even after a new village starts.
    add(panel,'h3',t('collection'));
    for (const i of sites) {
      const pages=collected(l,i);
      if (!pages.length) continue;
      const details=add(panel,'details','');
      add(details,'summary',names[i]+' · '+pages.length+'/4');
      for (const row of pages) story(details,i,row[tr+1],'',memoryMood({last:row[0]}));
    }
  } else {
    const p=v.people[tab];
    const portrait=add(panel,'div','');
    portrait.className='profile';
    portrait.append(face(tab,memoryMood(p),96));
    const detail=add(portrait,'div','');
    add(detail,'h2',names[tab]+' · '+t('standing',{n:p.standing}));
    add(detail,'p',memory(p,tab));
    if (v.helpers.includes(tab)) action('thanks',tab);
    if (v.restored.includes(tab)) add(panel,'p',t('restored'));
    if (v.favours.includes(tab)) add(panel,'p',t('favour'));
    if (v.covers.includes(tab)) add(panel,'p',t('cover'));
    if (p.damage.length) action('rebuild',tab);
    action('sit',tab);
    const pages=chapters(p,tab);
    add(panel,'h3',t('stories')+' · '+pages.length+'/4');
    for (const row of pages) story(panel,tab,row[tr+1],'',memoryMood({last:row[0]}));
    const trigger=stories[tab].find(([key])=>key)[0];
    if (!p.events[trigger]) add(panel,'p',t('eventHint')+' · '+fact(t,trigger));
    const past=Object.entries(p.events).filter(([k])=>Object.hasOwn(memories,k)).map(([k,n])=>fact(t,k)+' ×'+n);
    if (past.length) {
      add(panel,'h3',t('history'));
      add(panel,'p',past.join(' · '));
    }
  }
}
