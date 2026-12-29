import {theatre,warmArt} from './scenes.js';
import {aids,prepare,readyAids,deal,improved,destinations,details} from './guide.js';
import {understudy,playTicks,bowReview,settleSection,teachPassages,validSection,adoptBest,visitGain,settled,rememberScore} from './sim.js';
import {markCoin,coinFor,balances,trade,tradeBars,prize} from './balances.js';
import { lessonPosition,lessonInput,lessonMark,gripMark,touchPoint,pictureHeight,fingerY,drawGrip,freeEdge,labelBoxes } from './hands.js';
import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { queue, release, restoreQueue, protectedTime as deferEvents } from './performance.js';
import { firstWorkshopVisit, library, key as saveKey, playtest } from './storage.js';
import { read, write, readJson } from '../kit/save.js';
import { decode } from './compact.js';
import {filmSource} from './traces.js';
import { mark, end, instrument } from './profile.js';
import { autoPauses, onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { drag } from '../kit/drag.js';
import { playZoom } from '../kit/zoom.js';
import {directions,nudge,places} from './controls.js';
import { keyBoard, keyFocus, arrow, ring } from '../kit/keys.js';
import {
  gains, cheapest, bestPlaces, seatPlan, openings, VERSION as version, encoreDue, skillPercent, showWork, applyOrder, peakTarget, advice, buyerOn, autoHold, rebuilding, autoSeconds, autoProgress, terms, atStart,
  create,
  view,
  restore,
  offline, awayLimit, WATCH_TOUR, scriptQuality, tellingRate,
  step, rate,
  act,
  firstStreak,
  prizes, trickBand, trickMarks,
  resetQuote, purchaseQuote, showQuote, usualScore, listeners, liveUnit, liveReach, practiceQuote, pay, takeFactor, moonFactor, moonScore, productionQuote, mastered,
} from './sim.js';
import { sections, oneSection, runSet, windows, cueFor, earlyRelease, moonSections, heldResult } from './sets.js';
import { lesson, handMark } from './kitchen.js';
import { enrol, examples, telling, gifts, earningFactor } from './sim.js';
import { learn, perform, quality, validate, keepFlourish, credited } from './take.js';
import { HZ, IMPACT, HANDOFF, DROP, LIMIT, correction, habit, clamp, echoedAt, markedSlip, picture, pictureEnd } from './jobs/moon/lesson.js';
import { radius } from './jobs/moon/theatre.js';

import { init } from './cast/light3d.js';
import { ensureJob, roster, companySize, list } from './jobs/index.js';
import * as cast from './cast/index.js';
import { eraFor, actSign, paintSign, portrait, short, stageSign } from './auditorium.js';
import {installTravel, itinerary, adjacent} from './navigation.js';
let house;
import { screenLight } from './comfort.js';
import { makeSound } from './sound.js';
import { compact, consequence, returnLine } from './progress.js';
import * as ui from './frame.js';
import {migratePosition,holdToCommit} from './navigation.js';
import { cards, motions, linkId, remembered, visitors, waiting, incidental, migrate } from './unlock.js';

import { words as W } from './text.js';
let startLabel, practiceSeconds;
// Only Moon appears on a new title. Wait for earlier recordings before
// unpacking a saved book. Never treat a module failure as a corrupt book.
let graph, practiceLoop, passage, offer, fly, practice, transfer, performanceCopy, copyTicks, debutTicks, answerAt, duet;
let paperStage,edges,measure;
let tools,coaching,coach,guide,example;
let offered,accepted,contract;
const C=W.coachWords, F=W.frame;
function loadPlay(){
  return tools ??= Promise.all([
    import('./trace.js'),import('./drill.js'),import('./passage.js'),import('./stall.js'),
    import('./practice.js'),import('./transfer.js'),import('./copy.js'),import('./coach.js'),
    import('./thread.js'),import('./moments.js'),import('./house.js'),import('./receipt.js')
  ]).then(modules=>{
    [{graph},{practiceLoop},{passage},{offer,fly},{practice},{transfer},
      {performanceCopy,copyTicks,debutTicks,answerAt,duet},coaching,{edges,measure},{paperStage},{house},{startLabel,practiceSeconds}]=modules;
  }).catch(error=>{tools=null;throw error;});
}
function idle(fn){
  if(globalThis.requestIdleCallback) requestIdleCallback(fn,{timeout:1000});
  else setTimeout(fn,0);
}
const {agent:agentRun,stage:labStage,assist:labAssist,slot}=playtest(location.search);
const noAutoPause=!autoPauses();
const labShow=labStage && new URLSearchParams(location.search).get('labShow');
const showJob=list.indexOf(labShow)+1;
const recordFlags=labAssist || labStage ? {assisted:true,...(labStage?{stage:labStage}:{})} : {};
export const ready = start();
async function start() {
  // A named stage seeds only an empty disposable slot. Refresh resumes it.
  let file=readJson(slot);
  if(labStage && !file)file=(await import('./agent-saves.js')).saves[labStage];
  let run;
  try {run=(file?.format?decode(file):file)?.run;} catch { /* recover handles invalid saves */ }
  const count=Math.max(1,showJob,Number.isInteger(run?.job)?run.job:1,
    Number.isInteger(run?.company?.completed)?run.company.completed:0);
  try {
    const moon=await ensureJob(1);
    if(run && Number.isInteger(count) && count<=list.length){
      await loadPlay();
      for(let n=2;n<=count;n++)await ensureJob(n);
    }
    return mountPage(moon,file);
  } catch(error) {
    const button=document.getElementById('begin');
    document.getElementById('title').hidden=false;
    button.textContent=W.loadAgain;
    button.addEventListener('click',()=>location.reload(),{once:true});
    console.error(error);
    throw error;
  }
}

function mountPage(moon,file) {
let lightAvailable=false, lightTask, firstFrame=true;
function warmLight(){
  if(options.look!=='c')return;
  return lightTask??=Promise.all([init(),moon.warmC()]).then(()=>{
    lightAvailable=true;
    if(options.look==='c' && !houseMode && mounted!==duet && !mounted.mountC){
      show('fallback',true);
      return;
    }
    if(options.look==='c' && !failedLook && !document.hidden &&
        (title || atHouse() || cinema.open || sheet.open || (g.phase==='ready' && pointer===null))){
      install();resizeView();draw();
    }
  },()=>{ if(options.look==='c')show('fallback',true); });
}
function warm(){
  return Promise.all([warmLight(),loadPlay()]);
}
function anticipate(n){
  if(n>1 && n<=list.length && !roster.has(n))
    idle(()=>{if(!document.hidden)ensureJob(n).catch(()=>{});});
}
const perf=instrument(location.search);
const looks = { c: 1, a: 1, b: 1 };
const $ = (id) => document.getElementById(id);
const stage = $('stage'),
  sheet = $('sheet');
addEventListener('pagehide', () => endRun('leave'));
const rec = lab('fox', { version, notice: 'b' });
const system = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings(
  'fox',
  {
    sound: { values: ['on', 'off'], def: 'on' },
    motion: { values: ['full', 'reduced'], live: true, def: () => (system.matches ? 'reduced' : 'full') },
    haptics: { values: ['on', 'off'], def: 'on' },
    handed: { values: ['rightHand', 'leftHand'], def: 'rightHand' },
    tapHold: { values: ['off','on'], def:'off' },
    pace: { values: ['standard', 'gentler'], def: 'standard' },
  },
  { rec: {event} }
);
// Retire only old preferences that exist. No legacy key enters a snapshot.
for(const [id,value] of Object.entries({look:'c',windows:'hard',explanations:'inScene',buying:'quickBuy',
  narration:prefs.get('sound')==='on'?'available':'off'})){
  for(const key of ['fox:set:'+id,'fox:set:'+id+'~def'])
    if(read(key)!==null && read(key)!==value)write(key,value);
}
const storage = library(slot);
const guestNames=[...W.guests,...W.moreGuests];
const props = ['wicks', 'cloth', 'seats'],
  resets = ['encore', 'tour', 'school', 'open'];
let instruction;
const hud = (id, text) => {
  if(id==='caption' && instruction!==undefined){instruction=text;return;}
  if (ui.text($(id),text)) {
    const coin=coinFor(text);
    if(!['caption','line','starterProp','meter','ledger','echo','goal','rates','nextProp','prop0','prop1','prop2','roomName','quoteProp'].includes(id))
      markCoin($(id),coin);
  }
};
const stripIds=['alert','sale','earlyReturn','bravo','undoBuy','discovery','banner','flourish'];
const show = (id, yes) => {
  if(yes && stripIds.includes(id)){
    if(id!=='alert' && !$('alert').hidden)return;
    for(const other of stripIds)if(other!==id)ui.write($(other),'hidden',true);
  }
  const el = $(id);
  ui.write(el,'hidden',!yes);

};
const click = (id, fn) =>
  $(id).addEventListener('click', e => {
    if(cardButtons.includes(id) && (e.detail>0 || e.pointerType) &&
      (performance.now()-resultAt<400 || earlyPointer===e.pointerId))return;
    if (chart.open || blocked() || $(id).closest?.('[hidden],[inert]') || !permitted(id)) return;
    if (!$(id).hidden && !$(id).disabled) {
      if(!keyboard)$(id).blur();
      if (h.screen === 'house' && !title && !sheet.open && id!=='settings') tried(id);
      fn();
    }
  });
const requested = new URLSearchParams(location.search).get('look');
const readOptions=()=>({...prefs.snapshot(),look:Object.hasOwn(looks,requested)?requested:'c'});
let options = readOptions();
let paper;
const pages=()=>paper??=paperStage($,()=>options);
const reading=()=>!$('unfold').hidden;
const hidePaper=()=>paper?.hide();
const light = screenLight();
let previewHelp=false;
let room='', plan, activeBill, chosenPupil, gapPaid=0;
let tray=false, saleUntil=0, holdHintUntil=0, coin;
let choice, checkedGhost, bitCount=0, lessonResult;
let returning = 0, bit, bitClock=0, seal, bannerAge=0, guideAge=0, retelling;
const notices=[];
const opening = () => roster.get(1).create({mode:'take',seed:12,set:{tale:1,short:true,lead:true,calm:true},pace:options.pace});
function wake() {
  light(!blocked() && !title && !blurred && !document.hidden && !sheet.open && !browsing &&
    h.screen === 'play' && !sim.done());
}
function tickHand() {
  if (options.haptics === 'off' || sheet.open || document.hidden || blurred || browsing) return;
  try { navigator.vibrate?.(9); } catch { /* Unsupported or denied. */ }
}
const audio = makeSound(() => options.sound === 'on', tickHand);

// Moon retains its v1 top-level library. Job-local ids can repeat.
const blankRole = () => ({ n: 0, library: {}, best: { take: 0, trick: 0, production: 0 } });
function configure(company) {
  if (!company.kitchen) company.theatre=true;
  company.solo = companySize() === 1;
  company.pair = companySize() === 2;
  // A legacy single-prop licence now controls the whole switch. A stopped
  // buyer stays stopped. Keep the same phase when expanding the licence.
  if(props.some(k=>company.auto[k])){
    const active=buyerOn(company);
    for(const k of props){company.auto[k]=true;company.paused[k]=!active;}
  }
  return company;
}
function fresh() {
  const run={
    v: 1,
    company: configure({...create(12), kitchen:true}),
    rounds: 0, successes: 0, watchers: 0, counted: 0, played: 1, seenControls: [],
    job: 1,page:'stage',partsJob:2,
    roles: {},
    shows: 0,
    ...blankRole(),
    screen: 'play',
    mode: 'take', set:{tale:1,short:true,lead:true,calm:true}, pace:options.pace,
    selected: 0,
    copy: null,
    copied: [],
    intro: 0,
    age: 0,
    chapters:[], unlocked: [], book:1, rest:0, fold:null,
    firstTourSet: 0,
    encoreSet: 0,
    assignments: [],
    earned: 0,
  };
  prepare(run);return run;
}
let h = fresh(),
  s = h.company,
  sim = opening(),
  g = sim.view(),
  title = true,
  saved = false;
const spool = {};
const has = k=>h.unlocked.includes(k);
const cinema=$('scene');
const alwaysKeys=new URLSearchParams(location.search).get('keys')==='1';
let lastInput=0, keyboard=alwaysKeys;
const pressing=new Set(), finishingKeys=new Set();
let resultAt=-Infinity, focusResult=false, earlyPointer=null;
function activity(e){
  if(e.type==='keydown')keyboard=true;
  if(e.type==='pointerdown'){
    keyboard=alwaysKeys;
    earlyPointer=performance.now()-resultAt<400?e.pointerId:null;
  }
  if(e.type==='keyup' && finishingKeys.delete(e.key))e.preventDefault();
  if(resumedNotice && !notice.contains?.(e.target) && (e.type==='click'||e.type==='keydown'||e.type==='pointerdown')){
    resumedNotice=false;notice.hidden=true;
  }
  lastInput=ticks;
  const id=e.pointerId??e.key;
  if(e.type.endsWith('down'))pressing.add(id);
  else if(e.type!=='click')pressing.delete(id);
}
for(const type of ['pointerdown','pointerup','pointercancel','keydown','keyup','click'])addEventListener(type,activity,true);
addEventListener('blur',()=>{pressing.clear();finishingKeys.clear();});
const quietSecond=()=>ticks-lastInput>=60&&!pressing.size;
const protectedTime=()=>deferEvents(h,drill);
const performing=()=>!title && h.screen==='play' && !sim.done();
let undo=null, storeFailed=false, drill=false;
const blocked = () => cinema.open || !$('paper').hidden;
const scenes=theatre($,audio,()=>options.motion==='reduced',(id,replay)=>{
  syncSheets();
  if(replay && backToBook){backToBook=false;openDrawer('library');}
  if(!replay){
    if(!h.chapters.includes(id))h.chapters.push(id);
    delete h.inScene;
    updateMeter(view(s));
    checkpoint();
  }
  wake();
});
function beginMoment(id){
  h.lastMoment=h.kitchenClock??0;
  stage.dataset.moment=id;
  stage.dataset.momentAt=String(h.lastMoment);
  event('promotion',{id,job:h.job});
}
function premiere(id){
  if(performance.now()-boot<10000 || !quietSecond() || !atHouse() || protectedTime()){
    if(id && !h.chapters.includes(id)){warmArt();queue(h,'story',id);}
    return;
  }
  if(!id || h.chapters.includes(id) || blocked() || chart.open || sheet.open)return;
  h.chapters.push(id);
  h.after=h.after?.filter(m=>m.kind!=='story'||m.id!==id);
  const n=Math.min(s.completed,h.job);
  const lines=id==='open' && n && ui.disclosure(h,'open').numbers && ui.disclosure(h,'show').numbers ? ui.opening(view(s),n,sampleWork(n)).lines : null;
  scenes.start(id,false,lines);syncSheets();
  beginMoment('scene_'+id);
  flushSave();
}
const canonical = { perform:'production', retake:'retake', challenge:'hard', trick:'trick',
  assign:'compare', cancel:'compare', wicks:'wick', cloth:'cloth', seats:'seats',
  encore:'forecast',tour:'tourChoice',school:'class',open:'open',auto:'buyer',
  loft:'tour',square:'tour',planOrder:'orders',bank:'windows',
  ...Object.fromEntries(list.map(id=>[id,id])) };
function permitted(id) {
  if(sheet.open)return id==='back' || (performing()?id==='leave':id==='restart');
  if(drawer.open)return false;
  if(id==='auto')return atHouse() && props.some(k=>s.auto[k]);
  if(id==='pauseTake')return performing();
  if(['showFlight','exitScene','replaySpeed','practise','stopLoop'].includes(id)) return !title;
  if (title) return ['begin','settings','fresh'].includes(id);
  if (['begin','fresh','restart','leave','back','history'].includes(id)) return false;
  if(id==='settings' && performing())return false;
  if(id==='buyAll')return atHouse() && (s.encores>0 || h.buys>=5);
  if(id==='starterProp')return !$('card').hidden && first() && !$(id).hidden;
  if(id==='undoBuy')return atHouse() && !room && !!undo;
  if (id==='settings'||id==='skip')return true;
  if (id==='finishBit') return !!bit?.done();
  if (['retry','go','homeNow'].includes(id)) return !$('card').hidden;
  if (id==='bank') return h.screen==='play' && h.mode==='production' && has('windows');
  if (h.screen!=='house' || $('house').hidden) return false;

  return !canonical[id] || has(canonical[id]);
}
let readyTicks=0;

let glow, demo, tutor, coachTime = 0, togetherTicks = 0, phaseAt = 0;
const first = () => !!s.kitchen && !h.unlocked.includes('copy');
const guided = () => first() && !h.rounds && h.mode==='take' && !bit;
const openingMoon=()=>h.job===1 && (guided() || h.mode==='production' && sim.first);
const isTelling=()=>!bit && (h.mode==='take' || h.mode==='production');
let frozenAt=0, awaitingInput=false;
function waitForPress(reason){
  clearGrip();
  strokes.length=0;
  pendingCommand=undefined;
  if(h.job===1 && !coach){
    sim.pause();
    g.grace=0;
    ui.data(stage,'hold',g.phase);
  }
  frozenAt=ticks;
  h.waitForPress=reason;
  audio.cancel();
  prompts();
  checkpoint();
}
function waitLine(){
  if(h.waitForPress==='rest')return W.breath;
  if(h.waitForPress==='resume')return W.goOn;
  if(h.waitForPress==='miss')return W.missedSection;
  if(h.job===1 && g.t>=g.set.first)return W.liftedKnock[knocksSoFar(g.set,g.t)]??W.lifted;
  return W.lifted;
}
function loseSection(index){
  const lost=h.lostHolds??=[];
  if(!lost.includes(index))lost.push(index);
}
function recoverLift(){
  if(!isTelling() || !performing() || coach || example || !earlyRelease(h.job,g))return false;
  if(h.job===1)g.regripped=true;
  // The Moon practice recording already scores regrips. A lift during
  // the count belongs to this passage, never the next one's first gust.
  if(h.job!==1 || h.mode==='production'){
    let index=g.sections?.length??0;
    if(h.job===1 && g.t>=pictureEnd(g.set.gusts.at(-1)))index--;
    loseSection(index);
  }
  waitForPress('lift');
  return true;
}

const showStage = () => Math.max(s.completed, h.played ?? h.job);
const quiet = () => first() || (s.kitchen && !h.unlocked.includes('flow'));
// A short bank or early retake still belongs to the kitchen. Count actual work.
const simpleHouse = () => s.kitchen && !s.encores && !has('forecast') && (h.liveTime ?? 0) < 100;
const small = () => (simpleHouse() || s.kitchen && (h.kitchenClock??0)<5*3600 && h.screen==='play') && h.job===1 && !browsing && !title && !selected;
function present() {
  if (h.job !== 1) return;
  g.compactChart=false;
  g.debut=h.screen==='replay' && !h.copied.includes(1);
  g.proud=!!bit;
  g.callout = h.rounds===2 && first() && g.phase==='score' ?
    options.motion==='reduced'?0:Math.min(2,Math.floor((ticks-graphStart)/150)) : -1;
  g.hideGusts = h.mode==='production' && s.kitchen && !(h.moonShows??h.shows);
  g.simple = !!(first() || small() && h.mode!=='production' || bit);
  g.visitors = title || first() && (h.rounds<3 || !h.metListeners) ? 0 :
    g.phase==='score' ? h.change?.beforeAudience??s.listeners??visitors(h) : s.listeners??visitors(h);
  g.audienceOnCard=!$('card').hidden;
  g.eyes = !title && (first() || g.phase==='score' || glow) ? g.visitors : 0;
  g.lights = first() && h.rounds<2 ? 0 : Math.min(8,h.counted);
  const gear=performing() && h.terms?h.terms.gear:s.gear;
  g.wick=gear.wicks;g.cloth=gear.cloth;
  if(performing())g.lights=0;
  g.glow = glow;
  g.previousTrace = first() && h.rounds>=2 && h.mode === 'take' && has('last') ? (h.previousHand ?? h.library[h.lastTrace]) : null;
  g.gifts = has('sharp') ? 6 : has('longWick') ? 3 : 0;
  ui.data(stage,'marks',String(g.simple && !title && ['ready','hold'].includes(g.phase)
    ? 1 + Number(!!g.previousTrace || g.guide === 'show' || g.guide === 'together' && (!g.set.tale || g.t>=200 && g.t<420) || !!g.set.route && !g.bank) : !title && g.phase==='hold' ? 3 : !title && g.phase==='copy' ? 2 : 0));
}
let houseOptions, canvas,
  renderer,
  failedLook,
  activeLook,
  houseMode = false,
  mounted = null,
  slip = null,
  highlighted = '',
  gain = 0,
  heard = {},
  previewProp = '',
  point = { x: 0.5, y: 0.5 },
  pendingCommand,

  aiming = false,
  blurred = false,
  ghostAge = 0,
  ghost = null,
  moment = '',
  age = 0,
  selected = '',
  away = '',
  dragging = null;
let preview = null, browsing = false, fast = false, traces = [];
let liveCue = '', cueTicks = 0;

let assistTap=false;
let pointer = null,
  hand = 0,
  base = 0,
  trim = 0,
  edge = 0,
  origin = 0,
  previousX = 0,
  earlyLift = false;
let graphStart=0, sceneStart=0, ticks = 0,
  last = null,
  debt = 0,
  hiddenAt = null, hiddenClock = null, awayClock = {},
  running = false,
  result = null;
let awayEvents = [];
const loadedAt = Date.now(), boot=performance.now();
const keys = directions(moveHand);
let slide=null;
const strokes = [];
const strokeJob = () => !!coach || h.job === 2 || h.job >= 5;
function event(name, data = {}) {
  mark('lab');
  rec.event(name, recordFlags.assisted ? {...data,...recordFlags} : data);
  end('lab');
}
let flushAt=Infinity;
function startRun() {
  if (running) return;
  mark('lab');
  rec.start({ version, ...recordFlags, ...prefs.snapshot(), job: viewing(), mode: h.mode });
  flushAt=performance.now()+60000;
  end('lab');
  running = true;
  flushAway();
}
function endRun(reason) {
  if (!running) return;
  const data = { ...recordFlags, job: viewing(), reason, sets: h.shows, schools: s.schools, record: jobState(viewing()).rehearsal.record };
  event('end', data);
  mark('lab');
  rec.end(reason, data);
  end('lab');
  running = false;
}
const role = (n = h.job, run = h) => (n === 1 ? run : (run.roles[n] ??= blankRole()));
const jobState = (n = h.job) => s.jobs[n - 1];
const current = () => roster.get(h.job);
const selectedTake = (n = h.job) => role(n).library[jobState(n).take?.id];
function inherit(n = h.job, run = h) {
  const prior = {};
  for (let i = 1; i < n; i++) prior[list[i - 1]] = role(i, run).library[run.company.jobs[i - 1].take.id];
  if(n===4)for(const id in prior)prior[id]=filmSource(prior[id]);
  return prior;
}
function updateMoon(raw, state) {
  const run = raw.run,
    j = state.jobs[0];
  for (const t of j.takes) {
    const take = (run.library[t.id] = moon.rescore(run.library[t.id]));
    t.parts = Object.values(take.parts);
    t.quality = quality(take.parts);
    j.best = Math.max(j.best, t.quality);
    run.best.take = Math.max(run.best.take, moon.unpack(take).score);
    if (j.take?.id === t.id) j.take = t;
    if (j.last?.id === t.id) j.last = t;
  }
  if (run.copy) run.copy = moon.rescore(run.copy);
  if (raw.scene?.top) raw.scene.top = moon.rescore(raw.scene.top);
  if (raw.result?.take) raw.result.take = moon.rescore(raw.result.take);
}
function recoverHints(run,legacy){
  const s=run.company;
  const reset=['encore','tour','school'].some(k=>s[k+'s']>0||run.manual[k]>0);
  if(reset||run.heldReset||run.firstBowAt!=null)run.bowHint=run.holdHint=true;
  if(run.copied.includes(1)||s.jobs[0].student)run.helperHint=true;
  if(props.some(k=>s.auto[k]))run.autoHint=true;
  if(run.moves>0||run.assignments.some(Boolean)||Object.values(s.places).some(Boolean))run.schoolHint=true;
  if(s.tried||s.bands.some(Boolean))run.triedTrick=true;
  if(!legacy)return;
  const used={
    auto:run.autoHint,
    stars:run.triedTrick||Object.values(s.lasting).some(Boolean)||Object.values(s.auto).some(Boolean),
    orders:run.unlocked.includes('order')||Object.keys(s.orders).length>0
  };
  run.after=run.after.filter(m=>m.kind!=='moment'||!used[m.id]);
}
function recover(raw) {
  if (!raw) return;
  try {
    const a = raw.run;
    const state = restore(a.company?.kitchen ? a.company : {...a.company,theatre:true});
    if(!Number.isSafeInteger(a.lastMoment) || a.lastMoment<0 || a.lastMoment>(a.kitchenClock??0))delete a.lastMoment;
    if(!Array.isArray(a.shownLessons)) a.shownLessons=[];
    if(!Number.isFinite(a.lessonAt) || a.lessonAt>a.kitchenClock) delete a.lessonAt;
    if (a.company.version === '0.1.0') updateMoon(raw, state);
    if (a.previousHand) moon.unpack(a.previousHand);
    if (a.practiceTake) moon.unpack(a.practiceTake);
    for (const k of ['featureAt','lastStyle']) if (!Number.isSafeInteger(a[k]) || a[k]<0 || a[k]>a.kitchenClock) delete a[k];
    if (a.kitchenClock!==undefined && (!Number.isFinite(a.kitchenClock)||a.kitchenClock<0)) throw Error();
    a.job ??= 1;
    a.pause = !a.fold;
    a.played ??= Math.max(state.completed, a.job);
    a.seenControls ??= [];
    a.counted ??= Math.min(19,Math.floor(state.lifetime));
    if (state.kitchen && (!Number.isInteger(a.counted) || a.counted<0 || a.counted>Math.min(19,state.lifetime)
      || !Number.isFinite(a.liveTime ?? 0) || (a.liveTime ?? 0)<0)) throw Error();
    if (!Array.isArray(a.seenControls) || !Number.isInteger(a.played) || a.played < 1 || a.played > 9)
      throw Error();
    if (state.kitchen && ![a.rounds,a.successes,a.watchers].every(n => Number.isSafeInteger(n) && n >= 0)) throw Error();
    if (!state.kitchen && state.completed && !a.book) {
      const known = ['knock','copy','counter','flow','reels','factor','production','compare','waiting','wick','cloth','seats'];
      if (state.gear.wicks || state.encores) known.push('bought');
      if (state.encores) known.push('forecast','encore');
      if (state.completed >= 2) known.push('trick');
      if (state.stars || state.bands.some(Boolean)) known.push('stars');
      if (state.tours) known.push('tourChoice','tour','orders');
      if (state.schools) known.push('class','school','lamp','open');
      a.unlocked = [...new Set([...a.unlocked, ...known])];
    }
    if(state.kitchen && state.tales && !state.listeners) {
      state.listeners=Math.max(2,visitors(a));
      if(a.practiceTake)state.recent=[moon.unpack(a.practiceTake).score];
    }
    a.roles ??= {};
    a.shows ??= a.n;
    // A v0.3 house visit could follow a skip. Only a complete viewing
    // of the new copy unlocks acceleration.
    a.copied = Array.isArray(a.copied) ? a.copied.filter(n => list[n - 1] && Number.isInteger(n)) : [];
    if (!Number.isInteger(a.intro) || a.intro < 0 || a.intro > 180) a.intro = 0;
    if (!(a.openingRate >= 0 && a.openingRate <= Number.MAX_SAFE_INTEGER && Number.isFinite(a.openingRate)))
      a.openingRate = 0;
    if (!Number.isFinite(a.waiting) || a.waiting < 0) a.waiting = 0;
    if (a.job > companySize() && state.completed) {
      a.screen = 'house';
      a.job = 1;
      a.teaching = false;
    }
    if (
      a.change &&
      !['before', 'after', 'factor', 'points', 'burst'].every((k) => Number.isFinite(a.change[k]))
    )
      a.change = null;
    const job = roster.get(a.job);
    if (
      a.v !== 1 ||
      !job ||
      state.completed !== a.company.completed ||
      !Number.isFinite(raw.at) ||
      !Array.isArray(a.unlocked) ||
      !Array.isArray(a.assignments) ||
      !Number.isSafeInteger(a.shows) ||
      a.shows < 0 ||
      !['play', 'house', 'replay', 'result'].includes(a.screen) ||
      !['take', 'learn', 'production', 'trick'].includes(a.mode) ||
      a.assignments.length > state.apprentices ||
      !a.assignments.every((x) => x === null || props.includes(x) || list.slice(0, state.completed).includes(x)) ||
      a.job > Math.min(state.job, state.completed + 1) ||
      (!state.completed &&
        ((a.screen==='house' || a.screen==='result'&&a.mode!=='learn') || ['production', 'trick'].includes(a.mode))) ||
      (a.screen === 'replay' && a.mode !== 'take') ||
      (a.job>state.completed && (a.mode==='production' && !role(a.job,a).trained && !role(a.job,a).guidedShow ||
        a.mode==='trick' && (!state.encores || !view(state,false).jobs[a.job-1].playable))) ||
      (state.completed && !a.unlocked.includes('knock')) ||
      (a.screen === 'house' && a.job > state.completed)
    )
      throw Error();
    // A completed Show can precede signing the next part's first take.
    const history=Math.max(a.job,state.completed,state.jobs.findLast(j=>j.showBest)?.job??0);
    for (let n = 1; n <= history; n++) {
      const book = role(n, a);
      if (
        !book.library ||
        !Number.isSafeInteger(book.n) ||
        book.n < 0 ||
        !['take', 'production', 'trick'].every((k) => Number.isFinite(book.best[k]))
      )
        throw Error();
      restoreGuidance(a,book,state.jobs[n-1]);
      if(state.jobs[n-1].showBest)book.best.show=state.jobs[n-1].showBest;
      // Older versions kept separate records for rings and the recording.
      book.best.take=Math.max(book.best.take,Number.isFinite(book.best.rings)?book.best.rings:0,
        ...state.jobs[n-1].takes.map(t=>Math.round(100*scriptQuality(n,t))));
      delete book.best.rings;
      if(![version,'0.44.4','0.44.3','0.44.2','0.44.1','0.44.0','0.43.1','0.43.0','0.42.0','0.41.0','0.40.1','0.40.0'].includes(a.company.version)&&Number.isInteger(book.best.show)&&book.best.show>0&&book.best.show<=100)
        state.jobs[n-1].showBest??=book.best.show;
      for (const t of state.jobs[n - 1].takes) {
        const motion = book.library[t.id];
        // Older graph lines have marks and a trace. Only the example plays.
        if (!motion && t.id!==state.jobs[n-1].take.id) continue;
        if (!validate(motion) || motion.job !== list[n - 1]) throw Error();
        if (n === 1) moon.unpack(motion);
        else roster.get(n)?.replay(motion, book.sets?.[t.id] ?? roster.get(n).sets(motion.seed, 1));
      }
    }
    if (a.screen === 'play') {
      if (!raw.scene || (raw.scene.mode && raw.scene.mode !== a.mode)) throw Error();
      if (a.job === 1 && a.mode === 'production') {
        a.set ??= raw.scene.set;
        if (!a.set || !!a.set.hard !== !!raw.scene.set?.hard || (a.set.hard && !mastered(state))) throw Error();
      }
      sim = state.kitchen && a.job === 1 && a.mode === 'learn' ? lesson(raw.scene) : job.create({
        seed: state.seed,
        set: a.set,
        pace: a.pace,
        ...raw.scene,
        mode: a.mode,
        inherit: inherit(a.job, a),
        checkpoint: raw.scene,
      });
    } else if (a.screen === 'replay') {
      // Pre-0.4 saves counted source samples, not presentation ticks.
      if (['0.1.0', '0.2.0', '0.3.0'].includes(a.company.version)) a.age = 0;
      if (!Number.isSafeInteger(a.age) || a.age < 0 || a.age >= (state.kitchen && a.job===1 && a.performer && !a.copied?.includes(1)?debutTicks:copyTicks)) throw Error();
      a.copy = role(a.job, a).library[state.jobs[a.job - 1].take?.id] ?? a.copy;
      sim = performanceCopy(job, a.copy, a.age, a.performer ?? state.jobs[a.job-1].student, !!state.kitchen && a.job===1 && !!a.performer && !a.copied?.includes(1));
    } else if (a.screen === 'result') {
      result = raw.result;
      if (
        !result?.parts ||
        result.mode !== a.mode ||
        !job.meta.parts.every((k) => Number.isFinite(result.parts[k]))
      )
        throw Error();
      if (result.take && (!validate(result.take) || result.take.job !== job.meta.id)) throw Error();
      if (result.take && a.job === 1) moon.unpack(result.take);
    }
    // An old paid card keeps its original total. Never reprice a receipt.
    if(![version,'0.44.4','0.44.3','0.44.2','0.44.1','0.44.0','0.43.1','0.43.0','0.42.0','0.41.0','0.40.1','0.40.0','0.39.2','0.39.1','0.39.0','0.38.0','0.37.1','0.37.0','0.36.1','0.36.0','0.35.0','0.34.0','0.33.0','0.32.0','0.31.0','0.30.0'].includes(a.company.version) && a.change?.lesson) a.change.legacy=true;
    migrate(a,state,raw.scene);
    restoreQueue(a,m=>m.kind==='story'?Object.hasOwn(W.chapters,m.id):
      m.kind==='moment'?Object.hasOwn(F.moments,m.id):
      m.kind==='unlock'?Object.hasOwn(cards,m.id):
      m.kind==='auto'?props.includes(m.id)&&Number.isInteger(m.tier):
      typeof m.line==='string' && m.line.length<512);
    if(atStart(state,a.job,a.terms)===state)delete a.terms;
    if (state.kitchen && a.mode==='learn' && a.job===1 && !state.completed && a.screen==='play') {
      a.mode='take'; a.set={tale:1}; a.pace=options.pace; sim=opening();
      a.fold=null;
    }
    // Close the interrupted set in the old economy before calculating
    // earnings since departure. Reloading the house can never pay it twice.
    const resumeShow=a.screen==='play' && a.mode==='production' && [version,'0.44.4','0.44.3','0.44.2','0.44.1','0.44.0','0.43.1','0.43.0','0.42.0','0.41.0','0.40.1','0.40.0','0.39.2','0.39.1','0.39.0','0.38.0','0.37.1','0.37.0'].includes(a.company.version);
    if (resumeShow) {
      if(a.section && (!validSection(state,a.section) || a.section.job!==a.job))throw Error();
      sim=a.section?oneSection(job,sim,a.section.index,true):runSet(a.job,sim,firstShow(role(a.job,a)));
      contract=a.showOffer;
      delete a.showOffer;
    } else if (a.screen==='play' && a.mode==='production') {
      if (sim.view().bank) sim.step({key:'bank'});
      const earned=sim.settle?.() ?? (sim.done()?sim.result():a.lastBank);
      const old=state.lifetime, prev=state.jobs[a.job-1].rehearsal.points;
      if (earned?.banked>0 && act(state,{type:'production',job:a.job,seconds:earned.seconds,
          creditedSeconds:earned.creditedSeconds,banked:earned.banked,debut:!!role(a.job,a).trained,streak:earned.streak,
          openingRate:a.openingRate,terms:a.terms,hard:a.job===1 && a.set?.hard===true})) {
        a.shows++;
        const book=role(a.job,a);
        book.n=Math.max(book.n,a.set?.n??0);
        const points=state.jobs[a.job-1].rehearsal.points-prev;
        book.best.production=Math.max(book.best.production,points);
        a.change={...a.change,burst:state.lifetime-old,points,waiting:a.waiting??0,
          before:a.openingRate,after:view(state).perSecond,factor:takeFactor(a.job,state.jobs[a.job-1].take)};
        awayEvents.push(['production',{job:a.job,banked:earned.banked,burst:state.lifetime-old,away:true}]);
      }
      a.settled=state.lifetime-old;
      // A banked performance belongs to the previous visit.
      a.screen='house';a.job=Math.min(a.job,state.completed);a.pause=true;a.fold=null;delete a.lastBank;
    }
    const resumePractice=a.screen==='play' && a.mode==='take' && a.waitForPress && !sim.done();
    const sectionCard=a.screen==='result' && a.mode==='production' && validSection(state,a.section) &&
      a.section.job===a.job && a.change && !result.take && result.attempts===1;
    if (!sectionCard && !resumeShow && !resumePractice && state.completed && a.unlocked.includes('copy') &&
        (a.screen==='result' || a.screen==='play')) {
      a.screen='house'; a.job=Math.min(a.job,state.completed);
      a.pause=true; a.teaching=false; a.fold=null;
      result=null;
    }
    a.news=Array.isArray(a.news)?a.news.filter(m=>m && (m.kind==='aid'?Object.hasOwn(aids,m.id):m.kind==='story' && Object.hasOwn(W.beats,m.id))):[];
    if(a.screen!=='house' || !Number.isInteger(a.previewPart) || a.previewPart!==state.completed+1 ||
       a.previewPart>companySize() || !a.unlocked.includes(list[a.previewPart-1]))delete a.previewPart;
    if(a.screen==='play' && a.job===1 && sim.view().grace){
      sim.view().grace=0;
      sim.view().regripped=true;
      a.waitForPress='lift';
    }
    if(!Array.isArray(a.lostHolds) || !a.lostHolds.every(k=>Number.isSafeInteger(k) && k>=0))
      delete a.lostHolds;
    if(a.section && (!validSection(state,a.section) || a.section.job!==a.job ||
        a.mode!=='production' || (!resumeShow && a.screen!=='result')))delete a.section;
    if(a.screen!=='play')delete a.waitForPress;
    h = a;
    if(!Array.isArray(h.autoLog))delete h.autoLog;
    else h.autoLog=h.autoLog.filter(x=>['tour','encore'].includes(x?.type)&&Number.isFinite(x.at)&&Number.isSafeInteger(x.gain)).slice(0,5);
    const migrated=h.company.version!==version;
    const legacy=![version,'0.44.4','0.44.3','0.44.2','0.44.1','0.44.0','0.43.1','0.43.0','0.42.0'].includes(h.company.version);
    s = h.company = configure(state);
    prepare(h);
    recoverHints(h,legacy);
    // Before the Book, the School scene was known by its unlock (class)
    // or only by schools already opened. A queued premiere is still owed.
    if(Array.isArray(h.chapters)){
      h.chapters=[...new Set(h.chapters.filter(id=>Object.hasOwn(W.chapters,id)))];
    }else{
      const reached={encore:s.encores,tour:s.tours,school:s.schools,open:s.jobs.some(j=>j.rehearsal.record)};
      h.chapters=Object.keys(W.chapters).filter(id=>
        (has(id) || has(canonical[id]) || reached[id]) &&
        !h.after.some(m=>m.kind==='story' && m.id===id));
    }
    if(Object.hasOwn(W.chapters,h.inScene) && !h.chapters.includes(h.inScene))h.chapters.push(h.inScene);
    if(migrated || labStage){
      const known=list.filter((id,i)=>i<s.completed || h.roles[i+1]?.trained || s.jobs[i].showBest);
      for(const k of ['encore','tour','school'])if(s[k+'s'])known.push(k);
      if(s.jobs.some(j=>j.rehearsal.openings))known.push('open');
      for(const id of known)if(Object.hasOwn(W.chapters,id)&&!h.chapters.includes(id))h.chapters.push(id);
      if(labStage)for(let i=1;i<=s.completed;i++)if(role(i).best.take)role(i).guidedShow=true;
    }
    delete h.inScene;
    delete h.watchPending;
    h.after=h.after.filter(m=>m.kind!=='story'||!h.chapters.includes(m.id));
    for(const j of s.jobs)if(j.job>1 && j.take && !j.student && !h.copied.includes(j.job))j.pending=true;
    delete h.example;
    for(const j of s.jobs)if(j.take)prune(role(j.job),j);
    adoptBest(s);
    delete h.firstDrop;
    migratePosition(h,view(s),companySize());
    syncPlaces();
    saved = true;
    watchSeconds=awayLimit(s);
    // Leave a restored show or result intact until the player returns.
    awayClock={paused:protectedTime()};
    if(document.hidden)hiddenAt=raw.at;
    else returnFrom(raw.at, loadedAt);
  } catch {
    h = fresh();
    s = h.company;
    sim = opening();
    result = null;
    saved = false;
  }
}
// A pending request stays dirty across a take and an idle callback that
// loses the race with Play. Only an interrupted, paused hand can be saved.
let pending=false, scheduled=false, savedAt=-120, nextSave=0, departed=false;
function checkpoint(){
  if(title)return;
  pending=true;
  scheduleSave();
}
function scheduleSave(){
  if(!pending || scheduled || (title && !saved) || performing() || bit || drill || document.hidden ||
      performance.now()<nextSave)return;
  scheduled=true;
  idle(saveWhenFree);
}
function saveWhenFree(deadline){
  scheduled=false;
  // Do not start a long encode at the tail of a busy frame. Visibility
  // changes and departures still flush the latest state synchronously.
  if(deadline&&!deadline.didTimeout&&deadline.timeRemaining()<4){
    scheduled=true;idle(saveWhenFree);return;
  }
  if(!pending || (title && !saved) || performing() || bit || drill || document.hidden ||
      performance.now()<nextSave)return;
  flushSave();
}
function snapshot(){
  const scene=!bit && h.screen==='play'?sim.checkpoint():null;
  return {
    run: bit ? {...h,screen:'house',pause:true} : scene && h.mode==='production' ? {...h,showOffer:contract} : h,
    scene,
    result: h.screen === 'result' ? result : null,
    at: hiddenAt ?? (title && saved ? loadedAt : Date.now()),
  };
}
function flushSave(){
  pending=false;
  nextSave=performance.now()+5000;
  mark('save');
  flushCompany();
  const file=snapshot();
  // A finished Show reopens in the theatre. The kept recording already
  // lives in the library. Discard its duplicate unselected candidate.
  if(file.result && (h.change?.guided || h.mode==='production' && has('copy')))file.result={...file.result,take:null};
  const ok=storage.save(file);
  end('save');
  storeFailed=!ok;
  show('alert', !ok && !protectedTime());
  if(!ok && atHouse()) for(const id of ['sale','bravo','banner','flourish','earlyReturn','discovery'])show(id,false);
  if (ok) savedAt=ticks;
  show('saved',false);
  hud('saveState',ok?W.savedNow:W.noSave);
}
function flushAway() {
  if (!running) return;
  for (const [name, data] of awayEvents) event(name, data);
  awayEvents = [];
}
// Every reset gets its own receipt, including two rules firing on one beat.
// Arrivals condense these receipts into a non-blocking line.
const receipts=[];
let awayEnd,awayWork;
let welcomeUntil=0, absence=0, watchSeconds=0, arrivalNote=[], arrivalAge=0;
function deferOrder(target,job){
  if(!blocked() && !sheet.open && !$('drawer').open && !$('returnChart').open && $('card').hidden && $('rigs').hidden &&
     !['encore','tour'].includes(target) && s.orders[target]?.when!=='peak' && !protectedTime() && !undo &&
     !h.after?.some(m=>resets.includes(m.kind)))return false;
  if(h.after?.some(m=>m.kind===target && m.id===(job??0)))return true;
  queue(h,target,job??0);
  checkpoint();
  return true;
}
// A peak starts a cancellable three-second notice. Keep the intent in the
// saved queue. The watch processes eligible repeats inside its paid interval.
const cancelOrder=$('cancelOrder');
let warning,remainingMs=0,observedAt;
function clearOrder(){
  warning=null;observedAt=undefined;
  cancelOrder.hidden=true;
}
function dropOrders(type){
  // A manual or higher reset can have spent the very same receipts.
  const spent=resets.slice(0,resets.indexOf(type)+1);
  if(type==='open')return;
  h.after=h.after?.filter(m=>!spent.includes(m.kind));
  if(spent.includes(warning?.kind))clearOrder();
}
cancelOrder.addEventListener('click',()=>{
  if(!warning)return;
  const target=warning.kind;
  decision({type:'order',target,when:'off'});
  h.after=h.after.filter(m=>m.kind!==target);
  clearOrder();checkpoint();
  if(atHouse())displayHouse();
});
function serviceOrders(now){
  const request=h.after?.find(m=>s.orders[m.kind]?.when==='peak' || ['encore','tour'].includes(m.kind));
  if(!request || queuedReplay || now-boot<2000 || !onFloor() ||
     [openingHold,allHold,...holds].some(c=>c.busy) ||
     !$('card').hidden || !$('rigs').hidden || blurred || title){
    if(warning)clearOrder();
    return;
  }
  if(warning!==request && s.orders[request.kind]?.when==='peak' && peakTarget(s)!==request.kind){
    h.after.splice(h.after.indexOf(request),1);
    clearOrder();checkpoint();return;
  }
  const parent=[cinema,chart,sheet,drawer].find(el=>el.open)??($('paper').hidden?$('theatre'):$('paper'));
  if(parent!==cancelOrder.parentNode)parent.appendChild?.(cancelOrder);
  if(warning!==request){
    warning=request;remainingMs=3000;observedAt=undefined;
    cancelOrder.hidden=false;
  }
  // Charge only time the player could actually use. A suspended tab,
  // long frame or open sheet cannot consume the last second unseen.
  const paused=blocked() || !!topSheet() || blurred || pressing.size || undo;
  if(!paused && observedAt!=null)remainingMs-=Math.max(0,now-observedAt);
  observedAt=paused?undefined:now;
  if(remainingMs>1e-6 || paused){
    ui.text(cancelOrder,F.cancelOrder(F.rungs[request.kind],Math.max(1,Math.ceil(remainingMs/1000))));
    return;
  }
  clearOrder();
  h.after.splice(h.after.indexOf(request),1);
  const logged=h.autoLog?.[0];
  if(applyOrder(s,request.kind,undefined,autoReset)){
    cancelHolds();
    h.pause=true;
    if(atHouse())displayHouse();
    else updateMeter(view(s));
    // One passing line. An unattended repeat never opens a receipt.
    const log=h.autoLog?.[0];
    if(log!==logged)inform(F.auto+F.dot+F.resetGain(log.type,log.gain));
    flushSave();return;
  }
  checkpoint();
}
function deliver({kind,id,line,to,tier}){
  if(resets.includes(kind)){
    if(applyOrder(s,kind,id||undefined,autoReset)){
      displayHouse();
      reportResets();
    }
  }else if(kind==='story')premiere(id);
  else if(kind==='moment'){
    beginMoment(id);
    inform(id==='auto'?F.moments.auto(autoSeconds(s)):F.moments[id],destinations[id]);
    audio.unfold(cards[id].weight);
    flushSave();
  }else if(kind==='unlock'){
    if(!has(id))rest(id,'house');
  }else if(kind==='auto'){
    audio.prop(id);
    inform(W.autoBought(W[id],tier,W.helpers[h.job-1]));
  }else inform(line,to);
  checkpoint();
}
let queuedReplay,backToBook=false;
function discharge(){
  const free=atHouse() && !room && !selected && !preview && !browsing && !blocked() &&
    !chart.open && !sheet.open && !undo && !dragging && !ovation && !drill &&
    ['sale','discovery','earlyReturn','alert'].every(id=>$(id).hidden);
  if(!free || drawer.open || !$('rigs').hidden || !$('card').hidden || document.hidden || blurred)return;
  const stageReady=performance.now()-boot>=10000 && !pressing.size && h.page==='stage' && (h.kitchenClock??0)-(h.lastMoment??-20*HZ)>=20*HZ;
  if(queuedReplay && stageReady){
    const id=queuedReplay;queuedReplay=null;
    h.lastMoment=h.kitchenClock??0;
    scenes.start(id,true);syncSheets();flushSave();return;
  }
  if(warning)return;
  const next=h.after?.[0];
  if(next && ['story','moment'].includes(next.kind) && (!stageReady || !quietSecond())){
    // Grant controls without opening a card. Their presentations stay queued.
    const index=h.after.findIndex(m=>m.kind==='unlock' && m.id!=='copy');
    if(index>=0)deliver(h.after.splice(index,1)[0]);
    return;
  }
  if(s.orders[h.after?.[0]?.kind]?.when==='peak' || ['encore','tour'].includes(h.after?.[0]?.kind))return;
  if(h.after?.length)show('flourish',false);
  release(h,free,deliver);
}
function autoReset(company,type,from,job,prior,away=false) {
  const q=resetQuote(prior,type,job??Math.min(prior.focus,prior.completed),false);
  dropOrders(type);
  if(type==='school'){
    syncPlaces();
    if(q)queue(h,'notice','class',{line:F.waitingClass(q.gain)});
  }
  if(!q)return;
  if(type==='encore' && q.after<=q.before)h.catchRate=q.before;
  // An unattended run must not stack blocking receipts.
  if(away || prior.orders[type]?.when==='peak')h.priceNote={prices:q.prices,target:type};
  else receipts.push({...q,auto:true});
  if(type==='encore'||type==='tour'){
    const at=away && awayEnd?awayEnd-1000*Math.max(0,awayWork-s.work):Date.now();
    h.autoLog=[{type,at,gain:q.gain},...(h.autoLog??[])].slice(0,5);
  }
  const data={type,auto:true,job:q.job,gain:q.gain};
  if(!running || document.hidden || hiddenAt!=null) awayEvents.push(['reset',{...data,away:true}]);
  else event('reset',data);
  undo=null;
}

let stockChanged=false;
function autoBuy(item,tier,cost) {
  stockChanged=true;

  if(undo?.item===item)expireUndo();
  // The levels and prices already refresh together. No full-screen toast
  // or sound for each item in a bulk buy.
  const data={item,tier,auto:true};
  if(!running || document.hidden || hiddenAt!=null)awayEvents.push(['purchase',{...data,away:true}]);
  else event('purchase',data);
}
const chart=$('returnChart');
function receiptTitle(q){
  const key=q.target;
  return W.resetResult(key==='school' && !s.schools?W.newClass:W.coins[prize[key]],short(q.gain),
    key==='school'?W.stageNames[q.job-1]+' '+W.factorLabel[key]:W.factorLabel[key],key==='encore'?1:Math.round(q.multiplier));
}
const helperName=job=>W.helpers[job-1].split(' ').at(-1);
const passageLabel=o=>W.passage.label(W.stageNames[o.job-1],o.index+1);
let invitationOpen,summaryNext;
function offerSection(o){
  const body=$('summaryBody'),copy=W.passage,who=helperName(o.job),cover=o.kind==='cover';
  invitationOpen=o;
  if(cover){
    hud('cameBack',copy.cover);
    body.replaceChildren(ui.heading(copy.sick(who)),ui.row(copy.stories[o.job-1],passageLabel(o)),
      ui.row(copy.invitation(who),copy.optional));
  }else{
    if(o.unlock)body.append(ui.heading(copy.newReview),ui.row(copy.reviewRule,''));
    body.append(ui.row(copy.weakest(who,W.stageNames[o.job-1],o.index+1,o.score),copy.practice));
  }
  const buttons=ui.nodes('div',null,'invitation');
  const accept=ui.button(copy.accept,()=>{
    if(invitationOpen!==o || !chart.open || !validSection(s,o))return;
    closeSummary();
    h.job=o.job;h.teaching=false;
    event('section',{kind:o.kind,job:o.job,index:o.index});
    play('production',false,o);
  },'accept');
  ui.flag(accept,'primary',cover);
  buttons.append(accept,ui.button(copy.decline,closeSummary,'decline'));
  body.append(buttons);
}
click('cover',()=>{
  if(!onFloor() || !s.cover)return;
  offerSection(s.cover);
  chart.dataset.watch='';
  chart.showModal();syncSheets();
  $('summaryBody').scrollTop=0;
});
function reportResets() {
  if(chart.open || blocked() || sheet.open || title || browsing || pointer!==null || undo ||
    !$('sale').hidden || !$('discovery').hidden || !$('earlyReturn').hidden)return;
  if(!receipts.length)return;
  if(room || !atHouse() || !$('card').hidden)return;
  const body=$('summaryBody');
  body.replaceChildren();
  const add=(tag,text)=>{
    const el=tag==='h3'?ui.heading(text):ui.row(text,'');body.append(el);return el;
  };
  hud('cameBack',F.resultTitles[receipts[0].target]??W.regained);
  chart.dataset.watch='';
  const school=receipts.some(q=>q.target==='school');
  for(const q of receipts.splice(0)){
    if(!q.target)continue;
    const k=q.target;
    if(q.prices)h.priceNote={prices:q.prices,target:k};
    const line=F.resetLine(k,ui.number(q.previous),ui.number(q.previous+q.gain),k==='open'?F.incomeGain(q.after/q.before):W.formatFactor(q.multiplier));
    add('h3',(q.auto?F.auto+F.dot:'')+line);
    add('p',W.chapters[k][1]);
    if(k==='school')add('p',F.waitingClass(q.gain));
    if(k==='tour')add('p',F.venuePay(s.venue==='square'?1.2:1));
    if(q.stars)add('p',W.stars(q.stars));
    if(!q.auto){
      if(!h.beats.includes(k))h.beats.push(k);
      if(k==='encore' && s.encores===1)add('p',F.bowRecord);
      if(k==='encore'){
        const review=bowReview(s);
        if(review)offerSection(review);
      }
    }
    if(ui.disclosure(h,k).numbers)for(const {label,text,rate} of tradeBars(q)){
      const bar=add('div',label+F.dot+text);
      ui.meter(bar,100*rate/Math.max(q.before,q.after,q.sameProps,1e-10)+'%');
    }
  }

  // Use the offer on the visible part. Manager and School have no goal
  // row, so use Stage there. Keep the quoted action until it is pressed.
  const v=view(s,false),n=h.page==='parts'?viewing():1;
  const task=houseGoal(v,n,school);
  summaryNext=ui.button(goalLine(v,n,task),button=>{
    if(!chart.open || button!==summaryNext)return;
    // Closing School can start the existing class practice immediately.
    if(task.places)assignHelpers(task.places);
    closeSummary();
    if(!task.places)followGoal(task);
  },'summaryNext');
  summaryNext.id='summaryNext';
  summaryNext.addEventListener('keydown',goalKey);
  ui.flag($('closeChart'),'primary',false);
  ui.flag(summaryNext,'primary',true);
  body.append(summaryNext);
  chart.showModal();syncSheets();
  summaryNext.focus({preventScroll:true});
  body.scrollTop=0;
}
function closeSummary(){
  summaryNext=null;
  ui.flag($('closeChart'),'primary',true);
  if(invitationOpen){
    if(invitationOpen.kind==='cover'){delete s.cover;show('cover',false);}
    invitationOpen=null;
    checkpoint();
  }
  chart.close();syncSheets();
  if(h.teaching && atHouse())return play('take');
  if(h.fold?.phase==='read' && !blocked())speak();
}
$('closeChart').addEventListener('click',closeSummary);
chart.addEventListener('cancel',e=>{e.preventDefault();closeSummary();});
// Resolve the backlog before showing the house. One unlock may expose
// another (e.g. Pupils before Lamp). No purchase or reset is made here.
function arrive(){
  if(protectedTime())return;
  if(h.screen==='house'){
    if(h.fold){
      reveal(h.fold.id);
      h.fold=null;
      delete h.weave;
      hidePaper();
    }
    h.pause=false;
    delete h.firstDrop;
    const v=view(s);
    if(has('copy')){
      for(;;){
        const due=waiting(h,v,companySize(),simpleHouse());
        if(!due.length)break;
        for(const id of due)reveal(id);
      }
    }
  }

  receipts.length=0;
}
function welcome() {
  const credit=Math.floor(awayGross);
  const repeats=W.awayRepeats(awayRepeats);
  const paid=watchSeconds && (gapPaid>=60 || repeats) && has('counter') && (credit || awayLevels || gapPaid>=watchSeconds);
  const summary=paid ? [W.creditedAway(credit,Math.floor(gapPaid/60),awayLevels,awaySpent),repeats].filter(Boolean).join('\n') :
    !watchSeconds && absence>=300 && has('copy') ? W.leaving : '';
  if(paid)h.lastWatch=summary;
  if(protectedTime()){if(summary)queue(h,'notice','return',{line:summary});return;}
  show('earlyReturn',!!summary);
  hud('earlyReturn',summary);
  $('earlyReturn').dataset.credit=paid?String(credit):'';
  welcomeUntil=ticks+420;
}
function returnFrom(at, until = Date.now()) {
  absence+=Math.max(0,(until-at)/1000);
  const seconds = (until-at)/1000;
  const coverage=Math.max(0,watchSeconds-gapPaid);
  const n = s.work;
  away = watchSeconds ? returnLine(view(s), awayTells, companySize(), h) : '';
  if (!s.completed || !(seconds > 0) || seconds > 1e9) return;
  // Count complete Moon loops at the departing hand's recorded pace,
  // including the hand-off, the pupil's lag and the falling moon.
  const take=selectedTake(1),student=s.jobs[0].student;
  const tape=take && moon.replay(take,undefined,{motor:student?perform(student,take):undefined});
  const loop=tape && HANDOFF+tape.view().copy.path.length-1+DROP;
  gapPaid+=Math.min(coverage,seconds);
  const wallet=s.echoes,funds=s.lifetime;
  awayEnd=at+Math.min(seconds,coverage)*1000;awayWork=s.work+Math.min(seconds,coverage);
  offline(s,seconds,(...args)=>{awayLevels++;awaySpent+=args[2];autoBuy(...args);},(company,k,from,job,prior)=>{
    if(k==='encore'||k==='tour'){
      const item=awayRepeats[k]??={count:0,gain:0};
      item.count++;
      const unit=k==='encore'?'applause':'bookings';
      item.gain+=company[unit]-prior[unit];
    }
    autoReset(company,k,from,job,prior,true);
  },deferOrder,coverage,awayClock);
  awayGross+=s.lifetime-funds;
  awayNet+=s.echoes-wallet;
  flushAway();
  if (loop) awayTells+=(s.work-n)*HZ/loop;
  const reset=Math.round(awayGross-awaySpent-awayNet);
  away = watchSeconds ? returnLine(view(s),awayTells,companySize(),h) : '';
  if (has('counter') && awayGross>=1) away+='\n'+W.awayLedger(compact(awayGross),compact(awaySpent),
    (awayNet<0?'−':'+')+compact(Math.abs(awayNet)),reset?compact(reset):'');
}
function hasThread() { return has('thread'); }
let awayRepeats={},awayTells=0,awayGross=0,awayNet=0,awaySpent=0,awayLevels=0;
const restored=storage.load(file);
if(labStage && restored && !restored.at)restored.at=loadedAt;
recover(restored);
if(h.after?.some(m=>m.kind==='story'))warmArt();
if(saved && has(list[s.job-1]))anticipate(s.job);
hud('saved', W.saved);
document.title = W.title;
for (const id of [
  'homeNow',
  'place',
  'back',
  'fallback',
  'restart',
  'fresh',
  'leave',

])
  hud(id, W[id]);
$('pauseTake').setAttribute('aria-label',W.pauseTake);
hud('options', W.settings);

for (const id of ['skip','skipSpot']) hud(id,W.skip);

ui.mount($,stripIds);
ui.text($('restart'),F.restartHold);
for(const k of ['fromMark','toMark'])hud(k,W[k]);

hud('was',W.bitBefore);
hud('nowHand',W.bitAfter);
hud('finishBit',W.goHome);
$('spot').setAttribute('aria-label',W.spot);
for(const id of props) $(id).setAttribute('aria-label',W[id]);
hud('lead', W.titleLead);
hud('last', W.titleLast);
hud('begin',saved ? W.resume : W.frame.first);
detail('begin',saved?W.details.begin:W.frame.hint);
hud('settingsWord',W.settings);

if(!saved)hud('place',W.beats.moon.join(' '));
hud('version', W.build(version));
hud('settingsBuild',W.build(version));

hud('retry', W.again);
hud('alert', W.storage);
show('fresh', saved);
$('settings').setAttribute('aria-label', W.settings);
stage.setAttribute('aria-label', W.stage);
stage.setAttribute('role', 'application');
playZoom({ surface: '#stage:not([data-scene=house])' });
let loopHeld=false;
const keyTip=keyBoard(stage,()=>W.keyLine(h.job,drill?loopHeld:pointer!==null,drill,!drill && h.job===6 && g?.phase==='place'));
const clipBoard=$('passage');
clipBoard.classList.add('kit-key-board');
const clipKeys=()=>keyTip.el.classList.toggle('on',keyFocus(clipBoard));
clipBoard.addEventListener('focus',()=>requestAnimationFrame(clipKeys));
clipBoard.addEventListener('blur',()=>keyTip.el.classList.toggle('on',false));
$('passage').setAttribute('aria-label',W.practise);
$('passage').setAttribute('role','application');
$('passage').tabIndex=-1;$('passage').inert=true;
for(const board of [stage,$('passage')])board.addEventListener('blur',()=>keys.clear());
function boardFocus(){
  if(keyboard && !blocked() && !topSheet()){
    stage.focus?.({preventScroll:true});
    keyTip.el.classList.toggle('on',true);
  }
}
function syncHand(){
  const held=drill?loop.latched:pointer!==null;
  if(drill)loopHeld=held;
  keyTip.update();
  if(drill)ui.attr(clipBoard,'aria-description',keyTip.el.textContent);
  show('nudges',options.tapHold==='on' && (performing() || drill) && !labAssist);
  hud('latch',W.latched[+held]);
  ui.attr($('latch'),'aria-pressed',String(held));
}
// Finish before the kit parks a partial trace on visibilitychange. It
// enqueues synchronously, even when the tab closes before compression.
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){observedAt=undefined;endRun('leave');}
  else if(!title)startRun();
},true);
const notice=$('notice');
let resumedNotice=saved;
if(saved)$('theatre').append(notice);
rec.notice(notice);
rec.toggle($('recording'));

