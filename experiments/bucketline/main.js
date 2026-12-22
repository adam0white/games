import { lab } from '../kit/lab.js';
import { words } from '../kit/i18n.js';
import { langLabel, targetOf } from '../kit/lang.js';
import { readJson, writeJson } from '../kit/save.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { siteMark } from '../kit/mark.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { start, save, replay, play, council, dispatch, hottest, losses, score, capacity,
  spring, sites, villages, gear, crew, jobs, required, burning, RUIN, SPREAD, LIMIT } from './sim.js';
import { campaign, mission, earned } from './campaign.js';
import { available, nextFire, restore, checkpoint, record, bestScore } from './progress.js';
import { names } from './people.js';
import { village, colors } from './village.js';
import { tables, speech, label, goalText } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id,value) => { $(id).textContent=value; };
const pressed = (b,on) => b.setAttribute('aria-pressed',String(on));
const auto = new URLSearchParams(location.search).get('auto')==='1';
const {t,lang,setLang,apply} = words(tables);
playZoom({surface:null});
const rec = auto ? null : lab('bucketline',{lang,version:'2',notice:'a'});
rec?.notice($('notice'));
rec?.toggle($('record'));
for(const card of ['#more','#moreEnd']){
  hubLink(card,{lang});
  siteMark(card,{lang});
}

const KEY='bucketline:brigade';
const prefs = {
  look:['dawn','dusk'], sound:['on','off'], motion:['full','still'], tool:gear,
};
const defaults = {look:'dawn',sound:'on',motion:matchMedia('(prefers-reduced-motion: reduce)').matches?'still':'full',tool:'plain'};
const stored = auto ? null : readJson(KEY);
const data = restore(stored,defaults,prefs);
function warning(id) { text('warning',t(id)); $('warning').hidden=false; }
function persist() { if (!auto && !writeJson(KEY,data)) warning('storage'); }
const options = settings('bucketline',Object.fromEntries(Object.entries(prefs)
  .map(([id,values])=>[id,{values,live:true,def:()=>data[id]}])),{rec});
const {cue,snd,music} = audio(()=>!auto && data.sound==='on',rec,lang);
let draw;
try { draw=village($('village')); } catch(error) { console.error(error); }
$('board').classList.toggle('flat',!draw);

