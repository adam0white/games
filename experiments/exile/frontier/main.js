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
import { fieldReading, fieldRoute, nearbyReadings } from './field-list.js';
import { firstFight } from './sight.js';
import { firstDay } from './first-day.js';
import { playShift } from './bell-table.js';
import { finishingWork } from './folio.js';
import { danger, quickUse } from './life.js';
import { survivalWarning } from './survival-warning.js';
import { wagonChase } from './catch-wagon.js';
import { walkBar, stepWalk, walkingSpeaker, stopWalking, toggleWalk, readingPace } from './talk-walk.js';
import { startOffer, passingVisit, wagonOrder, visitEnded, timeLabel } from './driver.js';
import { roadBookmark, sameRoad } from './bearing.js';
import { storyText } from './story/flood.js';
import { actionFeedback, horseStatus, mountHint, recoveryText, lessonNotice, forgeNotice } from './field-notices.js';
import { spoils } from './aftermath.js';
import { toggleScreen, watchScreen } from './screen.js';
import { hubLink, homePlay, homeResult } from '../../kit/home.js';
import { musicOn, setMusic } from '../../kit/audio.js';
import { read, write, readJson, writeJson } from '../../kit/save.js';
import { newFitting, shuffle, readName, preview } from './fitting.js';
import { featureKeys, featuresOf } from './faces.js';
import { appearance, createWorld, addPlayer, tick, command } from './simulation.js';
import { HZ, busy, DIFFICULTIES, crossing } from './mechanics.js';
import { distance, clamp, bearing, PLACES, activeBuildings, barleyField, hallAt, siteAt } from './valley.js';
import { ORBS, orbFor } from './orbs.js';
import { closeLesson, practise } from './lessons.js';
import { illustrate, installGoods } from './goods-art.js';
import { GOODS, hand, itemSpec, level, available, skillMilestone } from './progress.js';
import { fieldGoal } from './sounder.js';
import { makeView } from './view.js';
import { autoDetail, autoQuality, displayPace, frameBudget, frameTimer, resolutions, stopUnity, titleProbe } from './unity/display.js';
import { cues } from './cues.js';
import { LOOKS } from './land.js';
import { controls, CAMERAS, MAP_SCALES, panelKeys } from './input.js';
import { edition, front, offerFirstBlock, previewPicture } from './front.js';
import { chooseLeg, legNotice } from './trial-road.js';
import { chooseMarker, currentGoal, playerGoal, roadReader, dashboard, pinnedMission, pinAfterStop, restoreRoute } from './wayfinding.js';
import { drawNight } from './dawn-sky.js';
import { readingPlace, rememberHandoff, renderPanel, syncPanelReadings } from './panels.js';
import { saleReview } from './stall.js';
import { guideOn, readSearch, searchPin } from './supply-route.js';
import { batches } from './make-here.js';
import { notebook, partyCopy } from './notebook.js';
import { recordedBid } from './price-book.js';
import { panelStateKey } from './live-panel.js';
import { panelFocus } from './panel-focus.js';
import { trail, returnTo } from './panel-return.js';
import { customId } from './story/customs.js';
import { SLOTS, newSave, savedGames, loadSlot, download, downloadBlob, importFile } from './archive.js';
import { households, householdCopy } from './households.js';
import { Household, approveImport, warmHouseholds } from './household-client.js';
import { manageCopy } from './account-dialog.js';
import { MAX_JOURNEY, readJourney } from './record.js';
import { RoomClient, PartyUpdate, enterRoom, cleanCode, shareUrl, inviteCode } from './room.js';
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
if(!document.head.querySelector('link[href="./frontier/survival-warning.css"]')){
  document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'./frontier/survival-warning.css'}));
}
const scene=el('scene'),params=new URLSearchParams(location.search);
const test=params.get('debug')==='1'&&(navigator.webdriver||['127.0.0.1','localhost'].includes(location.hostname));
// Geometry and menu fixtures on the local test server may stage positions
// directly. Normal debug sessions use the same worker as every other game.
const fixture=test&&params.get('fixture')==='1'&&['localhost','127.0.0.1'].includes(location.hostname);
const coarse=matchMedia('(pointer: coarse)');
const invited=window.PORTAL?'':inviteCode(location.href);
const returnMenu=!window.PORTAL&&location.hash==='#return-party';
if(invited||returnMenu)history.replaceState(history.state,'',location.pathname+location.search);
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
  scale:choice(['1','1.18'],'1'),sound:toggle('1'),voices:toggle('1'),stereo:toggle('1'),gain:choice(['.65','1','1.55'],'1'),
  invert:toggle('0'),follow:toggle('1'),hints:toggle('1'),warnings:toggle('1'),touch:choice(['auto','on','off'],'auto'),
  findMaterials:toggle('0'),keyboardRun:choice(['hold','toggle'],'hold')
},{rec});
// Only explicit preferences use the settings recorder. Adaptive frames
// never change a preference or send a stream of resolution changes.
const fine=settings('exile',{
  resolution:choice(resolutions,'100'),dynamic:toggle('1'),distant:toggle('1')
},{rec});
const audio=cues(prefs);
const lastKey='exile:alder:lastParty';
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const title={angle:0,detail:false,step:invited?'origin':'landing',look:appearance(),mode:invited?'join':'solo',slot:1,back:invited?'party':'landing',
  code:invited,seed:seed(),difficulty:'road'};
if(invited)newFitting(title,seed());
const engine=params.get('renderer')||'auto';
const pace=displayPace();
let allowUnity=engine!=='auto',retryLight=false;
// A direct renderer link wins over the device preference on entry.
const startMap=params.has('atlas')||params.has('renderer')?params.get('atlas')==='1':prefs.get('display')==='map';
let localSlots=[],mapOnly=startMap,restoreTimer;
async function refreshHouseholds(){
  if(fixture)return;
  try{
    localSlots=await households();
    title.unavailable=false;
  }catch{
    // A missing list tells us nothing about which slots are free.
    localSlots=[];
    title.unavailable=true;
  }
}
async function retrySlots(){
  if(playing||starting||!title.unavailable)return;
  starting=true;el('opening').inert=true;
  await refreshHouseholds();
  starting=false;el('opening').inert=false;
  openTitle(title.step);
  if(title.unavailable)notify('Still unavailable. Close other Exile tabs and try again.');
  el('startPanel').querySelector('[data-do="retrySlots"],[data-do="continue"],[data-do="new"]')?.focus();
}
function slots(){
  const prior=savedGames();
  if(fixture)return prior;
  // The account can restore the two formats in either order. Continue
  // opens the complete household. Keep the earlier file reachable too.
  const heads=localSlots.map(h=>{
    const earlier=prior.find(s=>s.slot===h.slot);
    return earlier?{...h,earlier}:h;
  });
  return [...heads,...prior.filter(s=>!heads.some(h=>h.slot===s.slot))].sort((a,b)=>b.when-a.when);
}
const app={
  updateWarning(){survival.update(playing,careBlocked());},
  get detail(){
    if(!adaptive||this.view?.atlas)return '';
    if(probe)return probe.burst?'Auto · Checking frame rate…':'Auto · Warming up…';
    const {quality,scale,distant,dynamic}=picture;
    return 'Auto · '+(quality==='light'?'Light':quality==='high'?'High':'Standard')+' '+Math.round(scale*100)+'%'+
      (quality==='light'?'':(distant?'':' · Near scenery')+(dynamic?'':' · Shadows off'));
  },
  settings:prefs,fine,title,mapChoice:startMap,engine,saves:slots(),solo:null,lastRoom:returnMenu||!!read(lastKey),room:null,partyUpdate:'',returnIssue:'',save:null,
  w:null,p:null,panel:null,view:null,choices:[],cycleIndex:0,pin:null,aim:false,touch:false,notify
};
let playing=false,starting=false,lost=false,failed=false,picture,adaptive,probe,measured,admit,viewSeed=null;
let autosave=0,saveError='',lastEvent=0,trialAt=-1,prev=0,elapsed=0,wait=0,epoch=0,alertTimer=0;
const frames=frameTimer();
let busyAction=false,activeRun=false;
let ride=null,afterWork=null;
const enabled=()=>!starting&&!lost&&!document.hidden&&(ride?ride.enabled:playing&&!app.panel&&(!app.room||app.room.online));
const chase=app.chase=wagonChase(app);
const control=app.control=controls({canvas:scene,enabled,fire,page,cycle,interact,view:camera,menu,settings:prefs,unlock:audio.unlock,notify,
  snapshot:()=>app,canFire:()=>!ride&&!busyAction,ride:()=>ride,takeControl:()=>{afterWork=null;chase.cancel();}});