function surface() {
  if (title) return saved && hasThread() ? house : roster.get(1);
  if (h.screen === 'replay' && h.job !== 1) return duet;
  if (['house', 'result'].includes(h.screen)) return house;
  return current();
}
function install() {
  renderer?.dispose();
  renderer = null;
  canvas = document.createElement('canvas');

  mounted = surface();
  houseMode = mounted === house;
  (houseMode && atHouse()?$('film'):stage).replaceChildren(canvas);
  // A missing job view is local. A lost context disables that look for
  // this visit. Neither failure changes the player's saved preference.
  activeLook = !lightAvailable && options.look==='c' ? 'a' : mounted === duet ? options.look :
    options.look === failedLook || (options.look === 'c' && !houseMode && !mounted.mountC)
      ? 'a'
      : options.look;
  show('fallback', activeLook !== options.look && (options.look!=='c'||lightAvailable));
  canvas.dataset.look = activeLook;
  const config = { ...options, look: activeLook, cast, sound: audio };
  if (houseMode) houseOptions = config;
  try {
    renderer = houseMode || mounted === duet ? mounted(canvas, config) : mounted.mount(canvas, config);
  } catch (error) {
    fallback(error);
  }
}
function fallback(error) {
  if (activeLook === 'a') throw error;
  failedLook = activeLook;
  install();
}
function resizeView() {
  try {
    if (renderer.resize() === false && activeLook !== 'a') fallback();
  } catch (error) {
    fallback(error);
  }
}
const redraw = ui.settingsRows($('choices'),prefs,id=>{
    if(id==='pace')ui.notice($('paceHint'),W.nextPace);
    options = readOptions();

    if (id === 'motion' || id === 'handed') {
      stage.dataset.movement=options.motion;

      install();
    }
    if (id === 'sound') audio.stop();
    if (h.screen === 'house' && !title) displayHouse();
    updateMeter(view(s));
    draw();
});
system.addEventListener('change', () => {
  options = readOptions();
  redraw();
  updateMeter(view(s));
  stage.dataset.movement=options.motion;

  install();
  draw();
});
// No geometry reads while animating. The stage and film have distinct
// boxes. Re-measure on a resize or a transition that replaces a surface.
const bounds={width:1,height:1,screenW:1,screenH:1};
function measureStage(){
  bounds.width=stage.clientWidth||1;
  bounds.height=stage.clientHeight||1;
  bounds.screenW=window.innerWidth||bounds.width;
  bounds.screenH=window.innerHeight||bounds.height;
  bounds.rect=stage.getBoundingClientRect?.();
  bounds.picture=canvas?.getBoundingClientRect?.();
  measureHint();
}
function measureHint(){
  bounds.hint=null;
  if(!tutor || atHouse())return;
  const target=(tutor==='go'||tutor==='begin'?$(tutor):stage);
  bounds.hint=target.getBoundingClientRect?.();
  if(bounds.hint)bounds.edge=freeEdge(bounds.hint,bounds.screenW,bounds.screenH,labelBoxes());
}
// Browser chrome changes the visible height before some engines refresh
// dvh. Leave pinch zoom alone, including the player's pan position.
function fitViewport(){
  const vp=window.visualViewport;
  if(!vp)return;
  ui.css(document.documentElement??$('theatre'),'--visible',vp.scale===1?vp.height+'px':'100dvh');
}
window.visualViewport?.addEventListener('resize',fitViewport);
fitViewport();
if(globalThis.ResizeObserver)new ResizeObserver(measureStage).observe(stage);
addEventListener('resize', () => {
  if (atHouse()) arrange(true);
  resizeView();

  measureSlip();
  if (!reading()) draw();
  paper?.resize();
});
function measureSlip() {
  measureStage();
  const rect = $('card').hidden ? null : $('card').getBoundingClientRect?.();
  const above=0;
  slip = rect && { width: rect.width, left: rect.left, right: rect.right,
    top: rect.top - above - (stage.getBoundingClientRect?.().top ?? 0) };
}
function visibleStage(){
  return !document.hidden && !sheet.open && !drawer.open && !blocked() &&
    !drill && (title || $('card').hidden) && (!atHouse() || (!$('landing').hidden && $('rigs').hidden));
}
function draw() {
  if (!visibleStage()) return;
  try {
    if (paint() !== false || activeLook === 'a') return;
  } catch (error) {
    if (activeLook === 'a') throw error;
  }
  fallback();
  paint();
}
function paint() {
  if(!$('card').hidden && !title)return;
  // Animate the light between the 60 Hz samples used for scoring.
  const time = (h.waitForPress && performing()?frozenAt:ticks + Math.max(0, debt) / 1000) / HZ;
  const tutorScene=coach??example;
  const scene=tutorScene?.view()??g;
  const frame=scene.phase==='drop'?scene.current?.path?.length-1+scene.t:scene.t;
  const dt=h.job===1 && !title && h.screen==='play' && (scene.phase==='hold'||scene.phase==='drop')?
    frame-scene.set.knocks[knocksSoFar(scene.set,frame)-1]:Infinity;
  ui.write(stage.style,'translate',h.mode!=='production' && options.motion==='full' && dt<21?
    (Math.sin(1.3*dt)*4*(1-dt/21))+'px '+(Math.cos(.88*dt)*3*(1-dt/21))+'px':'');
  ui.data(stage,'example','');
  if (bit?.done()) return drawPair();
  if (mounted === duet) return renderer.draw(g, current(), h.age, sim.original?.());
  if (!houseMode) present();
  if (!$('handle').hidden && !title && h.screen==='play' && h.job>1)
    drawGrip($('handle'),bounds,current(),scene,pointer!==null,point);
  if(tutorScene && !title && h.screen==='play'){
    const pose=tutorScene.view();
    if(h.job===8)ui.data(stage,'tap',tutorScene.stage!=='show' && pose.ready?String(pose.offer.loop):'');
    return renderer.draw({...pose,host:true,focus:true,simple:true,demonstrating:tutorScene.stage==='show'},time,slip);
  }
  if (houseMode) {
    spool.plan = atHouse() && plan;
    spool.reels = !spool.plan && has('reels') && jobState().takes.length>1;
    spool.glow = glow;
    spool.bow = ovation?.age;
    spool.student = jobState(ghostJob).student;
    spool.original = selectedTake(ghostJob);
    spool.job = ghostJob;
    spool.thumb = atHouse() && h.previewPart && spool.invite || roster.get(ghostJob).thumb;
    spool.tape = ghostTape;
    spool.ghostAge = ghostAge;
    spool.heard = heard;
    spool.active = h.job;
    spool.available = Math.min(companySize(),has('bite') ? 3 : has('bird') ? 2 : 1);
    spool.visitors = s.listeners ?? visitors(h);
    spool.sharp = has('sharp');
    spool.crowd = has('crowd');
    spool.longWick = has('longWick');
    spool.wide = has('wide');
    spool.pupils = has('pupils');
    spool.litRig = highlighted;
    spool.preview=null;
    return renderer.draw(s, ghost.view(), time, houseOptions, moment, age, dragging, spool);
  }
  if (!title && h.job > 1 && h.mode === 'learn') {
    const pose = demo?.sim.view() ?? g;
    if(h.job===8)ui.data(stage,'tap',demo || !g.ready?'':String(g.offer.loop));
    return renderer.draw({ ...pose, host:true, focus:true, demonstrating:!!demo },time,slip);
  }
  const live = !title && h.job > 1 && h.screen === 'play' && traces.length;
  const pose = live ? { ...g, thread: { links: traces, age: h.intro } } : g;
  return renderer.draw(title ? { ...g, title: true } : h.job>1 && h.screen==='play'?{...pose,host:true}:pose, time, slip);
}
function reveal(name) {
  if (h.unlocked.includes(name)) return;
  h.unlocked.push(name);
  anticipate(list.indexOf(name)+1);
  if(['forecast','tourChoice','class'].includes(name))reveal({forecast:'encore',tourChoice:'tour',class:'specialty'}[name]);
  const story=({forecast:'encore',tourChoice:'tour',class:'school',open:'open'})[name] ??
    (name!=='moon' && list.includes(name)?name:null);
  if(story && W.chapters[story] && !h.chapters.includes(story)){warmArt();queue(h,'story',story);}
  stage.dataset.met=h.unlocked.join(' ');
  if(Object.hasOwn(F.moments,name))queue(h,'moment',name);
}
function banners(){
  if(atHouse() && !room && !blocked() && h.after?.length)discharge();
}
function grant(id) {
  if (!id || has(id)) return;
  if(performing()){queue(h,'unlock',id);return;}
  reveal(id);
  if (id==='opening' || id==='ending') endRun(id);
  checkpoint();
}
// Persist the exact side of the paper. An acknowledged card can resume at
// its gesture, but can never return to the front of the book.
function speak() {
  if(chart.open)return;
  const id=h.fold.id;
  pages().read(h);
  if(id==='windows'||id==='school'){
    show('turn',true);
    hud('turn',startText(id==='windows'?'production':'take'));
  }
  audio.cancel();
  audio.unfold(cards[id].weight,id.startsWith('face')?Number(id.slice(4)):0);
  wake();
}
function rest(id,reason) {
  if (!id || has(id) || h.fold || blocked() || sheet.open) return false;
  if(protectedTime()){queue(h,'unlock',id);return false;}
  if (!cards[id]) throw Error('Unknown unlock '+id);
  // Controls get their labels immediately. Only the first handoff needs
  // a gesture on a separate sheet. Story premieres share its play clock.
  if(id!=='copy'){
    grant(id);
    return false;
  }
  beginMoment(id);
  h.pause=false;
  h.rest++;
  h.fold={id,reason,phase:'read',ticket:selected};
  speak();
  checkpoint();
  return true;
}
function carried(n) {
  const all=[];
  for(let i=1;i<=Math.min(n,s.completed);i++) if (selectedTake(i))
    all.push(...edges(roster.get(i),selectedTake(i),jobState(i).take.id,jobState(i).student?.flourishes).filter(e=>e.target===n));
  return all;
}
// A preview can point one job beyond the last signed hand. Capture the
// selection before leaving Parts and keep it across lazy module loading.
function enterRig(n,mode) {
  if(!roster.has(n)){
    const run=h, page=h.page, target=viewing();
    const stillHere=()=>h===run && h.page===page && (onFloor() || h.screen==='result') && viewing()===target && $('rigs').hidden;
    ensureJob(n).then(()=>{
      if(stillHere())enterRig(n,mode);
    },()=>{if(stillHere())plain('climb',F.retryLoad+F.more);});
    return;
  }
  if(!view(s,false).jobs[n-1]?.playable)return;
  if(mode){
    h.job=n;
    delete h.previewPart;
    if(mode!=='production'||!rest('windows','curtain'))play(mode);
    return;
  }
  for (const link of carried(n)) {
    const id=linkId(link);
    if (!has(id)) grant(id);
  }
  delete h.weave;
  const beat=list[n-1];
  if(h.news?.some(m=>m.kind==='story' && m.id===beat)){
    if(!h.beats.includes(beat))h.beats.push(beat);
    h.news=h.news.filter(m=>m.kind!=='story'||m.id!==beat);
  }
  h.chosenPart=h.job=n;
  delete h.previewPart;
  delete h.newPart;
  play(n===1||role(n).trained||jobState(n).take||jobState(n).showBest?'take':'learn');
}
function pointOut() {
  const id=h.fold.id;
  const link=id.includes('_') && carried(h.weave??h.job).find(e=>linkId(e)===id);
  const source=link && {link,job:roster.get(link.origin),take:selectedTake(link.origin)};
  pages().use(h,visitors(h),source);
  wake();
}
const previews={forecast:'encore',tourChoice:'tour',class:'school',open:'open',
  hard:'challenge',trick:'trick',retake:'retake',buyer:'auto',auto:'auto'};