let screen, previous, daily=false, selected=nextFire(data)??campaign.at(-1);
let job='line', news='';
let state, post, pair=[], replies, speaker, pass, film, award;
const show = screens(['menu','options','game','end'],page=>{
  screen=document.body.dataset.screen=page;
  $('language').hidden=page!=='menu';
  $('pause').hidden=page==='end';
  text('pause',t(page==='menu'?'options':'pause'));
  window.scrollTo(0,0);
});
const locationName = s => t(villages[s.level]);
const best = s => bestScore(data,s);
const setup = m => start({fireId:m.id,seed:data.seed,tool:data.tool});
const missionNo = s => s.fireId ? (mission(s.fireId).index+1)+' · ' : '';
const motion = () => !auto && data.motion==='full' && draw;
const arrow = d => ({1:'→','-1':'←',3:'↓','-3':'↑'}[d] || '');
function header() {
  const s=state;
  text('eyebrow',(s.day?s.day+' · ':missionNo(s))+locationName(s)+' · '+t('turn',{n:s.turn+Number(!s.outcome)})+(film?' · '+t('review'):''));
  text('title',t('goal'));
  const wind=s.wind[s.turn];
  const both=s.level===4 && s.turn%2===1;
  text('wind',t('wind')+' '+(both?arrow(-wind):'')+arrow(wind)+(s.wind[s.turn+1]?'  › '+arrow(s.wind[s.turn+1]):''));
  text('water',t('water')+' '+s.water+'/'+capacity(s)+(s.outcome?'':' +'+spring(s)));
  text('lost',t('lostCount')+' '+losses(s)+'/2');
}
function goalList(id,s,got) {
  const m=mission(s.fireId);
  $(id).hidden=!m;
  if (!m) return;
  text(id,t(id==='results'?'earned':'targets')+' · '+got.length+'/3');
  for (const goal of m.goals) {
    const line=document.createElement('span');
    line.textContent=(got.includes(goal)?'★ ':'☆ ')+goalText(t,goal);
    $(id).append(line);
  }
}
function map() {
  $('map').hidden=daily;
  $('board').hidden=!daily;
  if (daily) return;
  $('map').replaceChildren();
  $('map').setAttribute('aria-label',t('map'));
  for(const m of campaign) {
    if(m.index%3===0) {
      const name=document.createElement('b');
      name.textContent=t(m.chapter);
      $('map').append(name);
    }
    const b=document.createElement('button'), got=data.fires[m.id];
    const status=got?'cleared':available(data,m)?'open':'shut';
    b.dataset.status=status;
    b.textContent=(m.index+1)+(got?' ✓':status==='shut'?' 🔒':'');
    const stars=document.createElement('span');
    stars.textContent=m.goals.map(g=>got?.includes(g)?'★':'☆').join('');
    b.append(stars);
    b.id='fire'+m.index;
    b.setAttribute('aria-label',[m.index+1,t(m.id),t(status),(got?.length??0)+'/3'].join(' · '));
    pressed(b,selected===m);
    b.onclick=()=>{selected=m;menu();};
    $('map').append(b);
  }
}
function lessons(m) {
  const tips=new Set([m.lesson,...m.rules.filter(rule=>!data.seenRules?.includes(rule))]);
  return [...tips].filter(Boolean).map(key=>t(key+'Tip')).join(' ');
}
function savedButtons(id,fire,legacy) {
  const both=fire && legacy;
  $(id).hidden=!fire && !legacy;
  $(id+'Old').hidden=!both;
  $(id).onclick=()=>load(fire??legacy,id==='watch');
  if (both) {
    text(id,t(id)+' · '+t(fire.fireId));
    text(id+'Old',t(id)+' · '+(legacy.day||locationName(legacy)));
    $(id+'Old').onclick=()=>load(legacy,id==='watch');
  }
}
function menu() {
  show('menu');
  apply();
  document.title=t('title');
  langLabel($('language'),lang());
  music.draw();
  film=pass=null;
  pair=[];
  post=-1;
  state=daily?start({day:utcDay()}):setup(selected);
  const locked=!daily && !available(data,selected);
  map();
  text('title',t('title'));
  text('eyebrow',t('subtitle'));
  pressed($('daily'),daily);
  pressed($('campaign'),!daily);
  $('prev').hidden=$('next').hidden=daily;
  $('prev').disabled=selected.index===0;
  $('next').disabled=selected.index===campaign.length-1;
  text('where',daily?state.day+' UTC · '+locationName(state):missionNo(state)+t(selected.id));
  const intro=(!daily && lessons(selected)) || t(villages[state.level]+'Info');
  const old=!daily && selected.index%3===0 && data.fires[selected.id] && data.best[state.level];
  const mark=best(state)?t('best',{n:best(state)}):old?t('credit',{n:old}):'';
  text('problem',[locked?t('locked'):'',intro,mark].filter(Boolean).join(' '));
  goalList('goals',state,data.fires[selected.id]??[]);
  text('play',t('play'));
  $('play').disabled=locked;
  savedButtons('resume',data.campaignCurrent,data.current);
  savedButtons('watch',data.campaignLast,data.last);
  $('legacy').hidden=$('resumeOld').hidden && $('watchOld').hidden;
  text('tool',t('kit')+' · '+t(state.tool));
  $('tool').disabled=daily;
  $('roofs').replaceChildren();
  if (!draw) roofs();
}
$('language').onclick=()=>{setLang(targetOf(lang()));menu();};
$('prev').onclick=()=>{selected=campaign[selected.index-1];menu();};
$('next').onclick=()=>{selected=campaign[selected.index+1];menu();};
$('daily').onclick=()=>{daily=true;menu();};
$('campaign').onclick=()=>{daily=false;menu();};

