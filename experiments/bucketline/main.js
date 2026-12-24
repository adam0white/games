import { lab } from '../kit/lab.js';
import { words } from '../kit/i18n.js';
import { langLabel, targetOf } from '../kit/lang.js';
import { writer } from './writer.js';
import { openSave } from './storage.js';
import { setup, tonight, launch, launchDry, visit, advance, stamp } from './brigade.js';
import { dryBoard } from './season.js';
import { villageState } from './community.js';
import { showTown, dailyRecord, dailyShort, bonuses, changes, achievements, snapshot, wasted } from './town.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { siteMark } from '../kit/mark.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { start, save, replay, play, council, dispatch, hottest, losses, score, capacity,
  hasSpare, spring, sites, villages, gear, crew, jobs, required, burning, RUIN, SPREAD, LIMIT } from './sim.js';
import { campaign, mission, earned } from './campaign.js';
import { available, nextFire, bestScore, checkpointKey } from './progress.js';
import { village, colors } from './village.js';
import { tables, answerWords, label, goalText, shown as names } from './words.js';
import { advice, aims, falls, goatOwner, threatened, wetBy, firstRoof } from './aims.js';
import { face } from './faces.js';
import { plan as ground } from './plan.js';
import { picture, corner } from './picture.js';
import { moments } from './moments.js';
import { guide, newcomer, newsText, parts, stages, taught } from './guide.js';
import { audio } from './sound.js';

const page=document;
const $ = id => page.getElementById(id);
const text = (id,value) => { $(id).textContent=value; };
const pressed = (b,on) => b.setAttribute('aria-pressed',String(on));
const auto = new URLSearchParams(location.search).get('auto')==='1';
const {t,lang,setLang,apply} = words(tables);
playZoom({surface:null});
const rec = auto ? null : lab('bucketline',{lang,version:'3',notice:'a'});
rec?.notice($('notice'));
rec?.toggle($('record'));
for(const card of ['#more','#moreEnd']){
  hubLink(card,{lang});
  siteMark(card,{lang});
}

const prefs = {
  look:['dawn','dusk'], sound:['on','off'], motion:['full','still'], tool:gear,
};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const defaults = {look:'dawn',sound:'on',motion:reduced.matches?'still':'full',tool:'plain'};
const owner=writer(ownership,window,auto);
const {data,update,refresh,reload}=openSave(defaults,prefs,auto,()=>warning('storage'),owner);
function warning(id) { text('warning',t(id)); $('warning').hidden=false; }

const options = settings('bucketline',Object.fromEntries(Object.entries(prefs)
  .map(([id,values])=>[id,{values,live:true,def:()=>data[id]}])),{rec});
const {cue,snd,music,bed} = audio(()=>owner.active && !auto && data.sound==='on',rec,lang);
let draw;
try { draw=village($('village')); } catch(error) { console.error(error); }
$('board').classList.toggle('flat',!draw);

let screen, previous, daily=false, selected;
const coach=guide();
const paint=picture($('picture'),{t});
const paintCorner=corner($('corner'),{t,onStars:()=>pause(),onWind:()=>remark(windWords()),onNight:()=>remark(nightWords())});
// The village as it lies on this screen, and a remark the player asked for.
let lie=ground(390,600), remarkText='';
function survey() {
  const {clientWidth:w,clientHeight:h}=$('board');
  if (w && h && screen==='game') lie=ground(w,h);
}
addEventListener('resize',function resized() { if (screen==='game') renderOrder(); });
let job='line', call, moment, asked, looked=-1, guiding=false, dirty=true, taughtNow='';
const recap=()=>{ moment=moments(state,t); dirty=true; };
function ambience() {
  bed?.(screen==='game' && !film ? state.heat.reduce((sum,h)=>sum+(burning(h)?h:0),0) : null);
}
let dry=false, result, checkpointId, tab='people', closeness, closeTold=true;
// The readouts the first two fires have brought in. No list means all of them.
let stage, hearts=false;
const shows=part=>!stage || stage.shown.has(part);
function restage() {
  const calm=guiding && coach.step!=='done' && data.paced===true && !film;
  stage=calm?stages(state,asked || coach.step!=='roof'):null;
  // Someone asked says no for lack of trust, or a favour can be called. Show
  // the hearts from here on.
  if (asked && ([speaker,...pair].some(i=>replies[i].reason==='norm:risk') ||
    pair.some(i=>state.favours?.includes(i) && replies[i].action!==replies[i].plan))) hearts=true;
  if (hearts) stage?.shown.add('trust');
}
let state, post, pair=[], replies, speaker, pass, film, award;
const show = screens(['menu','options','game','end','town'],page=>{
  screen=document.body.dataset.screen=page;
  $('language').hidden=page!=='menu' && page!=='town';
  $('pause').hidden=page==='end';
  text('pause',t(page==='game'?'pause':'options'));
  $('rooms').hidden=page!=='menu' && page!=='town';
  pressed($('campaign'),page==='menu' && !daily);
  pressed($('townLink'),page==='town' && !dry);
  pressed($('daily'),page==='menu' && daily);
  if (page!=='game' && page!=='options') guiding=false;
  ambience();
  dirty=true;
  document.body.dataset.motion=auto?'still':data.motion;
  document.body.dataset.look=data.look;
  window.scrollTo(0,0);
});
const locationName = s => t(villages[s.level]);
const best = s => bestScore(data,s);

const missionNo = s => dry ? t('season')+' '+data.dry.fires.length+' · '
  : s.fireId ? (mission(s.fireId).index+1)+' · ' : '';
