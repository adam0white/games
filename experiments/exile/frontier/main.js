// The browser owns presentation and local input. Online worlds advance only in
// the room. Offline worlds run the same rules here, at a fixed rate.
import { playZoom } from '../../kit/zoom.js';
import { onLeave } from '../../kit/pause.js';
import { drag } from '../../kit/drag.js';
import { fieldAction, takePicture, clearFilm } from './album.js';
import { settings } from '../../kit/settings.js';
import { firstRide } from './ride.js';
import { firstParry } from './parry-lesson.js';
import { guardRideExit } from './ride-exit.js';
import { BUILD, playSignals, rendererName, rideSignals } from './signals.js';
import { lab } from '../../kit/lab.js';
import { words } from '../../kit/i18n.js';
import { relief } from './provisions.js';
import { fieldReading, fieldRoute, nearbyReadings } from './field-list.js';
import { firstDay } from './first-day.js';
import { playShift } from './bell-table.js';
import { finishingWork } from './folio.js';
import { danger } from './life.js';
import { wagonChase, paceWagon } from './catch-wagon.js';
import { startOffer, passingVisit, wagonOrder, visitEnded } from './driver.js';
import { roadBookmark, sameRoad } from './bearing.js';
import { storyText } from './story/flood.js';
import { actionFeedback, horseStatus, mountHint, recoveryText, lessonNotice } from './field-notices.js';
import { spoils } from './aftermath.js';
import { toggleScreen, watchScreen } from './screen.js';
import { hubLink, homePlay, homeResult } from '../../kit/home.js';
import { musicOn, setMusic } from '../../kit/audio.js';
import { read, write, readJson, writeJson } from '../../kit/save.js';
import { featureKeys, featuresOf } from './faces.js';
import { appearance, createWorld, addPlayer, tick, command } from './simulation.js';
import { HZ, busy, DIFFICULTIES, crossing } from './mechanics.js';
import { distance, clamp, bearing, PLACES, BUILDINGS, BARLEY_FIELD, hallAt, siteAt } from './valley.js';
import { ORBS, orbFor } from './orbs.js';
import { closeLesson, practise } from './lessons.js';
import { illustrate, installGoods } from './goods-art.js';
import { GOODS, hand, itemSpec, level, available, skillMilestone } from './progress.js';
import { fieldGoal } from './sounder.js';
import { makeView } from './view.js';
import { autoQuality, displayPace, frameTimer, stopUnity } from './unity/display.js';
import { cues } from './cues.js';
import { LOOKS } from './land.js';
import { controls, CAMERAS, MAP_SCALES, panelKeys } from './input.js';
import { edition, front } from './front.js';
import { chooseLeg, legNotice } from './trial-road.js';
import { bearingGoal, currentGoal, playerGoal, roadReader, dashboard, pinnedMission, pinAfterStop, restorePin } from './wayfinding.js';
import { readingPlace, renderPanel, syncPanelReadings } from './panels.js';
import { batches } from './make-here.js';
import { notebook, partyCopy } from './notebook.js';
import { recordedBid } from './price-book.js';
import { panelStateKey } from './live-panel.js';
import { panelFocus } from './panel-focus.js';
import { customId } from './story/customs.js';
import { SLOTS, newSave, savedGames, loadSlot, download, downloadBlob, importFile } from './archive.js';
import { households, householdCopy } from './households.js';
import { Household, approveImport } from './household-client.js';
import { MAX_JOURNEY, readJourney } from './record.js';
import { RoomClient, enterRoom, cleanCode, shareUrl, inviteCode } from './room.js';
import { ROOM_PATTERN } from './protocol.js';

const el=id=>document.getElementById(id);
// Offline storage can return the previous title page with today's script.
// Supply the missing controls before any operation makes the title inert.
if(!el('stopImport')){
  for(const name of ['folio','hud']){
    const href='./frontier/'+name+'.css';
    if(!document.head.querySelector('link[href="'+href+'"]'))
      document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href}));
  }
  document.body.append(Object.assign(document.createElement('button'),{id:'stopImport',type:'button',hidden:true}));
}
if(!document.head.querySelector('link[href="./frontier/ride.css"]')){
  document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'./frontier/ride.css'}));
}
const scene=el('scene'),params=new URLSearchParams(location.search);
const test=params.get('debug')==='1'&&(navigator.webdriver||['127.0.0.1','localhost'].includes(location.hostname));
// Geometry and menu fixtures on the local test server may stage positions
// directly. Normal debug sessions use the same worker as every other game.
const fixture=test&&params.get('fixture')==='1'&&['localhost','127.0.0.1'].includes(location.hostname);
const coarse=matchMedia('(pointer: coarse)');
const invited=window.PORTAL?'':inviteCode(location.href);
if(invited)history.replaceState(history.state,'',location.pathname+location.search);
// Automatic key or button traces could expose an invitation or a private
// conversation. Screen and action names come from closed lists.
const {lang}=words({en:{},tr:{}});
// The notice follows Pocket Picnic. The game text is still English.
document.documentElement.lang='en';
el('privacy').lang=lang();
const rec=lab('exile',{version:BUILD,trace:false,lang});
const signals=playSignals(rec);
const markRide=test?()=>{}:rideSignals(rec);
const choice=(values,def)=>({values,def});
const toggle=def=>choice(['0','1'],def);
const prefs=settings('exile',{
  display:choice(['auto','map'],'auto'),packView:choice(['icons','list','paid'],'icons'),
  talkFrame:choice(['close','medium'],'medium'),learning:choice(['tree','list'],'tree'),camera:choice(Object.keys(CAMERAS),'follow'),mapScale:choice(Object.keys(MAP_SCALES),'follow'),look:choice(Object.keys(LOOKS),'river'),
  quality:choice(['auto','full','high','light'],'auto'),motion:choice(['full','reduced'],matchMedia('(prefers-reduced-motion: reduce)').matches?'reduced':'full'),
  scale:choice(['1','1.18'],'1'),sound:toggle('1'),stereo:toggle('1'),gain:choice(['.65','1','1.55'],'1'),
  invert:toggle('0'),follow:toggle('1'),hints:toggle('1'),warnings:toggle('1'),touch:choice(['auto','on','off'],'auto'),
  keyboardRun:choice(['hold','toggle'],'hold')
},{rec});
const audio=cues(prefs);
const lastKey='exile:alder:lastParty';
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const title={angle:0,detail:false,step:invited?'origin':'landing',look:appearance(),mode:invited?'join':'solo',slot:1,back:invited?'party':'landing',
  code:invited,seed:seed(),difficulty:'road'};
const engine=params.get('renderer')||'auto';
const pace=displayPace();
let allowUnity=engine!=='auto',retryLight=false;
// A direct renderer link wins over the device preference on entry.
const startMap=params.has('atlas')||params.has('renderer')?params.get('atlas')==='1':prefs.get('display')==='map';
let localSlots=[],mapOnly=startMap,restoreTimer;
function slots(){
  const prior=savedGames().filter(s=>fixture||!localSlots.some(h=>h.slot===s.slot));
  return (fixture?prior:[...localSlots,...prior]).sort((a,b)=>b.when-a.when);
}
const app={
  settings:prefs,title,mapChoice:startMap,engine,saves:slots(),solo:null,lastRoom:!!read(lastKey),room:null,save:null,
  w:null,p:null,panel:null,view:null,choices:[],cycleIndex:0,pin:null,aim:false,touch:false,notify
};
let playing=false,starting=false,lost=false,failed=false,quality='full',scale=1,viewSeed=null;
let autosave=0,saveError='',lastEvent=0,trialAt=-1,prev=0,elapsed=0,wait=0,epoch=0,alertTimer=0;
const frames=frameTimer();
let busyAction=false,activeRun=false;
let ride=null,afterWork=null;
const enabled=()=>!starting&&!lost&&!document.hidden&&(ride?ride.enabled:playing&&!app.panel&&(!app.room||app.room.online));
const chase=app.chase=wagonChase(app);
const control=app.control=controls({canvas:scene,enabled,fire,page,cycle,interact,view:camera,menu,settings:prefs,unlock:audio.unlock,
  snapshot:()=>app,canFire:()=>!ride&&!busyAction,ride:()=>ride,takeControl:()=>{afterWork=null;chase.cancel();}});