function change(id,value) {
  options.track(id,value,data[id]);
  data[id]=value;
  persist();
  preferences();
}
function preferences() {
  $('prefs').replaceChildren();
  for (const id of ['look','sound','motion','tool']) {
    const values=prefs[id];
    if (id==='tool' && (previous!=='menu'||daily)) continue;
    const row=document.createElement('p');
    row.append(t(id==='tool'?'kit':id),document.createElement('br'));
    for (const [i,value] of values.entries()) {
      const b=document.createElement('button');
      b.textContent=t(value);
      b.disabled=id==='tool' && i>data.unlocked;
      pressed(b,data[id]===value);
      b.onclick=()=>change(id,value);
      row.append(b);
    }
    $('prefs').append(row);
  }
}
function pause() {
  if (screen!=='menu' && screen!=='game') return;
  previous=screen;
  const m=mission(state.fireId);
  text('rule1',t('rule1',{n:state.sparks[7].length}));
  goalList('progress',state,data.fires[m?.id]??[]);
  if(m && screen==='game') $('progress').prepend(t('totals',{n:state.damage,used:state.used})+' · ');
  $('special').replaceChildren();
  for(const rule of m?.rules??[]) {
    const p=document.createElement('p');
    p.textContent=t(rule+'Tip')+' '+t(rule+'Rule');
    $('special').append(p);
  }
  snd.hold();
  show('options');
  preferences();
  $('leave').hidden=previous!=='game';
  text('leave',t(film?'menu':'leave'));
  text('return',t(previous==='game'?'resume':'close'));
}
function resume() {
  snd.release();
  if (previous==='menu') menu();
  else show('game');
}
$('pause').onclick=$('tool').onclick=pause;
$('return').onclick=resume;
$('leave').onclick=()=>{
  if (!film) rec?.end('left',{turn:pass?.next.turn??state.turn});
  snd.release();
  menu();
};
onLeave(()=>{ if (!auto && screen==='game') pause(); });
addEventListener('keydown',event=>{
  if (!onControl(event) && isPauseKey(event)) {
    if (screen==='game') pause();
    else if (screen==='options') resume();
  }
});