const motion = () => !auto && !reduced.matches && data.motion==='full';
const arrow = d => ({1:'→','-1':'←',3:'↓','-3':'↑'}[d] || '');
// With every fire out, the turns to the last embers.
const toHold=s=>s.outcome || s.heat.some(burning)?0:s.sparks.findLastIndex(wave=>wave.length)+1-s.turn;
function header() {
  const s=state;
  // One line at 360px. Pad with a figure space so turn 10 is no wider, and
  // drop the place where a date, a season or a replay already fills the line.
  const turn=t(film?'replayTurn':'turn',{n:String(s.turn+Number(!s.outcome)).padStart(2,'\u2007')}).replaceAll(' ','\u00a0');
  text('eyebrow',[(s.day?s.day+' · ':missionNo(s))+(s.day||dry||film&&s.fireId?'':locationName(s)),shows('embers')&&turn]
    .filter(Boolean).join(' · ').replace(' ·  · ',' · '));
  $('wind').dataset.wait=String(!shows('spread'));
  $('lost').dataset.wait=String(!shows('lost'));
  const hold=toHold(s);
  text('title',hold>0?t.count('holdOn',hold):t('goal'));
  const wind=s.wind[s.turn];
  const both=s.level===4 && s.turn%2===1;
  text('wind',t('wind')+' '+(both?arrow(-wind):'')+arrow(wind)+(s.wind[s.turn+1]?'  › '+arrow(s.wind[s.turn+1]):''));
  const direction=d=>t(({1:'right','-1':'left',3:'down','-3':'up'})[d]);
  $('wind').setAttribute('aria-label',[t('wind'),wind&&direction(wind),both&&direction(-wind),
    s.wind[s.turn+1] && t('windNext')+' '+direction(s.wind[s.turn+1])].filter(Boolean).join(', ').replace(', ',' '));
  text('water',t('water')+' '+s.water+'/'+capacity(s)+(s.outcome?'':' +'+spring(s)));
  const pips=document.createElement('span');
  pips.setAttribute('aria-hidden','true');
  for (let i=0;i<capacity(s);i++) {
    const pip=document.createElement('i');
    if (i<s.water) pip.className='full';
    pips.append(pip);
  }
  $('water').append(pips);
  text('lost',t('lostCount')+' '+losses(s)+'/2');
}
// The first fire keeps its goals until the end. Nothing before it or during
// it says how to meet them.
const goalsLater=s=>s.fireId==='buckets' && (data.paced===true || newcomer(data)) && taught(data,s.fireId);
function goalList(id,s,got,first) {
  const m=dry || (id!=='results' || s.outcome!=='won') && goalsLater(s)?null:mission(s.fireId);
  $(id).hidden=!m;
  if (!m) return;
  const end=id==='results', won=s.outcome==='won';
  // A first win of fire 1 lists what was earned and says that goals come later.
  const opening=first && s.fireId==='buckets';
  const met=end && !won?aims(t,{...s,outcome:''}).filter(aim=>aim.state==='done').map(aim=>aim.goal):[];
  const near=end?earned({...s,outcome:'won'}):[];
  const goals=opening?got:first?[...got,...m.goals.filter(goal=>!got.includes(goal))]:m.goals;
  text(id,end && !won?t('onlyWins'):opening && !got.length?'':t(end?'earned':'targets')+(opening?'':' · '+got.length+'/3'));
  const say=key=>{
    const line=document.createElement('span');
    line.textContent=t(key);
    $(id).append(line);
  };
  let landed=0;
  for (const [k,goal] of goals.entries()) {
    if (first && !opening && k===got.length) say('another');
    const line=document.createElement('span');
    const star=document.createElement('b'), hit=got.includes(goal);
    star.textContent=hit?'★ ':met.includes(goal)?'✓ ':'☆ ';
    if (hit) {
      star.className='earned';
      star.style.setProperty('--delay',landed++*140+'ms');
    }
    line.append(star,goalText(t,goal,s,end && !near.includes(goal) && (won || !goal.startsWith('fast')),m.rules.includes('goat')?goatNames(s).own:''));
    $(id).append(line);
  }
  if (opening) say('starsNew');
}
function map() {
  $('map').hidden=daily;
  $('board').hidden=!daily;
  if (daily) return;
  $('map').replaceChildren();
  $('map').setAttribute('aria-label',t('map'));
  // Before the first win one chapter is enough to see.
  const calm=!Object.keys(data.fires).length;
  for(const m of calm?campaign.slice(0,3):campaign) {
    if(m.index%3===0) {
      const name=document.createElement('b');
      name.textContent=t(m.chapter);
      $('map').append(name);
    }
    const b=document.createElement('button'), got=data.fires[m.id];
    const status=got?'cleared':available(data,m)?'open':'shut';
    b.dataset.status=status;
    // Stars only where a win has earned or missed them. A dim number is locked.
    b.textContent=m.index+1;
    if (got) {
      const stars=document.createElement('span');
      stars.textContent=m.goals.map(g=>got.includes(g)?'★':'☆').join('');
      b.append(stars);
    }
    b.id='fire'+m.index;
    b.setAttribute('aria-label',[m.index+1,t(m.id),t(status),(got?.length??0)+'/3'].join(' · '));
    pressed(b,selected===m);
    b.onclick=()=>{selected=m;menu();$('fire'+m.index).focus?.({preventScroll:true});};
    $('map').append(b);
  }
  if (calm) {
    const more=document.createElement('p');
    more.textContent=t('moreFires');
    $('map').append(more);
  }
}
function lessons(m) {
  const tips=new Set([m.lesson,...m.rules.filter(rule=>!data.seenRules?.includes(rule))]);
  return [...tips].filter(Boolean).map(key=>tipFor(m,key)).join(' ');
}
// Two choices clear the goat's tip. Say which one the goal counts.
const tipFor=(m,rule)=>t(rule+'Tip',rule==='goat'?goatNames(state):{})+(rule==='goat' && m.goals.includes('rescue')?' '+t('goatGoal'):'');
const goatNames=s=>({name:names[goatOwner(s)],own:t('own'+goatOwner(s))});
function savedButtons(id,...records) {
  const choices=records.filter(Boolean);
  const buttons=id==='watch' ? ['watch','watchOld'] : ['resume','resumeOld','resumeDaily'];
  buttons.forEach((key,i)=>{
    const record=choices[i], button=$(key);
    button.hidden=!record;
    if (!record) return;
    const title=record.fireId?t(record.fireId):record.day||locationName(record);
    text(key,t(id)+' · '+title);
    button.onclick=()=>{ snd.release(); load(record,id==='watch'); };
  });
}
// Where the player is: an unfinished fire, else the next one to win.
const currentFire=()=>mission(data.campaignCurrent?.fireId)??nextFire(data);
// A second line inside a button for what pressing it costs.
function captioned(id,label,...notes) {
  $(id).replaceChildren(label);
  for (const note of notes.filter(Boolean)) {
    const line=document.createElement('small');
    line.textContent=note;
    $(id).append(line);
  }
}
// Not an evening that would only switch off a building that is ready to help.
const unspent=(v,tool)=>{ const n=wasted(v,tool); return n?t.count('unspent',n)+(n<v.evenings?' '+t('unspentWork'):''):''; };
function menu() {
  refresh();
  dry=false;
  show('menu');
  apply();
  document.title=t('title');
  langLabel($('language'),lang());
  music.draw();
  film=pass=null;
  pair=[];
  post=-1;
  state=daily?start({day:utcDay()}):setup(data,selected);
  const locked=!daily && !available(data,selected);
  recap();
  map();
  text('title',t('title'));
  text('eyebrow','');
  text('where',daily?new Date(state.day+'T00:00Z').toLocaleDateString(lang()==='tr'?'tr':'en-GB',{day:'numeric',month:'short',timeZone:'UTC'})+' · '+locationName(state):missionNo(state)+t(selected.id));
  const intro=(!daily && lessons(selected)) || t(villages[state.level]+'Info');
  const old=!daily && selected.index%3===0 && data.fires[selected.id] && data.best[state.level];
  // The score keeps its word with it at the end of a line.
  const mark=best(state)?t('best',{n:best(state)}).replaceAll(' ','\u00a0'):old?t('credit',{n:old}):'';
  text('problem',[locked?t('locked'):'',intro,mark,daily?t('dailyRule')+' '+dailyShort(t,data):''].filter(Boolean).join(' '));
  goalList('goals',state,data.fires[selected.id]??[]);
  // One slot holds the unfinished fire, so a new one deletes it. Resume leads.
  // The other button says what it deletes.
  const kept=daily?data.dailyCurrent:data.campaignCurrent;
  const again=kept && (daily?kept.day===state.day:kept.fireId===selected.id);
  captioned('play',t(again?'startOver':'play'),
    kept && t('drops',{name:kept.fireId?t(kept.fireId):kept.day,n:kept.moves.length+1}),
    !daily && !locked && unspent(data.town,data.tool));
  $('play').className=kept?'quiet':'primary';
  $('resume').className=kept?'primary':'';
  $('play').disabled=locked;
  const revision=data.revision;
  $('play').onclick=()=>begin(daily?start({day:utcDay()}):state,false,revision);
  if (daily) savedButtons('resume',data.dailyCurrent,data.campaignCurrent,data.current);
  else savedButtons('resume',data.campaignCurrent,data.current,data.dailyCurrent);
  savedButtons('watch',data.campaignLast,data.last);
  $('legacy').hidden=$('resumeOld').hidden && $('resumeDaily').hidden;
  $('roofs').replaceChildren();
  if (daily) roofs();
}
$('language').onclick=()=>{setLang(targetOf(lang())); if (screen==='town') town(tab); else menu();};
$('townLink').onclick=()=>{dry=false;town();};
$('switchMode').onclick=()=>{dry=!dry;town();};

