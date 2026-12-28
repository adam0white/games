// The browser owns presentation and local input. Online worlds advance only in
// the room. Offline worlds run the same rules here, at a fixed rate.
import { playZoom } from '../../kit/zoom.js';
import { drag } from '../../kit/drag.js';
import { fieldAction, takePicture, clearFilm } from './album.js';
import { settings } from '../../kit/settings.js';
import { lab } from '../../kit/lab.js';
import { hubLink, homePlay, homeResult } from '../../kit/home.js';
import { musicOn, setMusic } from '../../kit/audio.js';
import { read, write, readJson, writeJson } from '../../kit/save.js';
import { featureKeys, featuresOf } from './faces.js';
import { appearance, createWorld, addPlayer, tick, command } from './simulation.js';
import { HZ, busy, DIFFICULTIES } from './mechanics.js';
import { distance, clamp, PLACES, DOORS, hallAt } from './valley.js';
import { ORBS, orbFor } from './orbs.js';
import { hand, itemSpec, level } from './progress.js';
import { contractGoal } from './contracts.js';
import { fieldGoal } from './sounder.js';
import { surveyGoal } from './survey.js';
import { makeView } from './view.js';
import { cues } from './cues.js';
import { LOOKS } from './land.js';
import { controls, CAMERAS, MAP_SCALES } from './input.js';
import { front } from './front.js';
import { currentGoal, dashboard, pinnedMission } from './wayfinding.js';
import { renderPanel } from './panels.js';
import { panelStateKey } from './live-panel.js';
import { SLOTS, newSave, savedGames, loadSlot, download, importFile } from './archive.js';
import { MAX_FILE } from './checkpoint.js';
import { RoomClient, enterRoom, cleanCode, shareUrl, inviteCode } from './room.js';
import { ROOM_PATTERN } from './protocol.js';

const el=id=>document.getElementById(id);
const scene=el('scene'),params=new URLSearchParams(location.search);
const test=params.get('debug')==='1'&&(navigator.webdriver||['127.0.0.1','localhost'].includes(location.hostname));
const coarse=matchMedia('(pointer: coarse)');
const invited=window.PORTAL?'':inviteCode(location.href);
if(invited)history.replaceState(history.state,'',location.pathname+location.search);
// Automatic key or button traces could expose an invitation or a private
// conversation. Record only named milestones and non-personal counts.
const rec=lab('exile',{version:'1.0.0',trace:false});
const choice=(values,def)=>({values,def});
const toggle=def=>choice(['0','1'],def);
const prefs=settings('exile',{
  talkFrame:choice(['close','medium'],'medium'),learning:choice(['tree','list'],'tree'),camera:choice(Object.keys(CAMERAS),'follow'),mapScale:choice(Object.keys(MAP_SCALES),'follow'),look:choice(Object.keys(LOOKS),'river'),
  quality:choice(['auto','full','light'],'auto'),motion:choice(['full','reduced'],matchMedia('(prefers-reduced-motion: reduce)').matches?'reduced':'full'),
  scale:choice(['1','1.18'],'1'),sound:toggle('1'),stereo:toggle('1'),gain:choice(['.65','1','1.55'],'1'),
  invert:toggle('0'),follow:toggle('1'),hints:toggle('1'),warnings:toggle('1'),touch:choice(['auto','on','off'],'auto')
},{rec});
const audio=cues(prefs);
const lastKey='exile:alder:lastParty';
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const title={angle:0,detail:false,step:invited?'origin':'landing',look:appearance(),mode:invited?'join':'solo',slot:1,back:invited?'party':'landing',
  code:invited,seed:seed(),difficulty:'road'};