function buttonAt(id,i,fn) {
  if (!$(id).children[i]) {
    const b=document.createElement('button');
    b.id=id+i;
    b.onclick=()=>fn(i);
    $(id).append(b);
  }
  return $(id).children[i];
}
function roofs(preview) {
  for (const i of sites) {
    const b=buttonAt('roofs',i,selectRoof);
    const h=state.heat[i], after=preview?.heat[i];
    b.disabled=Boolean(film || pass || screen!=='game' || h===RUIN);
    b.className=h===RUIN?'ash':burning(h)?'hot'+(h>=SPREAD?' danger':''):state.wet[i]?'wet':'';
    const label = v => v===RUIN?'×':String(v);
    const current=h===0 && state.wet[i]?'≈'+state.wet[i]:label(h);
    const future=preview && h!==after?'→'+label(after):'';
    const tag=document.createElement('span');
    tag.textContent=names[i]+' '+current+future;
    const markers=[state.goat===i?t('goat'):'',state.gap===i?t('gap'):'',state.due===i?'♥!':''].filter(Boolean).join(' ');
    if (markers) {
      const mark=document.createElement('small');
      mark.textContent=markers;
      tag.prepend(mark);
    }
    b.replaceChildren(tag);
    b.setAttribute('aria-label',names[i]+' '+(h===RUIN?t('ash'):h===0?t(state.wet[i]?'wet':'safe'):h)+future+' '+markers);
    pressed(b,post===i);
  }
}
function selectRoof(i) {
  if (pass||film) return;
  post=i;
  selectJob('line');
  cue(replies.some(r=>r.action!==r.plan)?'answer':'select');
}
function selectJob(next) {
  if (pass||film) return;
  job=next;
  const owner=required(state,post,job);
  pair=owner<0?[]:[owner];
  consult();
}
const size = () => job==='river'?3:2;
function toggle(i) {
  if (pass||film) return;
  const owner=required(state,post,job);
  if (i!==owner) {
    if (pair.includes(i)) pair=pair.filter(j=>j!==i);
    else if (owner>=0) pair=[owner,i];
    else pair=[...pair.slice(1-size()),i];
  }
  speaker=i;
  renderOrder();
  cue(replies[i].action===replies[i].plan?'select':'answer',$('crew'+i));
}
function order() {
  const [a,b,c]=pair.toSorted((x,y)=>x-y);
  if (job==='river') return [post,a,b,job,c];
  return job==='line'?[post,a,b]:[post,a,b,job];
}
function consult() {
  replies=council(state,post,job);
  speaker=required(state,post,job);
  if (speaker<0) speaker=replies.findIndex((r,i)=>r.action==='line' && state.spare[i]);
  if (speaker<0) speaker=replies.findIndex(r=>r.action!==r.plan);
  renderOrder();
}
function orders(s) {
  const m=mission(s.fireId);
  const choices=jobs(s,post);
  $('jobs').replaceChildren();
  $('jobs').hidden=choices.length===1;
  if(choices.length>1) for(const key of choices) {
    const b=document.createElement('button');
    b.textContent=label(t,'ask',key);
    b.id='ask'+key;
    b.disabled=Boolean(pass||film);
    pressed(b,key===job);
    b.onclick=()=>selectJob(key);
    $('jobs').append(b);
  }
  const tip=s.due>=0?t('due',{name:names[s.due]}):job!=='line'?t(job+'Tip')
    :!s.turn && m?lessons(m):s.turn===1 && m?.goals.includes('spare:1')?t('helpSpare'):'';
  text('tip',tip);
  $('tip').hidden=!tip;
}
function renderOrder() {
  header();
  const s=state;
  const next=s.sparks.findIndex((wave,i)=>i>=s.turn && wave.length);
  const wave=next===-1?t('clear'):t('wave')+' · '+(next===s.turn?t('now'):t('later',{n:next+1}))+' · '+
    s.sparks[next].map(([i,h])=>names[i]+' +'+h).join(' / ');
  $('forecast').replaceChildren(wave);
  const thresholds=document.createElement('span');
  thresholds.textContent=t('heat');
  $('forecast').append(thresholds);
  orders(s);
  const says=i=>speech(t,replies[i],names[post],s.spare[i],job==='promise' && required(s,post,job)===i);
  const who=speaker>=0?says(speaker):t(s.heat[post]?'warn':'prepare');
  text('voice',news && !pair.length?news:who);
  $('pick').replaceChildren(t(job==='river'?'pickRiver':'pick'));
  const stats=document.createElement('span');
  stats.textContent=t('stats');
  $('pick').append(stats);
  const ready=pair.length===size();
  const plan=ready?dispatch(s,order(),replies):null;
  const preview=plan?play(s,order()):film?play(s,[]):null;
  for (const [i,r] of replies.entries()) {
    const b=buttonAt('crew',i,toggle);
    b.style.setProperty('--coat',colors[i]);
    b.className=r.action===r.plan?'yes':'';
    b.disabled=Boolean(film || pass);
    b.setAttribute('aria-label',says(i)+' '+t(r.action)+' ⚡'+s.energy[i]+' ♥'+s.trust[i]);
    pressed(b,pair.includes(i));
    b.replaceChildren();
    const change=preview ? Math.sign(preview.trust[i]-s.trust[i]) : 0;
    const trust=' ♥ '+s.trust[i]+(change>0?'↑':change<0?'↓':'');
    const action=r.action==='line' && s.spare[i]?t('carrySpare'):t(r.action);
    for (const [tag,content] of [['b',names[i]],['em',action],['span','⚡'+s.energy[i]+trust]]) {
      const el=document.createElement(tag);
      el.textContent=content;
      b.append(el);
    }
  }
  roofs(preview);
  let effect=film?t('fill'):job==='river'?t('pickRiver'):t(s.heat.some(burning)?'solo':'prepare');
  if (plan) {
    const parts=sites.filter(i=>plan.cool[i]).map(i=>names[i]+' −'+plan.cool[i]);
    if (job==='river') parts.push(t(plan.trip?'lastBoat':'failedTrip'));
    if (plan.gap>=0) parts.push(t('costShed'));
    if (plan.actions.includes('rescue')) parts.push(t('freed'));
    if (job==='promise') parts.push(plan.due<0?t('noDeal'):preview.broken>s.broken?t('willBreak'):t('owes',{name:names[plan.due]}));
    if (s.due>=0) parts.push(t(preview.kept>s.kept?'willKeep':'willBreak'));
    if (plan.relay) parts.unshift(t('relay'));
    if (plan.brought.length) parts.push('+'+plan.brought.length+' '+t('extra'));
    if (plan.actions.includes('dry')) parts.push(t('dry'));
    if (plan.shield.length) parts.push(t('shield'));
    parts.push(t('water')+' '+s.water+'→'+preview.water);
    effect=parts.join(' · ');
  }
  text('effect',effect);
  $('send').parentElement.hidden=Boolean(film);
  $('film').hidden=!film;
  $('back').disabled=s.turn===0;
  $('send').disabled=!ready || Boolean(pass);
  text('send',t(ready?(job==='river'?'sendThree':'send'):['','one','two','three'][size()-pair.length]));
  text('fill',t('fill')+(s.due>=0?' · ♥→0':''));
  $('fill').disabled=Boolean(pass);
}