function town(view='people',before) {
  refresh();
  show('town');
  apply();
  langLabel($('language'),lang());
  $('board').hidden=true;
  film=pass=null;
  tab=view;
  const run=dry && data.dry ? tonight(data,true) : null;
  const v=run?.village ?? (dry?villageState():data.town);
  const s=run?.current;
  const pending=dry ? s && !s.outcome : data.campaignCurrent;
  const last=!dry && data.campaignLast;
  const retry=last && replay(last).outcome==='lost';
  let board;
  if (pending) board=dry?s:replay(pending);
  else if (dry) {
    const fresh=!run || run.over;
    board=fresh?dryBoard(data.drySeed,0,villageState()):dryBoard(data.dry.seed,run.survived,v,data.dry.v??1);
  } else if (retry) board=setup(data,mission(last.fireId),last.seed);
  else board=setup(data,nextFire(data)??campaign.at(-1));
  // A season borrows campaign boards. Its fires go by number, not by their names.
  const name=dry?t('dryFire',{n:(run?.survived??0)+1}):t(board.fireId);
  let label=t(pending?'resume':retry?'retry':'forward')+' · '+name;
  if (dry && (!run || run.over)) label=t('newSeason');
  captioned('continue',label,!pending && !run?.over && unspent(v,dry?'plain':data.tool));
  // Settings describes the fire this page leads to.
  state=board;
  const unlocked=parts(data);
  // Only what was seen. A step here would say the guide is over.
  if (view==='ledger' && unlocked.early) update(d=>{
    d.guidance={...d.guidance,seen:[...(d.guidance?.seen??[]),'ledger']};
  });
  const revision=data.revision;
  const select=id=>town(id);
  const buy=(id,i)=>{
    const prior=snapshot(data.ledger);
    const ok=update(d=>d.revision===revision && visit(d,dry,id,i));
    if (ok) cue('select'); else warning('conflict');
    town(view,ok?prior:null);
  };
  // The board this village would get after one more evening is spent.
  const later=!pending && !(dry && (!run || run.over)) && (village=>dry
    ? dryBoard(data.dry.seed,run.survived,village,data.dry.v??1)
    : setup({...data,town:village},mission(board.fireId),board.seed));
  achievements('milestones',t,lang(),before,data.ledger);
  showTown({t,lang:lang(),d:data,v,tab,dry,board,select,buy,settled:s?.outcome && s,show:unlocked,later,before,
    pending:Boolean(pending),over:run?.over,survived:run?.survived??0});
  // With evenings to spend the neighbours come first.
  $('continue').className=v.evenings && !pending && !run?.over?'':'primary';
  $('continue').onclick=()=>{
    if (!dry && pending) load(pending,false);
    else begin(board,false,revision);
  };
  $('seasonReplay').hidden=!s?.outcome;
  $('seasonReplay').onclick=()=>load(save(s),true);
  $(view==='people' && !before?'continue':'panel').focus?.({preventScroll:true});
}
$('daily').onclick=()=>{daily=true;menu();};
$('campaign').onclick=()=>{daily=false;menu();};