const hud=dashboard(app);
const careBlocked=()=>!playing||starting||lost||failed||ride||busyAction||document.hidden||
  app.panel?.settling||app.panel?.working||app.panel?.release||
  app.room&&(!app.room.online||app.room.late||!app.room.active);
const survival=survivalWarning(app,action=>{
  if(careBlocked())return;
  audio.unlock();return perform(action,{personal:true});
});
const status=(node,msg)=>{node.textContent=msg;node.hidden=!msg;};
function showProgress(label,percent){
  const notice=el('reconnect');
  if(label==='Until dawn'&&Number.isFinite(percent)&&playing&&app.w&&app.p)
    return drawNight(notice,app.w,app.p,percent,prefs.get('motion')==='reduced');
  if(!Number.isFinite(percent)){
    // A reconnect, cancelled import or failed vote is not a dawn receipt.
    const from=notice.querySelector('.nightCrossing')?.dataset.day;
    if(!label&&from&&app.w?.day===Number(from)+1)app.restDay=app.w.day;
    return status(notice,label);
  }
  let value=notice.lastElementChild;
  if(value?.getAttribute('aria-label')!==label){
    status(notice,label+' · ');
    value=document.createElement('span');
    value.setAttribute('role','progressbar');
    value.setAttribute('aria-label',label);
    value.setAttribute('aria-live','off');
    notice.append(value);
  }
  if(value.textContent===percent+'%')return;
  value.setAttribute('aria-valuenow',percent);
  value.textContent=percent+'%';
}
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
  // A short Skills screen has no footer. A longer receipt elsewhere
  // can also cover the last row. Use the name and purse if it fits.
  if(host.dataset.layout!=='folio')return;
  const scroll=host.querySelector('.scroll');
  if(!scroll||alert.getBoundingClientRect().top>=scroll.getBoundingClientRect().bottom-1)return;
  const bar=host.querySelector('.folioStatus'),close=bar?.querySelector('[data-do=close]');
  if(!close)return;
  const header=bar.getBoundingClientRect();
  const left=bar.querySelector('.returnLink')?.getBoundingClientRect().right||header.left;
  const room=close.getBoundingClientRect().left-left-4;
  if(room<=0)return;
  alert.style.setProperty('--receipt-width',room+'px');
  if(alert.offsetHeight>header.height+1){alert.style.setProperty('--receipt-width',width+'px');return;}
  alert.style.setProperty('--receipt-x',left+room/2+'px');
  alert.style.setProperty('--receipt-bottom',innerHeight-header.bottom+'px');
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
function applySettings(resetDetail=true){
  const touch=prefs.get('touch');
  app.touch=touch==='on'||(touch==='auto'&&(coarse.matches||params.get('touch')==='1'));
  document.body.classList.toggle('touch',app.touch);
  document.body.classList.toggle('reduce',prefs.get('motion')==='reduced');
  document.documentElement.style.setProperty('--text',prefs.get('scale'));
  if(!resetDetail)return;
  budget.reset();pace(0);
  const setting=prefs.get('quality');
  adaptive=setting==='auto'?autoDetail(retryLight?'light':autoQuality(coarse.matches,navigator.hardwareConcurrency,navigator.deviceMemory)):null;
  if(retryLight)adaptive?.change(3,performance.now());
  picture=adaptive?.picture??{quality:setting,scale:Number(fine.get('resolution'))/100,
    dynamic:fine.get('dynamic')==='1',distant:fine.get('distant')==='1'};
  probe=adaptive&&!playing&&!ride&&!mapOnly&&!retryLight?newProbe():null;
  frames.reset();
}
function newProbe(){
  return titleProbe(picture.quality==='full'&&picture.scale===1&&!navigator.connection?.saveData);
}
function labelView(){
  const mode=app.view.atlas?'live map · '+MAP_SCALES[prefs.get('mapScale')]:CAMERAS[prefs.get('camera')];
  const look=app.view.atlas?'Drag to turn.':'Drag to turn or tap Alt or Y for mouse look. Escape releases the mouse.';
  scene.setAttribute('aria-label','Alder Valley · '+mode+'. Move with WASD. '+look+' Press C to change view and E to interact. Press Escape for controls.');
}
let zoomHint=-1;
function camera(){
  const map=app.view?.atlas,key=map?'mapScale':'camera';
  const names=map?MAP_SCALES:CAMERAS,modes=Object.keys(names);
  const id=modes[(modes.indexOf(prefs.get(key))+1)%modes.length];
  prefs.set(key,id);labelView();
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
  budget.reset();pace(0);
  renderPanel(app);
  if(app.panel){
    app.panel.drawn=panelKey();
    // On a slow household the notice can precede the last worker reply.
    // The first usable bounds are the ones we just drew.
    if(!el('alert').hidden)placeReceipt();
  }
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
  if(app.panel?.page==='talk'&&(name!=='talk'||app.panel.npc!==extra.npc))audio.speech.stop();
  if(name==='talk'&&extra.npc&&!extra.passing){
    const last=app.panel;
    if(last?.npc===extra.npc){
      extra.frame??=last.frame;
      if(last.passing)Object.assign(extra,{passing:last.passing,seconds:last.seconds});
    }
    if(!extra.passing)Object.assign(extra,passingVisit(app.w,app.p,extra.npc));
  }
  if(name==='pause'&&app.solo?.problem)extra.files??=true;
  app.panel=name?{page:name,road,...extra}:null;
  if(road&&!name&&enabled()&&!danger(app.w,app.p)&&sameRoad(road,bookmark()))faceGoal();
  signals.screen(name,!!extra.afterWork);
  if(name==='skills'&&available(app.p)>0)signals.mark('skillVisit');
  panelState(fromField);
  if(!name){scene.focus({preventScroll:true});hud.draw(performance.now(),true);}
}
function selectedStack(){
  return el('panel').querySelector('.supplies [data-do=item][aria-pressed=true]');
}
function watchWork(project,receipt,smith=false){
  const {panel,p}=app;
  const back={name:panel.page,until:p.until,receipt,smith,options:{
    category:panel.category,item:panel.item,listTop:panel.listTop,detail:panel.detail,road:panel.road,
    gate:panel.gate,topic:panel.topic,npc:panel.npc,frame:panel.frame,good:panel.good,fromTalk:panel.fromTalk,
    previous:panel.previous,afterWork:readingPlace(el('panel'),project||panel.recipePress?.project),
  }};
  // A repeatable recipe can survive a trip to the field. Match the
  // command after repricing, never the old position in the ready list.
  if(panel.page==='craft')back.options.afterWork.focus=panelFocus(el('panel'),panel.recipePress);
  if(panel.page==='pack'){
    back.options.item=selectedStack()?.dataset.value;
    back.options.afterWork.focus=panelFocus(el('panel'));
  }
  // A passing driver keeps moving. Retain the original terms only while
  // they still match, and count the time spent making the missing rope.
  if(panel.wagon||panel.passing)Object.assign(back.options,{
    wagon:panel.wagon,passing:panel.passing,seconds:panel.seconds,
  });
  // Don't resume a road during the short field animation.
  panel.road=null;page(null);afterWork=back;
  if(p.work?.build){
    back.site=activeBuildings(app.w).find(b=>b.build===p.work.build);
    if(panel.page==='camp'){
      back.options.detail=p.work.build;
      back.options.fitting={...p.work,seq:app.w.seq};
    }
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
    if(['gear','craft'].includes(app.panel?.page)&&app.panel.item){
      app.panel.item=null;redraw();return;
    }
    page(app.panel?null:'pause');
  }else if(title.step!=='landing'){
    if(title.step==='origin'&&title.detail){toggleFace();return;}
    const back=el('startPanel').querySelector('[data-do="title"]');
    openTitle(back?.dataset.value||'landing');
  }
}
function panelKey(){
  return (app.room||app.panel?.walking)&&app.panel?panelStateKey(app.w,app.p,app.panel.page,app.panel):'';
}
function syncPartyPanel(force=false){
  // A live bid can change while choosing an item. The picker only selects
  // a name. Refresh the underlying quote as soon as the picker closes.
  const picker=el('panel').querySelector('dialog[open]');
  if(picker){
    if(picker.matches('.nearbyDialog'))syncPanelReadings(app,el('panel'));
    return;
  }
  if(!force&&app.panel.drawn===panelKey())return syncPanelReadings(app,el('panel'));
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
    const restore=keep&&app.panel?panelFocus(el('panel'),app.panel.recipePress):null;
    renderPanel(app,keep);
    if(restore&&document.activeElement===document.body)restore()?.focus({preventScroll:true});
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
const spin=el('spin'),fitting=preview();
function turnTo(angle,dragging=true){
  title.angle=angle%(Math.PI*2);
  if(dragging)fitting.drag(title.angle);
  frames.reset();
}
const travel=dx=>dx*Math.PI*2/Math.max(236,spin.clientWidth*.8);
let press=null;
const steering=drag(spin,{
  playing:()=>!playing&&title.step==='origin',paused:()=>false,from:()=>fitting.angle,
  travel,aim:turnTo,mouse:e=>{
    if(e.type==='pointerdown'&&e.button===0){
      spin.setPointerCapture(e.pointerId);
      press={x:e.clientX,angle:fitting.angle};
    }else if(press&&(e.buttons&1))turnTo(press.angle+travel(e.clientX-press.x));
  }
});
spin.addEventListener('lostpointercapture',()=>{press=null;});
function openTitle(step){
  closeLesson(app,signals);
  const was=title.step,guide=was==='help'&&step==='help'&&title.section;
  delete title.section;
  if(step!==was)delete title.optionGroup;
  steering.reset();press=null;
  if(step==='origin')fitting.reset(title);
  title.step=step;
  if(!['branch','replace','origin','world'].includes(step))delete title.inherit;
  if(step==='slots'||step==='landing')app.saves=slots();
  if(step==='slots'||step==='landing'&&title.unavailable)title.copy=!fixture&&location.hostname==='pocketpicnic.party'&&!!readJson('hub:acct')?.account;
  if(step!=='import'){title.imported=null;title.file=null;}
  app.p.look=title.look;
  front(app);
  if(guide){
    const link=[...el('startPanel').querySelectorAll('.readLink')].find(b=>b.dataset.value===guide);
    link?.focus();link?.scrollIntoView({block:'nearest'});
  }
  if(step==='party'&&app.partyUpdate)el('startPanel').querySelector('[data-do="reloadParty"]')?.focus();
  frames.reset();
}
function prepareView(w){
  if(viewSeed!==w.seed||!app.view){
    app.view?.dispose();
    app.view=makeView(scene,w.seed,{quality:picture.quality,map:mapOnly,engine:retryLight?'three':engine});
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
  // Show the title before front() resets the scroller. Hidden boxes ignore scrollTop.
  el('hud').hidden=true;el('opening').hidden=false;
  document.body.classList.add('opening');
  openTitle(step);
  panelState();
  if(step==='party')el('startPanel').querySelector('[data-do="resume"],[data-do="reloadParty"]')?.focus({preventScroll:true});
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
  const work=signals.end(app.p);
  if(!test)rec.end(outcome,{...report(),...work});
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
    ...resume?restoreRoute(w,p,localSlot):{pin:p.tradeSlip&&!p.tradeSlip.finished&&!p.tradeSlip.split?'road-'+p.tradeSlip.to:null,ferryPin:null},
    roadTeacher:p.trek?.trade,handoffs:{},openedLetter:null,restDay:null,supplyProject:null,
    roomMark:null,trialRoad:null,panel:null,aim:false,choices:[],cycleIndex:0,...book});
  app.fightTips=firstFight(app,localSlot);
  audio.reset();lastEvent=w.seq;trialAt=p.lastTrial?.at??-1;
  app.awardUntil=0;control.clear();control.align(p.yaw);hud.reset();
  prev=0;elapsed=0;frames.reset();saveError='';wait=0;busyAction=false;
  playing=true;starting=false;activeRun=true;
  if(!test){
    homePlay('exile');
    if(p.stats.charters||p.story.opening)storyBadge(p.stats.charters>0);
    const choices=prefs.snapshot();
    if(choices.quality!=='auto'&&!app.view.atlas)Object.assign(choices,fine.snapshot());
    delete choices.voices;
    delete choices.findMaterials; // The local gathering aid stays off the play record.
    rec.start({...choices,music:musicOn()?'1':'0',mode:app.room?'party':'solo',difficulty:w.difficulty,screens:1,renderer:rendererName(app.view)});
    signals.begin(app.view,p);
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
    if(!ok&&!confirm(session.temporary?'Leave this temporary game? Cancel to export it first.':
      'Saving failed. Leave without saving? Cancel to stay and export a copy.')){starting=false;return;}
    if(!ok)await refreshHouseholds();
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
  clearFilm();playing=false;app.panel=null;survival.clear();
  app.saves=slots();title.seed=seed();title.mode='solo';title.code='';
  title.look=appearance();title.draft=null;
  status(el('reconnect'),'');status(el('alert'),'');
  el('opening').inert=false;
  newBackdrop(step);
}
async function exportSlot(slot,earlier=false){
  if(playing||starting||title.step!=='slots'||!SLOTS.includes(slot))return;
  const current=app.saves.find(h=>h.slot===slot);
  const head=earlier?current?.earlier:current;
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
    await refreshHouseholds();
    openTitle('slots');notify(error.message,6500);
  }finally{
    session?.close();
    starting=false;el('opening').inert=false;status(el('reconnect'),'');
  }
}
async function accountHousehold(){
  if(playing||starting||title.step!=='slots'||!title.copy)return;
  starting=true;el('opening').inert=true;
  try{
    const notice=await manageCopy();
    if(notice)notify(notice,6500);
  }catch{notify('Could not open account copies. Use Export to keep a local file.',6500);}
  finally{
    await refreshHouseholds();
    starting=false;el('opening').inert=false;
    openTitle('slots');
    el('startPanel').querySelector('[data-do="accountCopy"]')?.focus();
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
  if(waitForPicture(()=>startSolo(slot,loaded)))return;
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
  const temporary=slot===null&&title.unavailable&&!loaded&&!title.inherit;
  if(starting||playing||!temporary&&!SLOTS.includes(slot))return;
  const file=loaded?.imported?title.file:null;
  const ticket=++epoch,previous=document.activeElement;
  starting=true;el('opening').inert=true;
  const cancel=el('stopImport');
  const progress=(text,percent)=>{if(ticket===epoch)showProgress(text,percent);};
  progress(file?'Checking household…':'Opening the valley…');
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
        if(saveError)app.panel.files=true;
        redraw();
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
        if(!temporary&&!loaded&&!saved?.full&&loadSlot(slot)?.revision!==saved?.revision)
          throw Error('Household '+slot+' changed. No save was replaced. Choose the household again.');
      },
      update(w){
        if(ticket!==epoch||!playing)return;
        app.w=w;app.p=w.players.p1;
        if(app.panel?.walking&&!busyAction)syncPartyPanel();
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
    app.solo=session;session.problem='';session.temporary=temporary;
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
    await refreshHouseholds();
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
  if(window.PORTAL||starting||app.partyUpdate)return;
  if(waitForPicture(()=>party(op)))return;
  const ticket=++epoch;
  starting=true;
  el('opening').inert=true;
  status(el('reconnect'),op==='new'?'Preparing a private valley…':'Joining the party…');
  const broken=(msg,reason)=>{
    if(ticket!==epoch)return;
    // One incompatible Return can use the last upgrade in a six-seat party.
    // Keep solo play available while this page waits for an explicit reload.
    if(reason==='version')app.partyUpdate=msg;
    if(app.room)leave(true,'party');
    else{
      starting=false;el('opening').inert=false;
      status(el('reconnect'),'');
      if(op==='resume'){
        // Keep the failed Return visible. Another tab may still restore a seat.
        app.returnIssue=app.partyUpdate?'':msg;
        openTitle('party');
        if(!app.partyUpdate)el('startPanel').querySelector('[data-do="resume"]')?.focus();
        return;
      }
    }
    if(!app.partyUpdate)notify(msg,6500);
  };
  try{
    const joined=await enterRoom(op,op==='resume'?{}:{look:title.look,code:title.code,seed:title.seed,difficulty:title.difficulty});
    if(epoch!==ticket)return;
    // Admission sets the seat cookie even when the first socket can't open.
    write(lastKey,'1');app.lastRoom=true;app.returnIssue='';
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
          app.w=w;app.p=w.players[id];control.clear();
          const lesson=forgeNotice(w.events,id,lastEvent,afterWork||busyAction);
          app.observeTrade(w,app.p);
          hud.reset();lastEvent=w.seq;status(el('reconnect'),'');redraw();
          signals.mark('backIn');
          notify(lesson?'Back with the party.\n'+lesson:'Back with the party.',lesson?6800:undefined);
        }
      },
      update(w){
        if(epoch!==ticket)return;
        app.w=w;app.p=w.players[room.id];
        if(app.panel&&!busyAction)syncPartyPanel();
      },
      waiting(late){
        if(epoch!==ticket||!playing||lost||document.hidden)return;
        signals.mark(late?'partyWaiting':'partyMoving');
        if(late){
          stopWalking(app);chase.cancel('');control.clear();
        }
        status(el('reconnect'),late?'Waiting for the party…':'');
      },
      night(percent){
        if(epoch!==ticket)return;
        showProgress(percent===null?'':'Until dawn',percent);
      },
      lost(until){
        if(epoch!==ticket)return;
        signals.mark('lostSeat');stopWalking(app);chase.cancel('');control.clear();
        if(until)waitForParty(room,until);
        else status(el('reconnect'),'Reconnecting to the valley…');
      },broken
    });
    // The page can go into the background while the join request runs.
    // Keep that seat and open its socket when the player returns.
    if(document.hidden||lost)room.pause(true);
    else room.connect();
  }catch(e){
    if(e instanceof PartyUpdate)return broken(e.message,'version');
    broken(e.name==='TimeoutError'||e instanceof TypeError?'Could not reach the party server. Try again when online.':e.message);
  }
}
function chooseOwner(mode,slot){
  newFitting(title,seed());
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
    audio.cue('hound',1,app.p,{actor:'dog',x,z},control.visibleYaw));
  if(a.kind==='plate')return notify(a.text,5700);
  if(a.kind==='orient')return fire('orient');
  if(a.kind==='passage')return page('ferry');
  if(a.kind==='workshop')return page('talk',{npc:'carrier-'+a.id,trade:a.id});
  if(a.kind==='sound')return page('talk',{island:a.id,npc:a.id==='roads'?'maud':a.id==='arch'?'soren':null});
  if(a.kind==='quay'||a.kind==='crew')return page(a.kind);
  if(a.kind==='page')return page(a.page,a.page==='craft'&&a.id?{item:a.id}:{});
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
    if(busyAction)return;
    const q=quickUse(app.w,p,kind);
    if(q.action)return perform(q.action);
    signals.took('use',false);
    return notify(q.reason,2300);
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
async function perform(action,{to,mission,personal=false}={}){
  if(!playing||busyAction||starting)return;
  const review=saleReview(app.w,app.p,action);
  if(review&&!confirm(review))return;
  afterWork=null;chase.cancel('');
  const version=epoch,prior=app.panel,route=app.p.tradeSlip?.to;
  let receipt='';
  const {kind}=action;
  const departure=kind==='travel'?siteAt(app.p):null;
  const wasTracking=!!app.p.story.trail;
  busyAction={smith:kind==='craft'&&action.smithAt!==undefined};
  try{
    const authority=app.room||app.solo;
    const result=authority?await authority.act(action):command(app.w,app.p.id,action);
    if(version!==epoch)return;
    const feedback=[actionFeedback(action,result,app.p,app.touch),busyAction.receipt].filter(Boolean).join('\n');
    if(!result.ok){
      signals.took(kind,false);
      audio.cue('refuse');notify(feedback,4100);
      if(prior&&app.panel===prior){
        if(personal)syncPartyPanel(true);
        else redraw();
      }
      return;
    }
    if(kind==='use'&&prior?.page==='pack')delete prior.serving;
    if(kind==='help'||kind==='contract')rememberHandoff(app,action);
    app.observeTrade(app.w,app.p);
    app.reading?.resume();app.clockHeld=false;
    const trackTrail=kind==='choice'&&result.topic==='trail'&&!wasTracking&&!!app.p.story.trail;
    app.pin=pinAfterStop(app.p,app.pin,kind,{departure,trackTrail});
    if(kind==='passage'||kind==='course'&&action.id!=='roads')app.ferryPin=null;
    if(mission&&app.panel===prior&&pinnedMission(app.w,app.p,mission)){
      app.pin=mission;signals.mark('pin');
    }
    if(kind==='passage'&&prior?.page==='ferry')prior.boarded=true;
    if(result.ending)milestone('charter');
    if(kind==='choice'||result.ending)storyBadge(!!result.ending);
    if(!['strike','roll','mount','cancel'].includes(kind)){
      signals.took(kind,true,action.action);
      if(!authority)save();
    }
    // Personal care from the warning uses the same accepted serving and
    // receipt as Pack. Keep the conversation, quote or unfinished draft
    // open instead of following the usual field-work return path.
    if(personal&&kind==='use'){
      if(prior&&app.panel===prior&&!app.room&&!prior.walking){
        // A deliberate serving takes half a second. Complete only those
        // existing action ticks with neutral input, then resume the paused
        // reading clock. Otherwise a successful meal would leave replies
        // and purchases locked until the player abandoned the conversation.
        const until=app.p.until;
        const neutral={yaw:app.p.yaw};
        let remaining=Math.min(HZ/2,until-app.w.tick);
        try{
          while(epoch===version&&app.panel===prior&&app.p.health>0&&remaining>0){
            const before=app.w.tick,n=Math.min(5,remaining);
            if(app.solo)await app.solo.ask('advance',{n,controls:neutral});
            else for(let i=0;i<n;i++)tick(app.w,{[app.p.id]:neutral});
            if(app.w.tick<=before)throw Error('Serving did not advance');
            remaining-=app.w.tick-before;
          }
        }catch{
          if(epoch===version)notify('Serving used. Resume to finish.',4100);
          return;
        }
      }
      if(epoch!==version)return;
      if(prior&&app.panel===prior)syncPartyPanel(true);
      if(!app.panel)hud.draw(performance.now(),true);
      if(feedback)notify(feedback,4000);
      return;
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
      if(kind==='road'&&action.action==='learn')chooseMarker(app,'carrier-'+action.id);
      if(kind==='road'&&action.action==='leave'&&app.pin==='carrier-'+action.id)app.pin=null;
      if(kind==='wild'&&action.action==='watch'&&app.pin===action.id)app.pin=fieldGoal(app.w,app.p)?.point.id||null;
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
        if(busy(app.w,app.p)&&['build','farm','marshBell','feed','use','tend','orchard','shear','craft'].includes(kind))
          watchWork(kind==='build'?action.id:undefined,keep?feedback:null,busyAction.smith);
        else if(kind==='wild'&&action.action==='hang'&&busy(app.w,app.p))watchWork();
        else if(busy(app.w,app.p)||kind==='road'&&action.action==='learn'||['trial','duel','travel','rest','rise','warm','sail','join','land','packet','passage','tow','helm','hold','course'].includes(kind))page(null);
        else redraw(kind!=='contract');
      }
      if(keep&&!afterWork)receipt=feedback;
    }
    // Asking for a cart leaves the traveller in place. Only their own
    // recovery event moves the camera when the cart reaches camp.
    if(['enter','leave','sail','land','join','helm'].includes(kind)){
      app.roomMark=null;
      control.align(app.p.yaw);}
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
  // A player can pin another workshop before this walk ends.
  if(app.roadTeacher&&!p.trek&&app.pin==='carrier-'+app.roadTeacher)app.pin=null;
  app.roadTeacher=p.trek?.trade;
  if(w.seq<=lastEvent)return;
  app.observeTrade(w,p);
  let lesson;
  for(const e of w.events){
    if(e.seq<=lastEvent)continue;
    const d=distance(p,e);
    const audible=!e.actor||e.actor===p.id||d<=18;
    if(audible)audio.cue(e.kind,e.actor===p.id||!e.actor?1:clamp(1-d/20,.12,1),p,e,control.visibleYaw);
    if(e.kind==='dawn'&&app.restDay===w.day){
      app.restDay=null;
      notify(e.text+' · 08:00 · Food '+Math.ceil(p.hunger)+' · Health '+Math.ceil(p.health),4500);
      continue;
    }
    if(e.kind==='hit'&&d<30)hud.hit(e);
    if(e.actor===p.id&&e.kind==='fall'){
      app.fall=e.text.split('. ')[0]+'.';
      app.returnFare=null;
      continue;
    }
    if(e.actor===p.id&&e.kind==='recover'){
      app.returnFare={text:recoveryText(e.text),until:w.tick+HZ*7};
      app.fall=null;app.roomMark=null;control.align(p.yaw);
      continue;
    }
    if(e.kind==='mount'&&e.text==='Your horse is here.'&&e.actor===p.id){
      if(!app.panel&&!p.mounted)notify(mountHint(app.touch));
      continue;
    }
    if(e.kind==='forgeLesson'&&e.actor===p.id){
      notify(forgeNotice([e],p.id,lastEvent,afterWork||busyAction),6800);
      continue;
    }
    if(e.kind==='lesson'&&e.text&&e.actor===p.id){
      lesson=lessonNotice(e.text);
      continue;
    }
    if(!app.panel&&e.actor===p.id&&e.kind==='build'&&e.text&&w.built.field===1&&
        e.x===barleyField(w).x&&e.z===barleyField(w).z){
      const field=fieldReading(p,w);
      notify('Barley field · '+field.place+(field.here?' · Inspect to sow':' · Town → Find field'),5400);
      continue;
    }
    // Keep the reader’s receipt after the public bell sounds.
    const receipt=app.surveyReceipt;
    if(receipt?.epoch===epoch&&receipt.player===p.id&&receipt.seq===e.seq)continue;
    // A sow warns along one line. Resolve it on the HUD every tick so the
    // cue disappears when the player steps aside.
    if(e.kind==='windup'&&e.text&&w.herds.some(q=>q.id===e.actor&&q.kind==='boar'))continue;
    if(e.text&&audible&&!app.panel)notify(e.kind==='discover'?'Discovered · '+e.text:legNotice(app,e)||storyText(e.text));
    if(e.kind==='travel'&&e.actor===p.id){
      app.roomMark=null;control.align(p.yaw);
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
function confirmName(){
  const input=el('travellerName');
  return !input||readName(title,input,true);
}
function toggleFace(){
  if(!confirmName())return;
  title.detail=!title.detail;
  redraw(false);
  el('turns').querySelector('[data-value=focus]').focus({preventScroll:true});
}
function startPractice(run=firstRide){
  if(ride||starting||app.room||lost||busyAction||app.lesson)return;
  const firstBlock=!playing&&run===firstParry&&offerFirstBlock(title);
  if(!firstBlock&&(playing?app.panel?.page!=='help'||app.panel?.settling:!['landing','help'].includes(title.step)))return;
  // A quick keyboard start can make the title inert before the lesson
  // borrows focus. Keep the invoking button for Back and Escape.
  const entry=document.activeElement?.closest('button[data-do=ride]');
  if(waitForPicture(()=>{entry?.focus({preventScroll:true});startPractice(run);}))return;
  clearTimeout(alertTimer);status(el('alert'),'');
  if(playing)signals.screen('lesson');
  ride=run(app,{inGame:playing,firstBlock,audio,mark:markRide,prepare:prepareView,leave(done){
    ride=null;prev=0;frames.reset();budget.reset();
    prepareView(app.w);
    if(playing){
      if(done)page(null);
      else signals.screen('help');
    }else if(done){
      openTitle('landing');
      if(!title.unavailable&&!app.saves.length)chooseOwner('solo',1);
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
    // Auto can adapt from Light. A manual retry explicitly selects Light
    // while retaining the player's resolution and scenery choices.
    if(prefs.get('quality')!=='auto')prefs.set('quality','light');
    mapOnly=app.slowDisplay=false;retryLight=true;
    viewSeed=null;applySettings();
    prepareView(app.w);hud.reset();redraw();
    const map=app.view.atlas;
    if(playing)notify(map?'3D unavailable.':'Light 3D on.',1600);
    const group=map?'mapScale':'quality';
    el(playing?'panel':'startPanel').querySelector('[data-value^="'+group+'|"][aria-pressed=true]')?.focus();
    return;
  }
  if(id==='screen'||id==='landscape')return void toggleScreen(notify,id==='landscape');
  if(id==='practice'&&(playing?app.panel?.page:title.step)==='help')return void practise(app,v,redraw,signals);
  if(b?.classList.contains('newsLink'))signals.mark('followNews');
  if(id==='panel'&&b?.classList.contains('skillHint'))signals.mark('skillHint');
  if(id==='previewPicture')return previewPicture(b,app);
  if(id==='optionGroup'){
    if((playing?app.panel?.page:title.step)!=='options')return;
    (app.panel||title).optionGroup=v;
    redraw(false);
    const group=el(playing?'panel':'startPanel').querySelector('.optionNav [aria-pressed=true]');
    group?.focus({preventScroll:true});
    return;
  }
  if(id==='setting'||id==='music'){
    if(id==='music'){
      const was=musicOn();setMusic(!was);
      rec.event('setting',{name:'music',from:Number(was),to:Number(!was)});
    }else{
      const [key,value]=v.split('|');
      if(key==='packView'&&app.panel?.page==='pack')app.panel.item=selectedStack()?.dataset.value;
      if(key==='display'&&lost||key==='quality'&&value===prefs.get(key))return;
      // Try light 3D holds that tier until the player reselects Auto.
      if(key==='quality'&&value==='auto')retryLight=false;
      if(fine.ids.includes(key)){
        if(key==='resolution'){
          const i=resolutions.indexOf(Number(fine.get(key)));
          fine.set(key,resolutions[i+(value==='up'?1:-1)]);
        }else fine.set(key,value);
        applySettings();
      }else if(key==='voices'){
        prefs.quiet(()=>prefs.set(key,value));
        if(value==='0')audio.speech.stop();
      }else if(key==='findMaterials'){
        prefs.quiet(()=>prefs.set(key,value));
        if(value==='0'&&readSearch(app.pin))chooseMarker(app,null);
      }else prefs.set(key,value);
      if(key==='display'&&app.mapChoice!==(value==='map'))chooseDisplay(value==='map');
      if(['quality','touch','motion','scale'].includes(key))applySettings(key==='quality');
      if(key==='camera'||key==='mapScale')labelView();
    }
    if(prefs.get('sound')==='1'){audio.unlock();audio.release();}else audio.hold();
    redraw();
    const panel=el(playing?'panel':'startPanel');
    const next=[...panel.querySelectorAll('[data-do="'+id+'"]')].find(o=>o.dataset.value===v);
    // A failed 3D request leaves only the live map scale selector.
    const focus=next??(v==='display|auto'?panel.querySelector('[data-value^="mapScale|"][aria-pressed=true]'):null);
    if(focus?.disabled&&v.startsWith('resolution|'))
      panel.querySelector('[data-value^="resolution|"]:enabled')?.focus({preventScroll:true});
    else focus?.focus({preventScroll:true});
    return;
  }
  if(!playing){
    switch(id){
      case 'readSection':
        if(title.step==='help'){
          title.section=v;redraw(false);
          el('startPanel').querySelector('.readingPage h3')?.focus({preventScroll:true});
        }
        break;
      case 'title':
        if((v==='world'||v==='join')&&!confirmName())return;
        openTitle(v);break;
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
      case 'new':chooseOwner('solo',title.unavailable?null:+v);break;
      case 'retrySlots':void retrySlots();break;
      case 'import':el('householdFile')?.click();break;
      case 'accountCopy':void accountHousehold();break;
      case 'exportEarly':void exportSlot(+v,true);break;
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
      case 'reloadParty':
        if(app.partyUpdate){
          history.replaceState(history.state,'','#return-party');
          location.reload();
        }
        break;
      case 'turn':
        if(v==='focus')toggleFace();
        else turnTo(title.angle+(v==='left'?-1:1)*Math.PI/4,false);
        break;
      case 'dye':
        title.dye=v;
        redraw();el('startPanel').querySelector('[data-do=dye][aria-pressed=true]').focus({preventScroll:true});
        break;
      case 'shuffle':
        shuffle(title,seed());
        app.p.look=title.look;
        redraw();el('startPanel').querySelector('[data-do=shuffle]').focus({preventScroll:true});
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
        if(k==='name'){title.draft=null;delete title.look.alias;}
        const numeric=face||['name','hair','skin','frame'].includes(k);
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
  const tapped=()=>({at:click.timeStamp,x:click.clientX,y:click.clientY});
  const visit=(name,options={})=>{
    const previous=trail(app.panel,name,el('panel'),b,readingPlace);
    if(previous)options.previous=previous;
    if(click.detail&&(previous||['market','prices','quay'].includes(name)))options.lastTap=tapped();
    page(name,options);
  };
  switch(id){
    case 'readSection':
      if(app.panel){
        const {page,good,gate}=app.panel;
        visit(page,page==='prices'?{section:v,good}:page==='mill'?{section:v,gate}:{section:v});
        if(v==='kitchens')el('kitchenTitle')?.focus({preventScroll:true});
      }
      break;
    case 'backPanel':{
      const back=returnTo(app.panel,el('panel'));
      if(back)page(back.page,{...back.options,lastTap:tapped()});
      break;
    }
    case 'flow':app.reading?.resume();app.clockHeld=false;hud.draw(performance.now(),true);break;
    case 'bellShift':if(!busyAction)playShift(app,b,click);break;
    case 'bakeLesson':
      if(!app.room&&app.panel?.page==='pack'){
        visit('help');
        void practise(app,'bread',redraw,signals);
      }
      break;
    case 'use':interact(click);break;
    case 'previous':cycle(-1);break;
    case 'cycle':cycle(1);break;
    case 'fire':fire(v);break;
    case 'camera':camera();break;
    case 'field':void fieldAction(app,v,page);break;
    case 'panel':{
      const search=b.closest('#objective')&&readSearch(app.pin);
      if(search?.page===v){
        const goal=playerGoal(app);
        if(goal?.here&&!goal.node)chooseMarker(app,null);
        visit(v,search.recipe?{item:search.recipe}:v==='prices'?{good:search.key,section:'lots',harvest:true}:v==='pack'?{item:search.key}:v==='camp'?{detail:app.supplyProject}:{});
      }else visit(v,v==='family'&&app.panel?.page==='talk'?{fromTalk:app.panel.npc}:{});
      break;
    }
    case 'kitchens':
      visit('market',{section:'kitchens',lastTap:tapped()});
      el('kitchenTitle')?.focus({preventScroll:true});
      break;
    case 'finishWork':{
      // The player explicitly resumes. Reopen the same page on the
      // accepted tick. No command, purchase or quote is queued.
      if(!app.panel||!finishingWork(app))break;
      watchWork(app.p.work?.build);
      break;
    }
    case 'close':page(null);break;
    case 'files':{
      if(app.panel?.page!=='pause')break;
      const lastTap=tapped();
      app.panel.files=v==='open';app.panel.lastTap=lastTap;
      redraw(false);
      el('panel').querySelector('[data-do=files]')?.focus({preventScroll:true});
      break;
    }
    case 'siteWork':{
      const lastTap=tapped();
      if(app.panel?.page==='camp'){
        const from=app.panel.detail;
        Object.assign(app.panel,{detail:v,lastTap,fitting:null});
        redraw(false);
        const back=[...el('panel').querySelectorAll('[data-do=siteWork]')].find(n=>n.dataset.value===from);
        if(!v||v==='away')back?.focus();
      }else visit('camp',{detail:v,lastTap});
      break;
    }
    case 'place':visit('map',{selected:v,lastTap:tapped()});break;
    case 'tradeMap':visit('map',{layer:'trade',good:v});signals.mark('tradeMap');break;
    case 'mapLayer':case 'mapMetric':{
      if(id==='mapLayer'){
        if(v==='trade')signals.mark('tradeMap');
        if(app.panel.page!=='map'){visit('map',{layer:v});break;}
        app.panel.layer=v;
      }else app.panel.metric=v;
      app.panel.selected=null;
      redraw(false);
      el('panel').querySelector('[data-do='+id+'][aria-pressed=true]')?.focus({preventScroll:true});
      break;
    }
    case 'meet':page('talk',{npc:'carrier-'+v,trade:v});break;
    case 'workshop':visit('workshops',{trade:v||''});break;
    case 'researchLink':visit('tech',{detail:v});break;
    case 'recipeLink':{
      const fromTalk=app.panel?.page==='talk'&&b.closest('.paidWork,.jobTerms')?app.panel.npc:null;
      visit('craft',{item:v,fromTalk,lastTap:tapped()});break;
    }
    case 'jobReturn':page('talk',{npc:v,topic:'assistance',lastTap:tapped()});break;
    case 'compare':visit('prices',{good:v});break;
    case 'item':
    case 'goods':{
      delete app.panel.serving;
      const toolSelection=id==='item'&&['gear','craft'].includes(app.panel.page);
      if(toolSelection&&v===app.panel.item){
        (el('panel').querySelector('[data-tool-heading]')||el('panel').querySelector('.toolDetail'))?.focus({preventScroll:true});
        break;
      }
      if(id==='item')app.panel.item=v;
      else{app.panel.category=v;app.panel.item=null;}
      if(toolSelection||app.panel.page==='market')app.panel.lastTap={at:click.timeStamp,x:click.clientX,y:click.clientY};
      const stack=app.panel.page==='pack'&&id==='item';
      if(stack)el('panel').querySelector('.packItem').scrollTop=0;
      redraw(id==='item');
      if(!toolSelection){
        const node=el('panel');
        const selected=node.querySelector('[data-do='+id+'][aria-pressed=true]');
        (stack&&!click.detail?node.querySelector('.packItem'):selected)?.focus({preventScroll:true});
      }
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
      if(v&&app.w.halls[hallAt(app.p.x)])faceGoal();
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
      app.supplyProject=app.panel?.page==='camp'&&readSearch(v)?app.panel.detail:null;
      const goal=chooseMarker(app,v);
      if(app.pin)signals.mark(id==='track'?'route':'pin');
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
    case 'briefing':{
      app.panel.detail=v;
      redraw(false);
      el('panel').querySelector('[data-do=briefing][aria-pressed=true]')?.focus({preventScroll:true});
      break;
    }
    case 'inspect':{
      app.panel.detail=v;redraw();
      const tab=el('panel').querySelector('.treeMap [data-do=inspect][aria-pressed=true]');
      // Inspecting by keyboard opens the terms. Tab reaches Learn.
      // Leave a pointer on its own branch and never select a purchase.
      const target=click?.detail===0?el('studyCard'):tab;
      target?.focus({preventScroll:true});
      tab?.scrollIntoView({block:'nearest'});
      break;
    }
    case 'resident':{
      app.panel.resident=v;app.panel.person=null;
      if(click.detail)app.panel.lastTap={at:click.timeStamp,x:click.clientX,y:click.clientY};
      redraw();
      const profile=el('residentProfile');
      profile.focus({preventScroll:true});
      profile.scrollIntoView({block:profile.offsetHeight>profile.closest('.scroll').clientHeight?'start':'nearest'});
      break;
    }
    case 'likeness':{
      app.panel.person=app.panel.person===v?null:v;
      redraw();
      const button=Array.from(el('panel').querySelectorAll('[data-do=likeness]')).find(b=>b.dataset.value===v);
      button?.focus({preventScroll:true});button?.scrollIntoView({block:'nearest'});
      break;
    }
    case 'replayLine':audio.speech.stop();break;
    case 'lookAt':{
      app.panel.frame=v;redraw();
      el('panel').querySelector('[data-do=lookAt]')?.focus({preventScroll:true});break;
    }
    case 'walkAlong':
      if(app.panel?.page==='talk'&&!busyAction){
        toggleWalk(app);
        walkBar(app,el('panel'));
      }
      break;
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
  // Reveal only the hidden edge. Centering the row puts a different
  // price under the same finger, especially in a short landscape view.
  scroll.scrollTop+=a<top?a-top:b-bottom;
  table.querySelector('.reviewPrice')?.classList.remove('reviewPrice');
  button.classList.add('reviewPrice');
  button.focus({preventScroll:true});
  signals.mark('priceCheck');
  notify(button.title.split(' · ')[0]+'?',2300);
  return true;
}
// A browser can send the click to a different recipe after a party update.
// A guided hammer and a plain hammer need separate presses.
function recipePress(target){
  const b=target.closest('.recipeGrid button[data-do]:enabled');
  if(!b)return;
  const project=b.closest('[data-project]')?.dataset.project;
  return {project,key:[project,b.dataset.do,b.dataset.value].join('|')};
}
// A second buyer can change a single price or the quantity for sale.
const marketControls='.stall,.marketBoard,.localQuote,.lotGrid,.kitchenGifts,.receipt,.tradeRun,.mapDeal';
function pricePress(target){
  const b=target.closest('button[data-do=act],button[data-do=loadRoute]');
  if(b?.closest(marketControls+',.paidWork,.jobTerms,.giftActions,.packItem,.warmMeal,.townProject,.kitPiece'))
    return b.disabled?'':b.dataset.value;
}
// A party update can replace or enable a fare under a finger. A disabled
// button still receives pointerdown, but sends no click for lastTap.
el('panel').addEventListener('pointerdown',e=>{
  if(!app.panel||e.button!==0)return;
  const b=e.target.closest('.cartAction');
  app.panel.cartPress=b?.dataset.value;
  app.panel.recipePress=recipePress(e.target);
  app.panel.pricePress=pricePress(e.target);
  if(b?.disabled)app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
},true);
// A quick redraw can put a new action or even a native disclosure under
// the second tap. Stop it before the new target responds. Keyboard clicks
// and deliberate taps elsewhere are unaffected.
el('panel').addEventListener('click',e=>{
  if(!app.panel)return;
  const changed=app.panel.pricePress!==pricePress(e.target);
  if(e.detail&&(changed||app.panel.recipePress?.key!==recipePress(e.target)?.key)){
    e.preventDefault();e.stopImmediatePropagation();
    e.target.closest('button')?.blur();
    notify(app.panel.page==='pack'?'Check your supplies and press again.':
      app.panel.page==='camp'?'The work changed. Check the cost again.':changed?'The offer changed. Check it, then press again.':'The recipe changed. Check it, then press again.',2300);
    return;
  }
  const last=app.panel.lastTap;
  // An item picker never spends money. Remember its closing tap so it
  // cannot buy anything when the comparison reappears underneath.
  if(e.target.closest('.goodsDialog')){
    if(e.detail)app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
    return;
  }
  if(e.detail&&last&&e.timeStamp-last.at<360&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<24){
    e.preventDefault();e.stopImmediatePropagation();return;
  }
  const b=e.target.closest('button[data-do]');
  // A clipped cost cannot authorize a purchase.
  if(e.detail&&b?.matches('.learnAction:enabled,.cartAction:enabled,.lotGrid button:enabled,.giftActions button:enabled,[data-do=loadRoute]:enabled')){
    const area=b.closest('[data-pane],.scroll').getBoundingClientRect(),box=b.getBoundingClientRect();
    const changed=b.classList.contains('cartAction')&&app.panel.cartPress!==b.dataset.value;
    if(changed||box.height<=area.height&&(box.top<area.top-1||box.bottom>area.bottom+1)){
      b.scrollIntoView({block:'center'});
      b.focus({preventScroll:true});
      notify(b.closest('.giftActions')?'Check the gift, then press again.':'Check the cost, then press again.',2300);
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
  // The same finger that opens a gift can land on Give or Take after redraw.
  if(app.panel.page==='talk'&&b?.matches('[data-do=reply],[data-do=topic][data-value=assistance]'))
    app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
  if(!busyAction&&b&&!b.disabled&&b.closest(marketControls+',.makeHere,.recipeGrid,.paidWork,.jobTerms,.giftActions,.learnAction,.questTrip,.cartAction,.packItem,.warmMeal,.workParts'))
    app.panel.lastTap={at:e.timeStamp,x:e.clientX,y:e.clientY};
},true);
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]');
  if(!b||b.disabled)return;
  if(b.dataset.do==='loadRoute'||b.dataset.do==='close'&&app.panel?.wagon||b.closest('.questTrip,.cartAction,.makeHere,.warmMeal,.packItem,.recipeGrid'))guardRideExit(e);
  choose(b.dataset.do,b.dataset.value,b,e);
});
el('veil').addEventListener('click',()=>page(null));
el('panel').addEventListener('change',e=>{
  if(app.panel?.page==='pack'&&e.target.id==='packFilter'){
    choose('goods',e.target.value,e.target,e);
    el('packFilter')?.focus({preventScroll:true});return;
  }
  if(app.panel?.page==='pack'&&e.target.id==='packFind'&&guideOn(app)){
    const key=e.target.value,pin=searchPin(key,(app.p.bag[key]||0)+1);
    if(pin)choose('pin',pin,e.target,e);
    return;
  }
  if(app.panel?.page==='pack'&&e.target.dataset.portion){
    const key=e.target.dataset.portion;
    app.panel.item=key;app.panel.serving={key,amount:+e.target.value};
    redraw();el(e.target.id)?.focus({preventScroll:true});return;
  }
  if(app.panel?.page==='offers'&&['giveItem','wantItem'].includes(e.target.id)){
    app.panel[e.target.id]=e.target.value;
  }
  if(e.target.id==='pricedGood'&&app.panel?.page==='prices'){
    delete app.panel.section;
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
el('opening').addEventListener('input',e=>{
  if(e.target.id==='travellerName'&&!e.isComposing)readName(title,e.target);
});
el('opening').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.id==='travellerName'&&!e.isComposing){
    e.preventDefault();if(confirmName())e.target.blur();
  }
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
    if(why){
      if(visit.wagon&&visit.seconds===0)signals.mark('wagonExpired');
      page(null);notify(why);return;
    }
    if(Math.ceil(visit.seconds)!==seconds){
      const timer=el('panel').querySelector('.roadTime');
      if(timer){timer.hidden=false;timer.textContent=timeLabel(visit);}
    }
  }
  if(visit?.page==='talk'&&!visit.settling&&(visit.walking||visit.trade||visit.wagon||visit.passing||w.postTraffic?.[visit.npc]?.point)){
    if(!busyAction&&(!room||room.online)){
      const speaker=walkingSpeaker(app);
      if(visit.walking)stepWalk(app,packet,dt,speaker);
      walkBar(app,el('panel'),speaker);
    }else stopWalking(app);
  }
  if(afterWork){
    const reason=visitEnded({w,p,panel:afterWork.options},dt);
    if(reason){afterWork=null;notify(reason);return;}
    if(packet.x||packet.z||packet.aim||packet.attack||packet.block||p.health<=0||danger(w,p)||p.until>afterWork.until)afterWork=null;
    else if(!busy(w,p)&&(!afterWork.site||p.motion!=='work'||w.tick>=afterWork.until+14)){
      // The final tick can carry the smith’s answer. Read it before page()
      // clears the return to Craft and the equipped hammer's receipt.
      if(afterWork.smith)events();
      const {name,options,receipt,smith}=afterWork;
      page(name,options);
      if(receipt)notify(receipt,smith?6800:3100);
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
    if((!app.panel||app.panel.walking)&&!starting&&!busyAction){
      app.solo.step(packet,app.panel?dt*readingPace(app.panel):dt);
      if(now>=autosave){autosave=now+7500;save();}
    }
  }else if(!app.panel||app.panel.walking){
    elapsed+=app.panel?dt*readingPace(app.panel):dt;
    while(elapsed>=1/HZ){tick(w,{[p.id]:packet});elapsed-=1/HZ;}
    if(app.panel&&!busyAction)syncPartyPanel();
    if(now>=autosave){autosave=now+15000;save();}
  }
  if(app.panel&&app.panel.page!=='pause'&&p.health<=0)page(null);
  events();
  if(!app.panel)audio.stepWorld(w,p,dt,now,control.visibleYaw,app.view.atlas);
}
// A quick Continue can arrive before the title sample. Finish on the
// current renderer before opening a household or joining a shared clock.
// Never gate manual detail or the map. Stop waiting if rendering stalls.
function waitForPicture(resume){
  // Manual detail skips the probe. Carry the visible renderer into the
  // household or lesson, even when a new seed rebuilds the scene.
  if(!adaptive)measured=app.view.engine;
  if(!probe||app.view.atlas)return false;
  starting=true;el('opening').inert=true;
  showProgress('Adjusting picture…');
  // Count visible time. Returning from an app switch or a lost context
  // starts a fresh sample. Resizes cannot postpone the deadline.
  const limit=3300;
  let timer,due;
  function arm(){
    clearTimeout(timer);
    if(document.hidden||lost)return;
    due=performance.now()+limit;
    timer=setTimeout(finish,limit);
  }
  function finish(){
    if(document.hidden||lost)return;
    clearTimeout(timer);
    // A missing animation callback says nothing about speed. If the
    // foreground event loop also missed the deadline, start at minimum
    // cost. Stable play can restore detail without blocking this tap.
    const now=performance.now();
    if(probe&&now>due+300)changeDetail(0,now);
    measured=app.view.engine;probe=null;
    admit=null;starting=false;el('opening').inert=false;
    showProgress('');
    resume();
  }
  admit={arm,finish};
  arm();
  return true;
}
const budget=frameBudget();
function changeDetail(step,now){
  if(!adaptive.change(step,now))return false;
  picture=adaptive.picture;
  if(activeRun&&!test&&step!=='high'&&step!=='standard')signals.mark(step==='recover'?'autoSharper':'autoLighter');
  return true;
}
// Once the player sets out, keep the renderer they started on. If a
// download was late, finish the handoff behind the menu or at the title.
// A running Unity player or an explicit renderer choice stays in force.
function canStartUnity(){
  if(engine!=='auto')return true;
  const covered=app.panel?.page==='pause'||app.panel?.page==='options';
  return allowUnity&&(measured==='unity'||(!playing&&!ride&&(!starting||!!probe))||covered);
}
function observeDisplay(now,dt){
  const view=app.view;
  if(!adaptive)allowUnity=true;
  if(!adaptive||view.atlas){probe=null;return;}
  const active=ride?ride.enabled:playing&&!app.panel;
  if(engine==='auto'&&!retryLight&&view.engine!=='unity'){
    const state=pace(dt);
    if(state==='ready')allowUnity=true;
    if(state==='slow'&&active&&!starting){
      budget.reset();
      if(!changeDetail(0,now))useMap(true);
      return;
    }
  }else pace(0);
  // High belongs to the renderer that passed the trial. Keep it while
  // Three draws the few frames before an already measured Unity scene
  // returns. A late handoff or a permanent fallback starts at most at Standard.
  if(picture.quality==='high'&&measured!==view.engine&&(view.engine==='unity'||view.unityUnavailable))
    changeDetail('standard',now);
  // A late Unity download may replace an already measured title scene.
  if(!probe&&!playing&&!ride&&!starting&&!retryLight&&measured!==view.engine)probe=newProbe();
  if(probe){
    const result=probe.sample(view,now);
    if(result===undefined)return;
    measured=view.engine;probe=null;pace(0);frames.reset();
    if(result!=='keep')changeDetail(result,now);
    return;
  }
  if(!active||starting)return;
  const step=budget.sample(view,now);
  if(step&&!changeDetail(step,now)&&(step==='reduce'||step==='slow')&&engine==='auto'&&view.engine==='unity')
    view.unity.fallback();
}
function sceneFrame(now,dt){
  const sample=!playing&&app.lesson?.scene;
  const w=sample||app.w,p=sample?sample.players.p1:app.p;
  if(!playing&&viewSeed!==w.seed)prepareView(w);
  const {room,panel,view}=app;
  const intro=!playing,paused=!!panel&&!room&&!panel.walking;
  const portrait=intro&&title.step==='origin';
  const options=(intro?title.step:panel?.page)==='options';
  const reduced=prefs.get('motion')==='reduced';
  const turn=intro&&!reduced?.05*Math.sin(now*.000135):0;
  const local=room&&playing?room.local(dt,now)||p:
    app.solo&&playing&&(!panel||panel.walking)&&!starting&&!busyAction&&!view.atlas?app.solo.local(w,p):p;
  view.frame(w,local,{
    dt,allowUnity:canStartUnity(),yaw:sample?bearing(p,PLACES.hill)+turn:intro?.97+turn:control.frameYaw(dt),pitch:sample?.12:intro?.07:control.pitch,zoom:intro?.87:control.zoom,
    mode:intro?'follow':prefs.get(view.atlas?'mapScale':'camera'),look:prefs.get('look'),talkFrame:panel?.frame??prefs.get('talkFrame'),...picture,reduced,
    mapSpace:view.atlas&&!intro&&!panel?hud.mapSpace:null,
    reading:audio.speech.read(panel?.npc,panel?.line),
    worksite:afterWork?.site,hoof:!intro&&!panel?audio.hoof:null,
    intro,paused,portrait,...(portrait?fitting.frame(title,dt,reduced):null),speaker:panel?.npc,wagon:panel?.wagon,mood:panel?.mood,line:panel?.line,aim:app.aim,locked:control.target,
    quality:probe?.high?'high':picture.quality,
    automatic:!!adaptive,
    pictureSheet:options&&((intro?title:panel).optionGroup||'picture')==='picture'&&!document.querySelector('.pictureTry[open]'),
    portraitDetail:!!adaptive&&!probe?.burst&&picture.scale===1&&(portrait||!!(paused&&(panel.npc||panel.wagon))),
    ...(panel?.page==='finder'?panel.lens:null)
  });
  if(activeRun&&!test)signals.picture(view,app.mapChoice);
  // A renderer can change with Options open. Leave focus and scroll alone.
  if(options){
    const label=el(playing?'panel':'startPanel').querySelector('.edition');
    const version=edition(view,app.detail);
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
  if(document.hidden||failed||now<prev)return;
  if(lost){survival.update(playing,true);return;}
  const dt=prev?clamp((now-prev)*.001,0,.25):0;
  prev=now;
  observeDisplay(now,dt);
  if(admit&&!probe){admit.finish();return;}
  if(ride){
    survival.clear();
    const active=ride.enabled;
    const delta=frames.next(now,dt,active?0:1000/30);
    if(delta==null)return;
    if(!active){budget.reset();pace(0);}
    ride.frame(now,active?dt:delta,{...picture,automatic:!!adaptive,allowUnity:canStartUnity(),look:prefs.get('look'),talkFrame:prefs.get('talkFrame'),
      reduced:prefs.get('motion')==='reduced'});
    return;
  }
  if(playing)step(now,dt);
  survival.update(playing,careBlocked());
  const intro=!playing,paused=!!app.panel&&!app.room;
  const interval=intro&&!probe?.burst?(prefs.get('motion')==='reduced'?800:1000/24):paused?(app.view.talking||app.panel.page==='finder'?1000/30:1000/15):0;
  const delta=frames.next(now,dt,interval);
  if(delta!=null)sceneFrame(now,delta);
}
function visibility(){
  // An early smith reply can already be in the pending hammer receipt.
  if(!app.room||!afterWork?.smith)afterWork=null;
  chase.cancel('');
  if(app.panel)app.panel.road=null;
  stopWalking(app);
  clearInput();prev=0;frames.reset();budget.reset();probe?.reset();pace(0);
  admit?.arm();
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
  stopWalking(app);
  if(!playing||app.room||app.panel||starting||ride||lost||document.hidden)return;
  page('pause');
});
window.addEventListener('pagehide',e=>{
  save();
  if(!e.persisted){finish('left');app.room?.close();}
});
window.addEventListener('resize',()=>{frames.reset();budget.reset();probe?.reset();pace(0);if(app.panel)requestAnimationFrame(placeReceipt);});
coarse.addEventListener?.('change',()=>applySettings(false));
function chooseDisplay(map){
  // Keep the same world, seat, camera bearings and input canvas. The
  // inactive Unity connection drops its scene and can accept a fresh one.
  clearInput();
  mapOnly=app.mapChoice=map;
  retryLight=app.slowDisplay=false;
  allowUnity=engine!=='auto';pace(0);budget.reset();
  viewSeed=null;applySettings();prepareView(app.w);
  if(playing)hud.reset();
}
function useMap(slow){
  // A slow frame changes the view during a stride. Keep the bearing and
  // held movement, but release mouse look, attacks and target locks.
  if(slow&&enabled()){control.releaseActions();app.aim=false;}
  else clearInput();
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
  lost=false;app.view?.reset();prev=0;frames.reset();budget.reset();probe?.reset();pace(0);
  if(!document.hidden)app.room?.pause(false);
  if(app.room?.retryAt)waitForParty(app.room,app.room.retryAt);
  else if(admit){admit.arm();showProgress('Adjusting picture…');}
  else status(el('reconnect'),'');
}
scene.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  if(mapOnly||lost)return;
  lost=true;admit?.arm();chase.cancel('');save();app.room?.pause(true);clearInput();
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
  await refreshHouseholds();
  playZoom({surface:'#scene,#touchArea,#touchButtons',tapControls:'#atlas,#rideBook .mapPlate canvas'});
  applySettings();
  installGoods();
  watchScreen();
  if(!window.PORTAL){
    const link=hubLink(el('homeLink'));
    link?.insertAdjacentHTML('afterbegin','<img alt="" src="/all/mark.svg" width="28" height="28"><strong>Pocket Picnic Party</strong>');
  }
  rec.notice(el('privacy'));rec.toggle(el('privacy'));
  const trade=!invited&&!returnMenu&&params.get('lesson')==='barley';
  newBackdrop(returnMenu?'party':trade?'help':!invited&&params.get('households')==='1'?'slots':title.step);
  if(localSlots.length&&!window.PORTAL&&!invited&&!returnMenu&&!params.has('lesson'))void warmHouseholds(localSlots);
  if(trade)void practise(app,'barley',redraw,signals);
  // Submit the first title once. The next callback can predate this draw.
  // Keep the counter from before submission so the first fresh callback
  // witnesses the actual frame even on a cold start.
  const before=app.view.renderer?.info.render.frame;
  sceneFrame(performance.now(),.016);
  if(probe&&!document.hidden&&!lost){
    prev=performance.now();
    probe.sample(app.view,prev,before);
    frames.next(prev,.016,prefs.get('motion')==='reduced'?800:1000/24);
  }
  el('loading').hidden=true;
  if(!invited&&title.step==='landing'&&params.get('lesson')==='ride')startPractice();
  if(test)window.__exile={
    get playing(){return playing;},get ready(){return !starting&&(!app.room||app.room.online);},
    get quality(){return probe?.high?'high':picture.quality;},get scale(){return picture.scale;},get detail(){return app.detail;},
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