function completePaper() {
  const {id}=h.fold;
  h.fold=null;
  hidePaper();
  if (!title) checkpoint();
  wake();
  // Inspect an offer before committing to the attempt, purchase or reset.
  if (previews[id] || list.includes(id)) {
    highlighted=id;
    if (!resets.includes(moment)) cue('inspect');
    audio.paper();
    if (id==='retake') playGhost();
    if (id==='auto') audio.prop('wicks');
    guideControl(previews[id]??id);
    displayHouse();
    return;
  }
  if (id==='thread') {
    if (!$('threadButton').hidden) $('threadButton').click();
    else displayHouse();
    return;
  }
  if (id.includes('_') && h.weave) return enterRig(h.weave);
  if (id.startsWith('face') || ['groups','crowd'].includes(id)) {
    glow={n:visitors(h),age:0,group:id==='groups'};
    audio.retell(visitors(h));
    draw();
  } else if (['counter','flow'].includes(id)) {
    if(id==='flow') updateMeter(view(s));
    audio.retell(h.counted);
    glow={n:h.counted,age:0};
    $('meter').dataset.beat=options.motion==='full'?'1':'';
  } else if (id==='copy') audio.knock(true);
  else if (id==='reels' || id==='factor') {playGhost();cue('look');highlighted='nell';displayHouse();}
  else if (atHouse()) displayHouse();
  else if (id==='opening') {cue('open');endRun('opening');}
  else if (id==='ending') endRun('ending');
  else if (id==='longWick') audio.prop('wicks');
  else if (id==='wide') audio.prop('cloth');
  else audio.note(2);
}
$('spot').addEventListener('click',()=>{
  if (!blocked() || reading() || h.fold?.phase!=='use') return;
  completePaper();
});
$('unfold').addEventListener('click',()=>{
  if(!reading() || h.fold?.phase!=='read') return;
  const {id}=h.fold;
  audio.start();
  audio.paper();
  if (title) audio.unfold(cards[id].weight);
  hidePaper();
  reveal(id);
  h.fold.phase='use';
  if (id==='counter') echoSound();
  if (id==='settings') { h.fold=null; return openSheet(); }
  if (id==='windows') {
    h.fold=null;
    guideControl('windows');
    play('production');
    return;
  }
  if (id==='school') {
    h.fold=null;
    guideControl('school');
    h.teaching=!quietPart(h.job);
    if(h.teaching)play('take');
    else {showScreen();draw();checkpoint();}
    return;
  }
  if (id==='order') cue('order');
  h.fold=null;

  if (id==='opening'||id==='ending') endRun(id);
  if (id.includes('_') && h.weave) return enterRig(h.weave);
  showScreen();
  draw();
  checkpoint();
});
$('skipSpot').addEventListener('click',()=>{
  if (!blocked() || $('skipSpot').hidden || h.fold?.phase!=='use') return;
  const n=h.weave;
  h.fold=null;
  hidePaper();
  if (n) enterRig(n);
  else showScreen();
  checkpoint();
});
function cue(name) {
  moment = name;
  $('house').dataset.scene = name;
  age = 0;
}
function decision(a) {
  startRun();
  if (a.type==='buy') $('sale').dataset.cost=String(view(s).shop[a.item].price);
  if (!act(s, a)) return false;
  if (resets.includes(a.type)) {
    undo=null;dropOrders(a.type);
    h.manual[a.type]++;
    if(a.type==='open'){
      h.manualOpen[a.job]++;
      if(h.manualOpen[a.job]===3)h.lessonsSeen=h.lessonsSeen.filter(id=>id!=='repeatopen');
    }
    delete h.declined[a.type];
    adoptBest(s);
    event('reset', { ...a, tier: a.type === 'open' ? jobState(a.job).rehearsal.record : s[a.type + 's'] });
    cue(a.type);
    audio.knock(true);
  } else if (a.type === 'buy' || a.type === 'license') {
    if(a.type==='buy' && !a.bulk)h.buys++;
    tickHand();
    event('purchase', { item: a.item, tier: s.gear[a.item], type: a.type });
    audio.note(props.indexOf(a.item) + 1);
  } else event(a.type, { ...a });
  return true;
}
function jobProgress() {
  if (title || h.screen !== 'play' || sim.done()) return 0;
  if (openingMoon() && g.phase!=='drop')return clamp(g.t/moonSections(g,sim.first).end);
  if(h.section)return 0;
  if (h.mode==='production') return 1 - leftInShow()/(sim.first?2:sections(h.job));
  if (h.job === 1) {
    if (g.phase === 'drop') return 1;
    if (h.mode === 'learn')
      return g.step ? 0.5 + 0.5 * clamp(g.t / g.set.third) : 0.5 * clamp(g.t / g.set.first);
    return clamp(g.t / g.set.third);
  }
  if (g.p?.span) return (g.i + clamp(g.t / g.p.span)) / g.count;
  if (h.job === 5) return (g.i + clamp((g.tickCount - g.start) / (g.end - g.start))) / g.count;
  if (g.f?.span) return (g.i + clamp(g.t / g.f.span)) / g.count;
  if (g.d?.end) return (g.index + clamp(g.t / g.d.end)) / g.count;
  return g.count && Number.isFinite(g.i) ? clamp(g.i / g.count) : 0;
}

let restNumber=0;
const features=new Set(['trick','buyer','orders','tourChoice','class','open','seats','factor','reels','compare','hard']);
const roomForFeature=()=>!s.kitchen || (h.kitchenClock??0) - (h.featureAt??-3600)>=3600;
function featured(id) {
  if (!s.kitchen) return;
  h.featureAt=h.kitchenClock??0;
  stage.dataset.feature=id;
  stage.dataset.featureAt=String(h.featureAt);
}
function progress(v) {
  if(v.completed===6 && v.invitations===8 && !has('answer') && v.jobs[6].playable) h.pause=true;
  if (!has('copy') || !h.pause || h.screen!=='house' || selected || preview || browsing || sheet.open ||
      blocked() || h.fold || h.firstDrop || title || dragging || room) return;
  if (h.orderOffered !== undefined && h.shows > h.orderOffered + 1) h.deferred = true;
  if (has('orders') && v.forecasts.school.canReset) h.orderOffered ??= h.shows;
  h.pause=false; restNumber++;
  const due=waiting(h,v,companySize(),simpleHouse());
  for (const id of due) {
    if (rest(id,'house'))return;
  }
  if (s.kitchen && s.encores && !h.retryOffer && h.job===1 && has('compare') && roomForFeature() && !quietPart(1)) {
    featured('retryOffer');
    h.retryOffer=true;
    const goal=Math.min(100,moonScore(jobState().take.parts)+4);
    inform(W.retryOffer(goal),'practice');
  }
  if (s.kitchen) rest(incidental(h),'house');
}
const hardMode = () => has('hard') && h.job === 1 && mastered(s);
function sampleWork(job=h.job,hard=hardMode()){
  if(first())return {lesson:true,usual:usualScore(s)};
  // Only scored, completed shows enter showBest. Guided fees, practices
  // and the last three samples cannot stand in for a personal best.
  const best=jobState(job).showBest;
  return {...showWork(job,best),fair:!best,hard:job===1 && hard};
}
// Personal earnings only. A Show samples this part; Practice quotes a
// perfect run at today's rate. Actual helpers are counted separately.
function estimate(mode,job=h.job,hard=job===1 && has('hard') && mastered(s)){
  if(mode==='take'){
    const seconds=practiceSeconds[job-1];
    return {seconds,bonus:practiceQuote(s,seconds,1).bonus};
  }
  const work=sampleWork(job,hard);
  return {work,seconds:work.seconds??78,bonus:showQuote(s,work).bonus};
}
function propQuote(item,count=1){
  return purchaseQuote(s,item,count,sampleWork());
}
function startText(mode,job=h.job,part=false,retry=false){
  if(mode==='take' && first())return W.again;
  const amount=has('counter') && (mode==='production'?!firstShow(role(job))&&ui.disclosure(h,'show').numbers:ui.disclosure(h,'practice').numbers) && ['production','take'].includes(mode)
    ? estimate(mode,job).bonus : null;
  return startLabel(mode,job,amount,part,retry);
}
function detail(id,line){
  const b=$(id);
  b.dataset.detail=line||'';
  b.setAttribute('aria-label',[b.textContent,line].filter(Boolean).join(' · '));
}