function change(id,value) {
  options.track(id,value,data[id]);
  update(d=>{ d[id]=value; });
  preferences();
  $('pref-'+id+'-'+value).focus?.({preventScroll:true});
}
function preferences() {
  $('prefs').replaceChildren();
  for (const id of ['look','sound','motion','tool']) {
    const values=prefs[id];
    if (id==='tool' && (previous==='game'||dry||previous==='menu'&&daily)) continue;
    const row=document.createElement('p');
    row.setAttribute('role','group');
    row.setAttribute('aria-label',t(id==='tool'?'kit':id));
    const name=document.createElement('b'), choices=document.createElement('span');
    name.textContent=t(id==='tool'?'kit':id);
    row.append(name,choices);
    for (const [i,value] of values.entries()) {
      const b=document.createElement('button');
      b.id='pref-'+id+'-'+value;
      b.textContent=t(value);
      b.disabled=id==='tool' && i>data.unlocked;
      if (b.disabled) {
        const lock=document.createElement('small');
        lock.textContent=t('gearLocked',{n:i*3});
        b.append(lock);
      }
      pressed(b,data[id]===value);
      b.onclick=()=>change(id,value);
      choices.append(b);
    }
    if (id==='tool') {
      const rule=document.createElement('small');
      rule.textContent=t('gearRule');
      row.append(rule);
    }
    $('prefs').append(row);
  }
}
function pause() {
  if (!['menu','game','town'].includes(screen)) return;
  rememberTips();
  previous=screen;
  const m=mission(state.fireId);
  text('rule1',t('rule1',{n:state.sparks[7].length}));
  goalList('progress',state,data.fires[m?.id]??[]);
  // The map already lists the goals of the fire it shows.
  if (screen!=='game') $('progress').hidden=true;
  // Where a goal counts heat or spares, say how much there is so far.
  if(m && !dry && screen==='game' && !$('progress').hidden && m.goals.some(goal=>/^(heat|spare)/.test(goal))) $('progress').prepend(t('totals',{n:state.damage,used:state.used})+' · ');
  // What the fire screen leaves out: where this is, what wins it and what helps.
  const fire=screen==='game', helping=fire?bonuses(t,state):'';
  $('thisFire').hidden=$('barKey').hidden=!fire;
  text('thisFire',fire?[missionNo(state)+(m?t(m.id):state.day??locationName(state)),t('goal')].join('. ')+'.'+(helping?' '+t('helping')+': '+helping+'.':''):'');
  text('barKey',t('barKey'));
  $('special').replaceChildren();
  for(const rule of m?.rules??[]) {
    const p=document.createElement('p');
    p.textContent=tipFor(m,rule)+' '+t(rule+'Rule');
    $('special').append(p);
  }
  snd.hold();
  show('options');
  $('return').focus?.({preventScroll:true});
  preferences();
  $('leave').hidden=previous!=='game';
  // The first fires stay clear of it. Ending the advice is one tap away here.
  $('skip').hidden=previous!=='game' || !guiding || !coach.step || coach.step==='done';
  $('closeRule').hidden=!parts(data).watch;
  $('replays').hidden=previous!=='menu' || $('watch').hidden && $('watchOld').hidden;
  text('leave',t(film?'menu':'leave'));
  text('return',t(previous==='game'?'resume':'close'));
}
function resume() {
  snd.release();
  if (previous==='menu') menu();
  else if (previous==='town') town(tab);
  else {
    show('game');
    // The phone may have turned while this was paused.
    renderOrder();
  }
  $('pause').focus?.({preventScroll:true});
}
$('pause').onclick=pause;
$('return').onclick=resume;
$('leave').onclick=()=>{
  if (!film && !dry) rec?.end('left',{turn:pass?.next.turn??state.turn});
  snd.release();
  if (dry) town(); else menu();
};
onLeave(()=>{ if (!auto && screen==='game') pause(); });
// Reduced motion draws only on a change, and a browser may drop the picture of a hidden page.
page.addEventListener('visibilitychange',()=>{ dirty=true; });
addEventListener('keydown',event=>{
  if (owner.active && !onControl(event) && isPauseKey(event)) {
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
    const label=v=>v===RUIN?'×':String(v);
    const soaked=h===0 && state.wet[i]>0;
    const current=soaked?t('wetFor',{n:state.wet[i]}):label(h);
    const future=preview && h!==after?'→'+label(after):'';
    const tag=document.createElement('span');
    b.dataset.soaked=String(soaked);
    b.dataset.scorched=String(h>=9 && h<RUIN);
    const number=document.createElement('strong');
    number.textContent=current+future;
    // Beside the name, where a two-digit preview cannot push it off the label.
    tag.append(names[i]+(h>=SPREAD && h<RUIN?' !':''),number);
    const markers=[state.goat===i?t('goat'):'',state.gap===i?t('gap'):'',state.due===i?'♥!':''].filter(Boolean).join(' ');
    if (markers) {
      const mark=document.createElement('small');
      mark.textContent=markers;
      tag.prepend(mark);
    }
    const mood=moment.moods[i];
    const portrait=b.children[0];
    // Leave the corner to the label and put the embers on the other side.
    b.dataset.marked=String(Boolean(markers));
    b.replaceChildren(portrait?.getAttribute('data-mood')===mood?portrait:face(i,mood),tag);
    const status=h===RUIN?t('ash'):h>=SPREAD?t('danger'):h?t('burning'):t('safe');
    const description=[names[i],labelMood(mood),status,h+future,state.wet[i]?t('wet')+' '+state.wet[i]:'',
      markers,state.due===i?t('due',{name:names[i]}):''];
    // Show both waves, even on the same roof. A soak or break can
    // intercept an incoming ember. Only the preview predicts net heat.
    // None can land on a firebreak.
    if (!state.outcome && h!==RUIN && i!==state.gap) for (const offset of [0,1]) {
      const wave=state.sparks[state.turn+offset];
      const n=wave?.reduce((sum,[j,h])=>sum+(j===i?h:0),0);
      if (!n) continue;
      const ember=document.createElement('b');
      ember.className=offset?'nextEmber':'ember';
      ember.textContent=(offset?'◇':'✦')+'+'+n;
      b.append(ember);
      description.push(t(offset?'emberNext':'emberNow',{n}));
    }
    b.setAttribute('aria-label',description.filter(Boolean).join(' · '));
    pressed(b,post===i);
  }
}
function selectRoof(i) {
  if (pass||film) return;
  if (guiding && burning(state.heat[i])) coach.roof();
  post=i;
  looked=-1;
  selectJob('line');
  cue(replies.some(r=>r.action!==r.plan)?'answer':'select');
}
function selectJob(next) {
  if (pass||film) return;
  asked=true;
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
    else if (pair.length<size()) pair=[...pair,i];
    else {
      // The advice names who leaves. Else the latest pick gives way.
      const {swap}=guiding?coach.judge(state,post,pair,call,dispatch(state,order(),replies),t):{};
      const out=swap?.who===i?swap.out:pair.at(-1);
      pair=[...pair.filter(j=>j!==out),i];
    }
  }
  if (!pair.includes(call)) {
    call=undefined;
    replies=council(state,post,job);
  }
  speak(i);
  asked=true;
  looked=i;
  renderOrder();
  cue(replies[i].action===replies[i].plan?'select':'answer');
}
function order() {
  const [a,b,c]=pair.toSorted((x,y)=>x-y);
  if (call!==undefined) return [post,a,b,job,c??null,call];
  if (job==='river') return [post,a,b,job,c];
  return job==='line'?[post,a,b]:[post,a,b,job];
}
// A full order speaks through the same neighbour live and in the replay:
// the called favour, else the first objection, else the first name.
function speak(tapped) {
  if (pair.length<size()) speaker=tapped;
  else {
    const ids=crew(order());
    speaker=call??ids.find(i=>replies[i].action!==replies[i].plan)??ids[0];
  }
}
function consult() {
  call=film?.moves[state.turn]?.[5];
  replies=council(state,post,job,call);
  speaker=required(state,post,job);
  if (speaker<0) speaker=replies.findIndex((r,i)=>r.action==='line' && state.spare[i]);
  if (speaker<0) speaker=replies.findIndex(r=>r.action!==r.plan);
  if (film && pair.length) speak();
  if (speaker<0) speaker=post;
  renderOrder();
}
function orders(s) {
  const m=mission(s.fireId);
  // Each job this fire can offer keeps its place, also when it is not on offer.
  const open=jobs(s,post), choices=m?['line','shed','promise','river'].filter(key=>key==='line' || m.rules.includes(key)):open;
  $('jobs').replaceChildren();
  if(choices.length>1) for(const key of choices) {
    const b=document.createElement('button');
    b.textContent=label(t,'ask',key);
    b.id='ask'+key;
    b.disabled=Boolean(pass||film) || !open.includes(key);
    // The well is what everyone does. The rest stand where they happen.
    // An owner who stands there for the goat keeps the shed too.
    b.dataset.away=String(key==='line' || b.disabled || !asked || key==='shed' && pair.includes(post) && replies[post].action==='rescue');
    const spot=key==='river'?lie.at([lie.dock,lie.river+.75],.3):lie.at(lie.home(key==='shed'?post:Math.max(0,required(s,post,'promise'))));
    b.style.setProperty('--x',spot[0]+'px');
    b.style.setProperty('--y',spot[1]+'px');
    pressed(b,key===job);
    b.onclick=()=>{
      // Tap it again to go back to the well.
      selectJob(key===job?'line':key);
      cue('select');
      $('ask'+key).focus?.({preventScroll:true});
    };
    $('jobs').append(b);
  }
  showGuide();
  // New actions appear with the roof controls. Environmental changes
  // wait for the first affected shift, when their forecast is visible.
  const when={well:1,kiln:5,cape:1};
  const lesson=m?.lesson;
  let tip='';
  if (stage?.news && s.fireId!=='buckets') tip=newsText(t,stage.news,s);
  else if (s.due>=0) tip=t('due',{name:names[s.due]});
  else if (job!=='line') tip=job==='shed' && !film && shedRefusal(s) || t(job+'Tip');
  else if (!film && m && lesson!=='line') {
    if (!s.turn) tip=[...new Set([lesson==='wind'?lesson:'',...m.rules.filter(k=>!data.seenRules?.includes(k))])]
      .filter(Boolean).map(k=>tipFor(m,k)).join(' ');
    if (when[lesson]===s.turn) tip=tipFor(m,lesson);
  }

  // The picture has room for one sentence, so it takes the first new rule.
  const fresh=m && !film && !s.turn?m.rules.filter(k=>!data.seenRules?.includes(k)):[];
  taughtNow=film || guiding || !m?'':fresh.length?t(fresh[0]+'Tip',fresh[0]==='goat'?goatNames(s):{})
    :when[m.lesson]===s.turn || m.lesson==='wind' && !s.turn && !data.seenRules?.length?t(m.lesson+'Tip'):'';
  text('tip',tip);
}
// Say why the owner of the chosen roof will not take the shed down.
function shedRefusal(s) {
  const {action,plan,reason}=replies[post];
  if (action===plan) return '';
  const [key,n]={'norm:goat':['shedGoat'],'norm:property':['shedTrust',s.trust[post]],'norm:spent':['shedTired',s.energy[post]]}[reason]??[];
  return key?t(key,{name:names[post],n}):'';
}
const labelMood=mood=>t('mood'+mood[0].toUpperCase()+mood.slice(1));
function says(i) {
  return answerWords(t,replies[i],state.turn,{gap:state.gap===i,spare:hasSpare(state,i),
    promised:job==='promise' && required(state,post,job)===i,called:i===call,
    trust:shows('trust')?state.trust[i]:undefined});
}
function replyBubble() {
  const {beats,moods}=moment;
  const voice=$('voice');
  const beat=!film && !pair.length && !asked && beats.length>0;
  // On the guided fire nobody answers before the player asks.
  const unasked=guiding && !asked && !beat;
  $('reply').dataset.kind=beat?'beat':unasked?'neutral':replies[speaker].verdict;
  if (beat) {
    voice.replaceChildren();
    // Losses first. Four lines fit, so on a full turn the unused bucket gives way.
    const loss=({key})=>Number(['lostHome','gone','broken','ignored'].includes(key));
    for (const {i,text} of beats.filter(({key})=>key!=='spareGone' || beats.length<4).sort((a,b)=>loss(b)-loss(a))) {
      const line=document.createElement('span');
      line.append(face(i,moods[i],32),text);
      voice.append(line);
    }
    text('reason','');
  } else if (unasked) {
    voice.textContent=t('unasked');
    text('reason','');
  } else {
    const words=says(speaker);
    voice.textContent=words.quote;
    voice.prepend(face(speaker,moods[speaker],56));
    text('reason',words.detail);
  }
  text('filmNews',film?beats.map(b=>b.text).join(' · '):'');
}
function showGuide() {
  const plan=guiding && pair.length===size()?dispatch(state,order(),replies):undefined;
  const prompt=guiding?coach.prompt(state,pair,speaker,replies,t,plan,post,call):'';
  $('guide').hidden=!prompt;
  $('readAnswer').disabled=false;
  $('readAnswer').hidden=coach.step!=='read';
  text('prompt',prompt);
  $('game').dataset.step=prompt?coach.step:'';
}
function rememberTips() {
  if (guiding) update(coach.store);
}
$('readAnswer').onclick=()=>{
  coach.read();
  showGuide();
  $('send').focus?.({preventScroll:true});
};
$('skip').onclick=()=>{
  coach.skip();
  rememberTips();
  // Back to the fire, which draws itself again without the advice.
  resume();
  $('roofs'+post).focus?.({preventScroll:true});
};
addEventListener('pagehide',rememberTips,true);
// No roof burns and the fire goes on. Say what ends it and what to do now.
// The same for the fire screen, in one sentence.
function calm(s) {
  const i=threatened(s), by=i<0?'':wetBy(s,i);
  return i<0?t.count('waitSafe',toHold(s)):t(by==='shed'?'waitShed':by?'waitWet':'waitRest',{name:names[i],own:t('own'+i)});
}
function toWait(s) {
  const i=threatened(s), by=i<0?'':wetBy(s,i);
  // The guide gives the advice while it is on. This line gives the state.
  if (guiding && coach.step==='evening') return t('waiting',{n:falls(s)});
  const how={favour:'byFavour',river:'byRiver',promise:'byPromise'}[by];
  return t(i<0?'hold':by==='shed'?'prepareShed':by?'prepare':'thirsty',{n:falls(s),name:names[i]})+(how?' '+t(how):'');
}
function renderOrder() {
  dirty=true;
  // Measure with the right row of buttons showing. Everything lies by this.
  $('send').parentElement.hidden=Boolean(film);
  $('film').hidden=!film;
  survey();
  if (guiding) coach.picked(pair.length===size());
  restage();
  header();
  text('bonuses',bonuses(t,state));
  const s=state;
  // A firebreak takes no embers, so it is not named.
  const waves=s.sparks.map(wave=>wave.filter(([i])=>i!==s.gap));
  const next=waves.findIndex((wave,i)=>i>=s.turn && wave.length);
  const wave=next===-1?t('clear'):t('wave')+' · '+(next===s.turn?t('now'):t('later',{n:next+1}))+' · '+
    waves[next].map(([i,h])=>names[i]+' +'+h).join(' / ');
  $('forecast').replaceChildren(wave);
  const thresholds=document.createElement('span');
  thresholds.textContent=[shows('spread')&&t('heat'),t('emberKey')].filter(Boolean).join(' · ');
  $('forecast').append(thresholds);
  $('forecast').dataset.wait=String(!shows('embers'));
  // Goals wait for the second fire, which opens with its goat alone.
  const rows=stage && s.fireId==='buckets'?[{state:'news',text:stage.news?newsText(t,stage.news,s):''}]
    :[...aims(t,s).filter(({goal})=>!stage || goal==='rescue'),
      // The heading counts the turns to hold. Two counts would not agree.
      ...(shows('falls') && !(toHold(s)>0)?[{state:'falls',text:falls(s)?t('falls',{n:falls(s)}):t('clear')}]:[])];
  $('aims').replaceChildren(...rows.map(aim=>{
    const line=document.createElement('span');
    line.textContent=aim.text;
    line.dataset.state=aim.state;
    return line;
  }));
  orders(s);
  replyBubble();
  $('pick').replaceChildren(t(job==='river'?'pickRiver':'pick',{name:names[post]}));
  const stats=document.createElement('span');
  stats.textContent=[shows('energy')&&t('statEnergy'),shows('trust')&&t('statTrust')].filter(Boolean).join('  ');
  $('pick').append(stats);
  const ready=pair.length===size();
  const plan=ready?dispatch(s,order(),replies):null;
  const preview=plan?play(s,order()):film?play(s,[]):null;
  // On a guided fire the button takes the place of Skip, beside the advice.
  const calls=$(guiding?'guideCalls':'calls');
  $('calls').replaceChildren();
  $('guideCalls').replaceChildren();
  // On a guided fire a favour would take the owner away from the goat.
  const freeing=i=>guiding && replies[i].action==='rescue' && advice(s).goat;
  for (const i of s.favours??[]) {
    if (freeing(i) || film || pass || !pair.includes(i) || (i!==call && replies[i].action===replies[i].plan)) continue;
    const b=document.createElement('button');
    b.id='call'+i;
    const words=t(i===call?'undoCall':'call',{name:names[i]});
    b.textContent=t(i===call?'undoHere':'callHere');
    // It takes the place of their answer: beside them at home, above them in line.
    const act=replies[i].action, spot=lie.stand(i,pair.indexOf(i),act,post,size());
    const [x,y]=lie.at(spot), away=act!=='rescue' && spot.join()!==lie.home(i).join();
    // Beside a rescuer lies the goat, so it goes on their other side.
    b.style.setProperty('--x',Math.max(4,Math.min(lie.w-68,x+(act==='rescue'?-92:away?-46:15)))+'px');
    b.style.setProperty('--y',y-lie.person*(away?1.05:.3)-46+'px');
    b.setAttribute('aria-label',words);
    b.onclick=()=>{
      call=call===i?undefined:i;
      replies=council(state,post,job,call);
      speak(i);
      renderOrder();
      cue(call===i?'select':'answer');
      $('call'+i)?.focus?.({preventScroll:true});
    };
    calls.append(b);
  }
  $('calls').hidden=!$('calls').children.length;
  $('guideCalls').hidden=!$('guideCalls').children.length;
  for (const [i,r] of replies.entries()) {
    const b=buttonAt('crew',i,toggle);
    b.style.setProperty('--coat',colors[i]);
    b.className=r.action===r.plan?'yes':'';
    b.disabled=Boolean(film || pass);
    // A spent favour says so on the same line, so the rows below stay put.
    const mark=[s.favours?.includes(i)?t('favour'):s.prep?.favours?.includes(i)?t('favourUsed'):'',s.prep?.covers?.includes(i)?t('cover'):'',
      s.prep?.restored?.includes(i)?t('restored'):''].filter(Boolean).join(' · ');
    const {quote,detail}=says(i);
    b.setAttribute('aria-label',[quote,detail,labelMood(moment.moods[i]),mark,hasSpare(s,i)?t('hasSpare'):'',shows('energy')&&t('energy')+' '+s.energy[i],shows('trust')&&t('trust')+' '+s.trust[i]].filter(Boolean).join(' · '));
    pressed(b,pair.includes(i));
    b.replaceChildren();
    if (mark) {
      const tag=document.createElement('small');
      tag.textContent=mark;
      b.append(tag);
    }
    const change=preview ? Math.sign(preview.trust[i]-s.trust[i]) : 0;
    const trust='♥ '+s.trust[i]+(change>0?'↑':change<0?'↓':'');
    const action=r.action==='line' && hasSpare(s,i)?t('carrySpare'):t(r.action);
    for (const [tag,content] of [['b',names[i]],['em',action],['span',[shows('energy')&&'⚡'+s.energy[i],shows('trust')&&trust].filter(Boolean).join(' ')||'\u00a0']]) {
      const el=document.createElement(tag);
      el.textContent=content;
      if (tag==='b' && hasSpare(s,i)) {
        // Beside the name, so the card keeps its height.
        const holds=document.createElement('i');
        holds.textContent='+'+t('spareMark');
        el.append(holds);
      }
      b.append(el);
    }
  }
  roofs(preview);
  let effect=film?restWords(s):job==='river'?t('pickRiver'):s.heat.some(burning)?t('solo'):toWait(s);
  if (plan) {
    // The box holds two rows. A promise and the well come first, and a sixth
    // item is left out. The roofs and the cards show it too.
    const lines=[];
    if (s.due>=0) lines.push(t(preview.kept>s.kept?'willKeep':'willBreak'));
    if (job==='promise') lines.push(plan.due<0?t('noDeal'):preview.broken>s.broken?t('willBreak'):t('owes',{name:names[plan.due]}));
    if (goatStays(plan,preview)) lines.push(t('goatStays',{own:t('own'+s.goat)}));
    lines.push(t('water')+' '+s.water+'→'+preview.water);
    // A lone last bucket still pours, so only one of the two goes without.
    const without=crew(order()).filter((_,k)=>plan.actions[k]==='dry');
    if (without.length) lines.push(s.water?t('dryFor',{name:without.map(i=>names[i]).join(', ')}):t('dry'));
    if (job==='river') lines.push(t(plan.trip?'lastBoat':'failedTrip'));
    if (plan.gap>=0) lines.push(t('costShed'));
    if (plan.actions.includes('rescue')) lines.push(t('freed'));
    lines.push(...sites.filter(i=>plan.cool[i]).map(i=>t('roofCool',{own:t('own'+i),n:plan.cool[i]})));
    if (plan.shield.length) lines.push(t('shield'));
    if (plan.brought.length) lines.push('+'+plan.brought.length+' '+t('extra'));
    if (plan.drill) lines.push(t('drillBuilt')+' +1');
    // Running someone out of energy costs closeness once a fire. Right after
    // the well, so a long line cannot scroll it away. A replay is over, and today's closeness
    // says nothing about it. Before closeness is explained, only say they tire.
    const worn=s.day||film?[]:sites.filter(i=>s.energy[i] && !preview.energy[i] && (!closeTold || closeness[i]) && !moment.worn.has(i));
    if (worn.length) lines.splice(lines.findIndex(line=>line.startsWith(t('water')))+1,0,t(!closeTold?'tiresOnly':worn.length>1?'tiresAll':'tires',{name:worn.map(i=>names[i]).join(', ')}));
    effect=lines.slice(0,5).join(' · ');
  }
  text('effect',effect);
  // One place above Send. The tip holds it until there is an order to judge.
  $('tip').hidden=!$('tip').textContent || Boolean(plan || film);
  $('effect').hidden=!$('tip').hidden;
  $('back').disabled=s.turn===0;
  $('advance').disabled=false;
  $('send').disabled=!ready || Boolean(pass);
  text('send',t(ready?(job==='river'?'sendThree':plan.actions.some(a=>['home','watchRoof','screen','pump','dry'].includes(a))?'sendAs':'send'):['','one','two','three'][size()-pair.length]));
  text('fill',restWords(s)+(s.due>=0?' · ♥→0':''));
  $('fill').disabled=Boolean(pass);
  if (screen==='game') scene(plan,preview);
}
// What a rest really brings: four from the hands, the spring's one, up to the brim.
function restWords(s) {
  const n=s.outcome?0:play(s,[]).water-s.water;
  return n?t('fill',{n}):t('fillFull');
}
const nightWords=()=>falls(state)?t.count('nightTrack',falls(state)):t('nightClear');
const windWords=()=>$('wind').getAttribute('aria-label');
function remark(words) {
  remarkText=words;
  sentence();
}
// The picture, its corner and the one sentence under it.
const beatWords={kept:'beatKept',broken:'beatBroken',pledged:'beatPledged',ignored:'beatIgnored',freed:'beatFreed',spareGone:'beatSpare',lostHome:'beatHome'};
let shown={};
function scene(plan,preview) {
  shown={plan,preview};
  remarkText='';
  const s=state, open=Boolean(asked || film || pass), beats={}, tones={};
  for (const {i,key} of moment.beats) if (beatWords[key]) {
    beats[i]=t(beatWords[key]);
    tones[i]=['kept','freed','pledged'].includes(key)?'good':'bad';
  }
  // The engine lists the order by name, not by who was tapped first.
  const ids=pair.toSorted((a,b)=>a-b), done=i=>plan?.actions[ids.indexOf(i)] ?? replies[i].action;
  let point;
  // Fire 2 opens on the goat, so the hand shows the roof and then its owner.
  if (guiding && coach.step!=='done' && !pass && (s.fireId==='buckets'?s.turn<2:!s.turn)) {
    if (!asked && s.heat.some(burning)) point={roof:post};
    else if (asked && pair.length<2) {
      // Someone from the pair the guide would praise, so it never has to take a pick back.
      const {goat,good}=advice(s), fits=o=>o.roof===post && o.plan.actions.every(action=>action==='line' || action==='rescue') && pair.every(j=>o.move.slice(1,3).includes(j));
      const best=good.find(fits), owner=goat && s.goat;
      const i=best?.move.slice(1,3).includes(owner) && !pair.includes(owner)?owner:best?.move.slice(1,3).find(j=>!pair.includes(j)) ?? replies.findIndex((r,j)=>r.action==='line' && !pair.includes(j));
      if (i>=0) point={person:i};
    }
  }
  paint(lie,{s,post,open,pair,replies,plan,preview,job,shows,film,point,done,busy:pass,freeing:guiding && advice(s).goat,call,beats,tones,moods:moment.moods});
  // A season's fires earn no stars. The first two fires show the goal itself,
  // and the stars once the guide is done.
  const hold=toHold(s);
  paintCorner({s,aims:dry || stage?[]:aims(t,s),goal:!stage || film?'':hold>0?t.count('holdShort',hold):t('goalShort'),
    night:nightWords(),label:windWords(),shows,film:Boolean(film || pass)});
  for (const i of sites) {
    const roof=$('roofs'+i), who=$('crew'+i), k=open?pair.indexOf(i):-1;
    const [x,y]=lie.at(lie.house(i),1), [px,py]=lie.at(lie.stand(i,k,done(i),post,size()));
    for (const [b,left,top] of [[roof,x,y],[who,px,py]]) {
      b.style.setProperty('--x',left+'px');
      b.style.setProperty('--y',top+'px');
    }
    who.dataset.home=String(k<0);
  }
  $('board').style.setProperty('--column',lie.column*lie.k+'px');
  $('board').style.setProperty('--person',lie.person+'px');
  $('game').dataset.ready=String(!$('send').disabled);
  // With nothing to wet or put out, Rest is the move.
  $('game').dataset.rest=String(!film && !pass && !pair.length && !s.heat.some(burning) && threatened(s)<0);
  sentence();
}
// What matters most now, in one sentence. A face goes with it if someone says it.
function line() {
  const s=state, {plan,preview}=shown, own=i=>t('own'+i), fallen=heat=>sites.filter(i=>s.heat[i]!==RUIN && heat[i]===RUIN);
  const list=ids=>ids.map(i=>names[i]).join(t('and'));
  const quote=i=>{
    const r=replies[i];
    if (r.action===r.plan) { const {quote}=says(i); return {who:i,text:quote.slice(quote.indexOf('“'))}; }
    if (job==='shed' && i===post && !film && shedRefusal(s)) return {who:i,text:shedRefusal(s)};
    return {who:i,text:t(r.action==='watchRoof'?s.gap===i?'sayGap':'sayStay'
      :r.action==='screen' && r.reason==='norm:risk'?'sayHot':label(k=>k,'say',r.action))};
  };
  if (remarkText) return {text:remarkText};
  if (film) return moment.beats.length?{who:moment.beats[0].i,text:moment.beats[0].text}:quote(speaker);
  const tip=guiding?$('prompt').textContent:'';
  if (plan) {
    const lost=fallen(preview.heat), dry=crew(order()).filter((_,k)=>plan.actions[k]==='dry');
    if (guiding) {
      const {text,ok,falls,change}=coach.judge(s,post,pair,call,plan,t), no=crew(order()).find(i=>replies[i].action!==replies[i].plan);
      if (dry.length && (ok || !text)) return {text:s.water?t('drySay',{name:list(dry)}):t('dry')};
      if (!s.turn && no===undefined && (ok || !text)) return {text:t('guideSend')};
      // The home that falls is marked on the picture, so say what saves it.
      if (text) return {text:falls?change:text};
      // Nobody at this roof does as well, so name the roof that matters.
      return {text:coach.tip(s,t)};
    }
    const worn=sites.filter(i=>s.energy[i] && !preview.energy[i]);
    const first=[
      lost.length && t('stillFalls',{name:list(lost)}),
      s.due>=0 && preview.kept===s.kept && t('breaksWord',{name:names[s.due]}),
      job==='promise' && plan.due<0 && t('noDeal'),
      job==='river' && !plan.trip && t('failedTrip'),
      goatStays(plan,preview) && t('goatStays',{own:own(s.goat)}),
      dry.length && t('dryFor',{name:list(dry)}),
      worn.length && t(!s.day && closeTold && worn.some(i=>closeness[i] && !moment.worn.has(i))?'tires':'tiresOnly',{name:list(worn)}),
      job==='promise' && t('owesNext',{own:own(plan.due)}),
      plan.gap>=0 && t('costShed'),
      job==='river' && t('lastBoat'),
      s.due>=0 && t('willKeep'),
    ].find(Boolean);
    return first?{text:first}:quote(speaker);
  }
  if (asked) {
    const agrees=looked>=0 && replies[looked].action===replies[looked].plan;
    if (looked>=0 && !agrees) return quote(looked);
    if (guiding && coach.step==='pick') return {text:pair.length?t('guideOne'):tip};
    if (agrees && pair.includes(looked)) return quote(looked);
    if (guiding) {
      // Energy is over everyone's head now, so this is when to say what it is.
      if (!pair.length && stage?.news==='energy') return {text:t('newEnergy')};
      const {goat,roof}=advice(s);
      if (goat && roof===post) return {text:tip};
    }
    if (job!=='line') return {text:job==='shed' && shedRefusal(s) || t(job+'Tip')};
    return {text:t(job==='river'?'pickRiver':'pickFor',{own:own(post)})};
  }
  const falling=fallen(play(s,[]).heat);
  if (guiding) return {text:guided(s,tip,falling.length>0)};
  if (s.due>=0) return {who:s.due,text:t('dueNow',{own:own(s.due)})};
  if (taughtNow) return {text:taughtNow};
  if (falling.length) return {text:t('fallsNow',{name:list(falling)})};
  const bad=moment.beats.find(b=>['lostHome','gone','broken'].includes(b.key)) ;
  if (bad) return {who:bad.i,text:bad.text};
  // The first fire that shows stars instead of the goal says what they are.
  if (s.turn<2 && s.fireId && !dry && data.paced===true && Object.keys(data.fires).length===2) return {text:t('starsHere')};
  if (!s.heat.some(burning)) return {text:calm(s)};
  const next=s.sparks.findIndex((wave,k)=>k>=s.turn && wave.some(([i])=>i!==s.gap));
  if (next>s.turn+1) return {text:t('farSparks',{n:next+1,name:list(s.sparks[next].map(([i])=>i))})};
  return {text:t('whichRoof')};
}
// Before a roof is tapped. The words and the hand always mean the same roof.
function guided(s,tip,falling) {
  if (coach.step!=='evening' || falling) return tip;
  const {kind,roof,goat,call}=advice(s), first=s.fireId==='buckets', part=stage?.news, lit=s.heat.filter(burning).length;
  // Fire 1 leaves out what is not in the picture yet: embers are told by the
  // roof they hit, energy when the numbers show, trust by who refuses for it.
  // The first roof is often not the goat's. One pair can carry there and free it.
  if (part==='goat' && goat && s.goat>=0) return t('goatFirst',{own:t('own'+s.goat),roof:t('own'+roof)});
  if (part && !(first && ['trust','energy','embers'].includes(part))) return newsText(t,part,s);
  if (goat || call!==undefined) return tip;
  if (!lit) {
    if (kind==='hold') return t.count('waitSafe',toHold(s));
    if (kind!=='wet') return tip;
    return s.water<2?t('guideLow',{name:names[roof],own:t('own'+roof)}):!first || s.turn<4?t('guideWet',{name:names[roof]}):t('waitChoose');
  }
  if (first && s.turn===1 && s.heat[roof]>1 && s.heat[roof]<SPREAD) return t('guideNotch',{name:names[roof],own:t('own'+roof)});
  // Three turns with a hand to follow. Then which roof is the player's choice
  // on fire 1, which forgives it. On fire 2 the hottest roof often loses.
  if (first && s.turn>2 && lit+Number(threatened(s)>=0)>1 && ['cool','wet'].includes(kind)) return t('whichRoof');
  return kind==='wet' && !s.heat[roof]?t('guideWet',{name:names[roof]}):coach.tip(s,t);
}
function sentence() {
  const {who,text:words,more}=line();
  const text=document.createElement('p');
  text.textContent=words;
  if (more) {
    const small=document.createElement('small');
    small.textContent=more;
    text.append(small);
  }
  $('say').dataset.voice=String(who!==undefined);
  $('say').replaceChildren(...(who===undefined?[]:[face(who,moment.moods[who],44)]),text);
}