function begin(s) {
  state=s;
  daily=Boolean(s.day);
  $('board').hidden=false;
  if (!daily) selected=mission(s.fireId)??campaign[s.level*3];
  film=pass=null;
  news='';
  award='';
  snd.unlock();
  cue('bell');
  rec?.start({...options.snapshot(),...music.snapshot(),mode:s.day?'daily':'campaign',...save(s)});
  show('game');
  checkpoint(data,s);
  persist();
  nextOrder();
}
function nextOrder() {
  pair=[];
  job='line';
  const ember=state.sparks.slice(state.turn).flat().find(([i])=>state.heat[i]!==RUIN);
  post=state.heat.some(burning)?hottest(state):(ember?.[0]??hottest(state));
  consult();
  if (!film) rec?.event('council',{turn:state.turn,post,answers:replies.map(r=>[r.verdict,r.reason,r.action])});
}
function commit(move) {
  if (pass || film || screen!=='game') return;
  const plan=dispatch(state,move,replies);
  const next=play(state,move);
  rec?.event('order',{move,actions:plan.actions,reasons:crew(move).map(i=>replies[i].reason),heat:next.heat,water:next.water});
  // Browsing the map and watching a replay never count as learning a rule.
  if (!state.turn && state.fireId) {
    data.seenRules=[...new Set([...(data.seenRules??[]),...mission(state.fireId).rules])];
  }
  checkpoint(data,next);
  persist();
  cue('pass');
  pair=crew(move);
  pass={plan,next,u:0};
  if (!move.length || !motion()) settle();
  else renderOrder();
}
function settle() {
  const old=state;
  state=pass.next;
  const due=pass.plan.due;
  pass=null;
  const lastLoss=sites.findIndex(i=>state.heat[i]===RUIN && old.heat[i]!==RUIN);
  news=lastLoss>=0?t('ruined',{name:names[lastLoss]})+(old.goat===lastLoss&&!state.rescued?' '+t('gone'):'')
    :state.broken>old.broken?t('broken',{name:names[old.due>=0?old.due:due]})
    :state.kept>old.kept?t('kept',{name:names[old.due]})
    :state.rescued&&!old.rescued?t('freed'):'';
  cue(lastLoss>=0?'fall':'splash');
  if (!state.outcome) nextOrder();
  else finish();
}
$('send').onclick=()=>commit(order());
$('fill').onclick=()=>commit([]);
$('play').onclick=()=>begin(daily?start({day:utcDay()}):state);
$('retry').onclick=()=>begin(start(state));
$('forward').onclick=()=>begin(setup(nextFire(data,mission(state.fireId)?.index)));
$('home').onclick=menu;