const drawer=$('drawer');
function atHouse(){return !title && h.screen==='house';}
const onFloor=()=>atHouse()&&!blocked()&&!sheet.open&&!chart.open&&!drawer.open&&!drill&&!document.hidden;
const viewing=()=>h.previewPart||h.job;
let offers=[],partCard=0,ovation,handUntil=0,ladder={},nextTask;
ui.mountLadder($,orderRung);
const confirmHold=(button,action)=>holdToCommit(button,action,()=>options.tapHold==='on',F.confirmAgain,labAssist,F.keepHolding);
const holds=Object.keys(ui.resetButtons).map(id=>confirmHold($(id),()=>commit(id)));
const cancelTravel=installTravel($('middle'),()=>onFloor()&&$('rigs').hidden,move,()=>options.motion==='reduced');
const allHold=confirmHold($('openAll'),openReady);
function openReady(){
  if(!onFloor() || !has('open'))return;
  flushCompany();
  const batch=openings(s);
  if(!batch.jobs.length || !batch.affordable)return;
  const before=rate(s),stars=s.stars,previous=s.jobs.reduce((sum,j)=>sum+j.rehearsal.record,0);
  for(const job of batch.jobs)decision({type:'open',job});
  reveal('opening');endRun('opening');displayHouse();
  confirmReset({target:'open',gain:batch.gain,previous,before,after:rate(s),sameProps:rate(s),stars:s.stars-stars,multiplier:batch.ratio});
  flushSave();
}
const openingHold=confirmHold($('open'),()=>openNight());
let pickerHolds=[];
const cancelHolds=(except)=>{
  for(const hold of [...holds,openingHold,allHold,restartHold,...pickerHolds])if(hold.button!==except)hold.cancel();
};
for(const name of ['blur','resize'])addEventListener(name,()=>cancelHolds());
document.addEventListener('visibilitychange',()=>cancelHolds());
addEventListener('pointerdown',e=>cancelHolds(e.target),true);
const plain=(id,value)=>ui.text($(id),value);
const route=()=>itinerary(s,companySize());
function setPage(page,n,method='link'){
  flushCompany();
  if(!atHouse() || !route().includes(page))return;
  if(n && (n<2 || n>companySize() || !view(s).jobs[n-1]?.playable))return;
  if(drawer.open)closeRoom(false);
  cancelHolds();
  h.page=page;
  clearSpotlight();
  ui.data($('openingRow'),'current','');
  delete h.moonOpening;
  if(n)h.partsJob=n;
  migratePosition(h,view(s),companySize());
  $('rigs').hidden=true;syncSheets();
  show('middle',true);
  $('middle').scrollTop=0;
  show('sale',false);show('earlyReturn',false);
  playGhost();displayHouse();draw();
  $('marks').querySelector?.('[aria-current=page]')?.scrollIntoView({inline:'nearest',block:'nearest'});
  audio.paper();
  event('navigate',{method,page,part:viewing()});
  checkpoint();
}
function move(dir,method){
  if(!onFloor())return;
  const target=adjacent(route(),h.page,dir,false);
  if(!target)return;
  setPage(target,0,method);
  if(options.motion==='full')$('middle').animate?.([{transform:'translateX('+dir*12+'%)',opacity:.55},{transform:'none',opacity:1}],{duration:175,easing:'ease-out'});
}
let nextControl;
function clearSpotlight(){
  if(nextControl)ui.data(nextControl,'next','');
  nextControl=null;
}
function spotlight(el){
  clearSpotlight();
  if(!el)return;
  nextControl=el;
  ui.data(el,'next','yes');
  focusRow(el);
}
function focusRow(el){
  el?.scrollIntoView?.({block:'nearest'});
  el?.focus?.({preventScroll:true});
}
function invitation(n){
  const art=document.createElement('canvas');
  actSign(art,n-1);
  return (c,{x,y,w,h})=>{
    const size=Math.min(w,h)*.78;
    c.drawImage(art,x+(w-size)/2,y+(h-size)/2,size,size);
  };
}
function arrange(){
  if(!atHouse())return;
  const film=$('film');
  if(canvas && houseMode && canvas.parentNode!==film && film.replaceChildren)film.replaceChildren(canvas);
  const w=film.clientWidth,height=film.clientHeight;
  if(!w||!height)return;
  if(!plan || w!==plan.w || height!==plan.h){
    plan={w,h:height,deck:height*.81,top:height*.13};
    if(renderer && houseMode)resizeView();
  }
}
if(globalThis.ResizeObserver)new ResizeObserver(arrange).observe($('film'));
function updateMeter(v){
  const active=atHouse(),result=!$('card').hidden;
  const frame=active || title || result || h.screen==='replay';
  show('wallet',frame);
  show('travel',frame);
  show('settings',frame || h.screen==='replay');
  show('counter',false);show('progress',false);show('thread',false);show('threadButton',false);
  ui.data($('theatre'),'frame',title?'title':active?'home':result?'result':'');
  if(!frame)return;
  if(v.stars && !has('stars'))reveal('stars');
  ui.header($,v,h,entry=>openDrawer('library',entry));
  if(active || result){
    ladder={};
    const verdict=advice(s);
    for(const id of ['encore','tour','school']){
      if(!has(canonical[id]) && !v.forecasts[id].canReset)continue;
      ladder[id]=ui.rungState(s,v,id,Math.min(v.completed,h.job),verdict,h);
    }
  }else ladder={};
  offers=active || result?gains(s,v.encores || h.buys>=5,has('open')):[];
  if(result)recommendResult(v);
  ui.footer($,v,h,companySize(),!title && h.screen!=='replay',ladder,id=>{
    if(!$('card').hidden && s.completed)home();
    if(atHouse())setPage(id,0,'mark');
  },offers);
  if(!title && h.screen==='replay'){
    for(const id of ['wallet','curtain','library','stars'])show(id,false);
    ui.data($('theatre'),'frame','replay');
  }
  ui.data($('theatre'),'page',h.page??'stage');
  if(drawer.open && room==='stars')ui.syncStars($,v,h);
  if(!active)return;
  if(drawer.open && room==='curtain')drawLadder(v);
}
function newest(v){
  return v.jobs.findLast(j=>j.job<=companySize() && j.playable && has(j.id))?.job??1;
}
function quietPart(n){
  const j=jobState(n);
  return n<s.job && settled(j) && visitGain(j)<=15;
}
function showTask(v,part){
  const j=v.jobs[part-1],quote=estimate('production',part);
  const minutes=Math.floor(Math.ceil(quote.bonus)/v.perSecond/60);
  return {to:'show',part,direct:true,line:F.showGoal(W.stageNames[part-1],minutes,!j.showBest)};
}
function propTask(v){
  const item=props.filter(k=>v.shop[k].max && v.shop[k].gain>0)
    .sort((a,b)=>v.shop[b].gain/v.shop[b].price-v.shop[a].gain/v.shop[a].price)[0];
  if(item)return {line:F.buyGoal(W[item],v.perSecond*v.shop[item].gain),to:item,direct:true};
}
function houseGoal(v,n,school=false){
  if(school && v.unplaced){
    const {places}=seatPlan(v);
    const added=Object.keys(places).reduce((sum,k)=>sum+places[k]-(v.places[k]??0),0);
    const gain=rate({...v,places})-v.perSecond;
    if(added && gain>0)return {to:'helper',places,line:F.seatClass(added,gain)};
  }
  const j=v.jobs[n-1],next=newest(v);
  if(!j.take && !j.showBest && !role(n).trained)return {line:F.lesson(W.stageNames[n-1]),to:'lesson',part:n};
  if(next>1 && (n===1 || n===next) && !v.jobs[next-1].showBest)return showTask(v,next);
  const best=offers[0];
  if(best && best.gain>=.05*v.perSecond)return {to:best.to,direct:true,line:F.gainGoal(best),offer:best.key};
  return routeTask(v,n);
}
function routeTask(v,n){
  const teach=n===1?v.jobs.find(j=>ui.exampleGain(j,h)):v.jobs[n-1];
  if(teach && ui.exampleGain(teach,h))return {to:'practice',part:teach.job,direct:true,
    line:F.teachGoal(W.stageNames[teach.job-1],ui.exampleGain(teach,h))};
  if(n===1 && v.encores){
    if(v.unplaced){
      const {best,free}=seatPlan(v);
      if(best){
        const name=props.includes(best)?W[best]:W.stageNames[list.indexOf(best)];
        const gain=rate({...v,places:{...v.places,[best]:(v.places[best]??0)+1}})-v.perSecond;
        return {line:F.seatGoal(name,free,gain),to:'helper',post:best,direct:true};
      }
    }
    const next=newest(v);
    if(next>1 && !v.jobs[next-1].showBest)return showTask(v,next);
    if(next>1 && !v.jobs[next-1].take){
      const learn=!v.jobs[next-1].showBest && !role(next).trained;
      const gain=estimate('take',next).bonus;
      return {to:learn?'lesson':'practice',part:next,direct:true,
        line:F.signGoal(W.stageNames[next-1],ui.number(gain),learn)};
    }
    return propTask(v)??showTask(v,next);
  }
  const book=role(n),high=book.best.take>=90;
  const reset=ui.nextReset(ladder);
  if(reset && high)reset.line=F.resetGain(reset.to,ladder[reset.to].q.gain);
  if(reset)return reset;
  const name=W.stageNames[n-1],j=v.jobs[n-1];
  if(n===1 && v.encores && (h.buys || v.purchases) && !props.some(k=>v.auto[k])){
    if(v.stars>=v.licenses.props)return {line:F.autoNext,to:'buyer'};
    if(!h.triedTrick)return {line:F.nextTrick,to:'trick'};
  }
  if(!j.take && j.showBest)return {line:F.practice,to:'practice'};
  if(!j.take)return {line:role(n).trained?F.firstTake:F.lesson(name),to:'lesson'};
  const next=newest(v);
  if(next>n && !v.jobs[next-1].take && !v.jobs[next-1].showBest && !role(next).trained)
    return {line:F.lesson(W.stageNames[next-1]),to:'part',part:next,lesson:true};
  if(v.schools && has('open')){
    const ready=j.rehearsal.forecast.canReset?j:v.jobs.find(part=>part.rehearsal.forecast.canReset);
    if(ready)return {line:F.openPart(W.stageNames[ready.job-1],ready.rehearsal.forecast.now.gain),to:'open',part:ready.job};
  }
  if(n===1 && v.schools && has('open') && j.rehearsal.forecast.recommended && !h.moonOpening)
    return {line:F.openPart(name,j.rehearsal.forecast.now.gain),to:'open'};
  if(next>n){
    const target=v.jobs[next-1],gain=visitGain(target);
    if(!target.showBest && (!target.take || gain>0 || target.rehearsal.forecast.recommended))
      return {line:F.why(W.stageNames[next-1],!target.take?F.firstTake:
        target.rehearsal.forecast.recommended?F.readyOpen:F.visit(gain)),
        to:target.take && target.rehearsal.forecast.recommended?'open':'part',part:next};
  }
  if(n===1){

    if(v.apprentices && v.unplaced)return {line:F.spare(v.unplaced),to:'helper'};
  }
  if(v.schools && has('open')){
    const f=j.rehearsal.forecast;
    // Funded openings were offered above. Keep the remaining spark goal visible.
    if(!high && quietPart(n))return {line:v.invitations<8?F.invite(v.invitations):F.checkReset(F.rungs.school),to:'school'};
    return {line:F.prepareOpening(name,F.spark(ui.number(Math.floor(f.now.amount)),ui.number(Math.ceil(f.requirement)))),to:'open',part:n};
  }
  const target=n===2?'tour':n===3?'school':'encore';
  const f=v.forecasts[target];
  if(ladder[target] && !f.canReset){
    const r=ladder[target];
    const need=target==='tour'?F.tourGoal(ui.number(f.requirement)):f.ready?F.need(F.rungs[target],ui.number(Math.ceil(f.next.amount-f.now.amount))):r.needs;
    return {line:r.duration && f.ready?need+F.dot+r.duration:need,to:target};
  }
  if(high){
    const purchase=v.encores && propTask(v);
    if(purchase)return purchase;
    const pay=Math.ceil(estimate('production',n).bonus);
    return {line:F.showPay(Math.floor(pay/v.perSecond/60)),to:'show',part:n};
  }
  if(!firstShow(book))return {line:F.improve(book.best.take),to:'practice'};
  return {line:F.firstGuided,to:'show'};
}
function goalLine(v,n,task){
  const kind=({open:'open',buyer:'buy',helper:'place',trick:'buy',practice:'practice'})[task.to]??'show';
  const suggest=task.direct || task.to==='helper' || role(n).best.take>=90 || task.line && (ladder[task.to]?.tips ?? ui.disclosure(h,kind).tips);
  if(suggest)return task.line;
  const destination=W.stageNames[(task.part??n)-1];
  return task.to==='tour'&&!v.forecasts.tour.canReset?F.tourGoal(ui.number(v.forecasts.tour.requirement)):F.rungs[task.to]?F.checkReset(F.rungs[task.to]):
    ({open:F.checkOpening(destination),buyer:F.nextAuto,helper:F.placeHelpers,trick:F.nextTrick,
      practice:F.practice,part:task.lesson?task.line:F.toPart(destination)})[task.to]??task.line;
}
function goalProgress(v,n,{part=n,to}){
  const j=v.jobs[part-1],book=role(part);
  if(offers.some(row=>row.to===to))return 1;
  if(ladder[to])return ladder[to].q?1:ladder[to].progress;
  if(to==='open')return j.rehearsal.points/j.rehearsal.forecast.requirement;
  if(to==='helper')return 1-v.unplaced/v.apprentices;
  if(to==='buyer')return v.stars/v.licenses.props;
  if(to==='trick')return (book.best.trick||0)/90;
  if(to==='show')return (book.best.show||0)/100;
  if(!j.take)return book.trained ? .5 : 0;
  return (book.best.take||0)/100;
}
// Use the same live forecasts as NEXT, including a purchase made from
// Stars over the result. Before the theatre opens, follow the handoff.
const cardButtons=['go','retry','homeNow'];
function nextTrick(){
  if(h.mode!=='trick')return;
  const jobs=view(s,false).jobs;
  for(let i=1;i<jobs.length;i++){
    const n=(h.job-1+i)%jobs.length+1;
    if(jobs[n-1].playable && !s.bands[n-1])return n;
  }
}
function recommendResult(v){
  let primary='go';
  if(!first() && h.mode!=='learn'){
    const n=h.page==='parts'?h.job:1;
    const {to,part=n}=houseGoal(v,n,h.teaching);
    // Retry repeats this part. A different part’s first show needs Home.
    const missed=h.mode==='take' && !result?.passed && !v.jobs[h.job-1].take;
    const repeat=missed || part===h.job && (h.mode==='take'?to==='practice' || to==='lesson':
      h.mode==='production'?to==='show':to==='trick');
    primary=repeat?'retry':$('homeNow').hidden?'go':'homeNow';
  }
  if(nextTrick())primary='go';
  for(const id of cardButtons)ui.flag($(id),'primary',id===primary);
}
function previewPurchase(item){
  previewProp=item;
  if(!ui.disclosure(h,'buy').numbers)return;
  s.propGoal=item;
  const effect=$('effect'+props.indexOf(item)).textContent;
  const values=effect.split(F.arrowTo);
  if(values.length===2)values[0]=values[0].split(' ').at(-1);
  ui.delta($('propEffect'),values,'',F.nextProp(W[item]));
}
function drawTimer(company){
  const steps=options.motion==='reduced'?8:100;
  ui.css($('autoRing'),'--fill',100*Math.floor(steps*autoProgress(company))/steps+'%');
}
function firstNotice(key,line){
  inform(line);
  if(!$('sale').hidden){h[key]=true;checkpoint();}
}
let schoolStamp;
function displayHouse(v=view(s,false),tickOnly=false){
  if(!atHouse())return;
  stockChanged=false;
  progress(v);
  if(reading())return;
  migratePosition(h,v,companySize());
  const page=h.page,n=viewing(),j=v.jobs[n-1],stagePage=page==='stage',parts=page==='parts';
  ui.data($('house'),'motion',options.motion);
  ui.data($('house'),'page',page);
  ui.data($('house'),'room',room);
  ui.data($('theatre'),'house',page);
  ui.data(stage,'job',list[n-1]);
  ui.attr(stage,'aria-label',n===1?W.stage:W.rig[list[n-1]]);
  ui.data(stage,'met',h.unlocked.join(' '));
  show('landing',stagePage||parts);show('partTitle',parts);
  show('schoolPanel',page==='school');show('managerPanel',page==='manager');
  show('stock',stagePage&&has('wick'));
  show('props',stagePage);
  show('undoBuy',!!undo && (stagePage || !!undo.places) && !drawer.open);
  show('kept',parts && !!j.takes.length);
  show('liveHelper',!!j.student);
  const {rates}=ui.income(v);
  updateMeter(v);
  if(tickOnly && drawer.open)return;
  if(!$('rigs').hidden){ui.syncParts($,v,h);return;}
  if(page==='school'){
    const {tips}=ui.disclosure(h,'place');
    if(!h.schoolHint && onFloor() && !undo && stripIds.every(id=>$(id).hidden))
      firstNotice('schoolHint',ui.schoolHint(s));
    // Between actions only learning, changes to the rig, records, a
    // watch or a reset can change this list. A wallet tick cannot.
    const stamp=[v.perSecond,v.completed,v.apprentices,v.watchLights,h.lastWatch,tips,
      ...props.map(k=>v.gear[k]),...v.jobs.map(j=>j.student?.quality)].join('/');
    if(tickOnly&&stamp===schoolStamp)return;
    schoolStamp=stamp;
    ui.school($,s,v,rates,placeSpare,h.lastWatch,tips,repeatMove,offers.find(o=>o.to==='placeBest'));
    return;
  }
  if(page==='manager'){
    const stamp=[s.job,s.auto.encore,s.auto.tour,s.auto.school,s.orders.encore?.when,s.orders.tour?.when,s.orders.school?.when,h.autoLog?.[0]?.at].join('-');
    if($('rules').dataset.stamp!==stamp){
      ui.manager($,s,changeRule);
      ui.data($('rules'),'stamp',stamp);
      $('autoLog').replaceChildren(...(h.autoLog??[]).map(({at,type,gain})=>
        ui.row(F.autoHistory(new Date(at).toLocaleTimeString('en',{hour:'numeric',minute:'2-digit'}),type,gain),'')));
    }
    ui.managerWait($,ladder);
    return;
  }
  // The first listener is named in the picture. The Book keeps the cast.
  plain('showTitle',stagePage && !v.encores && h.watchers>2?W.joined([W.guests[2]]):'');
  ui.helperLabel($('liveHelper'),n,j.student,rates[n-1]);
  const lesson=!j.take && !j.showBest && !role(n).trained;
  const quote=lesson?null:estimate('production',n);
  if(stagePage){
    if(onFloor() && !undo && stripIds.every(id=>$(id).hidden)){
      if(ladder.encore&&!v.encores&&!h.bowHint)firstNotice('bowHint',F.firstBow);
      else if(j.student&&!h.helperHint)firstNotice('helperHint',F.firstHelper(F.helper(0),skillPercent(j.student)));
      else if(buyerOn(v)&&!h.paybackHint)firstNotice('paybackHint',has('open')?F.firstAuto:F.earlyAuto);
    }
    const active=buyerOn(v),hold=active && autoHold(s),waiting=hold && F.saving(hold);
    const affordable=props.some(k=>v.shop[k].max);
    show('buyAll',v.encores || h.buys>=5);
    plain('buyAll',F.all);

    ui.write($('buyAll'),'disabled',!affordable);
    show('auto',props.some(k=>v.auto[k]));
    ui.toggle($('auto'),active,waiting || (active&&rebuilding(v)?F.rebuilding:F.auto));
    ui.attr($('auto'),'aria-label',waiting?F.auto+F.dot+F.saving(hold,true):active&&rebuilding(v)?F.burst:F.autoNote(autoSeconds(v)));
    show('autoRing',active&&!waiting);
    drawTimer(v);
    const buying=ui.disclosure(h,'buy');
    show('propEffect',buying.numbers);
    props.forEach((k,i)=>{
      show(k,has(canonical[k]));
      if(has(canonical[k]))ui.propRow($,v,k,i,buying.numbers&&quote?purchaseQuote(s,k,1,quote.work):null,buying.time);
    });
    const available=props.filter(k=>!$(k).hidden && $(k).dataset.useful!=='no');
    if(available.length)previewPurchase(available.includes(previewProp)?previewProp:offer(v,available).item);
    else{delete s.propGoal;plain('propEffect',W.needTelling);}
  }
  if(parts){
    if($('partTitle').dataset.job!==String(n) || $('partTitle').getAttribute('aria-expanded')!==String(!$('rigs').hidden)){
      ui.title($,n,!$('rigs').hidden);
      ui.data($('partTitle'),'job',String(n));
    }
    if(j.takes.length)ui.comparison($,j,role(n));
  }
  const batch=parts && has('open') && openings(v);
  show('openAll',!!batch?.jobs?.length);
  if(batch?.jobs?.length){
    plain('openAll',F.openBatch(batch.jobs.length,ui.number(batch.cost),ui.number(batch.sparks),batch.ratio));
    ui.write($('openAll'),'disabled',!batch.affordable);
  }
  const opening=v.schools && has('open') && !!j.take;
  show('openingRow',opening);
  if(opening){
    const f=j.rehearsal.forecast;
    const {line,fill}=ui.opening(v,n,sampleWork(n));
    plain('openingName',line);
    ui.meter($('openingRow'),fill);
    show('open',true);
    plain('open',ui.openingButton(v,n));
    ui.write($('open'),'disabled',!f.canReset);
  }
  nextTask=houseGoal(v,n,h.teaching);
  if(props.includes(nextTask.to))s.propGoal=nextTask.to;
  // Keep the debut in reach while a class is still taking its seats.
  const debut=stagePage && nextTask.direct && nextTask.to!=='show' && newest(v);
  const offerShow=debut>1 && !v.jobs[debut-1].showBest;
  show('debut',offerShow);
  if(offerShow)plain('debut',showTask(v,debut).line);
  const cover=understudy(s,stagePage && !offerShow && onFloor() && !lesson);
  show('cover',!!cover);
  if(cover){
    plain('cover',W.passage.cover+F.dot+helperName(cover.job));
    ui.attr($('cover'),'aria-label',W.passage.invitation(helperName(cover.job)));
  }
  ui.goal($('climb'),nextTask,goalLine(v,n,nextTask),goalProgress(v,n,nextTask));
  show('learnFirst',lesson);
  plain('learnFirst',lesson?F.learning:'');
  show('actions',!lesson);
  for(const id of ['moonTale','playNext']){
    const show=id==='playNext';
    const b=$(id);
    ui.write(b,'hidden',lesson);ui.write(b,'disabled',lesson);
    if(show&&quote)offered={job:n,amount:Math.ceil(quote.bonus),usual:quote.work.usual??62};
    const line=b.disabled?'':show?
      firstShow(role(n))?W.guidedShow:F.estimate(ui.number(offered.amount),quote.work.fair?null:offered.usual):
      firstPractice(role(n))?F.short(F.helper(n-1)):'';
    plain(id,show?F.show:lesson?F.lessonButton:F.practice);
    ui.data(b,'detail',line);
    ui.data(b,'job',String(n));
    const idle=show && !lesson && v.tours && v.perSecond ? F.idleValue(Math.floor(offered.amount/v.perSecond/60)) : '';
    ui.data(b,'idle',idle);
    ui.attr(b,'aria-label',[b.textContent,line,idle].filter(Boolean).join(F.dot));
    ui.flag(b,'primary',show&&!lesson);
  }
  ui.flag($('climb'),'primary',lesson);
  const excerpt=parts && clip && clipJob===n;
  for(const k of ['reviewClip','loop','practise'])show(k,excerpt);
  if(excerpt && !loop){
    hud('practise',W.practise);
    loop=practiceLoop($,roster.get(n),{...options,cast,sound:audio},clip);
    loop.draw();
  }
}
let repeating;
const cancelMove=()=>{repeating=null;};
function repeatMove(b){
  let repeated=false;
  b.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||b.disabled)return;
    repeated=false;b.setPointerCapture(e.pointerId);
    repeating={b,next:performance.now()+380,mark:()=>repeated=true};
  });
  b.addEventListener('click',e=>{
    if(repeated&&e.detail){repeated=false;e.stopImmediatePropagation();}
  },true);
  for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])b.addEventListener(type,cancelMove);
}
for(const type of ['blur','resize'])addEventListener(type,cancelMove);
document.addEventListener('visibilitychange',()=>{
  cancelMove();
  if(document.hidden)clearOrder();
});
function repeatHeld(){
  if(!repeating)return;
  const {b,next,mark}=repeating;
  if(!onFloor()||b.disabled||h.page!=='school')return cancelMove();
  if(performance.now()<next)return;
  mark();repeating.next=performance.now()+105;b.click();
}
$('bestMove').addEventListener('click',()=>{
  const {best}=seatPlan(s);
  if(best)placeSpare(best,1);
  else if(onFloor() && h.page==='school')placeBest();
});
function placeSpare(k,delta){
  if(!onFloor() || !['stage','school'].includes(h.page))return;
  if(delta==='all')delta=s.apprentices-Object.values(s.places).reduce((a,b)=>a+b,0);
  if(delta==='none')delta=-(s.places[k]??0);
  if(!delta)return;
  const places={...s.places,[k]:(s.places[k]??0)+delta};
  if(delta>0 && rate({...s,places})<=rate(s))return;
  assignHelpers(places);
}
function placeBest(){
  const places=bestPlaces(s);
  if(rate({...s,places})<=rate(s))return;
  assignHelpers(places,{places:s.places,assignments:[...h.assignments]});
}
function assignHelpers(places,previous){
  if(!decision({type:'place',places}))return;
  if(undo?.places)expireUndo();
  if(previous){
    undo={...previous,until:ticks+300};
    hud('undoBuy',F.undoPlace);
  }
  h.moves=(Number.isSafeInteger(h.moves)?h.moves:0)+1;
  syncPlaces();
  audio.paper();displayHouse();checkpoint();
}
function syncPlaces(){
  const remaining={...s.places};
  h.assignments=Array.from({length:s.apprentices},(_,i)=>{
    const key=h.assignments[i];
    if(!remaining[key])return null;
    remaining[key]--;return key;
  });
  for(const [key,n] of Object.entries(remaining))for(let i=0;i<n;i++)
    h.assignments[h.assignments.indexOf(null)]=key;
}
function changeRule(k,on){
  if(F.rungs[k]){
    if(!decision({type:'order',target:k,when:on?'peak':'off'}))return;
    if(!on)dropOrders(k);
  }else s[k]=on;
  adoptBest(s);
  ui.manager($,s,changeRule);
  event('manager',{rule:k,on});
  checkpoint();
}
function closeRoom(refresh=true){
  flushCompany();
  cancelHolds();
  if(drawer.open)drawer.close();
  syncSheets();
  selected=room='';
  $('house').dataset.room='';

  if(refresh && atHouse())displayHouse();
  if(refresh && !$('card').hidden)updateMeter(view(s));
  checkpoint();
}
function drawLadder(v){
  const tour=ladder.tour;
  if(tour?.q){
    const venue=$('square').dataset.holding?'square':$('loft').dataset.holding?'loft':v.venue;
    if(venue!==v.venue && venue!=='kitchen')
      tour.preview=resetQuote(s,'tour',Math.min(h.job,s.completed),true,venue);
    else delete tour.preview;
  }
  if(!ladder[selected])selected=Object.keys(ladder)[0];
  if(!selected)return closeRoom(false);
  ui.data($('ladder'),'target',selected);
  ui.ladder($,s,v,ladder,selected,has('tourChoice'),has('class'));
}
function buyStar(a){
  if(!drawer.open||room!=='stars'||!decision(a))return;
  if(a.type==='props'){reveal('buyer');reveal('auto');}
  else if(a.type==='license')reveal('orders');
  audio.paper();
  if(atHouse())displayHouse();
  else updateMeter(view(s));
  openDrawer('stars',null,true);
  checkpoint();
}
function startTrick(n){
  if(!drawer.open||room!=='stars'||!view(s,false).jobs[n-1]?.playable)return;
  closeRoom(false);
  if(!atHouse())home();
  if(blocked())return;
  setPage(n===1?'stage':'parts',n===1?0:n);
  enterRig(n,'trick');
}
function drawerAction(){
  return $('close').classList.contains('primary')?$('close'):
    $(room==='stars'?'tricks':selected).querySelector?.('.primary:not([hidden]):not(:disabled)');
}
function openDrawer(id,entry,refresh=false){
  if(blocked()||sheet.open||chart.open)return;
  if(id==='library' && !ui.bookReady(h))return;
  if(id==='curtain' && !Object.keys(ladder).length || id==='stars' && !ui.starsReady(s))return;
  cancelHolds();
  const v=view(s);
  room=id;selected='';
  $('house').dataset.room=id;
  show('ladder',id==='curtain');show('starShop',id==='stars');show('archive',id==='library');
  plain('drawerName',F.names[id]);
  holdHintUntil=0;
  ui.notice($('drawerNotice'),'');
  plain('close',F.close);$('close').setAttribute('aria-label',W.close);
  $('close').classList.toggle('primary',id==='library');
  let target;
  if(id==='curtain'){
    selected=entry||Object.keys(ladder).find(k=>ladder[k].worth)||'encore';
    drawLadder(v);
    if(!h.bowCountHint && ladder.encore){
      h.bowCountHint=true;ui.notice($('bowCountHint'),F.bowCount);checkpoint();
    }else show('bowCountHint',false);
    if(!s.encores && !h.heldReset && !h.holdHint && Object.values(ladder).some(r=>r.q)){
      ui.notice($('drawerNotice'),F.firstHold);
      holdHintUntil=ticks+210;
      h.holdHint=true;
      checkpoint();
    }
  }else if(id==='stars')ui.stars($,v,h,role,startTrick,buyStar);
  else target=ui.library($,v,h,key=>{
    queuedReplay=key;
    backToBook=atHouse();
    closeRoom();
    if(backToBook && h.page!=='stage')setPage('stage');
    discharge();
  },entry,sampleWork);
  if(!drawer.open)drawer.showModal();
  syncSheets();
  if(!refresh)drawerAction()?.focus?.({preventScroll:true});
  if(!refresh)$('contents').scrollTop=0;
  if(entry && id==='curtain')$(entry).scrollIntoView?.({block:'nearest'});
  if(entry && id==='library')target?.scrollIntoView?.({block:'center'});
  if(entry==='buyer')spotlight($('wares').children[0]?.children[1]);
  if(entry==='trick')spotlight($('tricks').children[viewing()-1]?.children[1]);
}
function commit(id){
  const type=ui.resetButtons[id];
  if(!drawer.open || room!=='curtain' || !ladder[type]?.q)return;
  const job=Math.min(h.job,s.completed),venue=type==='tour'?id:undefined;
  const q=resetQuote(s,type,job,false,venue);
  if(!q)return;
  if(!decision({type,job,specialty:job,venue}))return;
  h.heldReset=true;
  closeRoom(false);
  if(!atHouse())home();
  if(type==='encore'){
    gain=s.applause;
    const bird=s.encores===1 && companySize()>=2;
    bow({...q,applause:q.multiplier,bird});
    if(s.encores===1){h.firstBowAt=h.kitchenClock;h.encoreSet=h.shows;}
    if(bird){reveal('bird');featured('bird');}
  }
  if(type==='tour' && s.tours===WATCH_TOUR)h.firstTourSet=h.shows;
  if(type==='school'){
    syncPlaces();
    reveal('school');reveal('pupils');
    h.teaching=!quietPart(job);
  }
  h.pause=true;
  displayHouse();
  confirmReset(q);
  flushSave();
}
function confirmReset(q){
  for(const id of ['sale','earlyReturn','discovery','undoBuy','bravo'])show(id,false);
  ovation=null;
  const story=({encore:'bird',tour:'bite',school:'lamp'})[q.target];
  if(!h.chapters.includes(q.target))queue(h,'story',q.target);
  if(story && list.indexOf(story)<companySize() && !h.chapters.includes(story)){
    queue(h,'story',story);
    const stories=h.after.filter(m=>m.kind==='story');
    if(stories[0]?.id!==story){
      const next=h.after.find(m=>m.kind==='story' && m.id===story);
      h.after.splice(h.after.indexOf(next),1);
      h.after.splice(h.after.indexOf(stories[0]),0,next);
    }
  }
  receipts.push(q);
  reportResets();
}
function openNight(n=viewing()){
  if(!onFloor() || n>s.completed || !has('open'))return;
  flushCompany();
  const q=resetQuote(s,'open',n,false);
  const before=s.stars;
  if(!q || !decision({type:'open',job:n}))return;
  q.stars=s.stars-before;
  delete h.moonOpening;
  reveal('opening');endRun('opening');
  displayHouse();
  if(!$('rigs').hidden){
    // The picker stays open. All quotes and targets were patched by
    // displayHouse synchronously, before another pointer can fire.
    if(!h.chapters.includes('open'))queue(h,'story','open');
    if(q.stars)inform(W.stars(q.stars));
  }else confirmReset(q);
  flushSave();
}
function visit(to,part){
  if(!onFloor())return;
  if(to==='lesson')return enterRig(viewing());
  if(!$('rigs').hidden){show('rigs',false);show('middle',true);syncSheets();ui.title($,viewing(),false);}
  if(to==='part'||to==='parts'){
    if(!route().includes('parts'))return setPage('stage');
    setPage('parts',part??newest(view(s)));
    return spotlight($(nextTask.to==='lesson'?'climb':'moonTale'));
  }
  if(to==='manager'){
    if(!route().includes('manager'))return visit('helper');
    setPage('manager');return focusRow($('rules'));
  }
  if(to==='watch'){
    if(!s.apprentices)return openDrawer('library','watch');
    setPage('school');return focusRow($('watchName'));
  }
  if(to==='income'||to==='auto'){
    if(to==='auto'&&!props.some(k=>s.auto[k]))return visit('buyer');
    setPage('stage');return focusRow($(to==='income'?'wallet':to));
  }
  
  if(to==='practice')return enterRig(viewing());
  if(to==='show')return startShow(viewing());
  if(to==='trick'||to==='buyer')return openDrawer('stars',to);
  if(to==='open'){
    const n=part??Math.min(h.job,s.completed);
    if(n>1)setPage('parts',n);
    else{setPage('stage');h.moonOpening=true;}
    displayHouse();
    const el=$('openingRow');
    ui.data(el,'current','yes');
    el.scrollIntoView?.({block:'center'});
    el.focus?.({preventScroll:true});
    return;
  }
  if(['encore','tour','school'].includes(to))return openDrawer('curtain',to);
  if(props.includes(to)){setPage('stage');return focusRow($(to));}
  if(to==='helper' && !s.apprentices)return focusRow($('liveHelper'));
  if(to==='helper' && s.apprentices){
    setPage('school');
    const buttons=[...$('pupils').children].flatMap(r=>[...r.children]);
    return spotlight(buttons.find(b=>b.classList.contains('primary')));
  }
  if(to==='tellings'){
    if(h.page==='parts')return focusRow($('kept'));
    return openDrawer('library','records');
  }
  return openDrawer('library');
}
for(const id of ['curtain','stars','library']){
  $(id).addEventListener('click',()=>{if(!$(id).hidden)openDrawer(id);});
}
$('close').addEventListener('click',()=>closeRoom());
drawer.addEventListener('cancel',e=>{e.preventDefault();closeRoom();});
function orderRung(target){
  if(!drawer.open || room!=='curtain')return;
  if(!target || !s.auto[target]&&!s.orders[target])return;
  const when=s.orders[target]?'off':'peak';
  if(decision({type:'order',target,when})){
    if(when==='off'){
      h.after=h.after.filter(m=>m.kind!==target);
      if(warning?.kind===target)clearOrder();
    }
    reveal('order');drawLadder(view(s));checkpoint();
  }
}
click('partTitle',()=>{
  cancelHolds();pickerHolds=[];
  const open=$('rigs').hidden;
  show('rigs',open);show('middle',!open);syncSheets();ui.title($,viewing(),open);
  if(open){
    const v=view(s);
    $('rigs').replaceChildren(...ui.partRows(v,companySize(),ui.income(v).rates,viewing(),n=>n===1?setPage('stage',0,'picker'):setPage('parts',n,'picker'),h,(b,n)=>pickerHolds.push(confirmHold(b,()=>openNight(n)))));
    ui.syncParts($,v,h);
    $('rigs').scrollTop=0;
  }
});


click('debut',()=>startScored(newest(view(s,false))));
function startScored(n){
  if(!onFloor() || !view(s,false).jobs[n-1]?.playable)return;
  // This is the scored shortcut. Parts still offers the lesson.
  role(n).guidedShow=true;
  enterRig(n,'production');
}
// The same button can change from a Show to spending echoes in one tick.
let pressedGoal;
const climb=$('climb');
climb.addEventListener('pointerdown',()=>{pressedGoal=nextTask;});
climb.addEventListener('pointercancel',()=>{pressedGoal=null;});
climb.addEventListener('keydown',goalKey);
function goalKey(e){
  if(!action(e))return;
  if(e.repeat)e.preventDefault();
  else if(e.currentTarget===climb)pressedGoal=nextTask;
}
click('climb',()=>{
  const held=pressedGoal;
  pressedGoal=null;
  if(!held || held.to===nextTask.to && held.part===nextTask.part && held.post===nextTask.post)followGoal(held??nextTask);
});
function followGoal({to,part,post,places,direct,lesson,offer}){
  if(!onFloor())return;
  if(offer){
    flushCompany();
    const [best]=gains(s,true,has('open'));
    if(best?.to!==to || best.key!==offer)return displayHouse();
  }
  if(to==='buyAll')return buyAll();
  if(to==='openAll')return openReady();
  if(to==='placeBest')return placeBest();
  if(places)return assignHelpers(places,{places:s.places,assignments:[...h.assignments]});
  if(post || direct && props.includes(to)){
    if(h.page!=='stage')setPage('stage');
    return post?placeSpare(post,1):purchase(to,to);
  }
  if(direct && to==='show')return startScored(part);
  if(to==='practice' || to==='lesson')return enterRig(part??viewing());
  if(to==='show')return startShow(part??viewing());
  if(to==='part' && lesson){
    setPage('parts',part);
    return enterRig(part);
  }
  visit(to,part);
}
function startShow(n){
  accepted=h.screen==='house'&&offered?.job===n?offered:null;
  enterRig(n,'production');
}
click('moonTale',()=>enterRig(viewing()));
click('playNext',()=>startShow(viewing()));
click('auto',()=>{
  const active=buyerOn(s);
  if(!props.every(k=>s.auto[k]))decision({type:'props'});
  for(const item of props)decision({type:'buyer',item,enabled:!active});
  displayHouse();checkpoint();
});
click('buyAll',buyAll);
function buyAll(){
  // One level at a time, cheapest first, until nothing affordable remains.
  const paid=new Set();
  for(let item;(item=cheapest(s)) && decision({type:'buy',item,bulk:true});)paid.add(item);
  if(paid.size){
    if(paid.has(undo?.item))expireUndo();
    h.buys++;
    reveal('bought');
    for(const item of paid)reveal(canonical[item]);
    displayHouse();checkpoint();
  }
}
for(const item of props){
  for(const type of ['focus','pointerenter'])$(item).addEventListener(type,()=>previewPurchase(item));
  click(item,()=>{previewPurchase(item);purchase(item,item);});
}
for(const id of ['sale','banner','flourish'])$(id).addEventListener('click',()=>visit($(id).dataset.to));
function destination(id,to){
  $(id).dataset.to=to||'';
  $(id).disabled=!to;
  $(id).setAttribute('role',to?'button':'status');
}

// One history entry protects the open stack. Back removes it, closes
// just the top dialog, then protects the Book again after a replay.
let unwinding=false;
function syncSheets(){
  const history=window.history;
  if(!history?.pushState || unwinding)return;
  try{
    if(topSheet()){
      if(!history.state?.foxSheet)history.pushState({foxSheet:true},'');
    }else if(history.state?.foxSheet){
      unwinding=true;
      history.back();
    }
  }catch{unwinding=false;} // Embedded pages may disallow navigation.
}
addEventListener('popstate',()=>{
  if(!unwinding)dismissSheet(topSheet());
  unwinding=false;
  syncSheets();
});
function topSheet(){
  if(cinema.open)return cinema;
  if(chart.open)return chart;
  if(sheet.open)return sheet;
  if(drawer.open&&!blocked())return drawer;
  return atHouse() && !$('rigs').hidden ? $('rigs') : null;
}
function dismissSheet(panel){
  if(!panel || panel!==topSheet())return;
  if(panel===cinema)return scenes.finish();
  if(panel===chart)return closeSummary();
  if(panel===sheet)return closeSheet();
  if(panel===$('rigs'))return $('partTitle').click();

  closeRoom();
}
function startDismiss(target,point){
  const panel=topSheet();
  if(!panel || point.clientX<24 || point.clientX>window.innerWidth-24 ||
    target.closest?.('button,select,input,#pupils,#oldTellings') || !panel.contains?.(target))return;
  const body=target.closest?.('#contents,#shopBody,#book,#preferences,#summaryBody');
  if(!body?.scrollTop)return {panel,body,x:point.clientX,y:point.clientY};
}
function endDismiss(start,e){
  if(start && !start.body?.scrollTop && e.clientY-start.y>60 &&
    Math.abs(e.clientX-start.x)<50)dismissSheet(start.panel);
}
let pull,touchPull;
document.addEventListener('pointerdown',e=>{
  pull=e.isPrimary && startDismiss(e.target,e);
});
document.addEventListener('pointerup',e=>{
  if(e.isPrimary)endDismiss(pull,e);
  pull=touchPull=null;
});
document.addEventListener('pointercancel',()=>{pull=null;});
// Firefox may hand a vertical pan to native scrolling and cancel the
// pointer. Passive touch observation covers the release in that case.
document.addEventListener('touchstart',e=>{
  touchPull=e.touches.length===1 && startDismiss(e.target,e.touches[0]);
},{passive:true});
document.addEventListener('touchend',e=>{
  if(!e.touches.length)endDismiss(touchPull,e.changedTouches[0]);
  touchPull=null;
},{passive:true});
document.addEventListener('touchcancel',()=>{touchPull=null;});
for(const dialog of [sheet,chart,drawer])dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)dismissSheet(dialog);
});

