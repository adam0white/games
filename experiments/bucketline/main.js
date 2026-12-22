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
  spring, sites, villages, gear, burning, RUIN, SPREAD, LIMIT } from './sim.js';
import { names } from './people.js';
import { village, colors } from './village.js';
import { tables, speech } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id,value) => { $(id).textContent=value; };
const pressed = (b,on) => b.setAttribute('aria-pressed',String(on));
const auto = new URLSearchParams(location.search).get('auto')==='1';
const {t,lang,setLang,apply} = words(tables);
playZoom({surface:null});
const rec = auto ? null : lab('bucketline',{lang,version:'1',notice:'a'});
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
const data = {v:1,unlocked:0,seed:1,best:{},...defaults,...(stored?.v===1?stored:{})};
if (!Number.isInteger(data.unlocked) || data.unlocked<0 || data.unlocked>5) data.unlocked=0;
if ((data.seed>>>0)!==data.seed) data.seed=1;
if (!data.best || typeof data.best!=='object') data.best={};
for (const [key,values] of Object.entries(prefs)) if (!values.includes(data[key])) data[key]=defaults[key];
if (gear.indexOf(data.tool)>data.unlocked) data.tool='plain';
function warning(id) { text('warning',t(id)); $('warning').hidden=false; }
function persist() { if (!auto && !writeJson(KEY,data)) warning('storage'); }
const options = settings('bucketline',Object.fromEntries(Object.entries(prefs)
  .map(([id,values])=>[id,{values,live:true,def:()=>data[id]}])),{rec});
const {cue,snd,music} = audio(()=>!auto && data.sound==='on',rec,lang);
let draw;
try { draw=village($('village')); } catch(error) { console.error(error); }
$('board').classList.toggle('flat',!draw);

