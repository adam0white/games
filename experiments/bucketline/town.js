import { utcDay } from '../kit/daily.js';
import { face } from './faces.js';
import { memoryMood } from './moments.js';
import { works, sites, firstWatch, burning, replay } from './sim.js';
import { allowed, spend, price, report, chapters, EVENINGS, MAX, NEUTRAL } from './community.js';
import { memories, stories } from './stories.js';
import { goals, rank, streak } from './ledger.js';
import { mission } from './campaign.js';
import { label, shown as names } from './words.js';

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
const signed=n=>n>0?'+'+n:'−'+-n;
// What a building or a drill is called once it is there.
const builtName=(t,id)=>t(id+'Built');
const fact=(t,id)=>label(t,'hit',id);
// The save counts visits only up to the three story pages, so name no number
// it cannot know.
const tally=(t,k,n)=>n<2 || k==='sit' && n>2 ? fact(t,k) : t('times',{what:fact(t,k),n});
export function dailyRecord(t,d) {
  const today=utcDay(), {current,best}=streak(d.ledger,today);
  return t('dailyStats',{n:current,best,points:d.best[today]??'—'});
}
// The menu says it only once there is a run to keep.
export function dailyShort(t,d) {
  const today=utcDay(), {current}=streak(d.ledger,today), points=d.best[today];
  return [current>1?t('dailyRun',{n:current}):'',points?t('dailyBest',{n:points}):''].filter(Boolean).join(' ');
}
export function bonuses(t,s) {
  if (!s.prep) return '';
  return [s.tool!=='plain'?t(s.tool):'',...s.prep.works.map(w=>builtName(t,w)),...(s.favours??[]).map(i=>names[i]+': '+t('favour')),
    ...(s.prep.covers??[]).map(i=>names[i]+': '+t('cover')),s.prep.drill?builtName(t,'drill')+(s.drilled?' ✓':''):''].filter(Boolean).join(' · ');
}

// Evenings a new fire would skip that could still help. A visit that only
// switches off a building ready for that fire does not count.
export function wasted(v,tool='plain') {
  if (!v.works.length || tool!=='plain' || works.some(id=>allowed(v,id))) return v.evenings;
  const used=v.favours.length+v.covers.length+Number(v.drill);
  return Math.min(v.evenings,Math.max(0,EVENINGS-1-used));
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
    add(el,'p','★ '+t('badge')+' · '+goals[key][tr]+(before.pending.includes(key)?' · '+t('earlier'):'')).className='badge';
  for (const key of l.pending) if (!before.pending.includes(key))
    add(el,'p','☆ '+goals[key][tr]+' · '+t('banked'));
  for (const i of sites) for (const row of collected(l,i)) {
    if (!before.pages[i].includes(row))
      story(el,i,row[tr+1],names[i]+' · '+t('newStory'),memoryMood({last:row[0]}));
  }
}