function guideControl(key) {
  if (tutor !== key) { tutor=key; coachTime=ticks;measureHint(); }

  stage.dataset.tutor = key || '';
  if (!key) show('finger', false);
}
function tried(key) {
  if (moment==='inspect') cue('');
  if (!h.seenControls.includes(key)) h.seenControls.push(key);
  if (key === tutor) guideControl(null);
  h.pause = true;
}
function drawHand(x,y,fade=1,angle=0,size=33) {
  const c=$('finger');
  show('finger',true);
  const w=bounds.screenW, height=bounds.screenH;
  if (c.width!==w || c.height!==height) { c.width=w; c.height=height; }
  const ctx=c.getContext('2d');
  ctx.clearRect(0,0,w,height);
  ctx.save();ctx.translate(x,y);
  if(angle)ctx.rotate(angle);
  handMark(ctx,0,0,size,fade);
  ctx.restore();
}
function pointAt(box,fade,pulse=0) {
  const p=bounds.edge;
  if(!p)return show('finger',false);
  drawHand(p.a+p.dx*(11+pulse),p.b+p.dy*(11+pulse),fade,p.angle,p.size);
}
// Coordinates are CSS pixels. Both the lesson and the live ring publish
// the same target they paint. Menus, pauses and automatic motion have no input.
function publishCue(want='none',target={x:0,y:0},control) {
  if(!agentRun)return;
  const mode=h.section?.kind==='review'?'practice':({learn:'lesson',take:'practice',production:'show',trick:'trick'})[h.mode];
  const latched=pointer!==null && performing();
  const position=latched?handPosition(h.job===1&&!coach?{x:.5+hand/10,y:.5}:point):null;
  window.__foxCue={latched,hand:position && {x:position.x,y:position.y},part:list[viewing()-1],mode,x:target.x,y:target.y,want:armAt?'none':want};
  if(labAssist && control)window.__foxCue.control=control;
}
function handPosition(p){
  const pos=lessonPosition(h.job,p,bounds,radius(bounds.width,bounds.height));
  if(!coach && [6,8,9].includes(h.job) && (places(h.job,g) || h.job===6))
    pos.y=bounds.picture?.height?bounds.picture.top+p.y*bounds.picture.height:
      p.y*bounds.height*(bounds.width>600?1:pictureHeight(h.job));
  else if(!coach && !bounds.picture?.height && bounds.width>600 && [3,4,7,9].includes(h.job))
    pos.y=p.y*bounds.height;
  return pos;
}
function publishLiveCue(){
  const n=h.job, held=pointer!==null;
  let mark=cueFor(n,g,held,sim.aim);
  if(h.waitForPress && mark.want==='none')mark={x:.5,y:.5,want:'press'};
  const w=bounds.width,hgt=bounds.height,r=radius(w,hgt);
  const target=lessonPosition(n,mark,bounds,r);
  if(n===1)target.x=held?origin+(10*(mark.x-.5)-base-trim)*r:w*.54;
  if(n===6 || n===8){
    const pic=bounds.picture;
    target.y=pic?.height?pic.top+mark.y*pic.height:
      (w>600?mark.y:n===6?fingerY(n,mark.y,w/hgt):mark.y*pictureHeight(n))*hgt;
  }else if(!bounds.picture?.height && w>600 && [3,4,7,9].includes(n))target.y=mark.y*hgt;
  target.x=clamp(target.x,5,w-5);
  target.y=clamp(target.y,5,hgt-5);
  publishCue(mark.want,target,mark);
  return {mark,target,held,n};
}
function liveRing(){
  const {mark,target,held,n}=publishLiveCue();
  if(mark.want==='none')return show('finger',false);
  const finger=$('finger');
  show('finger',true);
  ui.data(finger,'press',held?'yes':'');
  if(finger.width!==bounds.screenW)finger.width=bounds.screenW;
  if(finger.height!==bounds.screenH)finger.height=bounds.screenH;
  const c=finger.getContext('2d');
  c.clearRect(0,0,finger.width,finger.height);
  const pulse=options.motion==='reduced'?0:Math.sin(ticks/12);
  if(g.phase==='ready' || sim.waiting || n===6 && g.phase==='place'){
    const label=mark.want==='lift'?C.lift:C.pressHere;
    return lessonMark(c,target,null,pulse,label,null,bounds,n,held || mark.want.startsWith('flick')?()=>{}:null);
  }
  c.save();
  c.translate(target.x,target.y);
  c.beginPath();c.arc(0,0,held?13:19+2*pulse,0,2*Math.PI);
  c.strokeStyle='#321829';c.lineWidth=5;c.stroke();
  c.strokeStyle=mark.want==='lift'?'#ff9868':held?'#91ffe2':'#ffedb3';c.lineWidth=2.5;c.stroke();
  c.restore();
}
function demonstrate() {
  if (browsing || sheet.open || chart.open || room) return show('finger',false);

  if (coin && !coin(ticks)) coin=null;
  if (saleUntil && ticks>=saleUntil) { show('sale',false); saleUntil=0; }
  if(!title && h.screen==='play' && (coach||example)){
    const trainer=coach??example,p=trainer.hand;
    const r=radius(bounds.width,bounds.height);
    const target=lessonPosition(h.job,p,bounds,r);
    publishCue(trainer.want,target,p);
    const finger=$('finger');
    ui.data(finger,'press',p.down?'yes':'');
    const ghost=trainer.stage==='show'?ctx=>handMark(ctx,0,p.down || options.motion==='reduced'?0:15,
      bounds.width<=600?25:34,p.down ? .95 : .6):null;
    show('finger',true);
    if(finger.width!==bounds.screenW)finger.width=bounds.screenW;
    if(finger.height!==bounds.screenH)finger.height=bounds.screenH;
    const c=finger.getContext('2d');
    c.clearRect(0,0,finger.width,finger.height);
    const player=trainer.stage==='try'?lessonPosition(h.job,point,bounds,r):null;
    return lessonMark(c,target,player,options.motion==='reduced'?0:Math.sin(ticks/12),C.pressHere,trainer.dots,bounds,h.job,ghost);
  }
  if(!title && h.screen==='play' && !demo && !bit && !sim.done() && (h.mode!=='learn' || !hint()))
    return liveRing();
  if(!$('arrival').hidden)return drawArrival();
  if(atHouse()|| first() && h.screen==='play')return show('finger',false);
  if ((title && tutor==='begin') || (tutor==='go' && !$('card').hidden) ||
    (!title && h.job===1 && h.screen==='play' && g.phase==='ready' && ['telling','last','windows','school'].includes(tutor))) {
    const box=bounds.hint;
    if(box && ticks-coachTime<120){
      if(tutor==='go' || tutor==='begin')return pointAt(box,.8);
      return drawHand(box.left+box.width*.54,box.top+box.height*.77,.8);
    }
    return show('finger',false);
  }
  if (title) return;
  if (stage.dataset.guest && h.mode === 'learn' && !$('finger').hidden && !demo && !hint()) show('finger',false);
  if (stage.dataset.guest && h.mode === 'learn' && (demo || hint())) {
    const input = demo?.input ?? current().bots.careful(sim);
    const rect = bounds.rect;
    const w=bounds.width, height=bounds.height;
    const pose=demo?.sim.view()??g, mark=gripMark(current(),pose);
    const canvas=bounds.picture;
    const picture=canvas?.height || height*(w<=600?pictureHeight(h.job):1);
    const reduced=options.motion==='reduced';
    let x=input.x??mark?.x??.5, y=input.y??mark?.y??.5;
    let py=picture<height-2?fingerY(h.job,y,w/height)*height:y*height;
    const u=reduced?0:(ticks-phaseAt)%60/60;
    if(h.job===6 && mark){
      x=mark.x;py=mark.y*picture;
    }else if(h.job===8){
      x=pose.offer?.loop===1?.75:.25;
      py=picture*(.8+(reduced?0:.055*Math.cos(u*Math.PI*2)));
    }else if(h.job===5){
      const [dx,dy]=flickAxes[pose.next?.lane??0];
      const flick=pose.phase==='ready' || $('moveCue').textContent===W.partsText.call.start?0:Math.min(1,Math.max(0,(u-.24)*3.4))**2*Math.min(w,picture)*.19;
      x=.5+dx*flick/w;
      py=picture*.455*.835+dy*flick;
    }
    return drawHand((rect?.left??0)+x*w,(rect?.top??0)+py,demo || reduced?.88:Math.max(0,.82-togetherTicks/90));
  }
  show('finger',false);
}
const noInput=Object.freeze({});
const flickAxes=[[0,-1],[-1,0],[1,0],[0,1]];
const answerNotes=[15,28,40,54],encoreNotes=[60,78,93,105];
let ghostJob, ghostTape, sourceHand, sourcePupil, sourcePhrase, sourceSkill, sourcePreview;
function playGhost() {
  ghostJob = selectedTake() ? h.job : 1;
  const ghostTake = role(ghostJob).library[preview] ?? selectedTake(ghostJob);
  // Before the first saved take the actual, paused Moon lesson is the
  // only image we have. The title never steps it or writes a recording.
  if (!ghostTake) {
    ghost = sim;
    return;
  }
  // Only Moon fixes channel units. Scale the first raw control of
  // any other recording to the width of the strip.
  if (ghostJob !== 1) {
    const samples = ghostTake.path.map((p) => p[2]);
    const lo = Math.min(...samples),
      hi = Math.max(...samples);
    ghostTape = samples.map((x) => (hi === lo ? 0 : ((x - lo) * 2) / (hi - lo) - 1));
  }
  ghostAge = 0;
  spool.invite=h.previewPart?invitation(h.previewPart):null;
  const job = roster.get(ghostJob);
  const set =
    ghostJob === 1
      ? undefined
      : (role(ghostJob).sets?.[preview ?? jobState(ghostJob).take.id] ?? job.sets(ghostTake.seed, 1));
  const student = jobState(ghostJob).student;
  sourceHand=ghostTake;sourcePupil=student;sourcePhrase=student?.phrase;
  sourceSkill=student && credited(student);sourcePreview=preview;
  ghost = job.replay(ghostTake, set, { inherit: inherit(ghostJob),
    motor: !preview && student ? perform(student, ghostTake) : undefined });
}

let nanComparing=false;
const scoreOf=t=>Math.round(100*scriptQuality(h.job,t));
function helperScoreLine(who){
  const j=jobState();
  return W.skill(who,helperLevel(j),role().best.take);
}

function bow(quote) {
  const n=Math.max(2,Math.min(W.guests.length,visitors(h)));
  const a=(s.encores-1)%n;
  ovation={...quote,age:0,names:W.listenerPair(W.guests[a],W.guests[(a+1)%n])};
  audio.applaud(true);
  for(const id of ['sale','banner','flourish','earlyReturn','discovery'])show(id,false);
  show('bravo',$('alert').hidden && !room);
  paintBow();
}
function paintBow() {
  const o=ovation;
  if (!o) return;
  if (o.age>=156 || h.screen!=='house') {
    ovation=null;show('bravo',false);return;
  }
  hud('bravo',W.applauseLine(o.names,o.gain));
  o.age++;
}

function stats(take) {
  const { steady, release, quiet, score, pictures, passed, caught, lift, pace } = take;
  return {
    steady,
    release,
    quiet,
    score,
    pictures,
    passed,
    caught,
    lift,
    pace,
    regripped: take.regripped,
    verdict: take.verdict,
    problem: take.problem,
    inside: take.inside,
    x: take.path.at(-1)[3],
    habit: habit(take),
  };
}
function verdict(take) {
  if (take.held) return W.held;
  return W[take.step === 2 && take.problem ? take.problem : take.verdict];
}
function moonAdvice(take) {
  if (!take.caught) return W[take.verdict + 'Hint'];

  if (take.lift > 15) return W.lateHint;
  if (take.passed) return take.quiet < 16 ? W.jerkHint : W.nextTry;
  if (take.problem === 'hold') return W.holdHint;
  if (take.pictures < 7) return W.steerHint;
  return take.fluidity < 0.7 ? W.jerkHint : W.nextTry;
}
function seconds(take) {
  const s = Math.abs(take.lift) / HZ;
  return s ? W.number(s,'gap') : 0;
}
function timing(take) {
  return W.timing(seconds(take), take.lift > 0);
}
function learned(source, copy) {
  const style = habit(source);
  if (style === 'early' && copy.lift < 0) return W.sameEarly(seconds(copy));
  if (style === 'late' && copy.lift > 0) return W.sameLate(seconds(copy));
  if (style === 'left' && copy.wobble.bias < 0) return W.sameLeft;
  if (style === 'right' && copy.wobble.bias > 0) return W.sameRight;
  if (style === 'leftDrop' && copy.path.at(-1)[3] < -LIMIT) return W.sameDropLeft;
  if (style === 'rightDrop' && copy.path.at(-1)[3] > LIMIT) return W.sameDropRight;

  if (style === 'slipLeft' || style === 'slipRight') return W.hers[Number(style === 'slipRight')];
  if (style === 'centre') return habit(copy) === 'centre' ? W.sameSteady : W.habits.centre;
  return W.habits[style];
}

function inform(line,to) {
  if(to==='teach' || (['practice','show'].includes(to) && quietPart(viewing())))return;
  if(protectedTime() || undo){
    queue(h,props.includes(to)?'purchase':'notice',line,{line,to});return;
  }
  destination('sale',to);
  show('discovery',false);show('earlyReturn',false);

  if(atHouse()){
    if(!$('alert').hidden)return;
    for(const id of ['bravo','banner','flourish'])show(id,false);
  }
  hud('sale',line);
  show('sale',true);
  saleUntil=ticks+210;
}

function purchase(item,id,count=1) {

  const watch=s.watchLights??0;
  const quote=propQuote(item,count);
  if(!quote)return;

  if(!decision({type:'buy',item,count})) return inform(W.need(W[item],compact(Math.ceil(view(s).shop[item].price-s.echoes))));

  const firstProp=!has('bought');
  if (firstProp) reveal('bought');
  if (atHouse())displayHouse();
  if(room)closeRoom();
  for(const id of ['sale','flourish','banner','discovery','earlyReturn','bravo'])show(id,false);
  undo={item,early:id==='starterProp',round:h.rounds,level:s.gear[item],count:quote.n,cost:quote.cost,watch,until:ticks+300};
  hud('undoBuy',W.undoBuy(W[item]));
  if(atHouse())show('undoBuy',true);else starter();
  audio.prop(item);
  show('finger',false);
  updateMeter(view(s));
  measureSlip();
  checkpoint();
}