let screen, previous, daily=false, level=Math.min(4,data.unlocked);
let state, post, pair=[], replies, speaker, pass, film, lastLoss, award;
const show = screens(['menu','options','game','end'],page=>{
  screen=document.body.dataset.screen=page;
  $('language').hidden=page!=='menu';
  $('pause').hidden=page==='end';
  text('pause',t(page==='menu'?'options':'pause'));
  window.scrollTo(0,0);
});
const locationName = s => t(villages[s.level]);
const keyFor = s => s.day || String(s.level);
const best = s => data.best[keyFor(s)] || 0;
const motion = () => !auto && data.motion==='full' && draw;
const arrow = d => ({1:'→','-1':'←',3:'↓','-3':'↑'}[d] || '');
function header() {
  const s=state;
  text('eyebrow',(s.day?s.day+' · ':'')+locationName(s)+' · '+t('turn',{n:s.turn+Number(!s.outcome)})+(film?' · '+t('review'):''));
  text('title',t('goal'));
  const wind=s.wind[s.turn];
  const both=s.level===4 && s.turn%2===1;
  text('wind',t('wind')+' '+(both?arrow(-wind):'')+arrow(wind)+(s.wind[s.turn+1]?'  › '+arrow(s.wind[s.turn+1]):''));
  text('water',t('water')+' '+s.water+'/'+capacity(s)+(s.outcome?'':' +'+spring(s)));
  text('lost',t('lostCount')+' '+losses(s)+'/2');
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
  state=daily?start({day:utcDay()}):start({level,seed:data.seed,tool:data.tool});
  const locked=!daily && level>data.unlocked;
  text('title',t('title'));
  text('eyebrow',t('subtitle'));
  pressed($('daily'),daily);
  pressed($('campaign'),!daily);
  $('prev').hidden=$('next').hidden=daily;
  $('prev').disabled=level===0;
  $('next').disabled=level===4;
  text('where',(daily?state.day+' UTC':(level+1)+' / 5')+' · '+locationName(state));
  text('problem',locked?t('locked'):t(villages[state.level]+'Info')+' '+(best(state)?t('best',{n:best(state)}):''));
  text('play',t('play'));
  $('play').disabled=locked;
  $('resume').hidden=!data.current;
  $('watch').hidden=!data.last;
  text('tool',t('kit')+' · '+t(state.tool));
  $('tool').disabled=daily;
  $('roofs').replaceChildren();
  if (!draw) roofs();
}
$('language').onclick=()=>{setLang(targetOf(lang()));menu();};
$('prev').onclick=()=>{level--;menu();};
$('next').onclick=()=>{level++;menu();};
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
    b.replaceChildren(tag);
    b.setAttribute('aria-label',names[i]+' '+(h===RUIN?t('ash'):h===0?t(state.wet[i]?'wet':'safe'):h)+future);
    pressed(b,post===i);
  }
}
function selectRoof(i) {
  if (pass||film) return;
  post=i;
  pair=[];
  consult();
  cue(replies.some(r=>r.action!=='line')?'answer':'select');
}
function toggle(i) {
  if (pass||film) return;
  if (pair.includes(i)) pair=pair.filter(j=>j!==i);
  else pair=[...pair.slice(-1),i];
  speaker=i;
  renderOrder();
  cue(replies[i].action==='line'?'select':'answer',$('crew'+i));
}
const order = () => [post,...pair.toSorted((a,b)=>a-b)];
function consult() {
  replies=council(state,post);
  speaker=replies.findIndex((r,i)=>r.action==='line' && state.spare[i]);
  if (speaker<0) speaker=replies.findIndex(r=>r.action!=='line');
  renderOrder();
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
  const who = speaker>=0?speech(t,replies[speaker],names[post],s.spare[speaker]):t(s.heat[post]?'warn':'prepare');
  text('voice',lastLoss>=0 && !pair.length?t('ruined',{name:names[lastLoss]}):who);
  $('pick').replaceChildren(t('pick'));
  const stats=document.createElement('span');
  stats.textContent=t('stats');
  $('pick').append(stats);
  const ready=pair.length===2;
  const plan=ready?dispatch(s,order(),replies):null;
  const preview=plan?play(s,order()):film?play(s,[]):null;
  for (const [i,r] of replies.entries()) {
    const b=buttonAt('crew',i,toggle);
    b.style.setProperty('--coat',colors[i]);
    b.className=r.action==='line'?'yes':'';
    b.disabled=Boolean(film || pass);
    b.setAttribute('aria-label',speech(t,r,names[post],s.spare[i])+' '+t(r.action)+' ⚡'+s.energy[i]+' ♥'+s.trust[i]);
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
  let effect=film?t('fill'):t(s.heat.some(burning)?'solo':'prepare');
  if (plan) {
    const parts=sites.filter(i=>plan.cool[i]).map(i=>names[i]+' −'+plan.cool[i]);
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
  text('send',t(ready?'send':pair.length?'one':'two'));
  $('fill').disabled=Boolean(pass);
}

function begin(s) {
  state=s;
  daily=Boolean(s.day);
  if (!daily) level=s.level;
  film=pass=null;
  lastLoss=-1;
  award='';
  snd.unlock();
  cue('bell');
  rec?.start({...options.snapshot(),...music.snapshot(),mode:s.day?'daily':'campaign',...save(s)});
  show('game');
  data.current=save(s);
  persist();
  nextOrder();
}
function nextOrder() {
  pair=[];
  const ember=state.sparks.slice(state.turn).flat().find(([i])=>state.heat[i]!==RUIN);
  post=state.heat.some(burning)?hottest(state):(ember?.[0]??hottest(state));
  consult();
  if (!film) rec?.event('council',{turn:state.turn,post,answers:replies.map(r=>[r.verdict,r.reason,r.action])});
}
function commit(move) {
  if (pass || film || screen!=='game') return;
  const plan=dispatch(state,move,replies);
  const next=play(state,move);
  rec?.event('order',{move,actions:plan.actions,reasons:move.slice(1).map(i=>replies[i].reason),heat:next.heat,water:next.water});
  data.current=save(next);
  persist();
  cue('pass');
  pair=move.slice(1);
  pass={plan,next,u:0};
  if (!move.length || !motion()) settle();
  else renderOrder();
}
function settle() {
  const old=state;
  state=pass.next;
  pass=null;
  lastLoss=sites.findIndex(i=>state.heat[i]===RUIN && old.heat[i]!==RUIN);
  cue(lastLoss>=0?'fall':'splash');
  if (!state.outcome) nextOrder();
  else finish();
}
$('send').onclick=()=>commit(order());
$('fill').onclick=()=>commit([]);
$('play').onclick=()=>begin(daily?start({day:utcDay()}):state);
$('retry').onclick=()=>begin(start(state));
$('forward').onclick=()=>begin(start({level:state.level+1,seed:data.seed,tool:data.tool}));
$('home').onclick=menu;

function finish() {
  const s=state;
  if (!film) {
    rec?.end(s.outcome,{turn:s.turn,score:score(s),lost:losses(s),damage:s.damage});
    data.current=null;
    data.last=save(s);
    if (!s.day) {
      data.seed=(data.seed+1)>>>0;
      if (s.outcome==='won' && data.unlocked===s.level) {
        data.unlocked++;
        if (gear[data.unlocked]) award=t('gearWon',{tool:t(gear[data.unlocked])});
        if (data.unlocked===5) award=t('complete');
      }
    }
    if (score(s)>best(s)) data.best[keyFor(s)]=score(s);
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
  text('award',replaying?'':award);
  $('forward').hidden=Boolean(s.day || s.outcome!=='won' || s.level===4);
  tomorrow('#tomorrow',{on:Boolean(s.day),zone:'utc',day:s.day,lang});
}
function load(watch) {
  try {
    const record=watch?data.last:data.current;
    const restored=replay(record);
    if (watch) {
      film=record;
      lastLoss=-1;
      show('game');
      frame(0);
    } else if (restored.outcome) {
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
  pair=move.slice(1);
  consult();
  if (pair.length) {
    speaker=pair.find(i=>replies[i].action!=='line')??pair[0];
    renderOrder();
  }
}
$('watch').onclick=$('review').onclick=()=>load(true);
$('resume').onclick=()=>load(false);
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
  if (score(replay(data.last))!==score(state)) throw Error('Replay mismatch');
  document.body.dataset.auto=state.outcome;
}
