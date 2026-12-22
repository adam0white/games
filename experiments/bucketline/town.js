import { utcDay } from '../kit/daily.js';
import { names } from './people.js';
import { colors } from './village.js';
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

export function changes(t,lang,result) {
  const el=$('changes');
  el.replaceChildren();
  el.hidden=!result;
  if (!result) return;
  add(el,'b',t('villageChanges'));
  for (const [i,events] of result.facts.entries()) {
    const lines=[];
    for (const key of ['home','goat','scorch','shed','kept','broken','override','rescue','collapse']) {
      if (events[key]) lines.push(fact(t,key)+(events[key]>1?' ×'+events[key]:''));
    }
    if (result.delta[i]) lines.push(signed(result.delta[i]));
    if (result.newStories.includes(i)) lines.push(t('newStory'));
    if (lines.length) add(el,'p',names[i]+' · '+lines.join(' · '));
  }
  if (el.children.length===1) {
    const count=result.facts.filter(f=>f.safe).length;
    const i=result.facts.findIndex(f=>f.barrel || f.spare);
    add(el,'p',t('hitSafe')+' ×'+count);
    if (i>=0) add(el,'p',names[i]+' · '+fact(t,result.facts[i].barrel?'barrel':'spare'));
  }
  for (const id of result.goals) add(el,'p','★ '+goals[id][lang==='tr'?1:0]);
}

export function showTown({t,lang,d,v,tab,dry,board,buttonText,select,buy,over,survived}) {
  const tr=lang==='tr'?1:0, l=d.ledger;
  text('title',dry?t('season'):t('town'));
  text('eyebrow',rank(l)[1+tr]+' · '+l.goals.length+'/'+Object.keys(goals).length);
  text('budget',over?t('seasonEnd'):t('nights',{n:v.evenings}));
  text('switchMode',t(dry?'town':'season'));
  $('seasonInfo').hidden=!dry;
  if (dry) text('seasonInfo',t('survived',{n:survived,best:l.dryBest})+' · '+t('dryRule'));
  text('continue',buttonText);
  text('dailyRecord',dailyRecord(t,d));
  const lead=firstWatch(board.seed);
  text('nextWatch',over ? '' : [board.turn?'':t('watchRule',{name:names[lead],n:board.trust[lead]}),
    bonuses(t,board)].filter(Boolean).join(' · '));
  const panel=$('panel');
  panel.setAttribute('aria-label',sites.includes(tab)?names[tab]:t(tab));
  panel.replaceChildren();
  $('tabs').replaceChildren();
  for (const id of ['people','works','ledger']) {
    const b=button($('tabs'),'tab'+id,t(id),()=>select(id));
    b.setAttribute('aria-pressed',String(tab===id || (id==='people' && sites.includes(tab))));
  }
  function action(id,i) {
    const b=button(panel,'do'+id,t(id),()=>buy(id,i));
    if (i!==undefined) b.setAttribute('aria-label',t(id)+' · '+names[i]);
    b.disabled=over || !allowed(v,id,i);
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
      b.style.setProperty('--coat',colors[i]);
      add(b,'b',names[i]);
      const line=p.last ? memories[p.last][tr] : '—';
      const detail=add(b,'span',line);
      const tags=[];
      if (v.favours.includes(i)) tags.push(t('favour'));
      if (v.covers.includes(i)) tags.push(t('cover'));
      if (v.debt.includes(i)) tags.push(t('hurt'));
      if (v.restored.includes(i)) tags.push(t('restored'));
      if (p.damage.length) tags.push(t('repairs'));
      if (i===lead && !over && !board.turn) tags.push(t('watchName'));
      if (tags.length) add(detail,'small',tags.join(' · '));
      add(b,'em',p.standing+'/4');
      b.setAttribute('aria-label',[names[i],line,t('standing',{n:p.standing}),...tags].join(' · '));
    }
  } else if (tab==='works') {
    add(panel,'p',t('permanent'));
    if (!dry) add(panel,'p',t('gearRule'));
    if (!v.workEligible) add(panel,'p',t('winFirst'));
    for (const id of ['drill',...works]) {
      const b=action(id);
      const done=id==='drill'?v.drill:v.works.includes(id);
      b.textContent=t(id)+' · '+(done?'✓':price(id)===1?t('once'):t('cost',{n:price(id)}));
      add(b,'span',t(id+'Effect'));
      if (done) b.className='built';
    }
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
      const pages=stories[i].filter(([id],k)=>id?l.book[i].includes(id):k<l.visits[i]);
      if (!pages.length) continue;
      const details=add(panel,'details','');
      add(details,'summary',names[i]+' · '+pages.length+'/4');
      for (const row of pages) add(details,'p',row[tr+1]).className='story';
    }
  } else {
    const p=v.people[tab];
    add(panel,'h2',names[tab]+' · '+t('standing',{n:p.standing}));
    if (p.last) add(panel,'p',memories[p.last][tr]);
    if (v.helpers.includes(tab)) {
      action('thanks',tab);
      add(panel,'p',t(v.debt.includes(tab)?'thanksEffect':'noEffect'));
    }
    if (v.restored.includes(tab)) add(panel,'p',t('restored'));
    if (v.favours.includes(tab)) add(panel,'p',t('favour'));
    if (v.covers.includes(tab)) add(panel,'p',t('cover'));
    if (p.damage.length) action('rebuild',tab);
    action('sit',tab);
    const pages=chapters(p,tab);
    add(panel,'h3',t('stories')+' · '+pages.length+'/4');
    for (const row of pages) add(panel,'p',row[tr+1]).className='story';
    const trigger=stories[tab].find(([key])=>key)[0];
    if (!p.events[trigger]) add(panel,'p',t('eventHint')+' · '+fact(t,trigger));
    const past=Object.entries(p.events).filter(([k])=>Object.hasOwn(memories,k)).map(([k,n])=>fact(t,k)+' ×'+n);
    if (past.length) {
      add(panel,'h3',t('history'));
      add(panel,'p',past.join(' · '));
    }
  }
}