// Before the theatre opens, the earnings row carries the single affordable
// prop from the original receipts. Undo occupies the same slot.
function starter(){
  const id='starterProp', el=$(id);
  const active=first() && h.rounds>=3 && has('counter') &&
    !(h.rounds===4 && h.kitchenClock<7200 && has('bought'));
  show(id,active);
  if(!active)return;
  if(undo?.early && undo.round===h.rounds)return hud(id,W.undoBuy(W[undo.item]));
  reveal('wick');
  if(has('bought') && !has('cloth') && h.rounds>=4){
    reveal('cloth');
    // A fast fourth receipt may precede minute two. When the threshold
    // falls inside telling five, honour the fourth-round unlock here.
    h.screenRound=h.rounds===5 && h.kitchenClock>=7200?4:h.rounds;
  }
  if(has('cloth') && h.rounds>=5 && h.rounds>(h.screenRound??0))reveal('seats');
  const v=view(s);
  const choices=props.filter(k=>has(canonical[k]) && v.shop[k].max && propQuote(k)?.rows.some(r=>r.delta>0));
  if(!choices.length)return show(id,false);
  const {item}=offer(v,choices);
  el.dataset.item=item;
  const effect=ui.propEffect(propQuote(item)), o=v.shop[item];
  hud(id,W.propLevel(W[item],s.gear[item])+' · '+W.echoPrice(short(Math.ceil(o.price)))+(ui.disclosure(h,'buy').numbers?'\n'+effect:''));
}
click('starterProp',()=>undo?.early && undo.round===h.rounds?undoPurchase():purchase($('starterProp').dataset.item,'starterProp'));
click('undoBuy',undoPurchase);
function undoPurchase(){
  if(!undo)return;
  if(undo.places){
    const {places,assignments}=undo;
    h.assignments=assignments;
    expireUndo();
    return assignHelpers(places);
  }
  const early=undo.early;
  const {item,level,count,cost,watch,until}=undo;
  if(ticks>=until || s.gear[item]!==level)return;
  s.echoes+=cost;
  s.gear[item]-=count;
  s.purchases[item]-=count;
  if(item==='wicks')s.watchLights=watch;
  h.buys--;
  if(!h.buys)h.unlocked=h.unlocked.filter(id=>id!=='bought');
  undo=null;coin=null;
  show('flight',false);show('undoBuy',false);
  event('undo',{item,count});cue('');
  if(early)starter();else {displayHouse();inform(W.undone(W[item]));}
  checkpoint();
}
function moonAnswer(t){
  if(t.held)return W.held;
  if(!t.score && t.verdict!=='early')return C.noRings;
  if(t.verdict==='wide')return W.fellWide(t.path.at(-1)[3]);
  if(t.verdict==='early')return W.miss(t.verdict,Math.min(2,g.set.knocks.filter(k=>k<t.path.length).length),0);
  return W.answers[!t.caught?t.verdict:t.score>=85?'perfect':t.score>=60?'caught':'close'];
}
const concise=()=>s.kitchen && (h.kitchenClock??0)<15*3600;
// Before separate guidance flags, a best or a kept telling can be the
// only history left. Never turn that evidence into a paid score or a star.
function restoreGuidance(run,book,j) {
  const unmarked=!book.guidedPlay && !book.guidedShow && !book.readings?.take;
  const prior=unmarked && (book.best.take>0 || book.best.rings>0 || j.best>0 || j.takes.length>0);
  // Moon shares the root book. Its shows field counts the entire company.
  const shows=j.job===1?run.moonShows??(run.company.completed===1?run.shows:0):book.shows;
  if(prior || book.n>0 || shows>0 || book.readings?.production>0 || book.best.production>0 ||
      j.showBest || book.lastShow || book.best.show!=null || book.samples?.length ||
      j.takes.some(t=>t.source==='production'))book.guidedShow=true;
  if(prior || book.readings?.take>0 || book.lastPractice || j.takes.some(t=>t.source==='take'))book.guidedPlay=true;
}
function firstPractice(book) {
  return !book.guidedPlay && !book.readings?.take;
}
function firstShow(book) {
  return !book.guidedShow && !book.lastShow && book.best.show===undefined;
}
const leftInShow=()=>h.section?1:Math.max(0,(sim.first?2:sections(h.job))-(g.sections?.length??0));
const missLine=(job,reason)=>C.causes[reason]??C.missed[job-1];
let lastSection, missUntil=0;
function setControls() {
  const prod=h.screen==='play' && h.mode==='production' && !sim.done() && !browsing;
  show('setBar',prod);
  if(prod){
    const left=leftInShow();
    hud('remaining',(h.job===1?W.leftToPlay:W.partsLeft)(Math.max(0,left)));
  }
  show('bank',false);
  ui.write($('bank'),'disabled',true);
  show('bankGuide',false);
}
// Instructions persist across individual beats. Motion, sound and
// judgments report the current beat without replacing the instruction.
let lastMove=-Infinity,moveIndex=0,lastCount=-Infinity;
function movePrompt(){
  if(h.job===1 || h.screen!=='play' || sim.done())return;
  if(h.mode==='learn'){
    const lines=W.taleMoves[h.job-1];
    const move=h.job===5?g.hits:h.job===9?Number(g.phase==='count'):g.i??g.index??0;
    const line=lines[Math.min(move,lines.length-1)];
    if($('moveCue').hidden || $('moveCue').textContent!==line){
      hud('moveCue',line);
      show('moveCue',true);
      if(options.sound==='on' && !demo)audio.tell(line);
    }
    return;
  }
  const words=W.moves[h.job-1];
  const line=h.job===6 && g.phase==='place'?W.partsText.street.place:
    h.job===5 && g.phase==='ready' && !demo?W.partsText.call.start:
    words[Math.min(moveIndex,words.length-1)];
  if(ticks-lastMove>=300 && ($('moveCue').hidden || $('moveCue').textContent!==line)){
    lastMove=ticks;
    if(line===words[moveIndex])moveIndex++;
    hud('moveCue',line);
    show('moveCue',true);
  }
}
function knocksSoFar(set,t){
  let i=0;
  while(i<set.knocks.length && set.knocks[i]<=t)i++;
  return i;
}
const partNames=()=>h.job===1&&h.mode==='production'?C.showMoon:C.names[h.job-1];
function coachLines(){
  if(!performing() || bit)return;
  const trainer=coach??example,n=h.job, pose=trainer?.view()??g;
  const firstMove=n===1 && !h.trained && coach?.index===0;
  show('pauseTake',!firstMove);
  ui.data(stage,'wait',h.waitForPress??'');
  if(h.waitForPress){
    const line=waitLine();
    show('coach',true);
    for(const id of ['beatStory','scoreRule','padKey','moveCue','showFlight'])show(id,false);
    hud('line','');
    hud('actionCue',line);
    hud('caption',line);
    return;
  }
  const i=trainer?.index??coaching.cueIndex(n,pose);
  const tale=n===1?W.storyLines:W.taleMoves[n-1];
  const story=tale[Math.min(n===1&&!trainer?g.motion??i:i,tale.length-1)];
  const phase=trainer?.stage;
  const live=$('line').textContent;
  const moonLine=guided() && g.phase==='ready' ? g.path.length?C.regrip:C.intro :
    !live || live.startsWith('“')?C.moves[0][i]:live;
  let line=trainer?.message || (n===1&&!trainer?moonLine:coaching.prompt(n,pose,i));
  if(firstMove && phase==='show')line=C.lesson[0][0];
  show('coach',true);
  if(trainer){
    ui.data(stage,'guide',phase);
    ui.data(stage,'move',i);
    ui.data(stage,'stroke',trainer.stroke);
    ui.data(stage,'help',trainer.help);
  }
  if(n===8 && trainer)ui.data(stage,'tap',phase!=='show' && pose.ready?String(pose.offer.loop):'');
  const prod=h.mode==='production' && !trainer;
  const row=prod && g.sections?.at(-1);
  if (row!==lastSection) {lastSection=row;missUntil=row?.miss?ticks+90:0;}
  const warning=prod && sim.first && g.sections?.length===1;
  if(prod && n===6 && g.phase==='place')line=C.moves[5][1];
  if (prod && g.phase==='ready' && !g.tickCount)
    line=[5,6,7,8].includes(n)?C.startRing:C.startHold;
  if (prod && sim.waiting && g.phase!=='ready') {
    const mark=cueFor(n,g,pointer!==null,sim.aim);
    if (mark.want==='lift') line=C.lift;
    else if (mark.want==='press') line=C.startHold;
  }
  hud('beatStory',warning?n===1?C.lastPractice:C.noWait:story);
  show('beatStory',warning || !!(trainer||guide));
  hud('actionCue',line);
  hud('caption',line);
  show('scoreRule',!!(row?.miss && ticks<missUntil)||!role().readings?.[h.mode]);
  hud('scoreRule',row?.miss && ticks<missUntil ? missLine(n,row.miss) : C.score(partNames()));
  show('padKey',h.mode==='learn' && n>1 && (role().readings?.[h.mode]??0)<3);
  hud('padKey',C.labels[n-1]);
  show('showFlight',!!(coach||guide));
  hud('showFlight',W.showFlight);
  show('skip',!!coach);
  if(coach)show('playStatus',false);
  if(trainer || n>1){
    hud('moveCue',line);show('moveCue',false);
  }
  if(trainer)show('cues',false);
}
// The counter and the card both show personal pay. Until settlement use
// only completed work. The posted minimum applies to a completed show.
let lastEarned=0,pendingEarned=0,catchUntil=0;
function earnedSoFar(){
  if(h.mode!=='production'||sim.first||h.section)return '';
  const r=heldResult(sim.result(),g.sections,h.lostHolds);
  const work=r.work??0;
  const seconds=r.creditedSeconds??r.seconds;
  if(!work || !seconds)return '';
  const {bonus:amount}=showQuote(s,{job:h.job,terms:h.terms,seconds,banked:work,
    streak:r.streak,openingRate:h.openingRate,hard:h.set?.hard});
  // The helper's fractional carry is unknown until settlement.
  pendingEarned=Math.floor(amount);
  return W.showEarned(W.exact(pendingEarned));
}
function prompts(){
  // Commit the one visible instruction to the live region once. Intermediate
  // feedback can change every frame without repeating the announcement.
  instruction='';
  instructions();
  const spoken=instruction;
  instruction=undefined;
  if(!performing())return hud('caption',spoken);
  const moon=h.job===1;
  const prod=h.mode==='production';
  const progress=jobProgress();
  const left=prod?leftInShow():
    moon?g.set.knocks.length-knocksSoFar(g.set,g.t):(g.count??0)-(g.i??g.index??0);
  show('playStatus',!bit);
  ui.css($('playStatus'),'--done',Math.round(100*(Number.isFinite(progress)?progress:0))+'%');
  if(h.section){
    hud('leftCount',passageLabel(h.section));
    hud('earned','');
  }else if(openingMoon()){
    // Count judged pictures during Show. The free practice uses three knocks.
    hud('leftCount',sim.first?W.guidedSection(3-left):W.sectionNumber(g.phase==='drop'?3:moonSections(g,false).number));
    hud('earned','');
  }else if(ticks-lastCount>=15){
    lastCount=ticks;
    hud('leftCount',!first() && left>0?W.leftCount(left,h.job,prod):'');
    hud('earned',earnedSoFar());
  }
  if(bit)hud('caption',$('line').textContent);
  for(const id of ['part','tip','bankGuide','inheritance','remaining'])show(id,false);
  coachLines();
}
function instructions() {
  if(coach||example)return;
  movePrompt();
  setControls();
  if (bit) {
    show('cues',!bit.done());show('part',false);
    hud('line',g.phase==='ready'?W.holdBit:W.practiseGust(bit.n));
    show('lessonMarks',!bit.done());
    return;
  }
  if (first()) {
    let line;
    const count = knocksSoFar(g.set,g.t);
    const x = g.path.at(-1)?.[3] ?? 0;
    if (g.phase==='drop') {
      const t=g.current;
      line=g.t<IMPACT && !t.held?'':moonAnswer(t);
    } else if (g.phase==='ready') line=g.path.length?W.regrip:guided()?W.yourOrder:h.slowConfirmed && h.pace==='gentler'?W.slowConfirmed:h.rounds===1?(g.holdHint?W.secondTale:W.draught):!h.knowsWind?W.nanShort:!h.knowsKnock?W.nanThree:W.secondTale;
    else if (count) line=W.count[count-1];
    else if(g.set.draught && g.t<90) line=W.nanWind;
    else if (!guided() && (h.rounds===1 || !h.knowsWind) && g.t<120) line=W.nanWind;
    else if (correction(x)) line=correction(x)>0?W.right:W.left;
    else if (guided()) line=W.storyLines[g.motion??0];
    else if (g.t>=g.set.first-150) line=W.lift;
    else if (!guided() && !h.knowsKnock && g.t>g.set.first-330) line=W.storyLines[3];
    else line=W.mark;
    ui.data(stage,'guide',g.guide ?? '');
    ui.data(stage,'motion',g.motion ?? '');
    ui.data(stage,'hold',g.phase);
    show('cues',true);
    show('part',false);
    show('tip',false);
    hud('line',line);
    hud('caption',line);
    return;
  }
  if (small() && h.screen==='play' && !(g.bank && g.phase==='ready')) {
    const prod=h.mode==='production';
    const count = knocksSoFar(g.set,g.t);
    const line = g.phase==='drop' ? verdict(g.current) : count ? W.count[count-1] : g.phase==='ready' ? (g.bank?W.resumeWindow:W.ready) : g.t>g.set.first-130 ? W.lift : prod?W.firstShow:W.mark;
    show('tip',false);show('part',false);show('cues',true);
    const gain=glow && gifts.indexOf(glow.n);
    const signal=line;
    const offset=g.path.at(-1)?.[3]??0;
    const instruction=prod && signal===W.firstShow && correction(offset) ?
      (correction(offset)>0?W.right:W.left) : signal;
    hud('line',instruction); hud('caption',instruction);

    return;
  }
  if ((small() || quiet()) && h.screen === 'replay') {
    show('cues',false);
    hud('caption','');
    return;
  }
  if (h.job !== 1) {
    const bank = !!g.bank && h.mode === 'production' && h.screen === 'play';

    if (bank) hud('bank', W.bankNow);
    const captions = current().captions?.(g);
    if (h.mode === 'learn') {
      const phase = demo ? 'show' : hint() ? 'together' : 'alone';
      if (stage.dataset.guide !== phase) {
        ui.data(stage,'guide',phase);
        phaseAt = ticks;
        hud('inheritance',demo ? W.coach[h.job-1] : hint() ? W.follow : W.alone);
      }
      show('inheritance',false);
      if(h.job===2){
        show('showFlight',!demo && g.stalled>=270);
        hud('showFlight',W.showFlight);
      }
      hud('caption',demo ? W.coach[h.job-1] : captions?.line ?? captions?.hint ?? W.alone);
      return;
    }
    show('tip', false);
    hud('caption', captions ? (captions.line || captions.hint || W.caption(Object.values(captions))) : W.rig[current().meta.id]);
    return;
  }
  const phase = g.phase,
    t = g.t;
  let label = W.steps[g.step],
    line = W.mark,
    tip = '';
  const count = knocksSoFar(g.set,t);
  const near = g.step && t >= g.set.first - 120;
  const playing = phase === 'hold' || phase === 'ready';
  const inDrop = phase === 'drop' && t < IMPACT;
  ui.data($('cues'),'beat',g.step && (playing || phase === 'copy' || inDrop) ? 'yes' : '');
  if (playing) {
    if (g.step) line = W.lift;
    if (phase === 'ready') {
      if (g.path.length) {
        line = earlyLift ? W.interrupted : W.regrip;
        tip = g.step ? W.lift : W.mark;
      } else {
        tip = W.ready;
        if (!g.step) line = W.drift;
      }
    } else if (count) {
      line = t > g.set.third + g.set.late ? W.now : W.count[count - 1];
    } else if (near) tip = W.listen;
    else {
      const x = g.path.at(-1)[3];
      tip = correction(x) ? (correction(x)>0 ? W.right : W.left) : t < 4 * HZ ? W.wind : W.flame;
    }
  } else if (phase === 'handoff') {
    label = W.handoff;
    line = W.habits[habit(g.current)];
  } else if (phase === 'copy') {
    label = count ? W.follows : '';
    line = count ? W.copyCount[count - 1] : W.follows;
  } else if (phase === 'drop') {
    if (g.copy) label = W.copy;
    const take = g.copy || g.current;
    line = verdict(take);
    if (g.copy) {
      if (!markedSlip(g)) tip = learned(g.current, g.copy);
    } else if (!take.caught) tip = moonAdvice(take);
  } else if (phase === 'echo') {
    label = '';
    line = t >= echoedAt(g) ? W.reply : '';
    if (t > echoedAt(g) + 33) tip = W.inside;
  } else if (phase === 'window') {
    line = W.copyCause;
    label = '';
  }
  ui.write($('cues'),'hidden',!playing && !['handoff', 'copy', 'drop', 'echo', 'window'].includes(phase));
  if (h.teaching) label = W.classReady;
  if (g.mode === 'production' || g.mode === 'trick') {
    const prod = g.mode === 'production';
    label = prod ? W.route(g.index + 1, g.set.route.passages, g.streak, Math.floor(g.work)) : W.trick;
    if (playing && !near) {
      line = g.phase === 'ready' ? (g.bank?W.resumeWindow:W.ready) : g.rest && prod && g.bank ? W.rest : W.window;
      if (prod && !g.index && t < 170) tip = W.bankHelp;
      if (prod && !g.index && t >= 170 && t < 360 && jobState().rehearsal.bestStreak < 3) tip = W.three;
      if (g.lastBeat && t - g.lastBeat.at < 42) tip = g.lastBeat.ok ? W.steadyNow : W.broke;
    }
    if (prod && playing && !sim.first) {
      if (g.phase === 'ready' || t % 15 === 0 || g.lastBeat?.at === t || !g.quote) {
        const { now, work, best, then, expected, streak } = sim.preview();
        const price = (seconds, points, run) =>
          productionQuote(atStart(s,1,h.terms), 1, seconds, points, run, h.openingRate, h.set.hard).bonus;
        const bank = Math.floor(price(now, work, best));
        const add = Math.max(0, Math.floor(price(then, expected, streak)) - bank);
        g.quote = [W.shortEchoes(bank), W.shortEchoes(add)];
      }
      label = has('flow') && ui.disclosure(h,'show').numbers ? W.crossing(g.streak, ...g.quote) : '';
      if (!has('flow') && !near) {
        line = g.phase==='ready' ? (g.bank?W.resumeWindow:W.ready) : W.firstShow;
        tip = '';
      }
    }
  }
  if(performing()){
    if((tip===W.left || tip===W.right) && (g.phase==='ready'||g.t<g.set.first))line=tip;
  }else{show('tip',!!tip);show('part',!!label);}
  hud('part', label);
  hud('line', line);
  hud('tip', tip);
  if(!performing())hud('caption', W.caption([line, tip, label, ...current().captions(g)]));
}
function numericScore(r) {
  if(h.mode==='production' && Number.isFinite(r.score))return r.score;
  return h.job === 1 && h.mode!=='production' && r.take ? moon.unpack(r.take).score : Math.round(quality(r.parts) * 100);
}
let arrivalAt,arrivalFrame;
function drawArrival(){
  const age=options.motion==='reduced'?54:Math.min(54,ticks-arrivalAt);
  if(age===arrivalFrame)return;
  const canvas=$('arrival'),c=canvas.getContext('2d');
  const enter=1-(1-age/54)**3;
  const art=arrivalArt;
  if(art)art(canvas,list[h.job-1],120+age,options.motion==='reduced');
  else {c.fillStyle='#a55034';c.fillRect(0,0,960,640);}
  portrait(c,(-130+320*enter),324,125,h.job-1,0);
  arrivalFrame=age;
}
let arrivalArt;
function resultCard(){
  const change=h.change??{}, mode=h.mode, opening=first() && h.rounds===1;
  if(mode==='learn'){
    $('card').dataset.mode=mode;
    arrivalAt=ticks;arrivalFrame=null;
    show('arrival',true);show('lessonChoices',true);
    drawArrival();
    if(!arrivalArt)warmArt().then(paint=>{arrivalArt=paint;arrivalFrame=null;});
    hud('practiceLine',C.practiceLine);hud('showLine',C.showLine);
    hud('helperPay',h.waiting>=1?C.helperIncome(short(Math.floor(h.waiting))):'');
    hud('kind',C.complete);hud('verdict','');
    for(const id of ['earnings','plot','advice','starterProp'])show(id,false);
    show('verse',true);hud('verse',C.student(h.job-1));
    show('go',true);show('homeNow',h.job>1);show('retry',true);
    hud('go',F.practice);hud('retry',F.show);
    detail('go','');detail('retry',firstShow(role())?W.guidedShow:'');
    hud('homeNow',backTo());
    return;
  }
  show('earnings',true);
  show('echoLesson',!!change.firstEcho);
  hud('echoLesson',change.firstEcho?W.echoesExplained:'');
  const take=h.job===1 && mode==='take'?g.current:null;
  const r=take?sim.result():result;
  const score=take?take.score:numericScore(r);
  const best=change.sectionBest??role().best[mode==='production'?'show':mode]??0;
  const trick=mode==='trick', lesson=mode==='learn';
  const label=take?s.kitchen?moonAnswer(take):W[take.verdict]:trick?r.band?W.trickWon(r.band):W.noBand:
    lesson?r.passed?W.lessonDone:W.lesson:mode==='production' && !r.banked?(h.job===1?W.noPath:C.noWork):W.closingScore(score);
  $('card').dataset.mode=mode;
  $('card').dataset.opening=opening?'yes':'';
  hud('kind',change.guided?W.guidedDone:label);
  show('verdict',!change.guided);
  hud('verdict',change.guided?'':W.tally(score,0));
  const paid=W.paid(W.exact(change.liveEchoes??change.burst??0));
  if(mode==='production'){
    hud('earned',W.showEarned(W.exact(change.liveEchoes??change.burst??0)));
    const star=change.guided?{guided:true}:change.showStar;
    if(star){show('showStar',true);hud('showStar',W.starReason(star));}
    const factors=[h.job===3 && (r.banked>0?W.catchLine:W.noCatch),s.tours && F.venuePay(s.bookings&&s.venue==='square'?1.2:1)].filter(Boolean);
    show('catchLine',!!factors.length);hud('catchLine',factors.join(F.dot));
  }
  const bill=change.bill;
  const split=mode==='production'?W.showSplit(change.liveEchoes??0,bill?.shown??0,bill?.band??0):'';
  show('showSplit',!!split);
  hud('showSplit',split);
  hud('payout',change.guided?(mode==='production' && change.liveEchoes?W.guidedFee(W.exact(change.liveEchoes)):W.guided):trick||change.stars&&!change.showStar?paid+F.dot+W.stars(change.stars??h.earned??0):paid);
  hud('high',change.guided?'':W.bestRun(best));
  const id=current().meta.id;
  const weakest=Object.keys(r.parts).reduce((low,k)=>r.parts[k]<r.parts[low]?k:low);
  const tip=take?!score && !take.abandoned && take.offset>=-60?C.missing:moonAdvice(take):trick && !h.earned?
    s.bands[h.job-1]===3?W.trickFull:W.trickMiss(score,h.trickTarget??0,s.bands[h.job-1]):
    h.job===1?trick?W.bandTip:!r.hits?W.noHit:!r.banked?W.noPath:W.productionHelp[weakest]:
    h.job===2 && r.parts.rhythm<=Math.min(r.parts.landing,r.parts.economy)?W.rhythmTip:
    current().tips?.[r.tip]??W.tips[id]?.[r.tip]??W.jobTip[id];
  hud('advice',score>=95?W.highPraise:r.lastMiss ? missLine(h.job,r.lastMiss) : tip||W.tale[id]);
  for(const k of ['plot','scores','high'])show(k,!change.guided);
  show('advice',!change.guided && (score>=95 || !!r.lastMiss || !opening || !score));
  if(change.guided) $('scores').replaceChildren();
  else {
    graph($('trace'),take,g.set,trail);
    const values=h.job===1 && mode!=='production'?
      [(2*r.parts.steady+r.parts.quiet)/3,r.parts.release]:current().meta.parts.map(k=>!r.marked || r.marked.includes(k)?r.parts[k]:undefined);
    const parts=values.map((value,i)=>[partNames()[i],value]).filter(([,value])=>Number.isFinite(value));
    if(h.section && r.marked?.length===1)parts.unshift([W.passage.caught,Number(r.passed)]);
    $('scores').replaceChildren(...parts.map(([name,value])=>{
      const cell=document.createElement('span'), track=document.createElement('i');
      const percent=Math.round(100*value);
      cell.setAttribute('role','meter');cell.setAttribute('aria-label',name);
      cell.setAttribute('aria-valuenow',percent);
      cell.textContent=name+' '+percent;
      ui.meter(track,percent+'%');
      cell.append(track);return cell;
    }));
  }
  const early=first() && s.kitchen && mode==='take' && (!has('offer') || !h.practiceTake);
  const assign=mode==='take' && !h.teaching && !h.copied.includes(h.job) && !early &&
    (first()?!!h.practiceTake:!!selectedTake());
  const advance=lesson && lessonPassed(r);
  show('retry',!early);
  const practiceRetry=mode==='take' && (!first() || change.practice);
  hud('retry',practiceRetry?F.practiceAgain:startText(mode,h.job,false,true));
  detail('retry',practiceRetry?F.personalBest(best):'');
  hud('go',early?W.again:assign?F.watch:advance?startText('take'):backTo());
  detail('go','');
  for(const id of ['go','retry','homeNow'])markCoin($(id),null);
  const another=nextTrick();
  if(another){hud('go',F.nextTrickButton);detail('go','');}
  show('homeNow',early || assign || advance || !!another);
  hud('homeNow',first()?W.backTitleShort:backTo());
  const verse=mode==='take'||mode==='production' ? W.afterPlay[h.job-1][((change.play||1)-1)%3] : '';
  if(change.practice){
    hud('go',F.show);show('retry',true);show('earnings',false);
    detail('go','');
  }
  show('verse',!!verse);
  if(verse)hud('verse',verse);
  if(change.guided && !first()){
    hud('go',backTo());detail('go','');show('retry',true);show('homeNow',false);detail('retry','');
  }
  if(h.section){
    const o=h.section,copy=W.passage;
    hud('kind',passageLabel(o));
    hud('advice',(change.improved?copy.improved:copy.kept)(helperName(o.job)));
    hud('payout',o.kind==='review'?copy.practice:paid);
    show('advice',true);show('verse',o.kind==='cover');hud('verse',copy.retryNote);
    hud('go',backTo());detail('go','');hud('retry',copy.again);detail('retry','');
    show('homeNow',false);
    return;
  }
  starter();
}
function showScreen() {
  clearSpotlight();
  if(h.screen!=='result')detail('retry','');
  if (reading()) return;
  returning = 0;
  tray=false; room=''; chosenPupil=null;
  saleUntil=0;
  show('sale',false);
  show('countIn', false);
  wake();
  for (const k of ['lessonMarks','flourish','banner','skip','setBar','duo']) show(k,false);
  guideAge=readyTicks=0;
  show('bankGuide',false);
  show('title', title);show('place',false);
  if (title || h.screen!=='house') {choice=null;ovation=null;show('bravo',false);}
  show('bill',title);
  show('coach',false);show('padKey',false);
  show('playStatus',false);show('showFlight',false);show('moveCue',false);lastMove=lastCount=-Infinity;moveIndex=0;
  show('undoBuy',false);show('starterProp',false);show('discovery',false);
  show('alert',storeFailed && !protectedTime());
  show('pauseTake',performing() && !!bit);
  if(protectedTime()){coin=null;show('flight',false);glow=null;}
  show('replaySpeed',false);show('endCopy',false);
  show('fresh',false);
  show('arrival',false);show('lessonChoices',false);
  show('echoLesson',false);show('showSplit',false);show('showStar',false);show('catchLine',false);show('catchFlash',false);
  if(title || h.screen!=='house'){
    plain('learnFirst','');
    for(const id of ['playNext','moonTale'])detail(id,'');
  }
  show('version',title);
  show('notice',title || resumedNotice);
  show('exitScene',false);
  show('handle',false);
  show('loop',false);show('practise',false);
  show('earlyReturn',false);
  show('echo',false);
  show('finger',false);
  stage.dataset.met=h.unlocked.join(' ');
  stage.dataset.played=String(showStage());
  stage.dataset.initial = first() ? 'yes' : '';
  stage.dataset.movement=options.motion;
  stage.dataset.guide = '';stage.dataset.tap='';stage.dataset.wait='';
  stage.dataset.marks = '0';
  $('card').dataset.first = first() ? 'yes' : '';
  $('card').dataset.solo='';
  show('settings',!performing());
  const home = h.screen === 'house' && !title;
  if (!home) {plan=null;$('theatre').dataset.house='';}
  const report = h.screen === 'result' && !title;
  const score = !title && h.screen === 'play' && sim.done() && !bit;
  stage.inert = title || home || report || score;
  syncHand();
  if (h.job === 1 && h.screen === 'play') g.pupils = h.teaching;
  if (guided() && !sim.done()) { g.guide='together';g.motion??=0; }
  stage.dataset.hold = title ? '' : home ? 'house' : report ? 'result' : (g.phase ?? 'play');
  stage.dataset.job = list[h.job - 1];
  stage.dataset.mode = h.mode;
  stage.dataset.guest = !title && h.screen === 'play' && h.job !== 1 ? 'yes' : '';
  stage.dataset.scene = title ? saved ? 'return' : 'title' : home ? 'house' : report || score ? 'card' : h.screen;
  stage.setAttribute('aria-label', h.job === 1 ? W.stage : W.rig[current().meta.id]);
  hud('saved',W.savedTick);
  $('saved').setAttribute('aria-label',W.saved);
  show('house', home);
  if((report || score) && $('card').hidden){
    resultAt=performance.now();
    focusResult=true;
    for(const k of [' ','Enter'])if(pressing.has(k))finishingKeys.add(k);
  }else if(!report && !score){
    resultAt=-Infinity;focusResult=false;finishingKeys.clear();
  }
  show('card', report || score);
  if(!report && !score)retelling=null;
  show('reviewClip',false);
  show('homeNow',false);
  hud('caption','');
  show('since', title && saved && hasThread());
  if (saved) {
    hud('since', h.settled!=null && awayTells<1 && awayGross<1 ? W.settled(compact(h.settled)) : away);
    if(title)hud('place', W.place);
  }
  for (const id of ['bank', 'tip', 'cues', 'inheritance', 'payoff']) show(id, false);
  if (title) {
    if (houseMode) playGhost();
    if(saved) {
      updateMeter(view(s),true);

    } else updateMeter(view(s), true);
    resizeView();
    measureStage();
    draw();
    return;
  }
  demo = null;
  if (!coach && h.screen === 'play' && h.job > 1 && h.mode === 'learn') {
    togetherTicks = 0;
    if (current().bots && !role().trained && !role().shown) {
      demo = { sim: current().create({mode:'learn',seed:s.seed,set:h.set,pace:h.pace,inherit:inherit()}), age:0 };
    }
  }
  if (h.screen === 'replay') payoff();
  if(home || report)playGhost();
  if(home){
    displayHouse();
    if(reading())return;
  }else if(report || score)resultCard();
  else prompts();
  updateMeter(view(s),true);
  if(h.screen==='play' && h.job>1){
    traces=transfer(carried(h.job),selectedTake);
    cueTicks=0;
  }
  hud('exitScene',first()?W.backTitleShort:W.backStage);
  $('exitScene').setAttribute('aria-label',first()?W.backTitle:W.leave);
  show('exitScene',h.screen==='replay');
  if (h.screen==='play' && !sim.done() && !bit) {
    show('handle',h.job>1 && ![5,8].includes(h.job));
    stage.style.setProperty('--picture',pictureHeight(h.job)*100+'%');
  }
  if (mounted !== surface() || (lightAvailable && options.look==='c' && activeLook!=='c' && !failedLook && (houseMode || mounted.mountC || mounted===duet))) install();
  else resizeView();
  measureSlip();
  if(home)arrange();
  if(home || report || score)keyTip.el.classList.toggle('on',false);
  if(!home && !report && !score)boardFocus();
  checkpoint();
}
// Name the page that home() opens.
const backTo=()=>h.page==='parts'?F.backParts:F.backStage;
let armAt=0;
function play(mode, again = false, section) {
  if(section)h.section=section;
  else delete h.section;
  // Non-Moon shows can start with a single tap. Ignore the carry-over
  // touch entirely, including its lift, before accepting a new pointer.
  armAt=mode==='production' && h.job>1 && !keyboard ? performance.now()+500 : 0;
  ui.data(stage,'armed',armAt?'no':'');

  cancelTravel();clearOrder();
  coach=guide=example=null;
  awaitingInput=true;
  delete h.waitForPress;
  delete h.lostHolds;
  delete h.previewPart;delete h.firstDrop;
  partCard=0;
  if(!first()){ if(h.page!=='stage')h.page=h.job===1?'stage':'parts';if(h.job>1)h.partsJob=h.job;h.lastPart=h.chosenPart=h.job; delete h.newPart; }
  startRun();
  clearGrip();
  strokes.length = 0;
  preview = null;
  selected = '';
  const repeatPractice = again && mode === 'learn' && g.step === 1;
  const book = role();
  h.set =
    h.job === 1 && mode !== 'production'
      ? mode==='take' && s.kitchen ? {calm:guided(),draught:first()&&h.rounds===1,tale:first()?h.rounds+1:Math.max(2,(h.tellingNumber??h.rounds)+1),lead:true,short:true} : null
      : current().sets(
          s.seed,
          mode === 'production' ? (again ? Math.max(1, book.n) : book.n + 1) : 1,
          s.venue
        );
  // The page plays a shorter score. Keep the flag on the recording so
  // old full-length recordings and in-progress checkpoints replay exactly.
  if(mode==='take' && [5,6,7].includes(h.job)) h.set={...h.set,short:true};
  if(h.job===2 && (mode==='take'||mode==='learn')){
    book.flights=(book.flights??0)+1;
    h.set={...current().sets(s.seed,1+(book.flights-1)%5,s.venue),weather:true};
  }
  if(h.job===2){
    book.skies=Number.isSafeInteger(book.skies) && book.skies>0 && book.skies<1e9 ? book.skies+1 : 1;
    h.set={...h.set,weather:true,sky:book.skies};
  }
  if (mode === 'production' && hardMode()) h.set = moon.sets(s.seed, h.set.n, s.venue, true);
  h.pace=options.pace;
  delete h.lastBank;
  lastEarned=pendingEarned=0;
  contract=null;
  if(mode==='production' && !section && !firstShow(book)){
    const q=estimate(mode,h.job);
    contract=accepted??{job:h.job,amount:Math.ceil(q.bonus),usual:q.work.usual??62};
  }
  accepted=null;
  h.terms=terms(s,h.job,mode);
  if(section)h.terms=section.terms??=h.terms;
  h.atCurtain=view(s).perSecond;
  h.startLevel=helperLevel(jobState());
  h.startReach=liveReach(s);
  h.startRehearsal=jobState().rehearsal.level;
  delete h.rebuiltBy;
  h.openingRate = mode === 'production' ? h.terms.rate : 0;
  h.openingLevels=props.reduce((n,k)=>n+s.gear[k],0);
  h.bareRate=mode==='production' && h.openingLevels ?
    liveUnit({...s,gear:{wicks:0,cloth:0,seats:0},auto:{}}) : h.openingRate;
  h.waiting = 0;
  h.idleBeforeGrip=0;
  h.change = null;
  h.replaced = false;
  trail=[];
  point = { x: 0.5, y: 0.5 };
  cue('');
  h.mode = mode;
  h.intro = 0;
  h.screen = 'play';
  h.played = Math.max(h.played,h.job);
  const firstRun=(s.kitchen || book.trained) && mode==='take' && firstPractice(book);
  sim = current().create({
    mode,
    exercise:h.job===2 && firstRun && !book.skipped,
    seed: s.seed,
    set: h.set,
    pace: h.pace,
    inherit: inherit(),
    practice: repeatPractice,
  });
  if(mode==='production'){
    sim=section?oneSection(current(),sim,section.index):runSet(h.job,sim,firstShow(book));
    if(section?.index)h.waitForPress='resume';
  }
  if(current().bots && (mode==='learn'||firstRun && !book.skipped)){
    const spec={seed:s.seed,set:h.job===1?{tale:1,short:true,lead:true,calm:true}:current().sets(s.seed,1,s.venue),
      pace:h.pace,inherit:inherit()};
    if(mode==='learn'){
      if(h.job===1)sim=lesson();
      coach=coaching.rehearsal(current(),spec);
    }else guide={idle:0,spec};
  }
  h.assisted=!!guide || guided();
  g = sim.view();
  audio.paper();
  sceneStart=ticks;
  clip=loop=null;
  capture=mode==='take'?passage(current(),{mode,seed:s.seed,set:h.set,pace:h.pace,inherit:inherit()}):null;
  if (first() && mode==='take') {
    if(h.rounds===1) { audio.gust(); h.knowsWind=false; }
    if (guided()) {g.motion=0;g.guide='together';reveal('still');}
    else if (!has('last')) reveal('last');
    if (!has('telling')) reveal('telling');
  }
  showScreen();

}
function home(comparing=false) {
  delete h.section;
  bit=coach=guide=example=null;
  delete h.waitForPress;delete h.lostHolds;
  clearGrip();
  audio.cancel();
  preview = null;
  selected = '';
  h.screen = 'house';
  delete h.lastBank;
  h.pause=!comparing;
  h.copy = null;
  h.age = 0;
  h.teaching = false;
  if (h.job > s.completed) h.job = s.completed;
  migratePosition(h,view(s),companySize());
  if (s.reveals.length && s.reveals[0] === h.job) {
    act(s, { type: 'reveal', job: h.job });
    if (h.job !== 1) cue('learned');
  }
  if (away && gapPaid>=60) cue('away');
  else if (h.mode==='production' && h.shows && h.shows%3===0 && jobState(1).student?.flourishes?.length)
    cue('favorite');
  showScreen();
}
// A Show may bank before the job can export a complete replay. Store the
// actual marks and hand trace separately from the last usable timing anchors.
// Never invent missing anchors or send a partial tape through replay().
let trail=[];
function keep(t,fromOffer=false,r){
  const j=jobState(),book=role(),before=selectedTake(),archive=!!before && !first();
  if(!t && !archive)return false;
  if(t && (!validate(t) || t.job!==current().meta.id))return false;
  if(!archive && !t.passed && (before || h.job!==1 || first() && !fromOffer))return false;
  const motion=t??before;
  const previous=j.take, mode=h.mode;
  const parts=Object.values(r?.interrupted?r.parts:t?.parts??r.parts);
  const sample=trail.length?Array.from({length:Math.min(trail.length,100)},(_,i)=>
    trail[Math.floor(i*trail.length/Math.min(trail.length,100))]):[];
  const style=t?Object.values(t.style).slice(0,4).map(n=>clamp(n,-1,1)):
    [sample.reduce((a,b)=>a+b,0)/Math.max(1,sample.length)/1000];
  if(!act(s,{type:'take',job:h.job,parts,style,taught:!before,scoredByPage:true,pending:!before,archive:archive?mode:null,
      miss:!t?.passed && !r?.passed && !r?.banked}) || !j.takes.includes(j.last))return false;
  const id=j.last.id;
  if((h.job>1 || !t) && sample.length)(book.trails??={})[id]=sample;
  book.library[id]=motion;
  (book.sets??={})[id]=t?h.set:book.sets[previous.id];
  if(h.job===1){
    h.lastTrace=id;
    (book.tellings??={})[id]=fromOffer?h.practiceRound:mode==='take'?(h.tellingNumber??h.rounds)+1:id;
  }
  if(first() && before && (!before.passed || takeFactor(h.job,j.last)>takeFactor(h.job,previous)))
    act(s,{type:'assign',job:h.job,id});
  if(archive){
    reveal('reels');reveal('compare');
    if(mode==='take' && j.student && (t?.passed || r?.passed))
      learn(j.student,[{...j.take,quality:scriptQuality(h.job,j.take)}],0,true);
  }
  prune(book,j);
  return j.take?.id===id;
}
function prune(book,j){
  for(const table of [book.library,book.sets,book.tellings,book.trails]){
    if(table)for(const id of Object.keys(table))if(!j.takes.some(t=>String(t.id)===id))delete table[id];
  }
}
function firstCopy() {
  startRun();
  if (h.job===1 && !has('knock')) reveal('knock');
  if (!selectedTake() && h.job===1 && h.practiceTake) keep(h.practiceTake,true);
  if(!jobState().student)enrol(jobState(),false,true);
  adoptBest(s);
  h.copy = selectedTake() ?? sim.result().take;
  h.age = 0;
  fast = false;
  h.performer = structuredClone(jobState().student);
  h.previousHand=null;h.practiceTake=null;
  sim = performanceCopy(current(), h.copy, 0, h.performer,h.job===1 && !h.copied.includes(1) && !!s.kitchen);
  g = sim.view();
  h.screen = 'replay';
  if (rest('copy','handoff')) return;
  audio.paper();
  showScreen();
}
function speedUp() {
  if (blocked() || h.screen !== 'replay' || !h.copied.includes(h.job) || browsing || sheet.open) return;
  fast = !fast;
  payoff();
  event('speed', { job: h.job, fast });
}
let lastPay=-Infinity;
function payoff() {
  show('replaySpeed',h.copied.includes(h.job));
  hud('replaySpeed',fast ? W.watch : W.quick);
  if (h.performer) {
    ui.data($('payoff'),'answer',h.age>=(h.job===1 && !h.copied.includes(1)?debutTicks:answerAt)?'yes':'');
    const pupil = h.performer;
    show('payoff',true);
    const who = W.helpers[h.job-1];
    const debut=s.kitchen && h.job===1 && !h.copied.includes(1);
    const habit=debut?(h.age<150?W.nervous:h.age<330?W.copiedWind:h.age<615?W.copiedEnd:W.stumble):
      h.age<200?W.watchingYou(who,pupil.examples):h.job===1&&!h.copied.includes(1)?W.stumble:helperScoreLine(who);
    let profit=debut?(h.age>=150 && h.age<615?W.compareLine:h.age>=615?W.inHouse(who):''):'';
    if(!h.copied.includes(h.job) && h.age<260){
      const id='helper'+h.job;
      if(!h.beats.includes(id))h.beats.push(id);
      profit=W.beats[id].join(' ');
    }
    hud('habit',habit);hud('profit',profit);
    return;
  }
  const answer = h.age >= answerAt;
  const factor = takeFactor(h.job, jobState().take);
  const u = options.motion === 'reduced' ? 1 : clamp((h.age - answerAt) / 55);
  const multiplier = 1 + (factor - 1) * u;
  show('payoff', true);
  ui.data($('payoff'),'answer',answer ? 'yes' : '');
  // Fast replay advances three samples per tick. Count elapsed ticks.
  if(!answer)lastPay=-Infinity;
  if(!answer || ticks-lastPay>=15){
    if(answer)lastPay=ticks;
    hud('habit', answer ? W.answerRate(W.audiences[Math.min(h.job, list.length - 1)], W.rateLabel(rate(s))) :
      W.caption([W.helpers[h.job - 1], sim.trait]));
    hud('profit',answer ? W.costFactor(W.formatFactor(multiplier)) : '');
  }
}
function showIntro() {
  const intro = h.intro < 180;
  const showing = (h.job<=2 && intro || cueTicks > 0) && traces.length && !g.bank;
  show('inheritance',false);
  if (showing) hud('inheritance', h.job<=2 && intro ? W.sceneLink[current().meta.id] : liveCue);
}
const helperLevel=j=>j.student?Math.round(100*credited(j.student)):0;
const completedMoon=t=>t.score>0 && t.pictures>0 && !['early','late'].includes(t.verdict);
const lessonPassed=r=>!!r?.passed && numericScore(r)>0;
function finishSection(){
  const o=h.section,job=o.job;
  const r=sim.result(),row=g.sections?.[o.index];
  if(h.lostHolds?.includes(o.index)){
    r.score=r.hits=0;r.passed=false;
    for(const k in r.parts)r.parts[k]=0;
  }
  if(job===9)r.marked=row?.kind==='lift'?['timing']:['shape','moon'];
  if(!r.passed)for(const k in r.parts)r.parts[k]=0;
  const {paid,improved,best}=settleSection(s,o,r.score,h.terms);
  h.change={...recordFlags,before:0,after:0,factor:0,points:0,burst:paid,liveEchoes:paid,improved,sectionBest:best};
  result=r;h.screen='result';
  event('take',{job,mode:o.kind==='cover'?'production':'take',kind:o.kind,index:o.index,parts:r.parts,score:r.score,paid,improved});
  clearGrip();audio.cancel();if(improved)audio.note(3);
  showScreen();
}
function finish() {
  if(h.section)return finishSection();
  const r = heldResult(sim.result(),g.sections,h.lostHolds),
    job = h.job,
    book = role(),
    j = jobState();
  // A lesson, a corrected practice or a stopped show is an exercise.
  // Finish the tutorial, never the job. Do this before ANY score mutation.
  if(h.mode==='learn' || h.mode==='take' && (guide || guided() || h.assisted) ||
      h.mode==='production' && sim.first){
    if(h.mode==='take'){
      book.guidedPlay=true;
      if(first()){
        h.rounds++;h.tellingNumber=h.rounds;
        h.weak=numericScore(r)<40?1:0;
        for(const id of ['result','face1','face2'])reveal(id);
      }
    }
    let fee=0;
    if(h.mode==='production' && !book.guidedShow){
      const before=s.echoes;
      if(!act(s,{type:'guided',job,terms:h.terms,idle:h.atCurtain}))throw Error('Invalid guided show');
      fee=Math.round(s.echoes-before);
      book.guidedShow=true;
    }
    h.rehearsing=false;h.improved=false;
    guide=example=null;
    h.change={...recordFlags,guided:true,play:first()?1:0,before:0,after:0,factor:0,points:0,burst:fee,liveEchoes:fee,helperEchoes:Math.floor(h.waiting||0)};
    if(job!==1 || h.mode!=='take'){
      result={...r,take:null};h.screen='result';
      event('take',{job,mode:h.mode,parts:r.parts,seconds:r.seconds,score:numericScore(r),guided:true,fee});
    }
    clearGrip();audio.cancel();showScreen();return;
  }
  if(h.rehearsing && job===1 && h.mode==='take' && first()){
    // Kitchen practice uses the same ring and count as the public telling.
    // Keep a personal score. No sale, listener or helper credit.
    h.rehearsing=false;guide=example=null;
    book.best.take=Math.max(book.best.take,numericScore(r));
    h.change={...recordFlags,play:1,before:0,after:0,factor:0,points:0,burst:0,practice:true};
    clearGrip();audio.cancel();showScreen();return;
  }
  guide=example=null;
  if(h.mode==='take'||h.mode==='production')rememberScore(j,numericScore(r));
  const startStars=s.stars;
  const oldFactor = takeFactor(job, j.take);
  const priorLink = carried(job+1).find(e=>e.origin===job);
  const before = view(s).perSecond,
    wallet = s.echoes,
    funds = s.lifetime,
    prior = j.rehearsal.points;
  const { seconds, work, streak, banked, hits, attempts, passed, parts } = r;
  const house=s.listeners;
  const nellAlone=s.completed===1;
  const beforeAudience=listeners(s);
  let lesson,bill,showStar;
  const high=book.best.take;
  const firstLesson=h.mode==='learn' && book.best.learn===undefined;
  // The moon updates its personal best on the drop, before this receipt.
  if(job!==1 || h.mode!=='take')h.improved=high>0 && h.mode==='take' && numericScore(r)>high;
  audio.cancel();
  clearGrip();
  const cheers = h.mode === 'production' && firstStreak(s, job, streak, banked);
  if (simpleHouse() && has('copy') && (banked || passed))
    h.liveTime=(h.liveTime ?? 0) + Math.min(seconds, h.mode==='production' ? 180 : 29);
  if (h.mode === 'production') {
    const performance={
        type: 'production',
        job,debut:!!book.trained || !!book.guidedShow,
        offer:contract,score:numericScore(r),passed,
        seconds,
        creditedSeconds: r.creditedSeconds,
        streak,
        banked,
        openingRate: h.openingRate, terms:h.terms,
        hard: job === 1 && h.set?.hard === true,
    };
    const priorBest=j.showBest,due=encoreDue(s,j);
    const receipt=showQuote(s,performance);
    if(!act(s,performance))throw Error('Invalid production');
    showStar={prior:priorBest,best:j.showBest,early:!has('tourChoice'),won:s.stars>startStars,score:performance.score,due};
    book.guidedShow=true;
    book.n = Math.max(book.n, (h.set ?? g.set.route).n);
    if(job===1)h.moonShows=(h.moonShows??h.shows)+1;
    if (banked > 0) {
      h.shows++;
      book.lastShow = { seconds, points: j.rehearsal.points - prior };
      book.samples=[...(Array.isArray(book.samples)?book.samples.slice(-2):[]),
        {score:numericScore(r),seconds:r.creditedSeconds??seconds,banked,streak}];
    }
    h.replaced = keep(r.take,false,r);
    if(g.sections)teachPassages(s,job,g.sections.map((row,i)=>h.lostHolds?.includes(i)?0:Math.round(100*row.score)));
    const score=numericScore(r);
    h.improved=passed&&banked>0&&book.best.show!==undefined && score>book.best.show;
    if(j.showBest)book.best.show=j.showBest;
    book.best.take=Math.max(high,...j.takes.map(scoreOf));
    book.best.production = Math.max(book.best.production, j.rehearsal.points - prior);
    const burst = s.lifetime - funds;
    if(burst>0 && s.kitchen && h.openingRate>0){
      // Lock prices on entry. Attribute each whole echo once, including
      // the fractional carry that actually crossed the wallet boundary.
      const span=Math.min(300,r.creditedSeconds??seconds), points=j.rehearsal.points-prior;
      const whole=value=>Math.floor(wallet+value)-Math.floor(wallet);
      const rate=Math.min(h.openingRate,h.bareRate||h.openingRate);
      const plain=whole(pay(s,'production',span,points,rate));
      const full=whole(pay(s,'production',span,points,h.openingRate));
      const extra=whole(pay(s,'production',span,points,h.openingRate,cheers));
      const natural=whole(receipt.natural);
      const each=Math.floor(Math.min(plain,rate*span*4.45)/beforeAudience);
      const total=receipt.whole;
      bill={shown:lastEarned,each,count:beforeAudience,reach:h.startReach??liveReach(s),level:h.startRehearsal,work:plain-each*beforeAudience,levels:h.openingLevels,
        gear:full-plain,streak:extra-full,hard:natural-extra,band:total-natural,total};
    }
    event('production', {
      job,
      n: book.n, score,
      seconds,
      creditedSeconds: r.creditedSeconds ?? seconds,
      hard: job === 1 && h.set?.hard === true,
      work,
      streak,
      banked,
      hits,
      attempts,
      passed,
      parts,
      burst,
    });
    if (burst > 0) {
      cue('answer');
      audio.echo();
    }
  } else if (h.mode === 'trick') {
    const old = s.stars;
    act(s,{type:'attempt',job});
    h.triedTrick=true;
    r.band=passed?trickBand(numericScore(r)):0;
    if(r.band)act(s,{trick:job,band:r.band,terms:h.terms});
    h.trickTarget=trickMarks[s.bands[job-1]];
    h.earned = s.stars - old;

    event('trick', { job, band: r.band, earned: h.earned, parts });
    book.best.trick = Math.max(book.best.trick, numericScore(r));
  } else if (h.mode === 'take') {
    h.replaced = keep(r.take,false,r);
    if (job===1) h.tellingNumber=(h.tellingNumber??h.rounds)+1;
    book.best.take = Math.max(book.best.take, numericScore(r));
  } else if (job !== 1) book.best.learn = Math.max(book.best.learn || 0, numericScore(r));
  if (job !== 1) event('take', { job, mode: h.mode, parts, passed, seconds, score: numericScore(r) });
  if (first() && h.mode === 'take') {
    h.rounds++;
    graphStart=ticks;
    h.knowsWind ||= !g.set.calm && g.current.pictures>=5;
    h.knowsKnock ||= g.current.caught;
    const t=g.current;
    h.previousHand=r.take;
    const complete=completedMoon(t);
    if (complete && (!h.practiceTake || numericScore({take:h.practiceTake})<t.score)) {
      h.practiceTake=r.take;
      h.practiceRound=h.rounds;
    }
    h.lastLate = Math.abs(t.lift)>15;
    h.weak=t.score<40?(h.weak??0)+1:0;
    h.gentleOffer=!h.offeredSlow && h.weak>=3 && options.pace==='standard';
    if (h.gentleOffer) h.offeredSlow=true;
    h.successes+=Number(passed);
    if(complete){
      lesson=telling(s,t.score/100);

      milestones();
    }
    if (!has('result')) {
      reveal('result');
      h.lastCard=h.kitchenClock;
      audio.unfold('large');
    }
    if (h.rounds>=6 && !has('offer')) grant('offer');
  }
  if((h.mode==='take' || h.mode==='learn') && !passed) {
    clip=capture?.excerpt();clipJob=job;

  }
  const partial=h.mode==='take' && !passed && numericScore(r)>0;
  const payable=passed || partial;
  if (!first() && payable && (before || h.mode==='take') && (h.mode==='take' || h.mode==='trick' && j.take && h.earned>0)){
    const score=numericScore(r);
    const changed=h.terms && props.some(k=>h.terms.gear[k]!==s.gear[k]);
    const idle=changed && h.mode==='take'?h.terms.rate*seconds:Math.max(0,h.waiting-(h.idleBeforeGrip||0));
    if(h.mode==='take'){
      book.lastPractice={seconds,score};
      lesson=practiceQuote(atStart(s,job,h.terms),seconds,score/100,idle);
    }
    if(!act(s,{type:'performance',mode:h.mode,job,seconds,quality:lesson?score/100:quality(parts),idle,partial,terms:h.terms}))
      throw Error('Invalid performance');
  }
  if(s.kitchen && (first() || s.listeners)){
    h.watchers=listeners(s);
    for(let n=1;n<=Math.min(8,h.watchers);n++){
      if(first())reveal('face'+n);
      else grant('face'+n);
    }
    if(h.watchers===12)grant('groups');
  }
  if (has('copy')) milestones();
  if(s.tours && !first() && h.job===1 && mastered(s) && !has('hard')) {reveal('hard');featured('hard');}
  if(h.mode==='trick' && h.earned && !has('buyer')) {
    reveal('stars');if(aids.buyer(h)){reveal('buyer');featured('buyer');}
  }
  const coin=job===2 && h.mode!=='learn' && numericScore(r)>0 && !passed && s.lifetime===funds && !r.banked;
  if(coin)
    act(s,{type:'consolation',job});
  {
    const training=!first() && j.student && h.mode==='take' && (s.kitchen || passed)?{from:h.startLevel??helperLevel(j),to:helperLevel(j)}:null;
    const explainGrade=!!lesson && !h.sawGrades && (!first() || h.rounds>=3 && (s.listeners>2 || lesson.levels));
    const topGrade=!!lesson && lesson.skill===10 && !h.sawTopGrade;
    if(topGrade)h.sawTopGrade=true;
    const readings=book.readings??={};
    const reading=readings[h.mode]=(readings[h.mode]||0)+1;
    h.change = {
      ...recordFlags,showStar,stars:s.encores?s.stars-startStars:0,reading,play:(readings.take??0)+(readings.production??0)+Number(job===1 && !!book.guidedPlay),firstLesson,training,nellAlone,topGrade,
      before:training?h.atCurtain??before:before,
      oldFactor,
      priorLink: priorLink && { value: priorLink.value },
      waiting: h.waiting ?? 0,
      gradeKey:explainGrade,lesson,coin,bill,beforeAudience,afterAudience:s.listeners,house,levels:props.reduce((n,k)=>n+s.gear[k],0),
      after: view(s).perSecond,
      factor: takeFactor(job, j.take),
      points: j.rehearsal.points - prior,
      cheers,
      burst: s.lifetime - funds,
      // Attribute whole echoes at the same boundary the counter crosses.
      liveEchoes: Math.floor(s.echoes)-Math.floor(wallet),
      helperEchoes: Math.floor(wallet)-Math.floor(wallet-(h.waiting??0)+1e-8),
    };
    if(h.mode!=='learn')book.receipt={bill,lesson,training,live:h.change.liveEchoes,helper:h.change.helperEchoes};
    if(explainGrade)h.sawGrades=true;
    // The house can grow by two. Meet one person at a time. Let someone
    // who already paid for an earlier telling applaud a later performance.
    const seat=h.metListeners??(first()?2:beforeAudience);
    const welcome=first()?h.rounds>=3 && s.listeners>2 && seat===2 && !!lesson :
      h.mode==='production' && banked>0 || h.mode==='take' && passed;
    if(welcome && seat<s.listeners && guestNames[seat]){
      h.change.guestSeat=seat;
      h.metListeners=seat+1;
    }
    if (h.replaced) audio.note(2);
    event('receipt', {
      job,
      mode: h.mode,
      bonus: h.change.burst,
      waiting: h.change.waiting,
      from: oldFactor,
      to: h.change.factor,
    });
  }

  if(h.mode==='take'||h.mode==='production'){
    h.receipts++;
    if(!first() && (++h.storyAt%3===1))h.change.verse=h.verse++%W.verses.length;
  }
  if (job !== 1 || ['production', 'trick'].includes(h.mode)) {
    result = h.mode==='learn' ? {...r,passed:lessonPassed(r)} : r;
    h.screen = 'result';
  }
  let reward;
  if (first()) reward=s.lifetime>=1 && !has('counter')?'counter':null;
  else if (h.mode==='trick' && r.band && !has('stars')) reward='stars';
  else if (job===7 && h.mode==='take' && passed && h.replaced && !has('ending')) reward='ending';
  else if (job===9 && h.mode==='take' && passed && !has('night_lastLift')) reward='night_lastLift';
  else if (h.shows>2 && has('compare') && !has('waiting') && h.change?.before) reward='waiting';
  else if (h.counted>=19 && !has('flow')) reward='flow';
  else if (s.kitchen) reward=incidental(h);
  if(reward==='counter'){
    reveal('counter');
    h.change.firstEcho=true;
    event('promotion',{id:'counter',job});
  }
  if (!rest(reward,'result')) {
    showScreen();
    if (reward==='counter')echoSound();
  }
}
function beginGame() {
  title = false;
  if (saved && !running && !document.hidden) {returnFrom(loadedAt);arrive();}
  if (!saved) audio.start();
  startRun();
  if (h.screen === 'play' || h.screen === 'replay') g = sim.view();
  // An older guide can resume beyond the new two-section finish.
  if (h.screen==='play' && h.mode==='production' && sim.first && sim.done())return finish();
  if (away && gapPaid>=60 && h.screen === 'house') cue('away');
  last = performance.now();
  guideControl(null);
  if (h.fold) {
    if(!mounted)install();
    selected=h.screen==='house'?'':h.fold.ticket;
    if (h.fold.phase==='read') return speak();
    showScreen();draw();pointOut();
    return;
  }
  if (guided() && !sim.done() && !g.path.length && g.phase==='ready'){
    if(!h.trained && !h.skipped){
      if(!h.chapters.includes('moon'))h.chapters.push('moon');
      return play('learn');
    }
    return play('take');
  }
  if (h.screen==='house' && h.settled!=null) {
    if (h.settled) cue('answer');
    delete h.settled;
  }
  showScreen();

}
addEventListener('pointerdown', () => {
  if (!sheet.open && !browsing && !blurred) audio.start();
}, { capture: true, once: true });
click('begin', ()=>{
  if(passage)return beginGame();
  audio.start();
  loadPlay().then(()=>{if(title && !sheet.open && !document.hidden)beginGame();},
    ()=>hud('begin',W.loadAgain));
});
// The cut-out moon is also a way to start. Keep the named button for keys.
$('title').addEventListener('click',e=>{
  if(!title || saved || e.target!==$('title'))return;
  const {left,top,width,height}=stage.getBoundingClientRect();
  if(Math.hypot(e.clientX-left-.54*width,e.clientY-top-.419*height)<=Math.max(32,1.6*radius(width,height)))
    $('begin').click();
});
click('skip',()=>{
  show('skip',false);
  if (bit) return home();
  if(coach){
    role().skipped=true;
    return play('take');
  }
  if (h.firstDrop) {
    h.firstDrop=false; guideControl(null); displayHouse();
  } else if (h.screen==='replay') {
    h.age=sim.step(copyTicks,audio);
    replayFrame();
  } else if (h.mode==='learn' && h.job>1) {
    // Skip the entire lesson without signing or scoring a take.
    demo=null;
    role().shown=role().solo=true;
    return play('take');
  }
  checkpoint();
});