// Putting the house out leaves the goat inside. Say so while the owner can
// still go, where the goal or the next page of Can’s story needs it.
function goatStays(plan,preview) {
  const i=state.goat;
  return i>=0 && burning(state.heat[i]) && !preview.heat[i] && !plan.actions.includes('rescue') &&
    (mission(state.fireId).goals.includes('rescue') || i===1 && !data.town.people[1].events.rescue);
}
function conflict() {
  warning('conflict');
  if (dry) town(); else menu();
}
function begin(s,resuming=false,revision=data.revision) {
  const ok=update(d=>{
    if (revision!==d.revision) return false;
    // Their village opens one part at a time. See parts() in guide.js.
    if (!resuming && newcomer(d)) d.paced=true;
    if (dry) s=launchDry(d);
    else if (!resuming) launch(d,s);
    else if (stamp(d,s,false)!==JSON.stringify(resuming)) return false;
  });
  if (!ok) return conflict();
  checkpointId=stamp(data,s,dry);
  result=null;
  state=s;
  daily=Boolean(s.day);
  $('board').hidden=false;
  if (!daily && !dry) selected=mission(s.fireId)??campaign[s.level*3];
  closeTold=parts(data).watch;
  closeness=(dry?tonight(data,true).village:data.town).people.map(p=>p.standing);
  film=pass=null;
  coach.begin(data);
  hearts=false;
  guiding=!auto && !dry && coach.step!=='done' && taught(data,s.fireId);
  recap();
  award='';
  snd.unlock();
  cue('bell');
  // Keep village history, preparations and seasons local.
  const {prep,...board}=save(s);
  if (!dry) rec?.start({...options.snapshot(),...music.snapshot(),mode:s.day?'daily':'campaign',...board});
  show('game');
  nextOrder();
  $('title').focus?.({preventScroll:true});
}
function nextOrder() {
  asked=false;
  looked=-1;
  pair=[];
  job='line';
  // The roof the guide is about to name.
  post=firstRoof(state,guiding && coach.step!=='done');
  consult();
  if (!film && !dry) rec?.event('council',{turn:state.turn,post,answers:replies.map(r=>[r.verdict,r.reason,r.action])});
}
// The first two fires say more, or less, when a new player first wins them.
const firstWin=(d,s)=>!dry && d.paced===true && s.outcome==='won' && ['buckets','pasture'].includes(s.fireId) && !d.fires[s.fireId];
function commit(move) {
  if (pass || film || screen!=='game') return;
  const plan=dispatch(state,move,replies);
  const next=play(state,move);
  if (!dry) rec?.event('order',{move,actions:plan.actions,reasons:crew(move).map(i=>replies[i].reason),heat:next.heat,water:next.water});
  if (!update(d=>{
    if (stamp(d,state,dry)!==checkpointId) return false;
    const before=next.outcome?snapshot(d.ledger):null, first=firstWin(d,next);
    result=Object.assign(advance(d,next,dry),{before,first});
    if (guiding) {
      if (move.length || next.outcome || coach.step==='evening') coach.sent(state);
      coach.store(d);
    }
  })) return conflict();
  checkpointId=stamp(data,next,dry);
  cue(plan.cool.some(Boolean)?'pass':'select');
  // Everyone keeps the place they walked to.
  if (crew(move).join()!==pair.toSorted((a,b)=>a-b).join()) pair=crew(move);
  pass={plan,next,u:0,at:performance.now()};
  if (!move.length || !motion() || !draw) return settle();
  // Keep the committed preview in place until the water lands.
  for (const b of page.querySelectorAll('#roofs button,#game button')) b.disabled=true;
}
function settle() {
  const old=state;
  state=pass.next;
  const {plan}=pass;
  pass=null;
  recap();
  if (plan.cool.some(Boolean)) cue('splash');
  if (sites.some(i=>plan.cool[i] && burning(old.heat[i]))) cue('hiss');
  if (losses(state)>losses(old)) cue('fall');
  if (state.kept>old.kept) cue('kept');
  if (state.outcome) return finish();
  ambience();
  nextOrder();
  if (document.activeElement===document.body || ['send','fill'].includes(document.activeElement?.id))
    $('roofs'+post).focus?.({preventScroll:true});
}
$('send').onclick=()=>commit(order());
// A rest settles at once and leaves the button under the finger. The second
// tap of a double tap would spend a turn the player has not seen.
let rested=-Infinity;
$('fill').onclick=event=>{
  if (event?.isTrusted) {
    if (event.timeStamp-rested<500) return;
    rested=event.timeStamp;
  }
  commit([]);
};
$('forward').onclick=()=>town();
$('home').onclick=menu;