const hud=dashboard(app);
const status=(node,msg)=>{node.textContent=msg;node.hidden=!msg;};
// Keep receipts off the navigation and action buttons. The panel may be
// rebuilt by a trade, so measure its final position at the next paint.
function placeReceipt(){
  const alert=el('alert'),host=el('panel');
  alert.classList.remove('receipt');
  if(!app.panel||alert.hidden||host.hidden)return;
  const card=host.getBoundingClientRect();
  let x=card.left,width=card.width,y=card.bottom;
  if(host.dataset.layout==='talk'){
    if(card.left>innerWidth*.25){x=12;width=card.left-24;y=innerHeight-16;}
    else y=card.top-5;
    if(y<76)return;
  }else{
    const slot=host.querySelector('.where:not(:has(button))');
    const r=slot?.getBoundingClientRect();
    const footer=r?.height?r:host.querySelector('.folioBody')?.getBoundingClientRect();
    if(!footer?.width)return;
    x=footer.left;width=footer.width;y=footer.bottom;
  }
  alert.style.setProperty('--receipt-x',x+width/2+'px');
  alert.style.setProperty('--receipt-width',width+'px');
  alert.style.setProperty('--receipt-bottom',Math.max(0,innerHeight-y)+'px');
  alert.classList.add('receipt');
}
function notify(msg,ms=2550,sighting=false){
  if(!msg)return;
  const node=el('alert');
  node.classList.remove('lesson');
  node.classList.toggle('sighting',sighting);
  node.classList.toggle('battle',!app.panel&&app.awardUntil+500>performance.now());
  clearTimeout(alertTimer);
  status(node,msg);illustrate(node);
  if(app.panel)requestAnimationFrame(placeReceipt);
  alertTimer=setTimeout(()=>status(node,''),ms);
}
function applySettings(){
  const touch=prefs.get('touch');
  app.touch=touch==='on'||(touch==='auto'&&(coarse.matches||params.get('touch')==='1'));
  document.body.classList.toggle('touch',app.touch);
  document.body.classList.toggle('reduce',prefs.get('motion')==='reduced');
  document.documentElement.style.setProperty('--text',prefs.get('scale'));
  const setting=prefs.get('quality');
  quality=setting==='auto'?autoQuality(coarse.matches,navigator.hardwareConcurrency,navigator.deviceMemory):setting;
  if(retryLight&&setting==='auto')quality='light';
  scale=1;
  frames.reset();
}
function labelView(){
  const mode=app.view.atlas?'live map · '+MAP_SCALES[prefs.get('mapScale')]:CAMERAS[prefs.get('camera')];
  scene.setAttribute('aria-label','Alder Valley · '+mode+'. Move with WASD, drag to turn, press C to change view and press E to interact. Press Escape for controls.');
}
let zoomHint=-1;
function camera(){
  const map=app.view?.atlas,key=map?'mapScale':'camera';
  const names=map?MAP_SCALES:CAMERAS,modes=Object.keys(names);
  const id=modes[(modes.indexOf(prefs.get(key))+1)%modes.length];
  prefs.set(key,id);app.view?.reset();labelView();
  if(!map&&app.touch&&id==='follow'&&zoomHint!==epoch){
    zoomHint=epoch;notify(names[id]+' · Pinch to zoom',2600);
  }else notify(names[id],1350);
}
function panelState(fromField=false){
  document.body.classList.toggle('reading',!!app.panel);
  el('hud').inert=!!app.panel;
  scene.inert=!!app.panel||!playing;
  if(app.panel&&fromField&&app.solo){
    // Hide the controls and stop stepping now. Draw from the last
    // accepted tick so the visible page, shutter and save agree.
    const panel=app.panel;
    panel.settling=true;
    app.solo.afterUpdate(()=>{
      if(!playing||app.panel!==panel)return;
      delete panel.settling;
      showPanel();
    });
  }else showPanel();
}
function showPanel(){
  renderPanel(app);
  if(app.panel)app.panel.drawn=panelKey();
  frames.reset();
}
function clearInput(){
  control.clear();app.solo?.clearMotion();app.aim=false;
}
function page(name,extra={}){
  afterWork=null;chase.cancel('');
  if(!playing)return;
  const bookmark=()=>roadBookmark(app,playerGoal(app));
  const road=app.panel?app.panel.road:control.followingRoad?bookmark():null;
  clearInput();
  if(name){app.awardUntil=0;clearTimeout(alertTimer);status(el('alert'),'');}
  app.blockedSince=null;app.blockedRoute=false;app.blockedUntil=0;
  if(app.panel?.page==='ferry'&&!app.panel.boarded)signals.mark('packetBack');
  closeLesson(app,signals);
  if(name==='ferry')signals.mark('packetInfo');
  if(name==='outlook'&&app.panel?.page!==name)signals.mark('readNews');
  const fromField=!app.panel;
  if(name==='talk'&&extra.npc)Object.assign(extra,passingVisit(app.w,app.p,extra.npc));
  app.panel=name?{page:name,road,...extra}:null;
  if(road&&!name&&enabled()&&!danger(app.w,app.p)&&sameRoad(road,bookmark()))faceGoal();
  signals.screen(name,!!extra.afterWork);
  if(name==='skills'&&available(app.p)>0)signals.mark('skillVisit');
  panelState(fromField);
  if(!name){scene.focus({preventScroll:true});hud.draw(performance.now(),true);}
}
function watchWork(project,receipt){
  const {panel,p}=app;
  const back={name:panel.page,until:p.until,receipt,options:{
    category:panel.category,item:panel.item,detail:panel.detail,road:panel.road,
    afterWork:readingPlace(el('panel'),project),
  }};
  // Don't resume a road during the short field animation.
  panel.road=null;page(null);afterWork=back;
  if(p.work?.build){
    back.site=BUILDINGS.find(b=>b.build===p.work.build);
    control.align(p.yaw);
  }
}
function menu(){
  if(starting){
    const cancel=el('stopImport');
    if(!cancel.hidden)cancel.click();
    return;
  }
  if(playing){
    if(chase.cancel())return;
    if(document.pointerLockElement===scene){control.clear();return;}
    page(app.panel?null:'pause');
  }else if(title.step!=='landing'){
    if(title.step==='origin'&&title.detail){toggleFace();return;}
    const back=el('startPanel').querySelector('[data-do="title"]');
    openTitle(back?.dataset.value||'landing');
  }
}
function panelKey(){
  return app.room&&app.panel?panelStateKey(app.w,app.p,app.panel.page,app.panel):'';
}
function syncPartyPanel(){
  // A live bid can change while choosing an item. The picker only selects
  // a name. Refresh the underlying quote as soon as the picker closes.
  if(el('panel').querySelector('.goodsDialog[open]'))return;
  if(app.panel.drawn===panelKey())return syncPanelReadings(app,el('panel'));
  // A companion can buy or post while I am editing a price. Preserve the
  // unfinished offer, including its selection, across the new receipt.
  const host=el('panel'),active=host.contains(document.activeElement)?document.activeElement:null;
  const before=Array.from(host.querySelectorAll('input,select'),n=>[n.id,n.value,n===active]);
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
    if(app.panel?.settling)return;
    const restore=keep&&app.panel?panelFocus(el('panel')):null;
    renderPanel(app,keep);
    restore?.();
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
  frames.reset();
}
// Only the preview actor turns. A new household always starts looking at Mara.
const spin=el('spin');
function turnTo(angle){
  title.angle=angle%(Math.PI*2);
  frames.reset();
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
  closeLesson(app,signals);
  const was=title.step;
  steering.reset();press=null;
  if(step==='origin'&&was!=='world'&&was!=='join'){title.angle=0;title.detail=false;}
  title.step=step;
  if(!['branch','replace','origin','world'].includes(step))delete title.inherit;
  if(step==='slots'||step==='landing')app.saves=slots();
  if(step!=='import'){title.imported=null;title.file=null;}
  if(was==='origin'||step==='origin')app.view?.reset();
  app.p.look=title.look;
  front(app);
  frames.reset();
}
function prepareView(w){
  if(viewSeed!==w.seed||!app.view){
    app.view?.dispose();
    app.view=makeView(scene,w.seed,{quality,map:mapOnly,engine:retryLight?'three':engine});
    labelView();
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
  if(playing&&app.solo){
    const current=app.solo;
    return current.save().then(ok=>{
      if(show&&current===app.solo)notify(ok?'Household saved.':saveError||'Could not save.',ok?1600:6500);
      return ok;
    });
  }
  if(!playing||!app.save)return true;
  const msg=app.save(app.w);
  if(msg){
    if(msg!==saveError||show)notify(msg,6500);
    if(!saveError)signals.mark('saveFailed');
    saveError=msg;return false;
  }
  if(saveError)signals.mark('saveRecovered');
  autosave=performance.now()+15000;saveError='';
  if(show)notify('Household saved.',1600);
  return true;
}
function report(){
  const {p,w}=app;
  return {renderer:rendererName(app.view),level:level(p),days:w.day,places:p.visited.length,generation:p.story.generation,charters:p.stats.charters,
    trades:p.stats.trade,wins:p.stats.wins,works:p.stats.build,crafts:p.stats.craft};
}
function finish(outcome){
  if(!activeRun)return;
  activeRun=false;
  signals.end();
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
  if(!test)rec.event('milestone',{outcome,...report()});
}
function play(w,id,slot,localSlot=slot,resume=false,priceCopy){
  prepareView(w);
  const p=w.players[id],book=notebook(w,p,app.room?'party':localSlot,resume,priceCopy);
  Object.assign(app,{w,p,save:slot?newSave(slot,book.pricesSaved):null,pinSlot:localSlot||null,fall:null,returnFare:null,
    reading:firstDay(w,p,!!app.room),clockHeld:false,fieldMs:0,
    pin:resume?restorePin(w,p,localSlot):p.tradeSlip&&!p.tradeSlip.finished&&!p.tradeSlip.split?'road-'+p.tradeSlip.to:null,
    roomMark:null,trialRoad:null,panel:null,aim:false,choices:[],cycleIndex:0,...book});
  audio.reset();lastEvent=w.seq;trialAt=p.lastTrial?.at??-1;
  app.awardUntil=0;control.clear();control.align(p.yaw);hud.reset();
  prev=0;elapsed=0;frames.reset();saveError='';wait=0;busyAction=false;
  playing=true;starting=false;activeRun=true;
  if(!test){
    homePlay('exile');
    if(p.stats.charters||p.story.opening)storyBadge(p.stats.charters>0);
    rec.start({...prefs.snapshot(),music:musicOn()?'1':'0',mode:app.room?'party':'solo',difficulty:w.difficulty,screens:1,renderer:rendererName(app.view)});
    signals.begin(app.view);
  }
  document.body.classList.remove('opening');
  el('opening').hidden=true;el('opening').inert=false;el('hud').hidden=false;
  status(el('reconnect'),'');status(el('alert'),'');
  page(null);
  if(!app.solo)save();
  autosave=performance.now()+7500;
}
async function leave(force=false,step='landing'){
  if(playing&&!force&&app.solo){
    if(starting)return;
    starting=true;
    const session=app.solo;
    const ok=await save();
    if(app.solo!==session)return;
    if(!ok&&!confirm('Saving failed. Leave without saving? Cancel to stay and export a copy.')){starting=false;return;}
    if(!ok)try{localSlots=await households();}catch{}
    if(app.solo!==session)return;
    starting=false;
  }else if(playing&&!force&&!save(true)){
    if(!confirm('Saving failed. Leave this household without saving? Choose Cancel to keep playing or export it.'))return;
  }
  // A household worker can fail while the guide owns the screen. Unwind
  // its input surface before rebuilding the title or it can cover Continue.
  ride?.close();
  epoch++;afterWork=null;chase.cancel('');control.clear();starting=false;
  closeLesson(app,signals);
  finish('left');
  if(app.room)clearRetry();
  app.room?.close();app.room=null;app.save=null;
  app.solo?.close();app.solo=null;
  clearFilm();playing=false;app.panel=null;
  app.saves=slots();title.seed=seed();title.mode='solo';title.code='';
  status(el('reconnect'),'');status(el('alert'),'');
  el('opening').inert=false;
  newBackdrop(step);
  if(step==='party')el('startPanel').querySelector('[data-do="resume"]')?.focus({preventScroll:true});
}
async function exportSlot(slot){
  if(playing||starting||title.step!=='slots'||!SLOTS.includes(slot))return;
  const head=app.saves.find(h=>h.slot===slot);
  if(!head)return;
  if(!head.full){
    const saved=loadSlot(slot);
    if(saved?.revision===head.revision)return download(saved.w);
    openTitle('slots');return notify('This household changed. Choose it again.');
  }
  let session;
  starting=true;el('opening').inert=true;
  status(el('reconnect'),'Preparing file…');
  try{
    session=new Household({});
    const {file,day,backup}=await session.ask('copy',{slot,revision:head.revision});
    downloadBlob(new Blob([file],{type:'application/json'}),'exile-'+head.seed+'-day-'+day+'.json');
    if(backup)notify('Exported the last readable backup.');
  }catch(error){
    try{localSlots=await households();}catch{}
    openTitle('slots');notify(error.message,6500);
  }finally{
    session?.close();
    starting=false;el('opening').inert=false;status(el('reconnect'),'');
  }
}
async function readHousehold(file){
  if(!file||playing||title.step!=='slots')return;
  const ticket=++epoch;
  try{
    if(file.size>MAX_JOURNEY)throw new Error('This file is too large.');
    const raw=await file.text();
    if(playing||title.step!=='slots'||ticket!==epoch)return;
    const data=readJourney(raw,{recover:true});
    if(data){title.imported=data.w;title.file=raw;}
    else {title.imported=importFile(raw);title.file=null;}
    app.saves=slots();
    openTitle('import');
  }catch{
    if(ticket===epoch)notify(file.size>MAX_JOURNEY?'This file is too large.':
      'This file is incomplete or invalid. Choose a solo household export.',6500);
  }
}
function startSolo(slot,loaded){
  const saved=app.saves.find(g=>g.slot===slot);
  if(loaded?.imported&&title.file||!fixture&&(!loaded||loaded.full))return playHousehold(slot,saved,loaded);
  if(saved?.full)return notify('Import an earlier edition into an empty household.');
  if(!SLOTS.includes(slot)||loadSlot(slot)?.revision!==(loaded?.revision??saved?.revision)){
    openTitle('slots');
    return notify('This household changed in another tab. Choose it again.');
  }
  if(loaded?.imported&&saved&&!confirm('Replace '+saved.name+' in household '+slot+' with this file?'))return;
  title.imported=null;
  const w=loaded?.w||createWorld({seed:title.seed,difficulty:title.difficulty});
  if(!loaded)addPlayer(w,'p1',title.look);
  const resume=!!loaded&&!loaded.imported&&!loaded.backup;
  play(w,'p1',slot,slot,resume,resume?loaded.revision:undefined);
  if(loaded?.backup)notify('Recovered the last readable backup.');
}
async function playHousehold(slot,saved,loaded){
  if(starting||playing||!SLOTS.includes(slot))return;
  const file=loaded?.imported?title.file:null;
  const ticket=++epoch,previous=document.activeElement;
  starting=true;el('opening').inert=true;
  const cancel=el('stopImport');
  const progress=text=>{if(ticket===epoch)status(el('reconnect'),text);};
  progress(file?'Restoring household…':'Opening the valley…');
  let session,back=false;
  const finishImport=()=>{cancel.hidden=true;cancel.onclick=null;};
  const savedResult=(head,problem)=>{
    if(ticket!==epoch)return;
    if(head){
      localSlots=[head,...localSlots.filter(q=>q.slot!==slot)];
      if(app.solo===session)app.pricesSaved(head.priceCopy);
      if(saveError)signals.mark('saveRecovered');
      saveError='';
    }else if(problem&&playing){
      if(!saveError)signals.mark('saveFailed');
      if(problem!==saveError)notify(problem,6500);
      saveError=problem;
    }
    if(session&&session.problem!==saveError){
      session.problem=saveError;
      if(app.solo===session&&app.panel?.page==='pause'&&!app.panel.settling){
        const active=document.activeElement?.dataset.do;
        redraw();
        if(saveError)el('panel').querySelector('.gameFile').open=true;
        if(['save','export','exit'].includes(active))
          el('panel').querySelector('[data-do="'+active+'"]')?.focus({preventScroll:true});
      }
    }
  };
  try{
    session=new Household({
      progress,
      ready:file?null:()=>{
        finishImport();
        // IndexedDB cannot see the earlier edition in localStorage.
        // Check it again just before sending a new game or branch.
        if(!loaded&&!saved?.full&&loadSlot(slot)?.revision!==saved?.revision)
          throw Error('Household '+slot+' changed. No save was replaced. Choose the household again.');
      },
      update(w){
        if(ticket!==epoch||!playing)return;
        app.w=w;app.p=w.players.p1;
      },
      saved:savedResult,
      failed(reason){
        if(ticket!==epoch)return;
        leave(true);notify(reason,6500);
      }
    });
    // Ordinary opens can save immediately after the handshake. An import
    // cannot replace a slot until its separate commit after replay.
    cancel.textContent=file?'Cancel import':'Back';
    cancel.hidden=false;
    cancel.onclick=()=>{
      back=!file;
      session.close(file?'Import cancelled. No save was replaced.':'Opening cancelled.');
    };
    cancel.focus({preventScroll:true});
    const {world,backup,problem,head}=await session.open({slot,load:!!loaded&&!file,file,revision:saved?.full?saved.revision:undefined,
      seed:title.seed,difficulty:title.difficulty,look:title.look,inherit:!loaded?title.inherit:undefined},async repair=>{
        finishImport();progress('');
        const accepted=await approveImport(slot,saved,repair);
        if(!accepted||ticket!==epoch||session.closed)return false;
        // Committing a full household hides an early-edition slot. The
        // worker cannot see its current copy or backup in localStorage.
        if(!saved?.full&&loadSlot(slot)?.revision!==saved?.revision)
          throw Error('Household '+slot+' changed during import. No save was replaced. Choose the file again.');
        return true;
      });
    if(epoch!==ticket){session.close();return;}
    app.solo=session;session.problem='';
    title.imported=null;title.file=null;
    const resume=!!loaded&&!file&&!backup;
    play(world,'p1',null,slot,resume,householdCopy(resume?saved:head));
    if(problem)savedResult(null,problem);
    if(backup)notify('Recovered the last readable backup.');
  }catch(error){
    session?.close();
    if(ticket!==epoch)return;
    finishImport();title.imported=null;title.file=null;
    app.solo=null;starting=false;el('opening').inert=false;
    progress('');
    if(back){previous?.focus({preventScroll:true});return;}
    try{localSlots=await households();}catch{}
    if(ticket!==epoch)return;
    openTitle('slots');
    notify(error.message,6500);
  }
}
let retryTimer;
function clearRetry(){
  clearTimeout(retryTimer);
  const cancel=el('stopImport');
  cancel.hidden=true;cancel.onclick=null;
}
function waitForParty(room,until){
  const cancel=el('stopImport'),notice=el('reconnect');
  clearTimeout(retryTimer);
  cancel.textContent='Cancel retry';cancel.hidden=false;
  cancel.onclick=()=>{if(app.room===room)leave(true,'party');};
  const time=document.createElement('span');
  time.setAttribute('role','timer');
  status(notice,'Reconnecting… Next try in ');
  notice.append(time);
  function count(){
    if(app.room!==room||room.online||lost)return;
    const left=until-performance.now();
    if(left<=0){status(notice,'Reconnecting…');return;}
    time.textContent=Math.ceil(left/1000)+' s';
    retryTimer=setTimeout(count,Math.min(1000,Math.ceil(left)));
  }
  count();
}
async function party(op){
  if(window.PORTAL||starting)return;
  const ticket=++epoch;
  starting=true;
  el('opening').inert=true;
  status(el('reconnect'),op==='new'?'Preparing a private valley…':'Joining the party…');
  const broken=msg=>{
    if(ticket!==epoch)return;
    if(app.room)leave(true,'party');
    else{
      starting=false;el('opening').inert=false;
      status(el('reconnect'),'');
    }
    notify(msg,6500);
  };
  try{
    const joined=await enterRoom(op,{look:title.look,code:title.code,seed:title.seed,difficulty:title.difficulty});
    if(epoch!==ticket)return;
    // Admission sets the seat cookie even when the first socket can't open.
    write(lastKey,'1');app.lastRoom=true;
    const priceCopy=await partyCopy(joined.selector);
    if(epoch!==ticket)return;
    const room=app.room=new RoomClient(joined,{
      ready(w,id){
        if(epoch!==ticket)return;
        clearRetry();
        if(!playing){
          // A code or invitation can reopen the same seat. Its selector
          // distinguishes that traveller from a new one on the same seed.
          play(w,id,null,null,op!=='new',priceCopy);
          if(op==='new')page('party');
        }else{
          app.w=w;app.p=w.players[id];control.clear();app.view.reset();
          hud.reset();lastEvent=w.seq;status(el('reconnect'),'');redraw();
          signals.mark('backIn');notify('Back with the party.');
        }
      },
      update(w){
        if(epoch!==ticket)return;
        app.w=w;app.p=w.players[room.id];
        if(app.panel&&!busyAction)syncPartyPanel();
      },
      night(percent){
        if(epoch!==ticket)return;
        status(el('reconnect'),percent===null?'':'Until dawn · '+percent+'%');
      },
      lost(until){
        if(epoch!==ticket)return;
        signals.mark('lostSeat');chase.cancel('');control.clear();
        if(until)waitForParty(room,until);
        else status(el('reconnect'),'Reconnecting to the valley…');
      },broken
    });
    // The page can go into the background while the join request runs.
    // Keep that seat and open its socket when the player returns.
    if(document.hidden||lost)room.pause(true);
    else room.connect();
  }catch(e){
    broken(e.name==='TimeoutError'||e instanceof TypeError?'Could not reach the party server. Try again when online.':e.message);
  }
}
function chooseOwner(mode,slot){
  Object.assign(title,{mode,slot,back:mode==='solo'?title.inherit?'branch':title.step==='landing'?'landing':'slots':'party'});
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
function cycle(step){
  if(!enabled())return;
  hud.cycle(step);
}
function meetDriver(day,caught=false){
  const offer=startOffer(app.w,app.p,day);
  if(offer){
    if(caught)signals.mark('caughtWagon');
    page('talk',offer);
  }
  else notify('The wagon has moved on.');
}
function interact(click){
  if(!enabled())return;
  const a=hud.selected();
  if(!a)return;
  if(a.kind==='catchWagon')return chase.start(a);
  if(a.kind==='stopWagon')return chase.cancel();
  if(a.kind==='page'&&a.page==='freight'){
    guardRideExit(click);return meetDriver(a.id);
  }
  if(a.kind==='greetDog')return app.view.dog?.greet(a.gate,(x,z)=>
    audio.cue('hound',1,app.p,{actor:'dog',x,z},control.yaw));
  if(a.kind==='plate')return notify(a.text,5700);
  if(a.kind==='orient')return fire('orient');
  if(a.kind==='passage')return page('ferry');
  if(a.kind==='workshop')return page('talk',{npc:'carrier-'+a.id,trade:a.id});
  if(a.kind==='sound')return page('talk',{island:a.id,npc:a.id==='roads'?'maud':a.id==='arch'?'soren':null});
  if(a.kind==='quay'||a.kind==='crew')return page(a.kind);
  if(a.kind==='page')return page(a.page);
  if(a.kind==='talk'){
    const task=pinnedMission(app.w,app.p,app.pin);
    return page('talk',{npc:a.npc,topic:a.topic||(task?.npc===a.npc?task.topic||task.id:null)});
  }
  const {point,label,rank,ready,...intent}=a;
  perform(intent);
}
// The map and load receipt both offer to follow a road. Arm that bearing
// after closing the panel, which clears held input. A direct pin only turns.
function faceGoal(direct=null){
  const goal=direct||playerGoal(app);
  if(!goal)return notify('Choose a place on the map.');
  control.focus(goal.point,app.p,roadReader(app,goal),true);
}
function fire(kind,yaw=control.yaw){
  if(!enabled())return;
  chase.cancel('');
  const p=app.p;
  if(p.cart)return notify('Get off the cart first.');
  if(crossing(p))return notify('Wait until you land.');
  if(kind==='orient'){
    const field=control.following&&!control.followingRoad&&app.fieldRoute?.();
    if(field)return control.focus(field.point,p,app.fieldRoute);
    return faceGoal();
  }
  if(kind==='lock')return control.lock();
  if(kind==='whistle'&&p.horseDue)return notify(horseStatus(p));
  if(kind==='food'||kind==='salve'){
    return perform({kind:'use',key:relief(p,kind)});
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
async function perform(action,{to,mission}={}){
  if(!playing||busyAction||starting)return;
  afterWork=null;chase.cancel('');
  const version=epoch,prior=app.panel,route=app.p.tradeSlip?.to;
  let receipt='';
  const {kind}=action;
  const departure=kind==='travel'?siteAt(app.p):null;
  const wasTracking=!!app.p.story.trail;
  busyAction=true;
  try{
    const authority=app.room||app.solo;
    const result=authority?await authority.act(action):command(app.w,app.p.id,action);
    if(version!==epoch)return;
    if(!result.ok){
      signals.took(kind,false);
      audio.cue('refuse');notify(actionFeedback(action,result,app.p,app.touch),4100);
      if(prior&&app.panel===prior)redraw();
      return;
    }
    app.reading?.resume();app.clockHeld=false;
    const trackTrail=kind==='choice'&&result.topic==='trail'&&!wasTracking&&!!app.p.story.trail;
    app.pin=pinAfterStop(app.p,app.pin,kind,{departure,trackTrail});
    if(mission&&app.panel===prior&&pinnedMission(app.w,app.p,mission)){
      app.pin=mission;signals.mark('pin');
    }
    if(kind==='passage'&&prior?.page==='ferry')prior.boarded=true;
    if(result.ending)milestone('charter');
    if(kind==='choice'||result.ending)storyBadge(!!result.ending);
    if(!['strike','roll','mount','cancel'].includes(kind)){
      signals.took(kind,true);
      if(!authority)save();
    }
    const reply=(['choice','help','straits'].includes(kind)||kind==='contract'&&!app.p.pact)&&prior?.page==='talk'&&app.panel===prior;
    if(reply){
      prior.reply=result;prior.topic=result.topic??prior.topic;redraw(false);
      receipt=result.restWithdrawn;
    }else{
      if(kind==='deal'&&action.side==='buy'&&to){
        signals.mark('load');
        app.pin='road-'+to;
        if(app.panel===prior){
          page(null);
          faceGoal();
        }
        notify('Load bought · Follow the road to '+PLACES[to].name+'.',3700);
      }
      if((kind==='deal'||kind==='order')&&Number.isFinite(result.margin))signals.mark('delivered');
      if(kind==='dropSlip'&&(app.pin==='road-'+route||app.pin===route))app.pin=null;
      if(kind==='contract'&&app.p.pact?.held)app.pin='agreement';
      if(kind==='contract'&&!app.p.pact&&app.pin==='agreement')app.pin=null;
      if(kind==='road'&&action.action==='answer'&&prior?.page==='talk'&&app.panel===prior){
        prior.topic='thread';redraw(false);return;
      }
      if(kind==='road'&&action.action==='learn')app.pin='carrier-'+action.id;
      if(kind==='road'&&action.action==='leave'&&app.pin==='carrier-'+action.id)app.pin=null;
      if(kind==='wild'&&action.action==='watch'&&app.pin===action.id)app.pin=fieldGoal(app.w,app.p)?.point.id||null;
      const feedback=actionFeedback(action,result,app.p,app.touch);
      const keep=kind==='use'||kind==='craft'||kind==='survey';
      if(kind==='freight'&&prior?.wagon){
        if(app.panel===prior)page(null);
        const job=prior.wagon;
        notify(job.method==='rig'?'Rope secured. The driver can cross now.':
          'Sent 1 '+GOODS[job.key].name.toLowerCase()+' · '+job.price+' crowns on delivery',3900);
        return;
      }
      if(feedback&&!keep&&(kind!=='contract'||!app.p.pact))notify(feedback,action.id==='worker'||kind==='wild'||kind==='contract'?7500:2950);
      if(kind==='station'&&app.roomMark===action.id)app.roomMark=null;
      if(prior&&app.panel===prior){
        if(busy(app.w,app.p)&&['build','farm','marshBell','feed','use','tend','orchard','shear'].includes(kind))
          watchWork(kind==='build'?action.id:undefined,kind==='use'?feedback:null);
        else if(kind==='wild'&&action.action==='hang'&&busy(app.w,app.p))watchWork();
        else if(busy(app.w,app.p)||kind==='road'&&action.action==='learn'||['trial','duel','travel','rest','rise','warm','sail','join','land','packet','passage','tow','helm','hold','course'].includes(kind))page(null);
        else redraw(kind!=='contract');
      }
      if(keep)receipt=feedback;
    }
    // Asking for a cart leaves the traveller in place. Only their own
    // recovery event moves the camera when the cart reaches camp.
    if(['enter','leave','sail','land','join','helm'].includes(kind)){
      app.roomMark=null;
      control.align(app.p.yaw);app.view.reset();}
    if(kind==='course'&&!app.p.aboard){
      const mark=currentGoal(app.w,app.p);
      if(mark)control.focus(mark.point,app.p);
    }
    hud.draw(performance.now(),true);
    if(receipt&&kind==='survey'){
      const skill=app.p.banner?.at===app.p.xp&&skillMilestone(app.p);
      if(skill)receipt+=' · '+skill+' · Skills';
      notify(receipt,7500,action.id==='summit');
      if(result.surveyEvent)app.surveyReceipt={epoch,player:app.p.id,seq:result.surveyEvent};
    }else if(receipt)notify(receipt,4800);
  }finally{
    if(epoch===version)busyAction=false;
  }
}
function events(){
  const {w,p}=app;
  if(w.seq<=lastEvent)return;
  let lesson;
  for(const e of w.events){
    if(e.seq<=lastEvent)continue;
    const d=distance(p,e);
    const audible=!e.actor||e.actor===p.id||d<=18;
    if(audible)audio.cue(e.kind,e.actor===p.id||!e.actor?1:clamp(1-d/20,.12,1),p,e,control.yaw);
    if(e.kind==='hit'&&d<30)hud.hit(e);
    if(e.actor===p.id&&e.kind==='fall'){
      app.fall=e.text.split('. ')[0]+'.';
      app.returnFare=null;
      continue;
    }
    if(e.actor===p.id&&e.kind==='recover'){
      app.returnFare={text:recoveryText(e.text),until:w.tick+HZ*7};
      app.fall=null;app.roomMark=null;control.align(p.yaw);app.view.reset();
      continue;
    }
    if(e.kind==='mount'&&e.text==='Your horse is here.'&&e.actor===p.id){
      if(!app.panel&&!p.mounted)notify(mountHint(app.touch));
      continue;
    }
    if(e.kind==='lesson'&&e.text&&e.actor===p.id){
      if(!p.trek&&app.pin?.startsWith('carrier-'))app.pin=null;
      lesson=lessonNotice(e.text);
      continue;
    }
    if(!app.panel&&e.actor===p.id&&e.kind==='build'&&e.text&&w.built.field===1&&
        e.x===BARLEY_FIELD.x&&e.z===BARLEY_FIELD.z){
      const field=fieldReading(p);
      notify('Barley field · '+field.place+(field.here?' · Inspect to sow':' · Town → Find field'),5400);
      continue;
    }
    // Keep the reader’s receipt after the public bell sounds.
    const receipt=app.surveyReceipt;
    if(receipt?.epoch===epoch&&receipt.player===p.id&&receipt.seq===e.seq)continue;
    if(e.text&&audible&&!app.panel)notify(e.kind==='discover'?'Discovered · '+e.text:legNotice(app,e)||storyText(e.text));
    if(e.kind==='travel'&&e.actor===p.id){
      app.roomMark=null;control.align(p.yaw);app.view.reset();
    }
  }
  // A delivery, discovery or level can land with the last step of a walk.
  // Let the player read the pattern name before the level notification.
  if(lesson&&!app.panel){
    notify(lesson,6800);
    el('alert').classList.add('lesson');
  }
  if(!app.panel&&p.health>0){
    const award=spoils(w.events,p.id,lastEvent);
    if(award){
      app.awardUntil=performance.now()+3000;
      notify(award,4200);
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
function startPractice(run=firstRide){
  if(ride||starting||app.room||lost||busyAction||app.lesson)return;
  if(playing?app.panel?.page!=='help'||app.panel?.settling:!['landing','help'].includes(title.step))return;
  clearTimeout(alertTimer);status(el('alert'),'');
  if(playing)signals.screen('lesson');
  ride=run(app,{inGame:playing,audio,mark:markRide,prepare:prepareView,leave(done){
    ride=null;prev=0;frames.reset();budget=[];
    prepareView(app.w);
    if(playing){
      if(done)page(null);
      else signals.screen('help');
    }else if(done){
      openTitle('landing');
      if(!app.saves.length)chooseOwner('solo',1);
    }
  }});
}
function choose(id,v,b,click){
  if(starting)return;
  audio.unlock();
  if(ride){
    if(id==='ride'&&b?.closest('#ride')&&b.isConnected){
      ride.choose(v,click);
      if(!ride)guardRideExit(click);
    }
    return;
  }
  if(id==='ride'&&v==='start')return startPractice();
  if(id==='ride'&&v==='guard')return startPractice(firstParry);
  if(['title','panel','kitchens','close','new','continue','topic'].includes(id))audio.cue('page');
  if(id==='retry3d'&&app.slowDisplay){
    mapOnly=app.slowDisplay=false;retryLight=true;
    viewSeed=null;quality='light';scale=.8;
    prepareView(app.w);hud.reset();redraw();
    return;
  }
  if(id==='screen'||id==='landscape')return void toggleScreen(notify,id==='landscape');
  if(id==='practice'&&(playing?app.panel?.page:title.step)==='help')return void practise(app,v,redraw,signals);
  if(b?.classList.contains('newsLink'))signals.mark('followNews');
  if(id==='panel'&&b?.classList.contains('skillHint'))signals.mark('skillHint');
  if(id==='setting'||id==='music'){
    if(id==='music'){
      const was=musicOn();setMusic(!was);
      rec.event('setting',{name:'music',from:Number(was),to:Number(!was)});
    }else{
      const [key,value]=v.split('|');
      if(key==='display'&&lost)return;
      prefs.set(key,value);
      if(key==='display'&&app.mapChoice!==(value==='map'))chooseDisplay(value==='map');
      if(['quality','touch','motion','scale'].includes(key))applySettings();
      if(key==='camera')app.view.reset();
      if(key==='camera'||key==='mapScale')labelView();
    }
    if(prefs.get('sound')==='1'){audio.unlock();audio.release();}else audio.hold();
    redraw();
    const panel=el(playing?'panel':'startPanel');
    const next=[...panel.querySelectorAll('[data-do="'+id+'"]')].find(o=>o.dataset.value===v);
    // A failed 3D request leaves only the live map scale selector.
    const focus=next??(v==='display|auto'?panel.querySelector('[data-value^="mapScale|"][aria-pressed=true]'):null);
    focus?.focus({preventScroll:true});
    return;
  }
  if(!playing){
    switch(id){
      case 'title':openTitle(v);break;
      case 'inherit':{
        const source=app.saves.find(s=>s.slot===+v&&s.full);
        if(!source||!Array.isArray(source.customs)||!source.customs.some(customId))return;
        title.source=source.slot;
        openTitle('inherit');break;
      }
      case 'takeCustom':{
        const source=app.saves.find(s=>s.slot===title.source&&s.full);
        if(!customId(v)||!source?.customs?.includes(v))return;
        title.inherit={slot:source.slot,revision:source.revision,custom:v};
        title.seed=seed();
        openTitle('branch');break;
      }
      case 'new':chooseOwner('solo',+v);break;
      case 'import':el('householdFile')?.click();break;
      case 'exportSlot':void exportSlot(+v);break;
      case 'adopt':if(title.imported)startSolo(+v,{w:title.imported,imported:true});break;
      case 'overwrite':title.slot=+v;openTitle('replace');break;
      case 'continue':{
        const head=app.saves.find(s=>s.slot===+v);
        const loaded=head?.full?head:loadSlot(+v);
        if(!loaded){app.saves=slots();openTitle('slots');return notify('That save is no longer available.');}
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
    case 'flow':app.reading?.resume();app.clockHeld=false;hud.draw(performance.now(),true);break;
    case 'bellShift':if(!busyAction)playShift(app,b,click);break;
    case 'bakeLesson':
      if(!app.room&&app.panel?.page==='pack'){
        page('help');
        void practise(app,'bread',redraw,signals);
      }
      break;
    case 'use':interact(click);break;
    case 'previous':cycle(-1);break;
    case 'cycle':cycle(1);break;
    case 'fire':fire(v);break;
    case 'camera':camera();break;
    case 'field':void fieldAction(app,v,page);break;
    case 'panel':page(v,v==='family'&&app.panel?.page==='talk'?{fromTalk:app.panel.npc}:{});break;
    case 'kitchens':{
      // Never let a second tap on the news link give away food.
      page('market',{lastTap:{at:click.timeStamp,x:click.clientX,y:click.clientY}});
      const shelf=el('panel').querySelector('[data-fold=kitchens]');
      if(shelf){
        shelf.open=true;
        shelf.querySelector('summary').focus({preventScroll:true});
        shelf.scrollIntoView({block:'start'});
      }
      break;
    }
    case 'finishWork':{
      // The player explicitly resumes. Reopen the same page on the
      // accepted tick. No command, purchase or quote is queued.
      if(!app.panel||!finishingWork(app))break;
      watchWork(app.p.work?.build);
      break;
    }
    case 'close':page(null);break;
    case 'siteWork':{
      page('camp',{lastTap:{at:click.timeStamp,x:click.clientX,y:click.clientY}});
      const card=[...el('panel').querySelectorAll('[data-project]')].find(n=>n.dataset.project===v);
      if(card){
        card.tabIndex=-1;
        card.focus({preventScroll:true});
        card.scrollIntoView({block:'start'});
      }
      break;
    }
    case 'place':page('map',{selected:v,lastTap:{at:click.timeStamp,x:click.clientX,y:click.clientY}});break;
    case 'tradeMap':page('map',{layer:'trade',good:v});signals.mark('tradeMap');break;
    case 'mapLayer':case 'mapMetric':{
      if(id==='mapLayer'){
        if(v==='trade')signals.mark('tradeMap');
        if(app.panel.page!=='map'){page('map',{layer:v});break;}
        app.panel.layer=v;
      }else app.panel.metric=v;
      app.panel.selected=null;
      redraw(false);
      el('panel').querySelector('[data-do='+id+'][aria-pressed=true]')?.focus({preventScroll:true});
      break;
    }
    case 'meet':page('talk',{npc:'carrier-'+v,trade:v});break;
    case 'workshop':page('workshops',{trade:v||''});break;
    case 'researchLink':page('tech',{detail:v});break;
    case 'recipeLink':page('craft',{item:v,lastTap:{at:click.timeStamp,x:click.clientX,y:click.clientY}});break;
    case 'compare':page('prices',{good:v});break;
    case 'item':
    case 'goods':{
      if(id==='item')app.panel.item=v;
      else{app.panel.category=v;app.panel.item=null;}
      redraw(id==='item');
      const node=el('panel');
      node.querySelector('[data-do='+id+'][aria-pressed=true]')?.focus({preventScroll:true});
      break;
    }
    case 'talk':page('talk',{npc:v});break;
    case 'mission':{
      const task=pinnedMission(app.w,app.p,v);
      if(!task?.npc){redraw();notify('Your journal changed.');break;}
      page('talk',{npc:task.npc,topic:task.topic||task.id});break;
    }
    case 'table':page('talk',{npc:v,topic:'table'});break;
    case 'personal':page('talk',{npc:v,topic:'personal'});break;
    case 'roomMark':{
      app.roomMark=v||'';
      page(null);
      hud.draw(performance.now(),true);
      break;
    }
    case 'faceNearby':{
      const q=nearbyReadings(app.w,app.p).find(row=>row.id===v);
      if(!q){redraw();notify('No longer nearby.');break;}
      page(null);
      if(q.id==='field'&&!q.here){
        app.fieldRoute=()=>fieldRoute(app.w,app.p,app.touch);
        control.focus(app.fieldRoute().point,app.p,app.fieldRoute);
        hud.draw(performance.now(),true);
        break;
      }
      if(q.d>=.5)control.focus(q.point,app.p);
      notify(q.name+' · '+q.place);
      break;
    }
    case 'trialWay':{
      const mode=chooseLeg(app,v);
      if(!mode){redraw();notify('The challenge moved on.');break;}
      guardRideExit(click);page(null);
      if(mode!=='clear'){signals.mark('pin');faceGoal();}
      break;
    }
    case 'pin':case 'track':{
      app.trialRoad=null;app.pin=v||null;
      if(app.pin)signals.mark(id==='track'?'route':'pin');
      const goal=bearingGoal(app.w,app.p,v,app.seenPrices);
      if(hallAt(app.p.x)){
        app.roomMark='exit';page(null);notify('First follow the route to the exit.');break;
      }
      page(null);
      if(goal?.point&&!goal.here)faceGoal(Object.hasOwn(PLACES,v)?goal:null);
      notify(goal?.label?(goal.here?'Tracking · ':'Bearing set · ')+goal.label:'Following your journal.');break;
    }
    case 'questCart':{
      const {pin,npc,record,...ticket}=JSON.parse(v),id=ticket.id;
      const task=pinnedMission(app.w,app.p,pin);
      if(!task||task.site!==id||task.npc!==npc||!!task.record!==record){redraw();notify('Your journal changed.');break;}
      perform({kind:'travel',...ticket},{mission:pin});break;
    }
    case 'loadRoute':{
      const {bill,to,revenue}=JSON.parse(v);
      if(recordedBid(app.seenPrices,bill,to,revenue,app.w,app.p))perform({...bill,to,estimate:revenue},{to});
      else{redraw();notify('This load no longer matches your price notes. Check the amount and bid.');}
      break;
    }
    case 'dismissLoad':perform({kind:'dropSlip'});break;
    case 'makeHere':{
      const {id,need,site}=JSON.parse(v);
      if(batches(app.w,app.p,need,site).some(option=>option.id===id)){
        signals.mark('craftHere');perform({kind:'craft',id});
      }
      else{redraw();notify('Your supplies changed. Check the cost again.');}
      break;
    }
    case 'sendWagon':{
      const order=wagonOrder(app);
      if(order){guardRideExit(click);perform(order);}
      else if(app.panel?.wagon){redraw();notify('Check the offer again.');}
      break;
    }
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
      tab?.scrollIntoView({block:'nearest'});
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
    case 'export':{
      if(app.solo){
        const {w,solo}=app;
        solo.export().then(file=>downloadBlob(file,'exile-'+w.seed+'-day-'+w.day+'.json'),e=>notify(e.message,6500));
      }else if(app.save)download(app.w);
      break;
    }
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
// A sliver of a price can peek out under the heading or above the
// footer. Use that first tap to reveal the row, never to spend money.
function revealPrice(button){
  const table=button.closest('.stall'),scroll=table?.closest('.scroll');
  if(!scroll)return false;
  const top=Math.max(scroll.getBoundingClientRect().top,table.tHead.getBoundingClientRect().bottom);
  const bottom=scroll.getBoundingClientRect().bottom;
  const label=button.closest('tr').querySelector('.compare').getBoundingClientRect();
  const price=button.getBoundingClientRect();
  const a=Math.min(label.top,price.top),b=Math.max(label.bottom,price.bottom);
  if(a>=top-1&&b<=bottom+1)return false;
  scroll.scrollTop+=(a+b-top-bottom)/2;
  table.querySelector('.reviewPrice')?.classList.remove('reviewPrice');
  button.classList.add('reviewPrice');
  button.focus({preventScroll:true});
  signals.mark('priceCheck');
  notify('Check the price, then press again.',2300);
  return true;
}
// A party update can replace or enable a fare under a finger. A disabled
// button still receives pointerdown, but sends no click for lastTap.
el('panel').addEventListener('pointerdown',e=>{
  if(!app.panel||e.button!==0)return;
  const b=e.target.closest('.cartAction');
  app.panel.cartPress=b?.dataset.value;
  if(b?.disabled)app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
},true);
// A quick redraw can put a new action or even a native disclosure under
// the second tap. Stop it before the new target responds. Keyboard clicks
// and deliberate taps elsewhere are unaffected.
el('panel').addEventListener('click',e=>{
  if(!app.panel)return;
  const last=app.panel.lastTap;
  if(e.detail&&last&&e.timeStamp-last.at<360&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<24){
    e.preventDefault();e.stopImmediatePropagation();return;
  }
  const b=e.target.closest('button[data-do]');
  // Both lines of a cost must be visible before a tap can spend anything.
  if(e.detail&&b?.matches('.learnAction:enabled,.cartAction:enabled')){
    const area=b.closest('[data-pane],.scroll').getBoundingClientRect(),box=b.getBoundingClientRect();
    const changed=b.classList.contains('cartAction')&&app.panel.cartPress!==b.dataset.value;
    if(changed||box.height<=area.height&&(box.top<area.top-1||box.bottom>area.bottom+1)){
      b.scrollIntoView({block:'center'});
      b.focus({preventScroll:true});
      notify('Check the cost, then press again.',2300);
      app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
      e.preventDefault();e.stopImmediatePropagation();return;
    }
  }
  if(b&&!b.disabled&&b.matches('.stall .buy,.stall .sell')){
    if(revealPrice(b)){
      app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(el('panel').querySelector('.reviewPrice')){
      clearTimeout(alertTimer);status(el('alert'),'');
    }
  }
  if(!e.detail)return;
  if(!busyAction&&b&&!b.disabled&&b.closest('.kitchenGifts,.makeHere,.request,.recipeGrid,.jobTerms,.giftActions,.learnAction,.questTrip,.cartAction'))
    app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
},true);
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]');
  if(!b||b.disabled)return;
  if(b.dataset.do==='close'&&app.panel?.wagon||b.closest('.questTrip,.cartAction'))guardRideExit(e);
  choose(b.dataset.do,b.dataset.value,b,e);
});
el('veil').addEventListener('click',()=>page(null));
el('panel').addEventListener('change',e=>{
  if(app.panel?.page==='offers'&&['giveItem','wantItem'].includes(e.target.id)){
    app.panel[e.target.id]=e.target.value;
  }
  if(e.target.id==='pricedGood'&&app.panel?.page==='prices'){
    app.panel.good=e.target.value;redraw(false);el('pricedGood')?.focus({preventScroll:true});
  }
  if(e.target.id==='mapGood'&&app.panel?.page==='map'){
    app.panel.good=e.target.value;app.panel.selected=null;
    redraw(false);el('mapGood')?.focus({preventScroll:true});
  }
  if(e.target.id==='destination'&&app.panel?.page==='map'){
    app.panel.selected=e.target.value;redraw();el('destination')?.focus({preventScroll:true});
  }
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
el('panel').addEventListener('keydown',panelKeys);
function step(now,dt){
  const {p,w,room}=app;
  const packet=control.read(w,p,dt,hand(p).kind==='bow');
  app.aim=!!packet.aim;
  if(chase.step(packet,now))return meetDriver(w.day,true);
  const visit=app.panel;
  if((visit?.wagon||visit?.passing)&&!visit.settling&&!busyAction&&(!room||room.online)){
    const seconds=Math.ceil(visit.seconds);
    const why=visitEnded(app,dt);
    const moved=room&&visit.wagon&&!why&&!paceWagon(w,p,packet);
    if(why||moved){
      if(visit.wagon&&visit.seconds===0)signals.mark('wagonExpired');
      page(null);notify(why||'You left the wagon.');return;
    }
    if(Math.ceil(visit.seconds)!==seconds){
      const timer=el('panel').querySelector('.roadTime');
      if(timer){timer.hidden=false;timer.textContent='Leaving in '+Math.ceil(visit.seconds)+'s';}
    }
  }
  if(afterWork){
    if(packet.x||packet.z||packet.aim||packet.attack||packet.block||p.health<=0||danger(w,p)||p.until>afterWork.until)afterWork=null;
    else if(!busy(w,p)&&(!afterWork.site||p.motion!=='work'||w.tick>=afterWork.until+14)){
      const {name,options,receipt}=afterWork;
      page(name,options);
      if(receipt)notify(receipt,3100);
      return;
    }
  }
  if(Object.hasOwn(PLACES,app.pin)&&p.health>0&&!busy(w,p)&&p.speed<.05&&
    (Math.abs(packet.x)>.4||Math.abs(packet.z)>.4)&&!packet.block&&!packet.aim){
    app.blockedSince??=now;
    if(now-app.blockedSince>800)app.blockedUntil=now+3000;
  }else{
    app.blockedSince=null;
    if(p.speed>=.05||!Object.hasOwn(PLACES,app.pin))app.blockedUntil=0;
  }
  // Keep the way out legible when the player lets go of the stick.
  app.blockedRoute=now<app.blockedUntil;
  if(packet.attack&&now>=wait&&!busyAction){
    wait=now+200;
    fire('strike',packet.yaw);
  }
  if(app.reading&&!room&&!app.panel&&!starting&&!busyAction){
    // Only active time in the field counts against the first-day reading
    // allowance. Reading the guide or practising never spends it.
    app.fieldMs+=dt*1000;
    const hold=app.reading.pause(w,p,packet,app.fieldMs);
    if(hold&&!app.clockHeld)app.solo?.clearMotion();
    app.clockHeld=hold;
    if(hold){events();return;}
    if(w.day>1)app.reading=null;
  }
  if(room)room.step(packet,now);
  else if(app.solo){
    if(!app.panel&&!starting&&!busyAction){
      app.solo.step(packet,dt);
      if(now>=autosave){autosave=now+7500;save();}
    }
  }else if(!app.panel){
    elapsed+=dt;
    while(elapsed>=1/HZ){tick(w,{[p.id]:packet});elapsed-=1/HZ;}
    if(now>=autosave){autosave=now+15000;save();}
  }
  if(app.panel&&app.panel.page!=='pause'&&p.health<=0)page(null);
  events();
  if(!app.panel)audio.stepWorld(w,p,dt,now,control.yaw,app.view.atlas);
}
// Automatic quality lowers resolution in small steps before dropping shadows.
// Ignore startup compilation, hidden tabs and deliberately slower menu frames.
let budget=[],startedAt=0;
// Do not wait for the ordinary 90-frame sample on a display managing
// fewer than nine frames a second. Try light 3D first, then the map.
function observeDisplay(dt){
  if(engine!=='auto'||retryLight||app.view.atlas)return;
  if(prefs.get('quality')!=='auto'){allowUnity=true;pace(0);return;}
  if(app.view.engine==='unity'||starting){pace(0);return;}
  const state=pace(dt);
  if(state==='ready')allowUnity=true;
  if(state!=='slow'||app.panel&&!ride)return;
  budget=[];
  if(quality!=='light'||scale>.8){
    quality='light';scale=.78;startedAt=performance.now();
  }else useMap(true);
}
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
  const sample=!playing&&app.lesson?.scene;
  const w=sample||app.w,p=sample?sample.players.p1:app.p;
  if(!playing&&viewSeed!==w.seed)prepareView(w);
  const {room,panel,view}=app;
  const intro=!playing,paused=!!panel&&!room;
  const portrait=intro&&title.step==='origin';
  const reduced=prefs.get('motion')==='reduced';
  const turn=intro&&!reduced?.05*Math.sin(now*.000135):0;
  const local=room&&playing?room.local(dt)||p:
    app.solo&&playing&&!panel&&!starting&&!busyAction&&!view.atlas?app.solo.local(w,p):p;
  view.frame(w,local,{
    dt,allowUnity,yaw:sample?bearing(p,PLACES.hill)+turn:intro?.97+turn:control.yaw,pitch:sample?.12:intro?.07:control.pitch,zoom:intro?.87:control.zoom,
    mode:intro?'follow':prefs.get(view.atlas?'mapScale':'camera'),look:prefs.get('look'),talkFrame:panel?.frame??prefs.get('talkFrame'),quality,scale,reduced,
    mapSpace:view.atlas&&!intro&&!panel?hud.mapSpace:null,
    worksite:afterWork?.site,hoof:!intro&&!panel?audio.hoof:null,
    intro,paused,portrait,angle:title.angle,detail:title.detail,speaker:panel?.npc,wagon:panel?.wagon,mood:panel?.mood,line:panel?.line,aim:app.aim,locked:control.target,
    portraitDetail:prefs.get('quality')==='auto'&&scale===1&&(portrait||!!(paused&&(panel.npc||panel.wagon))),
    ...(panel?.page==='finder'?panel.lens:null)
  });
  if(activeRun&&!test)signals.picture(view,app.mapChoice);
  // A renderer can change with Options open. Leave focus and scroll alone.
  if((playing?panel?.page:title.step)==='options'){
    const label=el(playing?'panel':'startPanel').querySelector('.edition');
    const version=edition(view);
    if(label&&label.textContent!==version)label.textContent=version;
  }
  if(panel?.release){
    if(view.capture)view.capture(surface=>{if(app.panel===panel)takePicture(app,surface,page);});
    else takePicture(app,scene,page);
  }
  if(playing&&!panel)hud.draw(now);
}
function draw(now){
  requestAnimationFrame(draw);
  if(document.hidden||lost||failed)return;
  const dt=prev?clamp((now-prev)*.001,0,.25):0;
  prev=now;
  observeDisplay(dt);
  if(ride){
    const active=ride.enabled;
    const delta=frames.next(now,dt,active?0:1000/30);
    if(delta==null)return;
    if(active)measure(dt,now);
    ride.frame(now,active?dt:delta,{quality,allowUnity,scale,look:prefs.get('look'),talkFrame:prefs.get('talkFrame'),
      reduced:prefs.get('motion')==='reduced'});
    return;
  }
  if(playing)step(now,dt);
  const intro=!playing,paused=!!app.panel&&!app.room;
  if(!intro&&!app.panel)measure(dt,now);
  const interval=intro?(prefs.get('motion')==='reduced'?800:1000/24):paused?(app.view.talking||app.panel.page==='finder'?1000/30:1000/15):0;
  const delta=frames.next(now,dt,interval);
  if(delta!=null)sceneFrame(now,delta);
}
function visibility(){
  afterWork=null;chase.cancel('');
  if(app.panel)app.panel.road=null;
  clearInput();prev=0;frames.reset();budget=[];
  if(document.hidden){
    save();audio.hold();app.room?.pause(true);
  }else{
    if(prefs.get('sound')==='1')audio.release();
    if(!lost)app.room?.pause(false);
  }
}
document.addEventListener('visibilitychange',visibility);
// A visible window can lose keyboard and pointer capture. Stop the solo
// clock before a held guard drops. Private rooms keep their shared clock.
onLeave(()=>{
  if(!playing||app.room||app.panel||starting||ride||lost||document.hidden)return;
  page('pause');
});
window.addEventListener('pagehide',e=>{
  save();
  if(!e.persisted){finish('left');app.room?.close();}
});
window.addEventListener('resize',()=>{frames.reset();if(app.panel)requestAnimationFrame(placeReceipt);});
coarse.addEventListener?.('change',applySettings);
function chooseDisplay(map){
  // Keep the same world, seat, camera bearings and input canvas. The
  // inactive Unity connection drops its scene and can accept a fresh one.
  clearInput();
  mapOnly=app.mapChoice=map;
  retryLight=app.slowDisplay=false;
  allowUnity=engine!=='auto';pace(0);budget=[];startedAt=performance.now();
  viewSeed=null;applySettings();prepareView(app.w);
  if(playing)hud.reset();
}
function useMap(slow){
  clearInput();
  mapOnly=true;viewSeed=null;app.slowDisplay=slow;
  prepareView(ride?.world||app.w);
  stopUnity();
  if(ride)return;
  if(playing)hud.reset();
  if(playing||title.step==='landing'||title.step==='options')redraw();
  if(playing)notify(slow?'Slow 3D · Switched to the live map.':'Switched to the live map.',4000);
}
function resumePicture(){
  clearTimeout(restoreTimer);
  lost=false;app.view?.reset();prev=0;frames.reset();
  if(!document.hidden)app.room?.pause(false);
  if(app.room?.retryAt)waitForParty(app.room,app.room.retryAt);
  else status(el('reconnect'),'');
}
scene.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  if(mapOnly||lost)return;
  lost=true;chase.cancel('');save();app.room?.pause(true);clearInput();
  status(el('reconnect'),'Restoring the picture…');
  restoreTimer=setTimeout(()=>{
    if(!lost)return;
    useMap(false);
    resumePicture();
  },3200);
});
scene.addEventListener('webglcontextrestored',()=>{
  if(lost)return resumePicture();
  // The old context can return after a fallback, even if it was lost
  // while the chosen map covered the scene. Leave a deliberate map alone.
  if(app.view?.atlas&&!app.mapChoice){
    app.slowDisplay=true;
    if((playing?app.panel?.page:title.step)==='options')redraw();
  }
});

async function boot(){
  if(!fixture)try{localSlots=await households();}catch{}
  playZoom({surface:'#scene,#touchArea,#touchButtons',tapControls:'#atlas,#rideBook .mapPlate canvas'});
  applySettings();
  installGoods();
  watchScreen();
  if(!window.PORTAL){
    const link=hubLink(el('homeLink'));
    link?.insertAdjacentHTML('afterbegin','<img alt="" src="/all/mark.svg" width="28" height="28"><strong>Pocket Picnic Party</strong>');
  }
  rec.notice(el('privacy'));rec.toggle(el('privacy'));
  const trade=!invited&&params.get('lesson')==='barley';
  newBackdrop(trade?'help':!invited&&params.get('households')==='1'?'slots':title.step);
  if(trade)void practise(app,'barley',redraw,signals);
  sceneFrame(performance.now(),.016);
  el('loading').hidden=true;
  if(!invited&&title.step==='landing'&&params.get('lesson')==='ride')startPractice();
  if(test)window.__exile={
    get playing(){return playing;},get ready(){return !starting&&(!app.room||app.room.online);},
    get quality(){return quality;},get scale(){return scale;},
    get p(){return app.p;},get w(){return app.w;},get view(){return app.view;},
    get control(){return control;},get choices(){return app.choices;},get panel(){return app.panel?.page||null;},get mood(){return app.panel?.mood;}
  };
  requestAnimationFrame(draw);
}
boot().catch(e=>{
  failed=true;console.error(e);el('loading').hidden=false;
  status(el('loadText'),'The 3D view could not open. Check that WebGL 2 is available, then reload.');
  const a=document.createElement('a');a.href='./?atlas=1';a.textContent='Play on the map';el('loading').append(a);
});