function startPractice(focus) {
  if (h.job!==1 || !jobState().student || !selectedTake()) return;
  startRun();
  bit=sim=practice(selectedTake(),jobState().student,ghost.view(),focus);
  if (choice) {h.styleAnswered=true;h.lastStyle=h.kitchenClock;}
  choice=null;
  $('lessonMarks').style.setProperty('--played','0%');
  g=sim.view();h.screen='play';h.mode='take';
  guideControl(null);
  showScreen();
}
function finishPractice(change) {
  clearGrip();
  const {learned,before,now}=change;
  lessonResult=change;
  show('lessonMarks',false);
  show('countIn',false);
  event('lesson',{job:1,gust:bit.n,before,now,learned});
  show('cues',false);
  show('skip',false);
  show('duo',true);show('pauseTake',false);
  const text=learned ? W.caughtGust(bit.n,h.tellings?.[jobState().take.id]??jobState().take.id) : W.stillLearning;
  hud('learned',learned ? W.caption([text,W.lessonFan(W.guests[0])]) : text);
  if (learned) { h.learned=text;audio.applaud(); } else audio.paper();
  bitClock=0;
  comparePaths();
  wake();
  checkpoint();
}
function comparePaths() {
  const c=$('traces').getContext('2d'), poses=bit.pair(0);
  const gust=g.set.gusts[bit.n-1], start=poses[0].t;
  const paths=poses.map(p=>p.copy.path.slice(start,start+300));
  const x=t=>14+t*572/299;
  const scale=60/Math.max(.3,...paths.flatMap(path=>path.map(p=>Math.abs(p[3]))));
  const y=p=>74-p[3]*scale;
  c.fillStyle='#ffedc3';c.fillRect(0,0,600,148);
  // Mark only the taught interval where the actual replay changed.
  c.fillStyle='#f9b34f99';
  for(let t=gust.at;t<=gust.peak+45;t++) {
    const i=t-start;
    if(paths[0][i]?.[3]!==paths[1][i]?.[3]) c.fillRect(x(i),0,2,148);
  }
  c.fillStyle='#74402e88';c.fillRect(0,73,600,2);
  for(const [i,path] of paths.entries()) {
    c.strokeStyle=i?'#056057':'#a4332b';c.lineWidth=i?4:7;
    c.setLineDash(i?[]:[10,6]);
    c.beginPath();
    path.forEach((p,t)=>t?c.lineTo(x(t),y(p)):c.moveTo(x(t),y(p)));
    c.stroke();
  }
}
function drawPair() {
  const {before,now}=lessonResult;
  const u=options.motion==='reduced'?1:clamp(Math.floor(bitClock/15)/4);
  hud('lessonGain',W.lessonGain(before,before+(now-before)*u,W.helpers[h.job-1]));
  const frame=options.motion==='reduced'?120:bitClock%300;
  bit.pair(frame).forEach((pose,i)=>{
    const c=$(i?'newHand':'oldHand').getContext('2d');
    c.clearRect(0,0,360,260);
    current().thumb(c,{x:0,y:0,w:360,h:260,lit:true},pose);
    if (i && lessonResult.learned) {
      const beat=options.motion==='reduced'?0:bitClock*.2;
      cast.crowd(c,236,239,18,4,beat);
      for (let j=0;j<4;j++) for (const side of [-1,1]) {
        const distance=8+4*Math.cos(beat+j);
        cast.hand(c,235+j*27+side*distance,220,9,-1.6-side*.38,false);
      }
    }
  });
}
click('finishBit',()=>{bit=null;home();});


click('homeNow',()=>first()?exitScene():home());
click('go', () => {
  const another=nextTrick();
  if(another)return enterRig(another,'trick');
  if (first() && s.kitchen && h.mode === 'take' && (!has('offer') || !h.practiceTake)) {
    event('retry',{ job:1, mode:'take' });
    return play('take',true);
  }
  if(h.mode==='learn'){
    h.rehearsing=false;
    return play('take');
  }
  if(h.section || h.change?.guided || h.mode==='trick')return home();
  if(h.mode!=='learn' && h.copied.includes(h.job) && !h.teaching)return home();
  if (h.teaching) {
    event('class', { job: h.job, passed: (h.screen === 'result' ? result : sim.result()).passed });
    cue('school');
    home();
  } else if (h.mode === 'learn') play('take');
  else if (h.mode === 'take' && selectedTake()) firstCopy();
  else if (h.screen === 'result') home();
  else firstCopy();
});
click('retry', () => {
  event('retry', { job: h.job, mode: h.mode });
  if(h.mode==='learn')return h.job===1?play('take'):startShow(h.job);
  if(h.change?.practice && !h.change.guided)h.rehearsing=true;
  play(h.mode, true,h.section);
});
function clearGrip() {
  assistTap=false;
  const old = pointer;
  pointer = null;
  slide=null;
  aiming=false;
  keys.clear();
  if(old!==null)syncHand();
  steer.reset();
  if (typeof old === 'number' && stage.hasPointerCapture(old)) stage.releasePointerCapture(old);
}
let lessonGrip,touch, capture, clip, clipJob, loop;
click('practise',()=>{
  if(!clip || !loop)return;
  drill=true;$('theatre').appendChild?.($('loop'));loop.begin();
  $('house').inert=true;$('passage').inert=false;$('passage').tabIndex=0;syncHand();
  if(keyboard)$('passage').focus?.({preventScroll:true});
});
click('stopLoop',()=>{
  if(!drill)return;
  drill=false;keys.clear();loop.stop();$('reviewClip').append($('loop'));
  $('house').inert=false;$('passage').tabIndex=-1;$('passage').inert=true;syncHand();
  if(keyboard)$('practise').focus?.({preventScroll:true});
});
for(const [type,kind] of [['pointerdown','down'],['pointermove','move'],['pointerup','up'],['pointercancel','up']])
  $('loop').addEventListener(type,e=>{
    if(!drill || e.target===$('stopLoop'))return;
    if(options.tapHold==='on'){
      if(kind==='down' && e.isPrimary)toggleGrip();
    }else loop.input(e,kind);
  });
function position(x, y) {
  const rect = bounds.rect;
  point = {
    x: clamp((x - (rect?.left ?? 0)) / bounds.width),
    y: clamp((y - (rect?.top ?? 0)) / bounds.height),
  };
  const picture=bounds.picture;
  if(coach){
    point=lessonInput(h.job,x,y,bounds,radius(bounds.width,bounds.height),lessonGrip);
    return;
  }
  if(touch){
    if(h.job===6 || h.job===8)touch.direct??=picture?y<picture.bottom:point.y<pictureHeight(h.job);
    if(touch.direct)point.y=picture?clamp((y-picture.top)/picture.height):clamp(point.y/pictureHeight(h.job));
    else point=touchPoint(h.job,point.x,point.y,touch);
  }
  else if(h.job!==1 && h.job!==5){
    if(picture?.height)point.y=clamp((y-picture.top)/picture.height);
  }
  if(h.job===2)ui.css($('handle'),'--grip',(point.x*100).toFixed(2)+'%');
}
function showReady(){
  if(!armAt)return true;
  if(performance.now()<armAt)return false;
  armAt=0;
  ui.data(stage,'armed','yes');
  return true;
}
function begin(id, x, y) {
  if(!showReady())return;
  if (
    title ||
    blocked() ||
    browsing ||
    sheet.open ||
    h.screen !== 'play' ||
    (h.job === 1 && !coach && !h.waitForPress && g.phase !== 'ready' && !(h.mode==='production' && g.phase==='hold')) ||
    sim.done() ||
    pointer !== null
  )
    return;
  if(demo && h.job>=2 && demo.flight===undefined){
    demo=null;
    role().shown=true;
    strokes.length=0;
    prompts();
  }
  if(h.job===1 && h.mode==='production' && !g.tickCount && !h.waitForPress && id!=='key' &&
    (Math.abs(x-bounds.width*.54)>Math.max(32,bounds.width*.13) || Math.abs(y-bounds.height*.81)>bounds.height*.15))return;
  awaitingInput=false;
  const continuing=h.waitForPress;
  delete h.waitForPress;
  ui.data(stage,'wait','');
  // A recovery tap between discrete actions only restarts the clock.
  if(continuing && !coach && !bit &&
      cueFor(h.job,g,false,sim.aim).want==='none'){
    prompts();
    return;
  }
  if(!returning)show('countIn', false);
  if(!g.tickCount && !g.t)sceneStart=ticks;
  pointer = id;
  syncHand();
  earlyLift = false;
  edge = trim = 0;
  previousX = origin = x;

  if(example){example=null;guide.idle=0;ui.data(stage,'guide','');show('finger',false);}
  if(coach){
    lessonGrip={};
    if(id!=='key')position(x,y);
    strokes.push({...point,down:true,virtual:id==='key'});
    return;
  }
  if (h.job === 1) {
    hand = base = g.path.at(-1)?.[2] ?? 0;
    h.slowConfirmed=false;
    sim.grip();
    if (bit && g.t===bit.start) bitCount=90;
    stage.dataset.hold = g.phase;
    prompts();
  } else {
    if(id!=='key')position(x,y);
    if(strokeJob())strokes.push({...point,down:true,virtual:id==='key'});
  }
  audio.start();
  audio.paper();
  setControls();
}
function interrupt(explicitPause=false) {
  if (title || blocked()) return;
  // A slow frame or focus change before the first contact interrupts no move.
  if (performing() && !bit && awaitingInput && !explicitPause) return;
  clearGrip();
  pendingCommand = undefined;
  strokes.length = 0;
  dragging = null;
  $('house').dataset.drag = '';
  sim.pause?.();
  if (h.screen === 'play') g = sim.view();
  audio.cancel();
  if (performing()){
    if(!bit && !h.waitForPress)waitForPress('resume');
    else prompts();
  }
  checkpoint();
}
const travel = (dx) => dx / radius(bounds.width, bounds.height);
const limit = () => (g.set.route ? 5 : 3.5);
const aim = (v) => {
  hand = clamp(v + trim, -limit(), limit());
};
// A single virtual grip serves both the keyboard and Hold with a tap.
// Park the open hand on the first grip. Once picked up, it only moves
// with player input. A new choice always starts at the first place.
function cursor(){
  if(pointer==='key' || aiming)return h.job===1 && !coach?{x:.5+hand/10,y:.5}:point;
  const pose=coach?.view()??g;
  const stops=places(h.job,pose);
  if(stops)return stops[h.job===6?1:0];
  if(coach)return coach.start;
  if(h.job===1)return {x:.5+(g.path.at(-1)?.[2]??0)/10,y:.5};
  if(h.job===5)return {x:.5,y:.72};
  if(h.job===7 && g.f)return {x:g.f.x,y:g.f.y-g.f.depth};
  const m=cueFor(h.job,g,false,sim.aim);
  return {x:m.x,y:m.y};
}
function moveHand(dir,fine,speed){
  if(drill)return loop.move(dir,fine,speed);
  if(!performing() || sheet.open || blocked() || (pointer!==null && pointer!=='key'))return;
  const n=h.job;
  if(pointer===null && !places(n,coach?.view()??g))return;
  point=nudge(n,coach?.view()??g,cursor(),pointer!==null,dir,fine,speed);
  aiming=true;
  if(n===1 && !coach)aim((point.x-.5)*10);
}
function toggleGrip(){
  if(drill){loop.toggle();syncHand();return;}
  if(!performing() || sheet.open || blocked() || !showReady())return;
  if(labAssist && !bit){assistTap=true;audio.start();return;}
  if(pointer===null){
    point={...cursor()};
    touch=null;
    begin('key',bounds.width*.54,bounds.height*.81);
  }else if(pointer==='key' && !recoverLift()){
    if(strokeJob())strokes.push({...point,down:false,virtual:true});
    clearGrip();
  }
}
for(const [dir,[symbol,label]] of Object.entries(W.nudges)){
  const el=$('nudge'+dir),key='Arrow'+dir;
  el.textContent=symbol;
  el.setAttribute('aria-label',label);
  el.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0 || slide)return;
    // Moving focus from the board would immediately clear this repeat.
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    keys.down(key);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])
    el.addEventListener(type,()=>keys.up(key));
  el.addEventListener('click',e=>{
    if(e.detail===0){keys.down(key);keys.up(key);}
  });
}
$('latch').addEventListener('click',toggleGrip);
function slideHand(e){
  const dx=e.clientX-slide.x,dy=e.clientY-slide.y;
  if(!slide.moved && Math.hypot(dx,dy)<6)return;
  slide.moved=true;
  if(h.job===1 && !coach)aim(slide.hand+travel(dx));
  else point={x:clamp(slide.point.x+dx/bounds.width),y:clamp(slide.point.y+dy/bounds.height)};
}
stage.addEventListener('pointerdown', (e) => {
  if (blocked() || !e.isPrimary || e.button !== 0 || slide || (pointer !== null && pointer!=='assist' && pointer!=='key')) {
    e.stopImmediatePropagation();
    return;
  }
  advance(e.timeStamp);
  if (h.screen === 'replay') return speedUp();
  if(labAssist && performing() && !bit && !sheet.open && !browsing){
    assistTap=true;
    audio.start();
    return;
  }
  if(performing() && !sheet.open && options.tapHold==='on'){
    slide={id:e.pointerId,x:e.clientX,y:e.clientY,point:{...cursor()},hand,lift:pointer==='key'};
    if(!slide.lift)toggleGrip();
    if(slide)stage.setPointerCapture(e.pointerId);
    return;
  }
  // The lower bar is also a mouse and pen control. A press in the
  // picture retains direct positioning for those devices.
  const bar=bounds.picture?.height && [3,4,7,9].includes(h.job) && e.clientY>=.69*bounds.height;
  touch=e.pointerType==='touch'||bar?{}:null;
  begin(e.pointerId, e.clientX, e.clientY);
  if (pointer === e.pointerId) stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', (e) => {
  if(slide?.id===e.pointerId && pointer==='key')return slideHand(e);
  if (pointer !== e.pointerId) return;
  advance(e.timeStamp);
  if (pointer !== e.pointerId) return;
  if (coach || h.job !== 1) return position(e.clientX, e.clientY);
  if (e.clientX === previousX) return;
  edge =
    e.pointerType === 'mouse'
      ? 0
      : e.clientX <= 10 && e.clientX < previousX
        ? -1
        : e.clientX >= bounds.width - 10 && e.clientX > previousX
          ? 1
          : 0;
  previousX = e.clientX;
});
const steer = drag(stage, {
  playing: () => !coach && h.job === 1 && pointer !== null && pointer !== 'key' && pointer !== 'assist',
  paused: () => false,
  from: () => base,
  travel,
  settle: 0,
  aim,
  mouse: (e) => {
    if (pointer !== e.pointerId) return;
    const target = base + travel(e.clientX - origin);
    aim(target);
    if (hand !== target) {
      base = hand;
      origin = e.clientX;
    }
  },
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  stage.addEventListener(name, (e) => {
    if(slide?.id===e.pointerId){
      const tap=slide.lift && !slide.moved;
      slide=null;
      if(name==='pointerup' && tap)toggleGrip();
      return;
    }
    if (pointer !== e.pointerId) return;
    if (name !== 'pointerup') {
      interrupt();
      return;
    }
    advance(e.timeStamp);
    if(pointer!==e.pointerId || recoverLift())return;
    if(coach){position(e.clientX,e.clientY);strokes.push({...point,down:false});}
    else if (h.job === 1) aim(base + travel(e.clientX - origin));
    else {
      position(e.clientX, e.clientY);
      if (strokeJob() && h.screen === 'play') strokes.push({ ...point, down: false });
    }
    clearGrip();
  });
for (const kind of ['contextmenu', 'selectstart', 'dragstart', 'dblclick'])
  stage.addEventListener(kind, e => {
    if(e.clientX==null || (e.clientX>=24 && e.clientX<=window.innerWidth-24))e.preventDefault();
  });
// As in the Notes button, this local hint exposes public test scenes only.
// It never grants access to a thread or changes the theatre's progress.
function sceneTests(){
  $('sceneTests')?.remove();
  if(read('notes.k')!=='access')return;
  const menu=document.createElement('details'), summary=document.createElement('summary');
  menu.id='sceneTests';
  summary.textContent=W.sceneTests;
  menu.append(summary);
  const links=document.createElement('div');
  for(const job of ['bird','bite','lamp','call','street','answer','towns','night']){
    const a=document.createElement('a');
    a.href='./jobs/'+job+'/demo.html';
    a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=job==='bite'?W.bite.title:job==='bird'?W.bird.name:W.partsText[job].name;
    links.append(a);
  }
  menu.append(links);
  $('preferences').append(menu);
}
function openSheet(background=false) {
  if (sheet.open) return;
  interrupt(true);
  const paused=performing();
  if (!paused && (!protectedTime() || title) && !has('settings')) reveal('settings');
  audio.stop();
  redraw();
  ui.notice($('paceHint'),'');
  
  ui.data(sheet,'pause',paused?'yes':'');
  show('leave',paused);
  show('preferences',!paused);
  hud('options',paused?(background?W.background:W.paused):W.settings);
  hud('back',paused?W.resumeTelling:F.close);
  ui.attr($('back'),'aria-label',paused?W.resumeTelling:W.close);
  if(paused){
    hud('leave',W.leaveTelling);
    detail('leave',W.lostTelling);
    publishCue();
  }else{
    sceneTests();
    $('preferences').scrollTop=0;
  }
  sheet.hidden=false;sheet.showModal();syncSheets();
  $('back').focus?.({preventScroll:true});
  wake();
}

function dismissOptions(){
  sheet.close();sheet.hidden=true;
  ui.data(sheet,'pause','');
  show('leave',false);detail('leave','');
}
function closeSheet() {
  flushCompany();
  restartHold.cancel();dismissOptions();syncSheets();
  wake();
  last = performance.now();
  if (!title && !blurred && !document.hidden && !browsing) audio.start();
  if(performing()){
    returning=90;
    hud('countIn',W.countIn[0]);
    show('countIn',true);
    boardFocus();
  }
  draw();
}
click('settings', openSheet);
click('pauseTake', openSheet);
click('back', closeSheet);

sheet.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeSheet();
});
click('leave', () => {
  if (!performing()) return;
  closeSheet();
  // Before the theatre opens, return to the title with this attempt reset.
  if(first()){
    coach=guide=example=null;
    delete h.waitForPress;delete h.lostHolds;
    h.mode='take';
    sim=moon.create({mode:h.mode,seed:s.seed,set:h.set,pace:h.pace});
    g=sim.view();
  }
  exitScene();
});
hud('exitScene',W.backStage);$('exitScene').setAttribute('aria-label',W.leave);
click('exitScene',exitScene);
click('replaySpeed',speedUp);
function exitScene(){
  interrupt();
  if(!s.completed || first()) {
    // Before the first handoff the theatre is still Nan's table.
    pending=true;
    title=true;saved=true;hud('begin',W.resume);detail('begin',W.details.begin);
    showScreen();
    return;
  }
  home();
}
function startFresh() {
  if (!sheet.open && !confirm(W.resetAsk)) return;

  endRun('restart');queuedReplay=null;clearOrder();
  awayEvents = [];
  if (sheet.open) closeSheet();
  queuedReplay=null;backToBook=false;awayRepeats={};
  undo=null;clip=loop=null;pending=false; receipts.length=0; awayLevels=awayGross=awayNet=awaySpent=awayTells=gapPaid=absence=0; choice=null; seal=bit=retelling=null; notices.length=0;
  h = fresh();
  delete stage.dataset.moment;delete stage.dataset.momentAt;
  s = h.company;
  glow = demo = tutor = coach = guide = example = null;
  hidePaper();
  stage.dataset.echo = '';
  away = '';
  moment = '';
  highlighted = '';
  heard = {};
  saved = false;
  title = false;
  audio.start();
  selected='';preview=null;
  title=true;
  sim=opening();g=sim.view();
  install();
  hud('begin',W.frame.first);detail('begin',W.frame.hint);hud('place',W.beats.moon.join(' '));show('fresh',false);
  showScreen();
  reveal('moon');
}
click('fresh', startFresh);
const restartHold=confirmHold($('restart'),()=>{if(sheet.open && !performing())startFresh();});
onLeave(() => {
  keys.clear();
  if(hiddenAt===null)advance(performance.now(),true);
  if(!document.hidden)blurred=true;
  light(false);
  audio.stop();
  if (title) return;
  if(document.hidden && hiddenAt===null){
    hiddenAt=Date.now();hiddenClock=performance.now();
    awayClock={paused:protectedTime() || blocked() || !!topSheet() || !$('card').hidden || !$('rigs').hidden};
    watchSeconds=awayLimit(s)||1800;
    awayRepeats={};
    awayLevels=awayGross=awayNet=awaySpent=awayTells=gapPaid=absence=0;
    clearOrder();
  }
  if(performing() && !sheet.open && !blocked())openSheet(true);
  else if(!sheet.open)interrupt();
  // onLeave also fires on a focus change. Only the departure events force
  // a write. A following pagehide must not serialise the same book again.
  if(document.hidden)saveDeparture();
  last = performance.now();
});
function settleHidden(visible=false){
  if(hiddenAt===null)return;
  const now=performance.now();
  const ms=Math.max(0,now-(hiddenClock??now),visible && awayLimit(s)?Date.now()-hiddenAt:0);
  if(ms>0 && gapPaid<watchSeconds)returnFrom(hiddenAt,hiddenAt+ms);
  hiddenAt+=ms;
  hiddenClock=now;
}
function saveDeparture(){
  if((title && !pending) || departed)return;
  flushCompany();
  departed=true;
  flushSave();
}
addEventListener('pagehide',saveDeparture);
addEventListener('pageshow',()=>{if(!document.hidden){blurred=false;departed=false;if(!title)startRun();}});
document.addEventListener('visibilitychange', () => {
  if(!document.hidden){blurred=false;departed=false;warm().catch(()=>{});}
  if (document.hidden || title || hiddenAt === null) return;
  settleHidden(true);
  if(chart.open)chart.close();
  if(sheet.open && !performing())dismissOptions();
  if(drawer.open)closeRoom(false);
  syncSheets();

  tray=false; room=selected=''; partCard=0; chosenPupil=preview=null;
  show('sale',false);show('discovery',false);
  arrive();
  if(atHouse()){playGhost();displayHouse();}
  else updateMeter(view(s));
  welcome();
  hiddenAt = null;
  if(Object.keys(awayRepeats).length)flushSave();
  last = performance.now();
  if (!sheet.open && !browsing && !blurred) audio.start();
  if (!sheet.open && !blocked() && h.screen === 'play' && !sim.done() && !h.waitForPress && !awaitingInput) {
    returning = 90;
    hud('countIn', W.countIn[0]);
    show('countIn', !browsing);
  }
  wake();
  if (!blocked() && away && hasThread() && !sheet.open) {
    reportResets();
    hud('since', h.settled!=null && awayTells<1 && awayGross<1 ? W.settled(compact(h.settled)) : away);
    show('since', false);
  }
  checkpoint();
});
addEventListener('focus', () => {
  advance(performance.now());
  blurred = false;
  wake();
  if (!title && !sheet.open && !document.hidden && !browsing) audio.start();
});