function finish() {
  const s=state;
  if (!film) {
    if (!dry) rec?.end(s.outcome,{turn:s.turn,score:score(s),lost:losses(s),damage:s.damage});
    const {gearWon}=result;
    if (gearWon) award=t('gearWon',{tool:t(gearWon)});
    if (!dry && !s.day && s.outcome==='won' && !nextFire(data)) award=t('complete');
    if (!dry && !s.day && s.outcome==='won') selected=nextFire(data)??selected;
    if (s.outcome==='won') cue('won');
    else if (losses(s)<2) cue('lost');
  }
  const replaying=Boolean(film);
  show('end');
  pair=[];
  post=-1;
  header();
  roofs();
  text('outcome',t(s.outcome==='won'?'fireOut':losses(s)>=2?'defeat':'late'));
  changes(t,replaying?null:result,moment,Boolean(s.day),closeTold);
  achievements('honours',t,lang(),result?.before,data.ledger);
  text('dailyStreak',s.day?dailyRecord(t,data):'');
  $('lesson').hidden=dry;
  // The village and its map are one tap away. A daily and a replay have no village to go to.
  $('home').hidden=!s.day && !replaying;
  $('retry').hidden=dry;
  const revision=data.revision;
  // After the very first win nothing here should read as a warning.
  const opener=!replaying && s.fireId==='buckets' && s.outcome==='won' && data.paced===true && Object.keys(data.fires).length===1;
  captioned('retry',t('retry'),!s.day && !data[checkpointKey(s)] && (opener?t('villageFirst'):unspent(data.town,data.tool)));
  captioned('forward',t('town'),opener && t('nextThere'));
  $('retry').onclick=()=>{
    // After an old replay the slot may hold an unfinished fire. The menu
    // offers both, so nothing is deleted from here.
    if (data[checkpointKey(s)]) {
      daily=Boolean(s.day);
      if (s.fireId) selected=mission(s.fireId);
      return menu();
    }
    begin(s.fireId?setup(data,mission(s.fireId),s.seed):start(s),false,revision);
  };
  const summary=t('result',{points:score(s)})+' · '+t('best',{n:best(s)});
  text('report',dry ? t('survived',{n:result?.survived??tonight(data,true).survived,best:data.ledger.dryBest})
    : summary);
  // Dry season has no sum to open.
  $('report').tabIndex=dry?-1:0;
  text('lesson',t('damage',{n:s.damage,trust:s.trust.reduce((a,b)=>a+b)*5,water:s.water*3,
    saved:(6-losses(s))*200, win:s.outcome==='won'?1000:0, time:15*(LIMIT-s.turn)}));
  goalList('results',s,earned(s),!replaying && result?.first);
  text('award',replaying?'':award);
  $('outcome').focus?.({preventScroll:true});
  tomorrow('#tomorrow',{on:Boolean(s.day),zone:'utc',day:s.day,lang});
}
function load(record,watch) {
  try {
    const restored=replay(record);
    if (watch) {
      result=null;
      film=record;
      $('board').hidden=false;
      guiding=false;
      show('game');
      frame(0);
    } else if (restored.outcome) {
      $('board').hidden=false;
      closeTold=parts(data).watch;
      if (!update(d=>{
        if (stamp(d,restored,false)!==JSON.stringify(record)) return false;
        const before=snapshot(d.ledger), first=firstWin(d,restored);
        result=Object.assign(advance(d,restored,false),{before,first});
      })) return conflict();
      state=restored;
      recap();
      award='';
      finish();
    } else begin(restored,record);
  } catch(error) {
    console.error(error);
    warning('invalid');
  }
}
function frame(turn) {
  survey();
  state=replay({...film,moves:film.moves.slice(0,turn)});
  recap();
  const move=film.moves[turn];
  if (!move) return finish();
  post=move[0]??hottest(state);
  job=move[3]??'line';
  pair=crew(move);
  consult();
}
$('review').onclick=()=>load(save(state),true);
$('advance').onclick=()=>frame(state.turn+1);
$('back').onclick=()=>frame(state.turn-1);