// A daily has no way back to the village, so it only names what was lost.
export function changes(t,result,{moods,beats,fallen},away=false,close=true) {
  const el=$('changes');
  el.replaceChildren();
  el.hidden=!result;
  if (!result) return;
  // A daily names its homes and last turn in lines. The campaign gives each
  // neighbour one row, and only someone whose home, trust or closeness changed.
  if (away && fallen.length) add(el,'p',fallen.length>1
    ? t('lostHomes',{names:fallen.map(i=>names[i]).join(', ')})
    : t('lostHome',{name:names[fallen[0]]})).className='dispatch';
  if (away) for (const beat of beats) if (!['lostHome','spareGone'].includes(beat.key)) add(el,'p',beat.text).className='dispatch';
  if (away) {
    el.hidden=!el.children.length;
    return;
  }
  for (const [i,events] of result.facts.entries()) {
    const lines=[];
    for (const key of ['home','goat','scorch','shed','kept','broken','override','rescue','collapse']) {
      if (events[key]) lines.push(tally(t,key,events[key]));
    }
    if (close && result.delta[i]) lines.push(t('closer',{n:signed(result.delta[i])}));
    // Tiredness is over by the next fire. Alone it is no news.
    if (!lines.length || lines.length===1 && events.collapse) continue;
    const row=add(el,'div','');
    row.append(face(i,moods[i]));
    add(row,'b',names[i]);
    add(row,'span',lines.join(' · '));
  }
  el.hidden=!el.children.length;
  if (!el.hidden) el.prepend(Object.assign(document.createElement('b'),{textContent:t('villageChanges')}));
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
export function showTown({t,lang,d,v,tab,dry,board,show,select,buy,settled,pending,over,survived,later,before}) {
  const tr=lang==='tr'?1:0, l=d.ledger;
  document.title=t('title');
  text('title',dry?t('season'):t('town'));
  text('eyebrow',tab==='ledger'?rank(l)[1+tr]+' · '+l.goals.length+'/'+Object.keys(goals).length:'');
  text('budget',over?t('seasonEnd'):t('nights',{n:v.evenings}));
  $('budget').hidden=!over && !v.evenings;
  if (!over) for (let i=0;i<v.evenings;i++) add($('budget'),'i','').setAttribute('aria-hidden','true');
  text('switchMode',t(dry?'town':'season'));
  $('switchMode').hidden=!show.dry;
  $('seasonInfo').hidden=!dry;
  if (dry) text('seasonInfo',t('survived',{n:survived,best:l.dryBest})+' · '+t('dryRule'));
  text('dailyRecord',tab==='ledger'?dailyRecord(t,d):'');
  const legacy=dry && d.dry && d.dry.v!==2;
  const lead=firstWatch(board.seed), person=sites.includes(tab);
  // Closeness moves only the starting trust of whoever has first watch. A debt
  // or a thank-you comes after it, and their page explains that one.
  const pull=v.people[lead].standing-NEUTRAL;
  const watchNote=show.watch && !over && !pending && pull && !v.debt.includes(lead) && !v.restored.includes(lead)
    ? t(pull>0?'watchClose':'watchFar',{name:names[lead]}) : '';
  const later1=pending && (v.evenings || v.drill || v.favours.length || v.covers.length);
  const panel=$('panel');
  panel.setAttribute('aria-label',sites.includes(tab)?names[tab]:t(tab));
  panel.replaceChildren();
  $('tabs').replaceChildren();
  $('tabs').hidden=person || !show.works && !show.ledger;
  for (const id of ['people','works','ledger']) {
    if (id!=='people' && !show[id]) continue;
    const b=button($('tabs'),'tab'+id,t(id),()=>select(id));
    b.setAttribute('aria-pressed',String(tab===id || (id==='people' && sites.includes(tab))));
  }
  // The ledger came early, with a badge. Say so until it is opened.
  if (show.early && tab!=='ledger') add($('milestones'),'p',t('newLedger'));
  const memory=(p,i)=>p.last?memories[p.last][tr]:t('intro'+i);
  // One evening spent here leaves too few for a building. Say so first.
  const building=()=>show.works && works.some(id=>allowed(v,id,undefined,legacy));
  // What this evening would change in the fire that comes next.
  function warnings(id,i) {
    if (!later || over || !allowed(v,id,i,legacy)) return [];
    const next=structuredClone(v);
    spend(next,id,i,legacy);
    const then=later(next);
    return [board.prep?.works.length && !then.prep?.works.length && t('displaces'),
      id==='rebuild' && !legacy && burning(then.heat[i]) && t('spareLate')].filter(Boolean);
  }
  // Calling a favour costs the trust that a goal of the next fire asks for.
  // A new player’s first fire hides its goals until it is won.
  const favourGoal=i=>!dry && !pending && !(board.fireId==='buckets' && d.paced===true && !d.fires.buckets) && mission(board.fireId)?.goals.includes('trust:'+i) &&
    !d.fires[board.fireId]?.includes('trust:'+i) ? t('favourGoal',{name:names[i]}) : '';
  // Name only what happened in the fire that cost the trust.
  function hurtWhy(i) {
    const last=dry?settled:d.campaignLast && replay(d.campaignLast);
    if (!last) return '';
    const {broken,override}=report(last).facts[i];
    return broken && override?t('hurtBoth'):broken?t('hurtBroken'):override?t('hurtFavour'):'';
  }
  function action(id,i,parent=panel) {
    const b=button(parent,'do'+id,t(id),()=>buy(id,i));
    b.disabled=over || !allowed(v,id,i,legacy);
    // What a neighbour cannot be offered now is left out. Works and the drill stay, with their price.
    b.hidden=b.disabled && i!==undefined;
    if (i!==undefined) {
      b.textContent=id==='thanks'?t(id):t(id+'Title')+' · '+t('once');
      const lines=[];
      if (id==='thanks') {
        lines.push(t(v.debt.includes(i)?'thanksEffect':'noEffect'));
        if (stories[i].some(([key])=>key==='thanks') && !v.people[i].events.thanks) lines.push(t('thanksStory'));
      } else if (legacy) lines.push(t(id==='rebuild'?'oldRepair':'oldVisit'));
      else {
        lines.push(t(id,{name:names[i]}));
        const gain=Math.min(id==='rebuild'?2:1,MAX-v.people[i].standing);
        if (show.watch && gain) lines.push(t('closer',{n:signed(gain)})+'.');
        if (show.watch && id==='rebuild') lines.push(t('coverRisk'));
        if (id==='sit') lines.push(favourGoal(i));
      }
      lines.push(...warnings(id,i));
      add(b,'span',lines.filter(Boolean).join(' '));
      b.className='choice';
    }
    return b;
  }
  // What needs doing comes first, because a narrow row cuts the end.
  const tagsOf=(p,i)=>[p.damage.length && 'repairs',v.debt.includes(i) && 'hurt',show.watch && i===lead && !over && !pending && 'watchName',
    v.favours.includes(i) && 'favour',v.covers.includes(i) && 'cover',v.restored.includes(i) && 'restored'].filter(Boolean).map(key=>t(key));
  if (tab==='people') {
    // One hint a visit, the one that matters most now.
    const hint=over?'':show.fresh && !dry?show.fresh
      : later1?'queued'
      : !show.trust && v.evenings?'guideTown'
      : !show.trust && !v.people.some(p=>p.last)?'noEvenings'
      : show.trust && v.helpers.length?'freeThanks'
      : show.trust && pending?'trustSaved'
      : show.trust && Object.keys(d.fires).length<6?'trustNext':'';
    if (hint) add(panel,'p',t(hint));
    for (const [i,p] of v.people.entries()) {
      const b=button(panel,'neighbour'+i,'',()=>select(i));
      b.className='neighbour';
      b.append(face(i,memoryMood(p),36));
      const detail=add(b,'div',''), title=add(detail,'b',names[i]);
      const line=memory(p,i);
      add(detail,'span',line);
      const tags=tagsOf(p,i);
      // The visit that explains first watch also shows who has it.
      const mark=show.fresh==='newWatch' && tags.includes(t('watchName'))?t('watchName'):tags[0];
      if (mark) add(title,'small',mark);
      const said=[names[i],line];
      if (show.trust) {
        // Closeness only matters on first watch, so it arrives with it.
        const word=show.watch?t('standing'+p.standing):'', level=add(b,'em','');
        if (!over) add(level,'b','♥ '+board.trust[i]);
        if (word) said.push(word,t('standing',{n:p.standing}));
        if (!over) said.push(t(pending?'savedTrust':'startTrust',{n:board.trust[i]}));
      }
      b.setAttribute('aria-label',[...said,...tags].join(' · '));
    }
  } else if (tab==='works') {
    const on=pending || over || board.tool!=='plain' ? [] : board.prep?.works ?? [];
    if (!over && (v.works.length || pending)) {
      let why=t(v.works.length>1 && on.length===1?'workTurns':'workOn',{name:on.map(id=>builtName(t,id)).join(', ')});
      if (pending) why=t('queued');
      else if (board.tool!=='plain') why=t('workGear',{tool:t(board.tool)});
      else if (!on.length) why=t('workFull');
      add(panel,'p',why);
    }
    const drill=action('drill');
    drill.textContent=t('drill')+' · '+(v.drill?'✓':t('once'));
    add(drill,'span',[t('drillEffect'),...warnings('drill'),!drill.disabled && building()?t('bothNeeded'):''].filter(Boolean).join(' '));
    if (v.drill) drill.className='built';
    const row=add(panel,'div','');
    row.className='works';
    for (const id of works) {
      const b=action(id,undefined,row), done=v.works.includes(id), active=on.includes(id);
      b.textContent='';
      b.append(workIcon(id));
      add(b,'b',done?builtName(t,id):t(id));
      add(b,'small',!done?t('cost',{n:price(id)}):active?'✓ '+t('activeWork'):t('builtWork'));
      add(b,'span',t(id+'Effect'));
      if (active) b.className='built';
    }
    if (!v.workEligible) add(panel,'p',t('winFirst'));
    else if (v.evenings) add(panel,'p',t('permanent'));
  } else if (tab==='ledger') {
    const list=(host,ids)=>{ for (const id of ids) {
      const won=l.goals.includes(id), waits=l.pending.includes(id);
      const row=add(host,'p',(won?'★ ':'☆ ')+goals[id][tr]+(waits?' · ':''));
      row.className=won?'built':'';
      const status=add(row,'span',(waits?'':' · ')+t(won?'known':waits?'banked':'pending'));
      if (!waits) status.className='sr';
    } };
    const has=id=>l.goals.includes(id) || l.pending.includes(id), ids=Object.keys(goals);
    list(panel,ids.filter(has));
    // What is still to earn opens on a tap. Closeness has not been explained yet.
    const rest=ids.filter(id=>!has(id) && (id!=='high' || show.watch));
    if (rest.length) {
      const more=add(panel,'details','');
      add(more,'summary',t('pending')+' · '+rest.length);
      add(more,'p',t('chapterRule'));
      list(more,rest);
    }
    // The ledger keeps pages from past seasons even after a new village starts.
    add(panel,'h3',t('collection'));
    if (sites.every(i=>!collected(l,i).length)) add(panel,'p',t('noStories'));
    for (const i of sites) {
      const pages=collected(l,i);
      if (!pages.length) continue;
      const details=add(panel,'details','');
      add(details,'summary',names[i]+' · '+pages.length+'/4');
      for (const row of pages) story(details,i,row[tr+1],'',memoryMood({last:row[0]}));
    }
  } else {
    const p=v.people[tab];
    button(panel,'toPeople','‹ '+t('people'),()=>{
      select('people');
      $('neighbour'+tab)?.focus?.({preventScroll:true});
    });
    const portrait=add(panel,'div','');
    portrait.className='profile';
    portrait.append(face(tab,memoryMood(p),96));
    const detail=add(portrait,'div','');
    add(detail,'h2',names[tab]+(show.watch?' · '+t('standing',{n:p.standing}):''));
    const tags=tagsOf(p,tab);
    if (tags.length) add(detail,'small',tags.join(' · '));
    add(detail,'p',memory(p,tab));
    if (show.trust && !over) add(detail,'p',[t(pending?'savedTrust':'startTrust',{n:board.trust[tab]}),
      !pending && v.debt.includes(tab)?hurtWhy(tab):''].filter(Boolean).join(' '));
    if (tab===lead && watchNote) add(panel,'p',watchNote);
    if (v.favours.includes(tab)) add(panel,'p',[t('favourHow',{name:names[tab]}),favourGoal(tab)].filter(Boolean).join(' '));
    if (!over && building()) add(panel,'p',t('bothNeeded'));
    action('sit',tab);
    if (p.damage.length) action('rebuild',tab);
    // On the first visits thanks shows only where it does something.
    const opens=stories[tab].some(([key])=>key==='thanks') && !p.events.thanks;
    if (v.helpers.includes(tab) && (show.trust || v.debt.includes(tab) || opens)) action('thanks',tab);
    if (!over && !dry && !v.evenings && !v.favours.includes(tab)) add(panel,'p',t('noEvenings'));
    const pages=chapters(p,tab);
    add(panel,'h3',t('stories')+' · '+pages.length+'/4');
    // A page opened just now is already at the top of the screen.
    const fresh=before?collected(l,tab).filter(row=>!before.pages[tab].includes(row)):[];
    for (const row of pages) if (!fresh.includes(row)) story(panel,tab,row[tr+1],'',memoryMood({last:row[0]}));
    // Visits open the unmarked pages. The marked one has its own condition.
    const trigger=stories[tab].find(([key])=>key)[0], visits=stories[tab].filter(([key])=>!key).length;
    if ((p.events.sit||0)<visits) add(panel,'p',t('storyVisit'));
    if (!p.events[trigger]) {
      // Only a goat at Can’s own home opens his page. Say where the next one is.
      const goat=tab===1 && !pending && !dry ? board.goat : -1;
      add(panel,'p',[t('storyNext'+tab),goat>=0?t('goatNext',{own:t('own'+goat)}):''].filter(Boolean).join(' '));
    }
    const past=Object.entries(p.events).filter(([k])=>Object.hasOwn(memories,k)).map(([k,n])=>tally(t,k,n));
    if (past.length) {
      const details=add(panel,'details','');
      add(details,'summary',t('history'));
      add(details,'p',past.join(' · '));
    }
  }
}