const action = (e) => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', (e) => {
  if(!$('card').hidden && !topSheet() && action(e) &&
    (performance.now()-resultAt<1200 || finishingKeys.size || e.repeat)){
    e.preventDefault();
    return;
  }
  if(e.target===$('wallet') && action(e) && ui.bookReady(h)){
    e.preventDefault();if(!e.repeat)$('wallet').click();return;
  }
  if(e.key==='Escape' && [...holds,openingHold,allHold,restartHold,...pickerHolds].some(c=>c.busy)){
    e.preventDefault();cancelHolds();return;
  }
  if(e.key==='Escape' && topSheet()){e.preventDefault();if(!e.repeat)dismissSheet(topSheet());return;}
  if(!$('endCopy').hidden && !sheet.open && action(e) && !onControl(e)){e.preventDefault();if(!e.repeat)$('endCopy').click();return;}
  if(cinema.open){if(action(e)&&!onControl(e)){e.preventDefault();if(!e.repeat)$('sceneContinue').click();}return;}
  if(drawer.open && !onControl(e)){
    if(action(e)){
      e.preventDefault();
      if(!e.repeat){
        const el=drawerAction();
        const i=Object.keys(ui.resetButtons).indexOf(el?.id);
        if(i!==-1)holds[i].begin('key');else el?.click();
      }
    }
    return;
  }
  if(chart.open && summaryNext && action(e) && !onControl(e)){
    e.preventDefault();if(!e.repeat)summaryNext.click();return;
  }
  if (onControl(e) || chart.open) return;
  if(onFloor() && !e.altKey && !e.ctrlKey && !e.metaKey && ['ArrowRight','ArrowLeft'].includes(e.key)){
    e.preventDefault();
    if(!e.repeat)move(e.key==='ArrowRight'?1:-1,'key');
    return;
  }
  if(drill){
    if(isPauseKey(e) || action(e) || arrow(e)){
      e.preventDefault();
      if(!e.repeat){
        if(isPauseKey(e))$('stopLoop').click();
        else if(action(e))toggleGrip();
        else keys.down(e.key,e.shiftKey);
      }
    }
    return;
  }
  if (blocked()) {
    if(!action(e) && e.key!=='Escape')return;
    e.preventDefault();
    if (!e.repeat) $(reading()?'unfold':'spot').click();
    return;
  }
  if (sheet.open) {
    if (isPauseKey(e) || action(e)) {
      e.preventDefault();
      if (!e.repeat) closeSheet();
    }
    return;
  }

  if (isPauseKey(e)) {
    e.preventDefault();

    if (!sheet.open && atHouse() && room) return closeRoom();
    if (!e.repeat) sheet.open ? closeSheet() : openSheet();
    return;
  }
  if (sheet.open) return;
  if(e.altKey || e.ctrlKey || e.metaKey || e.key==='Tab')return;
  if(performing() && (arrow(e)||action(e))){
    if(e.target!==stage && e.target!==document.body && e.target!==window)return;
    e.preventDefault();
    if(e.repeat)return;
    boardFocus();
    if(action(e))toggleGrip();
    else keys.down(e.key,e.shiftKey);
    return;
  }
  if (action(e)) {
    e.preventDefault();
    if (e.repeat || pointer !== null) return;

    if (title) $('begin').click();
    else if (h.screen === 'house') {
      if(!$('rigs').hidden)$('partTitle').click();
      else if(h.page==='school'||h.page==='manager')$('house').querySelector?.(h.page==='school'?'#pupils .primary':'#rules .primary')?.click();
      else $($('climb').classList.contains('primary')?'climb':'playNext').click();
    } else if (!$('card').hidden) $(cardButtons.find(id=>$(id).classList.contains('primary'))).click();
    else if (h.screen === 'replay') speedUp();
    else if (bit?.done()) $('finishBit').click();
    else if (!$('bank').hidden && !$('bank').disabled) $('bank').click();
  }
});
addEventListener('keyup',e=>keys.up(e.key));
$('endCopy').addEventListener('click',()=>{if(!$('endCopy').hidden && h.screen==='replay'){h.age=sim.step(copyTicks,audio);replayFrame();}});
function replayFrame() {
  const phase = g.phase;
  h.age = sim.step(fast ? 3 : 1, audio);
  g = sim.view();
  if(h.job===1 && !h.copied.includes(1) && h.age>=615){
    show('endCopy',true);hud('endCopy',W.sceneBack);
  }
  if (sim.done()) {
    const changed = h.change ? h.replaced : keep(h.copy);
    if (!h.copied.includes(h.job)) h.copied.push(h.job);
    event('promotion', { job: h.job, changed, quality: quality(h.copy.parts) });
    home();
    return;
  }
  payoff();
  ui.data(stage,'hold',g.phase);
  if (h.job === 1) prompts();
  if (phase !== g.phase) checkpoint();
}
function part(p) {
  if (h.job===5) return p.hits ?? 0;
  return p.i ?? p.index ?? 0;
}
function hint() {
  return !!current().bots && !role().trained && !role().solo && part(g) === 0;
}
function showExample(){
  clearGrip();strokes.length=0;
  if(coach)coach.show();
  else if(guide){
    const place=h.job===6 && g.phase==='place';
    example=coaching.rehearsal(current(),place?{...guide.spec,set:h.set,place}:guide.spec);
    example.select(coaching.cueIndex(h.job,g));
    guide.idle=0;
  }
  prompts();
}
click('showFlight',showExample);
function advanceLesson(){
  const tutor=coach??example;
  const pose=tutor.view(),before=pose.t;
  const p=strokes.shift()??{...point,down:pointer!==null};
  tutor.step(p);
  if(h.job===1 && pose.set.knocks.some(t=>t>before && t<=pose.t))audio.knock();
  if(example && example.stage!=='show'){
    example=null;guide.idle=0;ui.data(stage,'guide','');show('finger',false);return prompts();
  }
  if(!coach?.done)return coachLines();
  const book=role();
  book.trained=book.shown=true;
  coach=null;clearGrip();strokes.length=0;
  audio.note(3);
  event('lesson',{job:h.job,complete:true});
  // A lesson signs no take. The existing result panel only offers actions.
  result={mode:'learn',passed:true,parts:Object.fromEntries(current().meta.parts.map(k=>[k,0]))};
  h.screen='result';
  showScreen();
}
const command={x:0,y:0,down:false,key:undefined,firm:false,aspect:1};
let callStart=false;
function advanceJob() {
  if (demo) {
    if (!demo.end) {
      const input = demo.input = current().bots.careful(demo.sim);
      demo.sim.step(input);
      if (part(demo.sim.view()) > (demo.flight??0) || demo.sim.done() || ++demo.age >= 480)
        demo.end=h.job===8 ? 24 : 1;
    }
    if (demo.end && !--demo.end) {
      role().shown = true;
      demo = null;
      // The player may already be holding the rod when the example ends.
      strokes.length = 0;
      if(pointer !== null && strokeJob()) strokes.push({...point,down:true,virtual:pointer==='key'});
      prompts();
      checkpoint();
    }
    return;
  }
  if (h.mode === 'learn' && pointer !== null) togetherTicks++;
  if (sim.done()) return;
  const old = g.phase, oldTick = g.tickCount ?? g.t;
  const stroke=strokes.length?strokes.shift():null;
  const source=stroke??point, input=command;
  input.x=source.x;input.y=source.y;
  input.down=stroke?stroke.down:pointer!==null;
  input.key=stroke?stroke.key:pendingCommand;
  input.firm=source.firm;
  input.aspect=h.job===5 && (pointer==='key'||stroke?.virtual)?1:bounds.width/bounds.height;
  // Damp touch jitter on the lamp's narrow track. First contact stays
  // immediate. Record the same filtered position the projection uses.
  if(touch && h.job===4 && g.phase!=='ready' && input.down){
    input.x=.75*input.x+.25*g.hand.x;
    input.y=.75*input.y+.25*g.hand.y;
  }
  if(guide && [2,3,4,9].includes(h.job) && input.down){
    const target=current().bots.careful(sim);
    Object.assign(input,coaching.guideHand(h.job,g,input,target,guide));
  }
  const count=g.sections?.length??0, priorFeedback=g.feedback;
  const unfinished=h.job===7 && !input.down && g.hand && !g.hand.sent;
  const shortFlick=h.job===5 && !input.down && g.holding && !callStart;
  const lastCall=g.last;
  if(h.job===5 && input.down && !g.holding)callStart=g.phase==='ready' || g.bank;
  sim.step(input);
  g=sim.view();
  if(h.job===6 && old==='place' && g.phase!==old)syncHand();
  if(h.job===3 && h.mode==='production' && !h.section && !sim.first &&
      g.sections?.length>count && g.last?.ok){
    audio.catch();
    catchUntil=ticks+42;
    hud('catchFlash',W.catchFlash);show('catchFlash',true);
  }
  if(!sim.waiting && g.phase!=='place')trail.push(Math.round(1000*clamp(input.x??0)));
  if(h.job===2 && g.t===g.f?.onset-60 && oldTick!==g.tickCount){audio.gust();tickHand();}
  if(h.mode==='take') capture?.log(input,g);
  pendingCommand = undefined;
  if(isTelling() && !sim.done()){
    const earlyTown=h.job===8 && g.feedback!==priorFeedback && g.feedback?.kind==='early';
    if(earlyTown)loseSection(count);
    if(earlyTown || g.sections?.length>count && g.sections.at(-1).miss){
      if(h.job===7 || h.job===8)sim.pause();
      return waitForPress('miss');
    }
    if(shortFlick && g.last===lastCall || unfinished && g.feedback?.word==='again'){
      loseSection(count);
      return waitForPress('lift');
    }
  }
  const intro = h.intro < 180;
  if (intro) h.intro++;
  if (cueTicks > 0) cueTicks--;
  if (((h.job===2 && g.t===g.f?.beat) || (h.job===3 && g.t===g.d?.release)) &&
      ((g.tickCount ?? g.t) !== oldTick || h.intro === 1)) {
    const names = current().reads?.(g);

    // Discrete events get a short caption in the space reserved for Bank.
    if (names?.length > 1) {
      const link = traces.find(t => names.includes(t.label) && (t.label === W.links.beat || t.label === W.links.drop));
      if (link) {
        ui.data($('threadButton'),'timing',measure(link));
        liveCue = link.label === W.links.drop ? W.releaseCue : W.peckCue;
        cueTicks = 78;
      }
    }
  }
  if (h.mode !== 'learn' && (intro || cueTicks || !$('inheritance').hidden)) showIntro();
  ui.data(stage,'hold',g.phase ?? 'play');
  if (sim.done()) {
    if (h.mode==='learn' && lessonPassed(sim.result())) {
      if (h.job===9 && !role().solo && !role().trained) {
        role().solo=true;
        return play('learn',true);
      }
      role().trained=true;
    }
    return finish();
  }
  prompts();
  if (old !== g.phase) checkpoint();
}
// Consume one tap per new contact. Recompute the published target at the
// simulation rate, including catch-up frames between paints. Release through
// the usual rules, so the player still has to start each new action.
function assistStep(){
  if(demo)return true;
  const trainer=coach??example;
  if(h.waitForPress){
    if(!assistTap)return false;
    delete h.waitForPress;
    ui.data(stage,'wait','');
    prompts();
  }
  if(trainer){
    if(trainer.stage==='show')return true;
    const p=trainer.hand;
    publishCue(trainer.want,lessonPosition(h.job,p,bounds,radius(bounds.width,bounds.height)),p);
  }else publishLiveCue();
  const {want,control}=window.__foxCue;
  if(want==='none'||want==='lift'){
    pointer=null;
    return true;
  }
  if(pointer===null && !assistTap)return false;
  assistTap=false;
  point={x:control.x,y:control.y};
  touch=null;
  if(!trainer && want.startsWith('flick-')){
    pendingCommand=`Arrow${want[6].toUpperCase()}${want.slice(7)}`;
    point.firm=!!g.next.force;
    pointer=null;
    return true;
  }
  if(!trainer && h.job===1){
    if(g.phase==='ready'){
      sim.grip();
      stage.dataset.hold=g.phase;
      origin=bounds.width*.54;
      base=trim=edge=0;
      audio.paper();
    }
    hand=(point.x-.5)*10;
  }
  pointer='assist';
  return true;
}
function animate() {
  if(!showReady())return;
  keys.tick();
  if(assistTap || strokes.length || pendingCommand)awaitingInput=false;
  if(labAssist && performing() && !bit && !assistStep())return;
  if(h.waitForPress)return;
  if(coach||example)return advanceLesson();
  // A scored release can finish the drop. Wait for the next hand
  // before sampling a new Moon passage or Bite in a show.
  if(performing() && h.mode==='production' && pointer===null && !strokes.length && !pendingCommand &&
      g.phase==='ready' && g.index && (h.job===1 && !g.path.length || h.job===3 && !g.requireUp))
    return waitForPress('resume');
  if(guide && h.screen==='play' && !sim.done() && !bit){
    const waiting=pointer===null&&!strokes.length&&!pendingCommand;
    if(waiting){
      if(h.job===8 && g.phase==='play' && !g.ready)guide.idle=0;
      guide.idle++;
      // Do not run away from an untouched first picture.
      if(!guide.started && (g.phase==='ready'||h.job===7 && g.t>=g.f.at-26))return;
      if(h.job===8 && g.ready && guide.idle>16)return;
    }else{guide.started=true;guide.idle=0;}
  }
  if (h.screen === 'replay') return replayFrame();
  if (h.job !== 1) return advanceJob();
  const phase = g.phase,
    step = g.step;
  if (sim.done())return;
  if(phase==='ready' && pointer===null){
    if(first() && h.rounds===1 && !g.path.length && ++readyTicks===72){
      g.holdHint=true;
      prompts();
    }
    return;
  }
  if (pointer !== null && edge) {
    const before = hand;
    hand = clamp(hand + edge * 0.045, -limit(), limit());
    trim += hand - before;
  }
  if (guided() && phase==='hold') {
    const motion=g.t<150?0:g.t<300?1:g.t<450?2:g.t<g.set.first-120?3:4;
    if (options.sound==='on' && (g.t===0 || motion!==g.motion)) audio.tell(W.storyLines[motion]);
    if (motion!==g.motion) {
      g.motion=motion;g.guide='together';
      reveal(motions[motion]);
      checkpoint();
    }
  }
  if (first() && g.phase==='hold' && (g.t===150 || g.t===480)) {
    const id=incidental(h);
    if (id) queue(h,'unlock',id);

  }
  if (bit && bitCount) {
    if (pointer===null) {bitCount=0;sim.pause();show('countIn',false);prompts();return;}
    if (bitCount%30===0) {
      hud('countIn',W.countIn[3-bitCount/30]);show('countIn',true);audio.knock(false);
    }
    bitCount--;
    return;
  }
  if (bit) {
    show('countIn',false);
    ui.css($('lessonMarks'),'--played',100*(g.t+1-bit.start)/300+'%');
  }
  const input=command;
  input.x=.5+hand/10;input.y=.5;input.down=pointer!==null;input.key=undefined;input.firm=false;
  if(guide && h.trained && input.down && phase==='hold'){
    const assisted=coaching.guideHand(1,g,input,moon.bots.careful(sim),guide);
    input.x=assisted.x;
  }
  const before=g.t;
  const taught=sim.step(input);
  if(!bit && !sim.waiting)trail.push(Math.round(1000*input.x));
  if(!bit && h.mode==='take') capture?.log(input,g);
  if (bit) {
    if (bit.done()) finishPractice(taught);
    return;
  }
  if(isTelling() && !sim.done() && g.phase==='hold' && g.t!==before){
    if(openingMoon() && moonSections(g,sim.first).rest)return waitForPress('rest');
    if(h.mode==='production' && g.lastBeat?.at===g.t && !g.lastBeat.ok)
      return waitForPress('miss');
    if(h.mode==='take' && g.set.gusts.some(v=>pictureEnd(v)===g.t && !picture(v,g.path)))
      return waitForPress('miss');
  }
  if (g.step !== step) {
    origin = previousX;
    hand = base = trim = edge = 0;
    steer.rebase();
  }
  if (phase === 'hold' && g.phase === 'ready') {
    earlyLift = true;
    audio.cancel();
  }
  if (phase !== 'drop' && g.phase === 'drop') {
    audio.paper();
    const t = g.current;
    event('take', { job: h.job, mode: h.mode, guided:!!(guided()||guide||h.assisted), ...stats(t) });
    if (h.mode === 'take' && !guided() && !guide && !h.assisted) {
      if (!s.kitchen) reveal('knock');
      h.improved = h.best.take > 0 && t.score > h.best.take;
      h.best.take = Math.max(h.best.take, t.score);
    }
  }
  if (sim.done()) {
    finish();
    return;
  }
  if (g.phase === 'hold') {
    if (g.set.knocks.includes(g.t)) tickHand();
    if (guided() && g.t >= g.set.third && g.wait % 90 === 0) {

      if (options.sound === 'on') audio.tell(W.prompt);
    }
    if (!g.set.calm && g.set.gusts.some(v=>Math.max(1,v.at-36)===g.t)) { audio.gust(); tickHand(); }
    if (g.lastBeat?.at === g.t) {
      if (g.lastBeat.ok) audio.note(Math.min(3, Math.floor(g.streak / 3)));
      else audio.paper();
    }
  } else if (g.phase === 'drop') {
    if (g.t < IMPACT && g.set.knocks.includes(g.current.path.length - 1 + g.t)) tickHand();
    if (g.t === IMPACT) {
      audio.cancel();
      if ((g.copy || g.current).caught) audio.knock(true);
      else audio.paper();
    }
    if (h.mode === 'take' && !g.copy && h.improved && g.t >= 32 && (g.t - 32) % 10 === 0)
      audio.note((g.t - 32) / 10);
  }
  if (phase !== g.phase || step !== g.step) {
    ui.data(stage,'hold',g.phase);
    prompts();
    checkpoint();
  } else prompts();
}
function celebrate(n) {
  h.counted=n;
  stage.dataset.echo=String(n);
  $('meter').dataset.beat=options.motion==='reduced'?'':String(1+n%2);
  const gift=({3:'longWick',6:'sharp',11:'wide',19:'flow'})[n];
  if (gift && !has(gift) && (n!==19 || has('copy'))) {
    if (n===19) {
      for(let i=notices.length-1;i>=0;i--) if(notices[i].id==='wick') notices.splice(i,1);
    }
    if(first())reveal(gift);
    else grant(gift);
  }
  if (n>1 && !first() && !protectedTime()){
    audio.retell(n);
  }
  event('echo',{n});
}
function milestones() {
  if (!s.kitchen) return;
  const count=Math.min(19,Math.floor(s.lifetime));
  while (h.counted<count) celebrate(h.counted+1);
  if (has('copy') && !has('flow') && count>=19) grant('flow');
}
function echoSound() {
  const set=g.set;
  if (!set?.knocks?.length || !g.current) return;
  const impact=g.current.path.length-1+IMPACT;
  const notes=[...set.knocks,impact].map(t=>t-Math.min(set.first,impact));
  retelling={at:0,notes};
  glow={n:1,age:0};
}
// Inactive surfaces still earn. Batch only company time. Settle the
// fraction before a control can change prices, placements or the active job.
let deferredTicks=0;
function secondDue(){
  return s.pulse+deferredTicks/60>=Math.floor(s.pulse)+1-1e-8;
}
function flushCompany(){
  if(!deferredTicks)return;
  const seconds=deferredTicks/60;
  deferredTicks=0;
  step(s,seconds,autoBuy,autoReset,deferOrder);
}
for(const type of ['pointerdown','click','keydown','pagehide'])addEventListener(type,flushCompany,true);
document.addEventListener('visibilitychange',flushCompany,true);
function tick() {
  if(blocked() || chart.open){
    if(s.completed){
      if(++deferredTicks>=15 || secondDue())flushCompany();
    }
    if(cinema.open && !blurred)scenes.step();
    return;
  }
  if (glow && ++glow.age > 90) glow = null;
  ticks++;
  if(ticks===catchUntil)show('catchFlash',false);
  if(holdHintUntil && ticks>=holdHintUntil){
    if(room==='curtain')ui.notice($('drawerNotice'),'');
    holdHintUntil=0;
  }
  if(undo && ticks>=undo.until)expireUndo();
  if (ticks-savedAt>=120) show('saved',false);
  if (s.completed) {
    const start = s.lifetime;
    if(sheet.open || drawer.open || atHouse() && !visibleStage()){
      deferredTicks++;
      if(ticks%15===0 || secondDue() || undo || h.after?.length)flushCompany();
    }else{
      flushCompany();
      step(s, 1 / 60,autoBuy,autoReset,deferOrder);
    }
    if (!protectedTime() && has('copy') && s.lifetime>=1 && !has('counter')) {
      reveal('counter');
      if(!first())inform(W.echoesExplained);
    }
    if (!protectedTime() && has('copy') && h.counted<19) milestones();
    if (h.screen === 'play' && !sim.done() && !blurred && !sheet.open && !browsing && !returning) {
      const earned=s.lifetime-start;
      h.waiting=(h.waiting||0)+earned;
      // A player can leave the moon untouched indefinitely. Include that
      // income in the wallet, but only match income during the actual take.
      if(h.waitForPress || h.job===1 && h.mode==='take' && g.phase==='ready' && pointer===null)
        h.idleBeforeGrip=(h.idleBeforeGrip||0)+earned;
    }
    if(receipts.length)reportResets();
  }
  discharge();
  if(ticks>=welcomeUntil)show('earlyReturn',false);

  if(chart.open)return;

  if (!sheet.open && !blurred && !browsing) {
    if (returning) {
      if (!--returning) show('countIn', false);
      else hud('countIn', W.countIn[3 - Math.ceil(returning / 30)]);
      return;
    }

    if(drill){keys.tick();if(loop.latched!==loopHeld)syncHand();}
    if(clip && (drill || !$('reviewClip').hidden) && !$('loop').hidden) loop.step();
    h.kitchenClock=(h.kitchenClock??0)+1;
    if(!document.hidden)playTicks(s,1);

    if (retelling) {
      const {at,notes}=retelling;
      notes.forEach((t,i)=>{if(t===at) {audio.knock(i===3);glow={n:1,age:0};}});
      if (++retelling.at>Math.max(...notes)) retelling=null;
    }
    if(coach)show('skip',true);
    else if (bit && !bit.done() || demo || h.screen==='replay' || h.screen==='play' && h.mode==='learn' && hint()) {
      if (++guideAge>=120 && (h.screen!=='replay' || h.copied.includes(h.job))) show('skip',true);
    } else show('skip',false);
    if (bit?.done()) bitClock++;
    paintBow();
    banners();
    age += 1 / 60;
    if (moment === 'answer' && answerNotes.includes(Math.round(age * 60)))
      audio.note(answerNotes.indexOf(Math.round(age * 60)));
    if (moment === 'encore' && encoreNotes.includes(Math.round(age * 60)))
      audio.note(encoreNotes.indexOf(Math.round(age * 60)));
    if (moment && age > (moment==='favorite'?7:moment === 'away' ? 5 : 2.35)) {
      if (moment === 'away') {
        away = '';
        show('since', false);
      }
      cue('');
    }
    if (houseMode) {
      if(visibleStage()){
      ghost.step(noInput);
      ghostAge++;
      const pose = ghost.view();

      if (ghostJob === 1 && pose.phase === 'drop' && pose.t === IMPACT) audio.knock(true);
      if (ghost.done() || (ghostJob === 1 && pose.phase === 'echo')) {
        const pupil=jobState(ghostJob).student;
        if (ghost.rewind && (!pupil || ghostJob===1 && pupil===sourcePupil &&
            sourcePhrase===pupil.phrase && sourceSkill===credited(pupil) &&
            sourceHand===selectedTake(1) && sourcePreview===preview)){
          ghost.rewind();ghostAge=0;
        }
        else playGhost();
      }
      }
      if (h.screen === 'house' && (stockChanged || ticks % 15 === 0)) displayHouse(undefined,true);
    } else animate();
  }
  if (!blocked() && ticks % 15 === 0 && !performing() && h.screen !== 'house') {
    const v = view(s);
    progress(v);
    updateMeter(v);
  }
  if (ticks % 300 === 7) checkpoint();
}
function expireUndo(){
  if(undo.early && undo.round===h.rounds)show('starterProp',false);
  undo=null;show('undoBuy',false);
}
function advance(ms,leaving=false) {
  if (!Number.isFinite(ms) || document.hidden && !noAutoPause && !leaving || title && !cinema.open) return;
  if (last === null) last = ms;
  const delta = Math.max(0, ms - last);
  last += delta;
  // Share a single monotonic cursor between the timer and the painter.
  // Short gaps replay the same 60 Hz ticks. Skip only old animation
  // frames after suspension. step splits at each economic boundary.
  const elapsed=Math.min(delta,1000*(awayLimit(s)||1800));
  if(elapsed>5000 && !(performing() && noAutoPause)){
    flushCompany();
    const extra=Math.floor((elapsed-1000)/1000);
    for(let i=0;i<extra;i++){
      step(s,1,autoBuy,autoReset,deferOrder);
      ticks+=60;
      // A freshly queued warning can only start on a real callback.
    }
    if(undo && ticks>=undo.until)expireUndo();
    debt+=(elapsed-extra*1000)*60;
  }else debt+=elapsed*60;
  while (debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function screenName(){
  return sheet.open?'settings':cinema.open?'story':chart.open?'return':drawer.open?room:
    blocked()?'paper':title?'title':!$('card').hidden?'result':atHouse()?
    ($('rigs').hidden?h.page:'picker'):h.screen;
}
function frame(now) {
  if(document.hidden && !noAutoPause){requestAnimationFrame(frame);return;}
  if(firstFrame){
    firstFrame=false;
    if(perf)performance.mark?.('fox:first-frame');
    idle(()=>{if(!document.hidden)warm().catch(()=>{});});
    idle(()=>import('../kit/mark.js').then(({siteMark})=>{
      siteMark('#bill');
      siteMark('#resultBody');
    }).catch(()=>{}));
  }
  // The kit exposes end/start, not a timed partial flush. Keep complete
  // records in the same kit session even when taps produce little trace.
  if(!title && !departed){
    if(running && now>=flushAt)endRun('checkpoint');
    if(!running)startRun();
  }
  if(perf)perf.begin(screenName(),now);
  mark('frame');
  repeatHeld();
  if(sheet.open && !performing())restartHold.advance();
  if(drawer.open)for(const hold of holds)hold.advance();
  if(onFloor()){
    if($('rigs').hidden){openingHold.advance();allHold.advance();}
    else for(const hold of pickerHolds)hold.advance();
  }
  now=performance.now();
  advance(now);
  if(focusResult && now-resultAt>=1200 && !finishingKeys.size && !blocked() && !topSheet() && !blurred){
    focusResult=false;
    const id=cardButtons.find(k=>!$(k).hidden && $(k).classList.contains('primary'))??'go';
    if(!cardButtons.some(k=>$(k)===document.activeElement))$(id).focus?.({preventScroll:true});
  }
  // Several simulation ticks can share a frame. The card must refer to
  // the last number actually presented before the final tick.
  if(performing() && !$('playStatus').hidden)lastEarned=pendingEarned;
  publishCue();
  serviceOrders(now);
  if(atHouse() && h.page==='stage' && !drawer.open && !sheet.open && buyerOn(s))drawTimer(s);
  scheduleSave();
  if(!blurred && !sheet.open && !drawer.open && !browsing && !cinema.open){
    if (!blocked() && !chart.open && !title && !houseMode && h.screen !== 'replay' && h.job === 1 && !bit && !h.waitForPress) {
      if (g.phase === 'hold' || g.phase === 'copy') audio.rhythm(g.set, g.t + debt / 1000);
      else if (g.phase === 'drop' && g.t < IMPACT)
        audio.rhythm(g.set, (g.copy || g.current).path.length - 1 + g.t + debt / 1000);
    }
    mark('draw');
    perf?.paint();
    if(blocked())paper?.animate(now);
    else {
      draw();
      if(!atHouse() || coin || saleUntil)demonstrate();
      if(performing() && (keyFocus(stage) || !$('nudges').hidden) && !blocked()){
        const finger=$('finger');
        if(finger.hidden){
          show('finger',true);
          if(finger.width!==bounds.screenW)finger.width=bounds.screenW;
          if(finger.height!==bounds.screenH)finger.height=bounds.screenH;
          finger.getContext('2d').clearRect(0,0,finger.width,finger.height);
        }
        const pos=handPosition(cursor());
        ring(finger.getContext('2d'),pos.x,pos.y,pointer==='key'?10:16);
      }
      if(clip && (drill || !$('reviewClip').hidden) && !$('loop').hidden)loop.draw();
    }
    perf?.painted();
    end('draw');
  }
  end('frame');
  perf?.finish();
  requestAnimationFrame(frame);
}
// Timers may also be throttled. Never infer elapsed time from tick count.
window.setInterval?.(()=>{
  if(title || departed&&!document.hidden)return;
  if(document.hidden&&!noAutoPause)return settleHidden();
  const now=performance.now();
  if(last!==null && now-last<200)return;
  advance(now);
  serviceOrders(now);
  scheduleSave();
},250);
if (!saved) {
  install();
  showScreen();
  reveal('moon');
  if (slot===saveKey && firstWorkshopVisit()) {
    hud('place', W.workshop);
    show('place', true);
  }
} else {
  if (!has('return')) reveal('return');
  beginGame();
  if(showJob && atHouse() && view(s,false).jobs[showJob-1].playable){
    role(showJob).trained=role(showJob).guidedShow=true;
    startShow(showJob);
  }else welcome();

  reportResets();
  if(s.tourNotice){delete s.tourNotice;queue(h,'notice','tour',{line:F.tourOn});flushSave();}
  else if(Object.keys(awayRepeats).length)flushSave();else checkpoint();
}
requestAnimationFrame(frame);
  return { warm, snapshot, get run(){return h;} };
}