let last=0, time=0;
function animate(now) {
  if (owner.active && screen!=='options' && !$('board').hidden && !document.hidden && (dirty || motion() || pass)) {
    const dt=Math.min(.1,(now-last)/1000);
    last=now;
    if (motion()) time+=dt;
    if (pass) {
      pass.u=Math.max(0,(now-pass.at)/750);
      if (pass.u>=1 || !motion()) settle();
    }
    draw?.(state,screen!=='game' || asked || film || pass?post:-1,screen==='game' && !asked && !film?[]:pair,time,motion()?dt:1,data.look,pass,replies,screen==='game'?lie:null);
    dirty=false;
  }
  requestAnimationFrame(animate);
}
function ownership(owns) {
  $('app').hidden=!owns;
  $('elsewhere').hidden=owns || auto;
  if (!owns) {
    screen=page.body.dataset.screen='elsewhere';
    bed?.(null);
    snd.hold();
    text('busy',t('busy'));
    text('take',t('take'));
    $('take').focus?.();
    return;
  }
  reload();
  daily=false;
  selected=currentFire()??campaign.at(-1);
  $('warning').hidden=true;
  snd.release();
  menu();
}
$('take').onclick=async()=>{
  $('take').disabled=true;
  try { await owner.claim(true); } finally { $('take').disabled=false; }
};
await owner.claim();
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