function finish() {
  const s=state;
  if (!film) {
    rec?.end(s.outcome,{turn:s.turn,score:score(s),lost:losses(s),damage:s.damage});
    const gearWon=record(data,s,earned(s));
    if (gearWon) award=t('gearWon',{tool:t(gearWon)});
    if (!s.day && s.outcome==='won' && !nextFire(data)) award=t('complete');
    persist();
    cue(s.outcome==='won'?'won':'fall');
  }
  const replaying=Boolean(film);
  show('end');
  pair=[];
  post=-1;
  header();
  roofs();
  text('outcome',t(s.outcome==='won'?'fireOut':losses(s)>=2?'defeat':'late'));
  text('report',t('result',{n:6-losses(s),turns:s.turn,points:score(s)})+' · '+t('best',{n:best(s)}));
  text('lesson',t('damage',{n:s.damage,trust:s.trust.reduce((a,b)=>a+b)*5,water:s.water*3,
    saved:(6-losses(s))*200, win:s.outcome==='won'?1000:0, time:15*(LIMIT-s.turn)}));
  goalList('results',s,earned(s));
  text('award',replaying?'':award);
  $('forward').hidden=Boolean(s.day || s.outcome!=='won' || !nextFire(data));
  tomorrow('#tomorrow',{on:Boolean(s.day),zone:'utc',day:s.day,lang});
}
function load(record,watch) {
  try {
    const restored=replay(record);
    if (watch) {
      film=record;
      $('board').hidden=false;
      news='';
      show('game');
      frame(0);
    } else if (restored.outcome) {
      $('board').hidden=false;
      state=restored;
      finish();
    } else begin(restored);
  } catch(error) {
    console.error(error);
    warning('invalid');
  }
}
function frame(turn) {
  state=replay({...film,moves:film.moves.slice(0,turn)});
  const move=film.moves[turn];
  if (!move) return finish();
  post=move[0]??hottest(state);
  job=move[3]??'line';
  pair=crew(move);
  consult();
  if (pair.length) {
    speaker=pair.find(i=>replies[i].action!=='line')??pair[0];
    renderOrder();
  }
}
$('review').onclick=()=>load(save(state),true);
$('advance').onclick=()=>frame(state.turn+1);
$('back').onclick=()=>frame(state.turn-1);

let last=0, time=0;
function animate(now) {
  const dt=Math.min(.1,(now-last)/1000);
  if (screen!=='options' && !document.hidden && dt>=1/45) {
    last=now;
    if (motion()) time+=dt;
    if (pass) {
      pass.u+=dt/.85;
      if (pass.u>=1 || !motion()) settle();
    }
    draw?.(state,post,pair,time,motion()?dt:1,data.look,pass,replies);
  }
  requestAnimationFrame(animate);
}
menu();
requestAnimationFrame(animate);
if (auto) {
  const { choose }=await import('./bots.js');
  const wait=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  if (!$('fire0') || $('fire0').getAttribute('aria-pressed')!=='true') throw Error('No opening fire');
  $('fire1').click();
  if (!$('play').disabled) throw Error('Skipped a fire');
  $('fire0').click();
  $('play').click();
  await wait();
  const objection=replies.findIndex(r=>r.action!=='line');
  if (objection<0 || !$('voice').textContent.includes(names[objection])) throw Error('Missing opening offer');
  $('crew'+objection).click();
  if (!$('voice').textContent.includes(names[objection]) || $('crew'+objection).getAttribute('aria-pressed')!=='true') throw Error('Offer unavailable');
  while (screen==='game') {
    const turn=state.turn;
    const [target,a,b]=choose(state);
    if (target===undefined) $('fill').click();
    else {
      $('roofs'+target).click();
      $('crew'+a).click();
      $('crew'+b).click();
      $('send').click();
    }
    await wait();
    if (state.turn!==turn+1) throw Error('Order did not resolve');
  }
  if (state.fireId!==campaign[0].id || !available(data,campaign[1]) || score(replay(data.campaignLast))!==score(state)) throw Error('Replay mismatch');
  document.body.dataset.auto=state.outcome;
}