const app={
  settings:prefs,title,saves:savedGames(),lastRoom:!!read(lastKey),room:null,save:null,
  w:null,p:null,panel:null,view:null,choices:[],cycleIndex:0,pin:null,aim:false,touch:false,notify
};
let playing=false,starting=false,lost=false,failed=false,quality='full',scale=1,viewSeed=null;
let autosave=0,saveError='',lastEvent=0,trialAt=-1,prev=0,elapsed=0,wait=0,epoch=0,alertTimer=0;
let busyAction=false,rememberFocus=null,renderDue=0,activeRun=false;
const enabled=()=>playing&&!starting&&!app.panel&&!lost&&!document.hidden&&(!app.room||app.room.online);
const control=app.control=controls({canvas:scene,enabled,fire,page,cycle,interact,view:camera,menu,settings:prefs,unlock:audio.unlock});
const hud=dashboard(app);
const status=(node,msg)=>{node.textContent=msg;node.hidden=!msg;};
function notify(msg,ms=2550){
  if(!msg)return;
  const node=el('alert');
  clearTimeout(alertTimer);
  status(node,msg);
  alertTimer=setTimeout(()=>status(node,''),ms);
}
function applySettings(){
  const touch=prefs.get('touch');
  app.touch=touch==='on'||(touch==='auto'&&(coarse.matches||params.get('touch')==='1'));
  document.body.classList.toggle('touch',app.touch);
  document.body.classList.toggle('reduce',prefs.get('motion')==='reduced');
  document.documentElement.style.setProperty('--text',prefs.get('scale'));
  const setting=prefs.get('quality');
  quality=setting==='auto'?(coarse.matches||navigator.hardwareConcurrency<5?'light':'full'):setting;
  scale=1;
  renderDue=0;
}
function camera(){
  const map=app.view?.atlas,key=map?'mapScale':'camera';
  const names=map?MAP_SCALES:CAMERAS,modes=Object.keys(names);
  const id=modes[(modes.indexOf(prefs.get(key))+1)%modes.length];
  prefs.set(key,id);app.view?.reset();notify(names[id],1350);
}
function panelState(){
  document.body.classList.toggle('reading',!!app.panel);
  el('hud').inert=!!app.panel;
  scene.inert=!!app.panel||!playing;
  renderPanel(app);
  if(app.panel)app.panel.drawn=panelKey();
  renderDue=0;
}
function page(name,extra={}){
  if(!playing)return;
  control.clear();app.aim=false;
  if(name){clearTimeout(alertTimer);status(el('alert'),'');}
  app.panel=name?{page:name,...extra}:null;
  panelState();
  if(!name){scene.focus({preventScroll:true});hud.draw(performance.now(),true);}
}
function menu(){
  if(starting)return;
  if(playing){
    if(document.pointerLockElement===scene){control.clear();return;}
    page(app.panel?null:'pause');
  }else if(title.step!=='landing'){
    if(title.step==='origin'&&title.detail){toggleFace();return;}
    const back=el('startPanel').querySelector('[data-do="title"]');
    openTitle(back?.dataset.value||'landing');
  }
}
function panelKey(){
  return app.room&&app.panel?panelStateKey(app.w,app.p,app.panel.page):'';
}
function syncPartyPanel(){
  if(app.panel.drawn===panelKey())return;
  // A companion can buy or post while I am editing a price. Preserve the
  // unfinished offer, including its selection, across the new receipt.
  const before=Array.from(el('panel').querySelectorAll('input,select'),n=>[n.id,n.value,n===document.activeElement]);
  redraw();
  for(const [id,value,focused] of before){
    const n=el(id);
    if(!n||n.tagName==='SELECT'&&![...n.options].some(o=>o.value===value))continue;
    n.value=value;
    if(focused)n.focus({preventScroll:true});
  }
}
function redraw(keep=true){
  if(playing){
    renderPanel(app,keep);
    if(app.panel)app.panel.drawn=panelKey();
    if(!app.panel)hud.draw(performance.now(),true);
  }else{
    const old=el('openingBody').scrollTop;
    const traits=el('startPanel').querySelector('.faceFields')?.scrollTop;
    front(app);
    if(keep){
      el('openingBody').scrollTop=old;
      if(traits)el('startPanel').querySelector('.faceFields')?.scrollTo(0,traits);
    }
  }
  renderDue=0;
}
// Only the preview actor turns. A new household always starts looking at Mara.
const spin=el('spin');
function turnTo(angle){
  title.angle=angle%(Math.PI*2);
  renderDue=0;
}
const travel=dx=>dx*Math.PI*2/Math.max(236,spin.clientWidth*.8);
let press=null;
const steering=drag(spin,{
  playing:()=>!playing&&title.step==='origin',paused:()=>false,from:()=>title.angle,
  travel,aim:turnTo,mouse:e=>{
    if(e.type==='pointerdown'&&e.button===0){
      spin.setPointerCapture(e.pointerId);
      press={x:e.clientX,angle:title.angle};
    }else if(press&&(e.buttons&1))turnTo(press.angle+travel(e.clientX-press.x));
  }
});
spin.addEventListener('lostpointercapture',()=>{press=null;});
function openTitle(step){
  const was=title.step;
  steering.reset();press=null;
  if(step==='origin'&&was!=='world'&&was!=='join'){title.angle=0;title.detail=false;}
  title.step=step;
  if(step==='slots'||step==='landing')app.saves=savedGames();
  if(step!=='import')title.imported=null;
  if(was==='origin'||step==='origin')app.view?.reset();
  app.p.look=title.look;
  front(app);
  renderDue=0;
}
function prepareView(w){
  if(viewSeed!==w.seed||!app.view){
    app.view?.dispose();
    app.view=makeView(scene,w.seed,{quality,map:params.get('atlas')==='1'});
    if(app.view.atlas)scene.setAttribute('aria-label',
      'Alder Valley, live map. Move with WASD, drag to turn, press C to change scale and press E to interact. Press Escape for controls.');
    viewSeed=w.seed;
  }
  app.view.reset();
}
function newBackdrop(step){
  const w=createWorld({seed:87201});
  w.dayTime=300;
  app.w=w;app.p=addPlayer(w,'p1',title.look);
  prepareView(w);
  openTitle(step);
  el('hud').hidden=true;el('opening').hidden=false;
  document.body.classList.add('opening');
  panelState();
}
function save(show=false){
  if(!playing||!app.save)return true;
  const msg=app.save(app.w);
  if(msg){
    if(msg!==saveError||show)notify(msg,6500);
    saveError=msg;return false;
  }
  autosave=performance.now()+15000;saveError='';
  if(show)notify('Household saved.',1600);
  return true;
}
function report(){
  const {p,w}=app;
  return {level:level(p),days:w.day,places:p.visited.length,generation:p.story.generation,charters:p.stats.charters,
    trades:p.stats.trade,wins:p.stats.wins,works:p.stats.build,crafts:p.stats.craft};
}
function finish(outcome){
  if(!activeRun)return;
  activeRun=false;
  if(!test)rec.end(outcome,report());
}
// Two possible labels for Pocket Picnic's local Story badges. A timed
// challenge is also a win, but only a charter ends a campaign.
function storyBadge(charter){
  if(test)return;
  const key='exile:alder:story',was=readJson(key);
  if(was!=='charter'&&(charter||was!=='choice'))writeJson(key,charter?'charter':'choice');
}
function milestone(outcome){
  if(!test)homeResult('exile','won');
  rec.event('milestone',{outcome,...report()});
}
function play(w,id,slot){
  prepareView(w);
  const p=w.players[id];
  Object.assign(app,{w,p,save:slot?newSave(slot):null,loaded:null,pin:null,roomMark:null,panel:null,aim:false,choices:[],cycleIndex:0});
  audio.reset();lastEvent=w.seq;trialAt=p.lastTrial?.at??-1;
  control.clear();control.align(p.yaw);hud.reset();
  prev=0;elapsed=0;renderDue=0;saveError='';wait=0;busyAction=false;
  playing=true;starting=false;activeRun=true;
  if(!test){
    homePlay('exile');
    if(p.stats.charters||p.story.opening)storyBadge(p.stats.charters>0);
    rec.start({...prefs.snapshot(),music:musicOn()?'1':'0',mode:app.room?'party':'solo',difficulty:w.difficulty});
  }
  document.body.classList.remove('opening');
  el('opening').hidden=true;el('opening').inert=false;el('hud').hidden=false;
  status(el('reconnect'),'');status(el('alert'),'');
  page(null);save();
}
function leave(force=false){
  if(playing&&!force&&!save(true)){
    if(!confirm('Saving failed. Leave this household without saving? Choose Cancel to keep playing or export it.'))return;
  }
  epoch++;control.clear();starting=false;
  finish('left');
  app.room?.close();app.room=null;app.save=null;
  clearFilm();playing=false;app.panel=null;
  app.saves=savedGames();title.seed=seed();title.mode='solo';title.code='';
  status(el('reconnect'),'');status(el('alert'),'');
  el('opening').inert=false;
  newBackdrop('landing');
}
async function readHousehold(file){
  if(!file||playing||title.step!=='slots')return;
  const ticket=++epoch;
  try{
    if(file.size>MAX_FILE)throw new Error('This file is too large.');
    const raw=await file.text();
    if(playing||title.step!=='slots'||ticket!==epoch)return;
    title.imported=importFile(raw);
    app.saves=savedGames();
    openTitle('import');
  }catch{
    if(ticket===epoch)notify('Choose a complete household file exported by this edition of Exile.',6500);
  }
}
function startSolo(slot,loaded){
  const saved=app.saves.find(g=>g.slot===slot);
  if(!SLOTS.includes(slot)||loadSlot(slot)?.revision!==(loaded?.revision??saved?.revision)){
    openTitle('slots');
    return notify('This household changed in another tab. Choose it again.');
  }
  if(loaded?.imported&&saved&&!confirm('Replace '+saved.name+' in household '+slot+' with this file?'))return;
  title.imported=null;
  const w=loaded?.w||createWorld({seed:title.seed,difficulty:title.difficulty});
  if(!loaded)addPlayer(w,'p1',title.look);
  play(w,'p1',slot);
  if(loaded?.backup)notify('Recovered the last readable backup.');
}
async function party(op){
  if(window.PORTAL||starting)return;
  const ticket=++epoch;
  starting=true;
  el('opening').inert=true;
  status(el('reconnect'),op==='new'?'Preparing a private valley…':'Joining the party…');
  const broken=msg=>{
    if(ticket!==epoch)return;
    if(playing)leave(true);
    else{
      app.room?.close();app.room=null;starting=false;el('opening').inert=false;
      status(el('reconnect'),'');
    }
    notify(msg,6500);
  };
  try{
    const joined=await enterRoom(op,{look:title.look,code:title.code,seed:title.seed,difficulty:title.difficulty});
    if(epoch!==ticket)return;
    const room=app.room=new RoomClient(joined,{
      ready(w,id){
        if(epoch!==ticket)return;
        write(lastKey,'1');app.lastRoom=true;
        if(!playing){
          play(w,id);
          if(op==='new')page('party');
        }else{
          app.w=w;app.p=w.players[id];control.clear();app.view.reset();
          hud.reset();lastEvent=w.seq;status(el('reconnect'),'');redraw();
          notify('Back with the party.');
        }
      },
      update(w){
        if(epoch!==ticket)return;
        app.w=w;app.p=w.players[room.id];
        if(app.panel&&!busyAction)syncPartyPanel();
      },
      lost(){
        if(epoch!==ticket)return;
        control.clear();status(el('reconnect'),'Reconnecting to the valley…');
      },broken
    });
    room.connect();
  }catch(e){
    broken(e.name==='TimeoutError'||e instanceof TypeError?'Could not reach the party server. Try again when online.':e.message);
  }
}
function chooseOwner(mode,slot){
  Object.assign(title,{mode,slot,back:mode==='solo'?title.step==='landing'?'landing':'slots':'party'});
  openTitle('origin');
}
function begin(){
  if(title.mode==='join'){
    title.code=cleanCode(el('code').value);
    if(!ROOM_PATTERN.test(title.code))return notify('Enter the ten characters from the invitation.');
    return party('enter');
  }
  const raw=el('seed').value.trim();
  if(!/^\d{1,10}$/.test(raw)||Number(raw)>4294967295)return notify('The seed needs to be a number from 0 to 4294967295.');
  title.seed=Number(raw);
  if(title.mode==='host')return party('new');
  startSolo(title.slot);
}
function cycle(){
  if(!enabled())return;
  hud.refresh();
  app.cycleIndex=(app.cycleIndex+1)%Math.max(1,app.choices.length);
  hud.draw(performance.now(),true);
}
function interact(){
  if(!enabled())return;
  hud.refresh();
  const a=app.choices[app.cycleIndex];
  if(!a)return;
  if(a.kind==='workshop')return page('workshops',{trade:a.id});
  if(a.kind==='sound')return page('talk',{island:a.id,npc:a.id==='roads'?'maud':a.id==='arch'?'soren':null});
  if(a.kind==='quay'||a.kind==='crew')return page(a.kind);
  if(a.kind==='page')return page(a.page);
  if(a.kind==='talk'){
    const task=pinnedMission(app.w,app.p,app.pin);
    return page('talk',{npc:a.npc,topic:a.topic||(task?.npc===a.npc?task.id:null)});
  }
  const {point,label,rank,ready,...intent}=a;
  perform(intent);
}
function fire(kind,yaw=control.yaw){
  if(!enabled())return;
  const p=app.p;
  if(kind==='orient'){
    const goal=currentGoal(app.w,p,app.pin,app.roomMark);
    if(!goal)return notify('Choose a place on the map.');
    return control.focus(goal.point,p);
  }
  if(kind==='food'||kind==='salve'){
    const food=kind==='food'?['bread','meal','grain']:['salve','herb'];
    return perform({kind:'use',key:food.find(k=>p.bag[k])||food[0]});
  }
  if(kind==='switch'){
    const bow=hand(p).kind!=='bow';
    const items=p.gear.filter(q=>q.wear>0&&itemSpec(q).slot==='hand'&&(itemSpec(q).kind==='bow')===bow);
    const item=items.sort((a,b)=>itemSpec(b).damage+3*b.grade-itemSpec(a).damage-3*a.grade)[0];
    if(!item)return notify(bow?'Craft or repair a bow.':'Find a weapon in your pack.');
    return perform({kind:'equip',id:item.id});
  }
  return perform({kind,yaw});
}
async function perform(action,to=null){
  if(!playing||busyAction||starting)return;
  const version=epoch,prior=app.panel;
  const {kind}=action;
  busyAction=true;
  try{
    const result=app.room?await app.room.act(action):command(app.w,app.p.id,action);
    if(version!==epoch)return;
    if(!result.ok){
      audio.cue('refuse');notify(result.message);
      if(prior&&app.panel===prior)redraw();
      return;
    }
    if(result.ending)milestone('charter');
    if(kind==='choice'||result.ending)storyBadge(!!result.ending);
    if(!['strike','roll','mount','cancel'].includes(kind)){
      rec.event('action',{kind});
      if(!app.room)save();
    }
    const reply=(['choice','help','straits'].includes(kind)||kind==='contract'&&!app.p.pact)&&prior?.page==='talk'&&app.panel===prior;
    if(reply){
      prior.reply=result;prior.topic=result.topic??prior.topic;redraw(false);
    }else{
      if(kind==='deal'&&action.side==='buy'&&to){
        app.loaded={to,bill:action};
        app.pin='road-'+to;
        if(app.panel===prior){
          const next=currentGoal(app.w,app.p,app.pin);
          if(next)control.focus(next.point,app.p);
          page(null);
        }
        notify('Load bought · Follow the road to '+PLACES[to].name+'.',3700);
      }
      if(kind==='deal'&&action.side==='sell'&&app.loaded?.bill.key===action.key)app.loaded=null;
      if(kind==='contract'&&app.p.pact?.held)app.pin='agreement';
      if(kind==='contract'&&!app.p.pact&&app.pin==='agreement')app.pin=null;
      if(kind==='survey')app.pin='survey';
      if(kind==='road'&&action.action==='learn')app.pin='carrier-'+action.id;
      if(kind==='road'&&action.action==='leave'&&app.pin==='carrier-'+action.id)app.pin=null;
      if(kind==='wild'&&action.action==='watch'&&app.pin===action.id)app.pin=fieldGoal(app.w,app.p)?.point.id||null;
      if(result.message&&(kind!=='contract'||!app.p.pact))notify(result.message,action.id==='worker'||kind==='survey'||kind==='wild'||kind==='contract'?7500:2950);
      if(kind==='station'&&app.roomMark===action.id)app.roomMark=null;
      if(prior&&app.panel===prior){
        if(busy(app.w,app.p)||kind==='road'&&action.action==='learn'||['trial','duel','travel','rest','rise','sail','join','land','packet','tow','helm','hold','course'].includes(kind))page(null);
        else redraw(kind!=='contract');
      }
    }
    if(['enter','leave','travel','rise','sail','land','packet','passage','join','tow','helm'].includes(kind)){
      app.roomMark=null;
      control.align(app.p.yaw);app.view.reset();}
    if(kind==='course'&&!app.p.aboard){
      const mark=currentGoal(app.w,app.p);
      if(mark)control.focus(mark.point,app.p);
    }
    hud.draw(performance.now(),true);
  }finally{
    if(epoch===version)busyAction=false;
  }
}
function events(){
  const {w,p}=app;
  if(w.seq<=lastEvent)return;
  for(const e of w.events){
    if(e.seq<=lastEvent)continue;
    const d=distance(p,e);
    const audible=!e.actor||e.actor===p.id||d<=18;
    if(audible)audio.cue(e.kind,e.actor===p.id||!e.actor?1:clamp(1-d/20,.12,1),p,e,control.yaw);
    if(e.kind==='hit'&&d<30)hud.hit(e);
    if(e.kind==='lesson'&&e.text&&e.actor===p.id){
      if(!p.trek&&app.pin?.startsWith('carrier-'))app.pin=null;
      if(!app.panel)notify(e.text,6800);
      continue;
    }
    if(e.text&&audible&&!app.panel)notify(e.kind==='discover'?'Discovered · '+e.text:e.text);
    if((e.kind==='travel'||e.kind==='recover')&&e.actor===p.id){
      app.roomMark=null;control.align(p.yaw);app.view.reset();
    }
  }
  lastEvent=w.seq;
  if(p.lastTrial&&p.lastTrial.at!==trialAt){
    trialAt=p.lastTrial.at;
    if(p.lastTrial.won&&p.lastTrial.contributed)milestone('challenge');
  }
}
function toggleFace(){
  title.detail=!title.detail;
  redraw(false);
  el('turns').querySelector('[data-value=focus]').focus({preventScroll:true});
}
function choose(id,v,b){
  if(starting)return;
  audio.unlock();
  if(['title','panel','close','new','continue','topic'].includes(id))audio.cue('page');
  if(id==='setting'||id==='music'){
    rememberFocus=b;
    if(id==='music'){
      const was=musicOn();setMusic(!was);
      rec.event('setting',{name:'music',from:Number(was),to:Number(!was)});
    }else{
      const [key,value]=v.split('|');prefs.set(key,value);
      if(['quality','touch','motion','scale'].includes(key))applySettings();
      if(key==='camera')app.view.reset();
    }
    if(prefs.get('sound')==='1'){audio.unlock();audio.release();}else audio.hold();
    redraw();
    const next=[...document.querySelectorAll((playing?'#panel':'#startPanel')+' [data-do="'+id+'"]')].find(o=>o.dataset.value===rememberFocus.dataset.value);
    next?.focus({preventScroll:true});rememberFocus=null;
    return;
  }
  if(!playing){
    switch(id){
      case 'title':openTitle(v);break;
      case 'new':chooseOwner('solo',+v);break;
      case 'import':el('householdFile')?.click();break;
      case 'adopt':if(title.imported)startSolo(+v,{w:title.imported,imported:true});break;
      case 'overwrite':title.slot=+v;openTitle('replace');break;
      case 'continue':{
        const loaded=loadSlot(+v);
        if(!loaded){app.saves=savedGames();openTitle('slots');return notify('That save is no longer available.');}
        startSolo(+v,loaded);break;
      }
      case 'host':chooseOwner('host');break;
      case 'joiner':chooseOwner('join');break;
      case 'resume':party('resume');break;
      case 'turn':
        if(v==='focus')toggleFace();
        else turnTo(title.angle+(v==='left'?-1:1)*Math.PI/4);
        break;
      case 'resetFace':{
        const undo=title.beforeReset;
        title.beforeReset=undo?null:{face:title.look.face,...featuresOf(title.look)};
        app.p.look=title.look=appearance({...title.look,...(undo||{face:0,...featuresOf({})})});
        redraw();
        el('startPanel').querySelector('[data-do=resetFace]')?.focus({preventScroll:true});
        break;
      }
      case 'style':{
        const [k,value]=v.split('|');
        const face=k==='face'||featureKeys.includes(k);
        if(face)title.beforeReset=null;
        const numeric=face||['name','hair','skin'].includes(k);
        const update=k==='beard'?value==='true':numeric?Number(value):value;
        const controls=()=>[...el('startPanel').querySelectorAll('[data-do=style]')];
        const index=controls().indexOf(b);
        app.p.look=title.look=appearance({...title.look,[k]:update});
        redraw();
        controls()[index]?.focus({preventScroll:true});
        break;
      }
      case 'difficulty':
        if(Object.hasOwn(DIFFICULTIES,v)){
          const raw=el('seed').value;
          title.difficulty=v;redraw();el('seed').value=raw;
        }
        break;
      case 'seed':el('seed').value=title.seed=seed();break;
      case 'begin':begin();break;
    }
    return;
  }
  switch(id){
    case 'use':interact();break;
    case 'cycle':cycle();break;
    case 'fire':fire(v);break;
    case 'camera':camera();break;
    case 'field':void fieldAction(app,v,page);break;
    case 'panel':page(v);break;
    case 'close':page(null);break;
    case 'place':page('map',{selected:v});break;
    case 'workshop':page('workshops',{trade:v||''});break;
    case 'talk':page('talk',{npc:v});break;
    case 'mission':{
      const task=pinnedMission(app.w,app.p,v);
      if(!task?.npc){redraw();notify('Your journal changed.');break;}
      page('talk',{npc:task.npc,topic:task.id});break;
    }
    case 'table':page('talk',{npc:v,topic:'table'});break;
    case 'roomMark':{
      app.roomMark=v||'';
      page(null);
      hud.draw(performance.now(),true);
      break;
    }
    case 'pin':case 'track':{
      app.pin=v||null;
      const survey=v==='agreement'?contractGoal(app.w,app.p):v==='survey'?surveyGoal(app.w,app.p):v.startsWith('sow')?fieldGoal(app.w,app.p,v):null;
      const goal=id==='track'||v==='paddock'||v.startsWith('task-')||v.startsWith('road-')||v.startsWith('carrier-')||v.startsWith('learn-')?currentGoal(app.w,app.p,v):survey;
      const point=goal?{...goal.point,name:goal.title}:PLACES[v]||DOORS[v.slice(5)]||app.w.players[v];
      if(hallAt(app.p.x)){
        app.roomMark='exit';page(null);notify('First follow the route to the exit.');break;
      }
      if(point&&!goal?.here)control.focus(point,app.p);
      page(null);notify(goal?.here?'Tracking · '+goal.title:point?'Bearing set · '+(point.name||point.title):'Following your journal.');break;
    }
    case 'loadRoute':{const {bill,to}=JSON.parse(v);perform(bill,to);break;}
    case 'dismissLoad':app.loaded=null;redraw();break;
    case 'act':perform(JSON.parse(v));break;
    case 'fit':{
      const item=app.p.gear.find(q=>q.id===v);
      const orb=item&&orbFor(app.p,item);
      if(orb&&confirm('Permanently fit the '+ORBS[orb].name+' to '+item.name+'? This costs 1 river glass and 1 iron. You can sell the piece but cannot dismantle it.'))
        perform({kind:'fit',id:v,key:orb});
      break;
    }
    case 'list':{
      const item=app.p.gear.find(q=>q.id===el('pieceId').value),amount=+el('price').value;
      if(!item||!Number.isInteger(amount)||amount<1||amount>100){notify('Set a price from 1 to 100 crowns.');break;}
      if(confirm('List '+item.name+' · '+item.id+' for '+amount+' crowns? A buyer keeps any fitted orb.'))
        perform({kind:'list',id:item.id,amount});
      break;
    }
    case 'salvage':{
      const item=app.p.gear.find(q=>q.id===v);
      if(item&&confirm('Dismantle '+item.name+' for materials? The item will be lost.'))perform({kind:'salvage',id:v});break;
    }
    case 'offer':
      perform({kind:'post',key:el('giveItem').value,count:+el('giveCount').value,want:el('wantItem').value,amount:+el('wantCount').value});break;
    case 'gate':{
      app.panel.gate=v;redraw();
      el('panel').querySelector('.millSetting [aria-pressed=true]')?.focus({preventScroll:true});
      break;
    }
    case 'inspect':{
      app.panel.detail=v;redraw();
      const tab=el('panel').querySelector('.studyNode[aria-pressed=true]');
      tab?.focus({preventScroll:true});
      if(el('studyCard')&&el('studyCard').getBoundingClientRect().top>=el('panel').getBoundingClientRect().bottom-80)
        el('studyCard').scrollIntoView({block:'nearest'});
      break;
    }
    case 'likeness':{
      app.panel.person=app.panel.person===v?null:v;
      redraw();
      const button=Array.from(el('panel').querySelectorAll('[data-do=likeness]')).find(b=>b.dataset.value===v);
      button?.focus({preventScroll:true});button?.scrollIntoView({block:'nearest'});
      break;
    }
    case 'lookAt':{
      app.panel.frame=v;redraw();
      el('panel').querySelector('[data-do=lookAt]')?.focus({preventScroll:true});break;
    }
    case 'topic':app.panel.topic=v;redraw(false);break;
    case 'reply':app.panel.reply=null;redraw(false);break;
    case 'save':save(true);break;
    case 'export':if(app.save)download(app.w);break;
    case 'exit':leave();break;
    case 'share':
      if(app.room){
        const failed=()=>notify('Copy the code shown above to invite a friend.');
        if(!navigator.clipboard?.writeText)return failed();
        navigator.clipboard.writeText(shareUrl(app.room.code)).then(()=>notify('Private link copied.'),failed);
      }
      break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]');
  if(!b||b.disabled)return;
  choose(b.dataset.do,b.dataset.value,b);
});
el('veil').addEventListener('click',()=>page(null));
el('panel').addEventListener('change',e=>{
  if(e.target.id==='pricedGood'&&app.panel?.page==='prices'){
    app.panel.good=e.target.value;redraw(false);el('pricedGood')?.focus({preventScroll:true});
  }
  if(e.target.id==='destination'&&app.panel?.page==='map'){app.panel.selected=e.target.value;redraw();}
});
el('opening').addEventListener('change',e=>{
  if(e.target.id==='householdFile'){
    const file=e.target.files?.[0];
    e.target.value='';
    readHousehold(file);
  }
});
el('opening').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&['code','seed'].includes(e.target.id)&&!starting){e.preventDefault();begin();}
});
el('panel').addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const active=[...el('panel').querySelectorAll('button:enabled,a[href],select,input')];
  if(!active.length)return;
  const from=e.shiftKey?active[0]:active.at(-1);
  if(from===e.target){e.preventDefault();(e.shiftKey?active.at(-1):active[0]).focus();}
});
function step(now,dt){
  const {p,w,room}=app;
  const packet=control.read(w,p,dt,hand(p).kind==='bow');
  app.aim=!!packet.aim;
  if(packet.attack&&now>=wait&&!busyAction){
    wait=now+200;
    fire('strike',packet.yaw);
  }
  if(room)room.step(packet,now);
  else if(!app.panel){
    elapsed+=dt;
    while(elapsed>=1/HZ){tick(w,{[p.id]:packet});elapsed-=1/HZ;}
    if(now>=autosave){autosave=now+15000;save();}
  }
  if(app.panel&&app.panel.page!=='pause'&&p.health<=0)page(null);
  events();
  if(!app.panel)audio.stepWorld(w,p,dt,now,control.yaw);
}
// Automatic quality lowers resolution in small steps before dropping shadows.
// Ignore startup compilation, hidden tabs and deliberately slower menu frames.
let budget=[],startedAt=0;
function measure(dt,now){
  if(prefs.get('quality')!=='auto'||dt<=0||dt>.45||now<startedAt+2300)return;
  budget.push(dt);
  if(budget.length<90)return;
  budget.sort((a,b)=>a-b);
  if(budget[45]>.042){
    if(scale>.78)scale=Math.max(.74,scale-.14);
    else quality='light';
  }else if(budget[70]<.021&&scale<1)scale=Math.min(1,scale+.08);
  budget=[];startedAt=now;
}
function sceneFrame(now,dt){
  const {p,w,room,panel,view}=app;
  const intro=!playing,paused=!!panel&&!room;
  const portrait=intro&&title.step==='origin';
  const reduced=prefs.get('motion')==='reduced';
  const turn=intro&&!reduced?.05*Math.sin(now*.000135):0;
  const local=room&&playing?room.local(dt)||p:p;
  view.frame(w,local,{
    dt,yaw:intro?.97+turn:control.yaw,pitch:intro?.07:control.pitch,zoom:intro?.87:control.zoom,
    mode:intro?'follow':prefs.get(view.atlas?'mapScale':'camera'),look:prefs.get('look'),talkFrame:panel?.frame??prefs.get('talkFrame'),quality,scale,reduced,
    hoof:!intro&&!panel?audio.hoof:null,
    intro,paused,portrait,angle:title.angle,detail:title.detail,speaker:panel?.npc,mood:panel?.mood,line:panel?.line,aim:app.aim,
    portraitDetail:prefs.get('quality')==='auto'&&scale===1&&(portrait||!!(paused&&panel.npc)),
    ...(panel?.page==='finder'?panel.lens:null)
  });
  if(panel?.release)takePicture(app,scene,page);
  if(playing&&!panel)hud.draw(now);
}
function draw(now){
  requestAnimationFrame(draw);
  if(document.hidden||lost||failed)return;
  const dt=prev?clamp((now-prev)*.001,0,.25):0;
  prev=now;
  if(playing)step(now,dt);
  if(now<renderDue)return;
  const intro=!playing,paused=!!app.panel&&!app.room;
  if(!intro&&!app.panel)measure(dt,now);
  const interval=intro?(prefs.get('motion')==='reduced'?800:1000/24):paused?(app.panel.page==='finder'?1000/30:1000/15):0;
  const delta=renderDue?Math.max(dt,(now-renderDue+interval)*.001):dt;
  renderDue=now+interval;
  sceneFrame(now,Math.min(delta,.105));
}
function visibility(){
  control.clear();prev=0;renderDue=0;budget=[];
  if(document.hidden){
    save();audio.hold();app.room?.pause(true);
  }else{
    if(prefs.get('sound')==='1')audio.release();
    app.room?.pause(false);
  }
}
document.addEventListener('visibilitychange',visibility);
window.addEventListener('pagehide',e=>{
  save();
  if(!e.persisted){finish('left');app.room?.close();}
});
window.addEventListener('resize',()=>{renderDue=0;});
coarse.addEventListener?.('change',applySettings);
scene.addEventListener('webglcontextlost',e=>{
  e.preventDefault();lost=true;save();app.room?.pause(true);control.clear();
  status(el('reconnect'),'Restoring the picture…');
});
scene.addEventListener('webglcontextrestored',()=>{
  lost=false;app.view?.reset();prev=0;
  if(!document.hidden)app.room?.pause(false);
  status(el('reconnect'),'');
});

function boot(){
  playZoom({surface:'#scene,#touchArea,#touchButtons'});
  applySettings();
  if(!window.PORTAL)hubLink(el('homeLink'));
  rec.notice(el('privacy'));rec.toggle(el('privacy'));
  newBackdrop(title.step);
  sceneFrame(performance.now(),.016);
  el('loading').hidden=true;
  if(test)window.__exile={
    get playing(){return playing;},get ready(){return !starting&&(!app.room||app.room.online);},
    get quality(){return quality;},get scale(){return scale;},
    get p(){return app.p;},get w(){return app.w;},get view(){return app.view;},
    get control(){return control;},get choices(){return app.choices;},get panel(){return app.panel?.page||null;},get mood(){return app.panel?.mood;}
  };
  requestAnimationFrame(draw);
}
try{boot();}catch(e){
  failed=true;console.error(e);el('loading').hidden=false;
  status(el('loadText'),'The 3D view could not open. Check that WebGL 2 is available, then reload.');
  const a=document.createElement('a');a.href='./?atlas=1';a.textContent='Play on the map';el('loading').append(a);
}
