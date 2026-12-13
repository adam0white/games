import {theatre,paintScene} from './scenes.js';
import {aids,prepare,readyAids,deal,improved,destinations,details} from './guide.js';
import {learningStage,adoptBest} from './sim.js';
import {markCoin,coinFor,balances,trade,tradeBars,prize} from './balances.js';
import { practiceLoop } from './drill.js';
import { passage } from './passage.js';
import { gripMark,touchPoint,pictureHeight,fingerY,drawGrip,freeEdge,labelBoxes } from './hands.js';
import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import {readJson} from '../kit/save.js';
import { library, key as saveKey } from './storage.js';
import { mark, end } from './profile.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { drag } from '../kit/drag.js';
import { playZoom } from '../kit/zoom.js';
import { keyBoard } from '../kit/keys.js';
import {
  VERSION as version,
  create,
  view,
  restore,
  offline, awayLimit, WATCH_TOUR, scriptQuality, tellingRate,
  step,
  act,
  firstStreak,
  prizes,
  resetQuote, purchaseQuote, tellingQuote, usualScore, listeners, liveUnit, liveReach, practiceQuote, pay, takeFactor, moonFactor, moonScore, productionQuote, mastered,
} from './sim.js';
import { offer, tag, fly } from './stall.js';
import { practice, divergence } from './practice.js';
import { remaining, runSet, windows } from './sets.js';
import { lesson, handMark } from './kitchen.js';
import { enrol, examples, telling, gifts, earningFactor } from './sim.js';
import { learn, perform, quality, validate, keepFlourish, credited } from './take.js';
import { HZ, IMPACT, HANDOFF, DROP, LIMIT, correction, habit, clamp, echoedAt, markedSlip } from './jobs/moon/lesson.js';
import { radius } from './jobs/moon/theatre.js';
import * as moon from './jobs/moon/rules.js';
import { init } from './cast/light3d.js';
import { jobsReady, roster, companySize, list } from './jobs/index.js';
import * as cast from './cast/index.js';
import { arrangeFloor, anchorShop } from './floor.js';
import { bill, eraFor, actSign, paintSign, portrait, short, stageSign } from './auditorium.js';
import {installTravel, itinerary, adjacent} from './navigation.js';
import { house, paintHouse } from './house.js';
import { screenLight } from './comfort.js';
import { makeSound } from './sound.js';
import { compact, consequence, returnLine } from './progress.js';
import { makeThread, edges, measure } from './thread.js';
import { transfer } from './transfer.js';
import { performanceCopy, copyTicks, debutTicks, answerAt, duet } from './copy.js';
import { cards, motions, linkId, remembered, visitors, waiting, incidental, migrate } from './unlock.js';
import { album, demonstrateChange, print as illustrate } from './paper.js';
import { paperStage } from './moments.js';
import { words as W } from './text.js';
import { receipt, startLabel, practiceSeconds } from './receipt.js';
export const ready = start();
async function start() {
  const [light] = await Promise.all([init().then(() => true, () => false), jobsReady]);
  mountPage(light);
}

function mountPage(lightAvailable) {
const looks = { c: 1, a: 1, b: 1 };
const $ = (id) => document.getElementById(id);
const stage = $('stage'),
  sheet = $('sheet');
const rec = lab('fox', { version, notice: 'b' });
const system = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings(
  'fox',
  {
    look: { values: Object.keys(looks), def: 'c' },
    sound: { values: ['on', 'off'], def: 'on' },
    narration: { values: ['available', 'off'], def: 'off' },
    motion: { values: ['full', 'reduced'], live: true, def: () => (system.matches ? 'reduced' : 'full') },
    haptics: { values: ['on', 'off'], def: 'on' },
    handed: { values: ['rightHand', 'leftHand'], def: 'rightHand' },
    windows: { values: ['usual', 'hard'], def: 'usual' },
    explanations: {values:['inScene','fullCards'], def:'inScene'},
    layout: {values:['rooms','classic'],def:'rooms'},
    buying: {values:['previewFirst','quickBuy'],def:()=>readJson(saveKey)?.run?'previewFirst':'quickBuy'},
    pace: { values: ['standard', 'gentler'], def: 'standard' },
  },
  { rec }
);
const storage = library();
const guestNames=[...W.guests,...W.moreGuests];
const props = ['wicks', 'cloth', 'seats'],
  resets = ['encore', 'tour', 'school', 'open'];
const hud = (id, text) => {
  if ($(id).textContent !== text) {
    $(id).textContent = text;
    const coin=id==='go' && text===W.passRod?[]:coinFor(text);
    if(!['caption','line','meter','ledger','echo','goal','rates','nextProp','prop0','prop1','prop2','roomName','quoteProp'].includes(id))
      markCoin($(id),coin);
  }
};
const show = (id, yes) => {
  const el = $(id);
  if (el.hidden !== !yes) el.hidden = !yes;

};
const click = (id, fn) =>
  $(id).addEventListener('click', () => {
    if (chart.open || blocked() || $(id).closest?.('[hidden],[inert]') || !permitted(id)) return;
    if (!$(id).hidden && !$(id).disabled) {
      $(id).blur();
      if (h.screen === 'house' && !title && !sheet.open && id!=='settings') tried(id);
      fn();
    }
  });
const requested = new URLSearchParams(location.search).get('look');
if (Object.hasOwn(looks, requested)) prefs.set('look', requested);
let options = prefs.snapshot();
const paper=paperStage($,()=>options);
const reading=()=>!$('unfold').hidden;
const hidePaper=paper.hide, paperFrame=paper.animate;
const light = screenLight();
let previewHelp=false;
let room='', plan, activeBill, chosenPupil, gapPaid=0;
let tray=false, saleUntil=0, coin, quoted;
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
  return company;
}
function fresh() {
  const run={
    v: 1,
    company: configure({...create(12), kitchen:true}),
    rounds: 0, successes: 0, watchers: 0, counted: 0, played: 1, seenControls: [],
    job: 1,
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
const blocked = () => cinema.open || !$('paper').hidden;
const scenes=theatre($,audio,()=>options.motion==='reduced',(id,replay)=>{
  if(!replay){
    if(!h.chapters.includes(id))h.chapters.push(id);
    delete h.inScene;
    checkpoint();
  }
  wake();
});
function premiere(id){
  if(!id || h.chapters.includes(id) || blocked() || chart.open || sheet.open)return;
  h.inScene=id;
  scenes.start(id);
  event('promotion',{id:'scene_'+id,job:h.job});
  checkpoint();
}
const canonical = { perform:'production', retake:'retake', challenge:'hard', trick:'trick',
  assign:'compare', cancel:'compare', wicks:'wick', cloth:'cloth', seats:'seats',
  encore:'forecast',tour:'tourChoice',school:'class',open:'open',auto:'buyer',
  loft:'tour',square:'tour',planOrder:'orders',bank:'windows',
  ...Object.fromEntries(list.map(id=>[id,id])) };
function permitted(id) {
  if (sheet.open) return ['advanced','readNext','closeBook','history','audience','restart','back','leave'].includes(id);
  if (browsing) return id==='settings';
  if(['showFlight','exitScene','replaySpeed','practise','stopLoop'].includes(id)) return !title;
  if (title) return ['begin','settings','fresh'].includes(id);
  if (['begin','fresh','restart','leave','back','history'].includes(id)) return false;
  if (id==='settings' || id==='shutShop' || id==='dismiss' && !!room) return true;
  if (['echo','counter'].includes(id)) return has('counter');
  if (['lightWick','hangCloth','addSeats','maxLight','maxScreen','maxSeats'].includes(id))
    return has('counter') && !$('pocket').hidden && pointer===null;
  if (id==='skip') return true;
  if (id==='keepWay') return !!choice && !$('styleChoice').hidden;
  if (id==='finishBit') return !!bit?.done();
  if (['teachNow','retry','go','homeNow','slower','nextAction'].includes(id)) return !$('card').hidden;
  if (id==='bank') return h.screen==='play' && h.mode==='production' && has('windows');
  if (h.screen!=='house' || $('house').hidden) return false;

  if(id==='previous'||id==='following')return onFloor();
  if(id==='route')return !!selected;
  if (selected && !['reset','route','close','loft','square','planOrder'].includes(id) && id!==selected) return false;
  if (!selected && ['reset','route','close','loft','square','planOrder'].includes(id)) return false;
  if(id==='readTale')return room==='recordings'||room==='audition';
  if (!!preview !== ['assign','cancel'].includes(id)) return false;
  return !canonical[id] || has(canonical[id]);
}
let moonDemo=null, shortHold=false, readyTicks=0;
const useful=item=>propQuote(item)?.rows.some(r=>r.delta>0);
let glow, demo, tutor, coachTime = 0, togetherTicks = 0, phaseAt = 0;
const first = () => s.kitchen && !h.unlocked.includes('copy');
const guided = () => first() && !h.rounds && h.mode==='take' && !bit;
const showStage = () => Math.max(s.completed, h.played ?? h.job);
const quiet = () => first() || (s.kitchen && !h.unlocked.includes('flow'));
// A short bank or early retake still belongs to the kitchen. Count actual work.
const simpleHouse = () => s.kitchen && !s.encores && !has('forecast') && (h.liveTime ?? 0) < 100;
const small = () => (simpleHouse() || s.kitchen && (h.kitchenClock??0)<5*3600 && h.screen==='play') && h.job===1 && !browsing && !title && !selected;
let chartExpanded=false;
stage.addEventListener('click',()=>{
  if($('card').hidden || h.job!==1 || h.rounds<=5 || blocked())return;
  chartExpanded=!chartExpanded;
  present();draw();
});
function present() {
  if (h.job !== 1) return;
  g.compactChart=h.rounds>5 && !chartExpanded;
  g.debut=h.screen==='replay' && !h.copied.includes(1);
  g.proud=!!bit;
  g.callout = h.rounds===2 && first() && g.phase==='score' ?
    options.motion==='reduced'?0:Math.min(2,Math.floor((ticks-graphStart)/150)) : -1;
  g.hideGusts = h.mode==='production' && s.kitchen && !(h.moonShows??h.shows);
  g.simple = !!(first() || small() && h.mode!=='production' || bit);
  g.visitors = title || first() && (h.rounds<3 || !h.metListeners) ? 0 :
    g.phase==='score' ? h.change?.beforeAudience??s.listeners??visitors(h) : s.listeners??visitors(h);
  g.audienceOnCard=!$('card').hidden && !$('payout').hidden && $('payout').dataset.equation==='yes';
  g.eyes = !title && (first() || g.phase==='score' || glow) ? g.visitors : 0;
  g.lights = first() && h.rounds<2 ? 0 : Math.min(8,h.counted);
  g.wick = s.gear.wicks;
  g.cloth = s.gear.cloth;
  g.glow = glow;
  g.previousTrace = first() && h.rounds>=2 && h.mode === 'take' && has('last') ? (h.previousHand ?? h.library[h.lastTrace]) : null;
  g.gifts = has('sharp') ? 6 : has('longWick') ? 3 : 0;
  stage.dataset.marks = String(g.simple && !title && ['ready','hold'].includes(g.phase)
    ? 1 + Number(!!g.previousTrace || g.guide === 'show' || g.guide === 'together' && (!g.set.tale || g.t>=200 && g.t<420) || !!g.set.route && !g.bank) : !title && g.phase==='hold' ? 3 : !title && g.phase==='copy' ? 2 : 0);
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
  bought = '',
  point = { x: 0.5, y: 0.5 },
  pendingKey,

  keyAge = 0,
  keyStep = 1,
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
const thread = makeThread($, roster, browse, n => {
  if (blocked() || h.firstDrop || !has(list[n-1]) || h.screen !== 'house' || n > s.job || n > s.completed + 1) return;
  if (n > s.completed) return enterRig(n);
  jump(route.find(item=>item.part===n),'story');
});
let pointer = null,
  hand = 0,
  base = 0,
  trim = 0,
  edge = 0,
  origin = 0,
  previousX = 0,
  earlyLift = false;
let echoCount, graphStart=0, sceneStart=0, ticks = 0,
  last = null,
  debt = 0,
  hiddenAt = null,
  running = false,
  result = null;
let awayEvents = [];
const loadedAt = Date.now();
const keys = new Set();
const strokes = [];
const strokeJob = () => h.job === 2 || h.job >= 5;
function event(name, data = {}) {
  mark('lab');
  rec.event(name, data);
  end('lab');
}
function startRun() {
  if (running) return;
  mark('lab');
  rec.start({ version, ...prefs.snapshot(), activeLook, job: h.job, mode: h.mode });
  end('lab');
  running = true;
  flushAway();
}
function endRun(reason) {
  if (!running) return;
  const data = { job: h.job, reason, sets: h.shows, schools: s.schools, record: jobState().rehearsal.record };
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
function recover(raw) {
  if (!raw) return;
  try {
    const a = raw.run;
    const state = restore(a.company);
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
        (['house', 'result'].includes(a.screen) || ['production', 'trick'].includes(a.mode))) ||
      (a.screen === 'replay' && a.mode !== 'take') ||
      (['production', 'trick'].includes(a.mode) && a.job > state.completed) ||
      (state.completed && !a.unlocked.includes('knock')) ||
      (a.screen === 'house' && a.job > state.completed)
    )
      throw Error();
    for (let n = 1; n <= Math.max(a.job, state.completed); n++) {
      const book = role(n, a);
      if (
        !book.library ||
        !Number.isSafeInteger(book.n) ||
        book.n < 0 ||
        !['take', 'production', 'trick'].every((k) => Number.isFinite(book.best[k]))
      )
        throw Error();
      // Older versions kept separate records for rings and the recording.
      book.best.take=Math.max(book.best.take,Number.isFinite(book.best.rings)?book.best.rings:0,
        ...state.jobs[n-1].takes.map(t=>Math.round(100*scriptQuality(n,t))));
      delete book.best.rings;
      for (const t of state.jobs[n - 1].takes) {
        const motion = book.library[t.id];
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
    if(a.company.version!==version && a.change?.lesson) a.change.legacy=true;
    migrate(a,state,raw.scene);
    if (state.kitchen && a.mode==='learn' && a.job===1 && !state.completed) {
      a.mode='take'; a.set={tale:1}; a.pace=options.pace; sim=opening();
      a.fold=null;
    }
    // Close the interrupted set in the old economy before calculating
    // earnings since departure. Reloading the house can never pay it twice.
    if (a.screen==='play' && a.mode==='production') {
      if (sim.view().bank) sim.step({key:'bank'});
      const earned=sim.settle?.() ?? (sim.done()?sim.result():a.lastBank);
      const old=state.lifetime, prev=state.jobs[a.job-1].rehearsal.points;
      if (earned?.banked>0 && act(state,{type:'production',job:a.job,seconds:earned.seconds,
          creditedSeconds:earned.creditedSeconds,banked:earned.banked,streak:earned.streak,
          openingRate:a.openingRate,hard:a.job===1 && a.set?.hard===true})) {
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
      a.screen='house';a.pause=true;a.fold=null;delete a.lastBank;
    }
    if (state.completed && a.unlocked.includes('copy') &&
        (a.screen==='result' || a.screen==='play' && sim.done())) {
      a.screen='house'; a.job=Math.min(a.job,state.completed);
      a.pause=true; a.teaching=false; a.fold=null;
      result=null;
    }
    a.news=Array.isArray(a.news)?a.news.filter(m=>m && (m.kind==='aid'?Object.hasOwn(aids,m.id):m.kind==='story' && Object.hasOwn(W.beats,m.id))):[];
    if(a.screen!=='house' || !Number.isInteger(a.previewPart) || a.previewPart!==state.completed+1 ||
       a.previewPart>companySize() || !a.unlocked.includes(list[a.previewPart-1]))delete a.previewPart;
    h = a;
    s = h.company = configure(state);
    prepare(h);
    h.chapters=Array.isArray(h.chapters)?h.chapters.filter(id=>Object.hasOwn(W.chapters,id)):
      Object.keys(W.chapters).filter(id=>has(id));
    if(!Object.hasOwn(W.chapters,h.inScene))delete h.inScene;
    for(const j of s.jobs)if(j.job>1 && j.take && !j.student && !h.copied.includes(j.job))j.pending=true;
    adoptBest(s);
    saved = true;
    watchSeconds=awayLimit(s);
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
let pending = false, savedAt=-120;
function checkpoint() {
  if (title || pending) return;
  pending = true;
  if (globalThis.requestIdleCallback) requestIdleCallback(flushSave, { timeout: 750 });
  else setTimeout(flushSave, 0);
}
function flushSave(force=false) {
  if (force!==true && (title || !pending)) return;
  pending = false;
  mark('save');
  const ok = storage.save({
    run: bit ? {...h,screen:'house',pause:true} : h,
    scene: !bit && h.screen === 'play' ? sim.checkpoint() : null,
    result: h.screen === 'result' ? result : null,
    at: hiddenAt ?? (title && saved ? loadedAt : Date.now()),
  });
  end('save');
  show('alert', !ok);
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
const receipts=[], autoNotes=[];
let welcomeUntil=0, absence=0, credit=0, watchSeconds=0, arrivalNote=[], arrivalAge=0;
function autoReset(company,type,from,job,prior) {
  const q=resetQuote(prior,type,job??prior.focus);
  if(!q)return;
  if(type==='encore' && q.after<=q.before)h.catchRate=q.before;
  receipts.push({...q,auto:true});
  const data={type,auto:true,job:q.job,gain:q.gain};
  if(!running || document.hidden || hiddenAt!=null) awayEvents.push(['reset',{...data,away:true}]);
  else event('reset',data);
  if(h.screen==='play' && type!=='open')h.rebuiltBy=type;
}
function autoBuy(item,tier,cost) {
  autoNotes.push(W.autoBought(W[item],tier,W.helpers[h.job-1]));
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
function reportResets() {
  if(chart.open || blocked() || sheet.open || title || browsing || pointer!==null) return;
  if(!receipts.length && !autoNotes.length)return;
  if(room || !atHouse() || !$('card').hidden)return;
  if(!receipts.length) {
    const message=autoNotes.length===1?autoNotes[0]:W.arrival(0,autoNotes.length,0);
    autoNotes.length=0;
    inform(message);return;
  }
  const body=$('summaryBody');
  body.replaceChildren();
  const add=(tag,text)=>{
    const el=document.createElement(tag);el.textContent=text;body.append(el);return el;
  };
  const watch=receipts.some(q=>q.watch);
  if(watch)h.watchPending=true;
  hud('cameBack',watch?W.watchTitle:receipts.length?W.regained:W.buying);
  chart.dataset.watch=watch?'yes':'';
  if(watch){
    const key=add('canvas','');paintSign(key,'watchman');
    add('p',W.watchBegins);
    audio.applaud();
    event('promotion',{id:'watch',job:h.job});
  }
  for(const q of receipts.splice(0)){
    if(q.watch && !q.target)continue;
    if(q.prices)h.priceNote={prices:q.prices,target:q.target};
    if(!q.auto && W.beats[q.target] && !h.beats.includes(q.target)){
      h.beats.push(q.target);
      storyPicture(add('canvas',''),q.target);
      for(const line of W.beats[q.target])add('p',line);
      if(q.target==='encore')add('p',W.introduces.tour);
      if(q.target==='tour')add('p',W.introduces.school);
    }
    const title=add('h3',(q.auto?W.autoTitle(W[q.target],W.helpers[h.job-1])+' · ':'')+receiptTitle(q));markCoin(title,prize[q.target]);
    const live=view(s).perSecond;
    const bars=tradeBars(q);
    if(q.target==='open')add('p',W.recordPay(W.number(100*(q.multiplier-1))));
    if(q.target==='encore')add('p',W.applauseHelp);
    if(q.target==='encore')add('p',W.bowRates(bars));
    else for(const {label,text,rate} of bars){
      const bar=add('div',label+' · '+text);
      bar.style.setProperty('--bar',100*rate/Math.max(...bars.map(b=>b.rate),1e-10)+'%');
    }
    const recovering=live<=q.before && q.after<=q.before;
    const wait=!['open','encore'].includes(q.target) && awayLimit(s)?q.wait:undefined;
    if(q.purchases?.length && q.target!=='encore'){
      const items=q.purchases.map(p=>W[p.item]+' ×'+p.count).join(', ');
      add('p',W.repurchase(q.rebuildSeconds,items,recovering?[q.play,wait]:[]));
    }
    if(recovering && bars.length)add('p',W.afterProps+' · '+W.recovery(q.play,wait));
  }
  for(const note of autoNotes.splice(0))add('p',note);
  hud('closeChart',W.close);
  chart.showModal();
  body.scrollTop=0;
}
function closeSummary(){
  chart.close();
  if(h.watchPending){delete h.watchPending;checkpoint();}
  if(h.fold?.phase==='read' && !blocked())speak();
}
$('closeChart').addEventListener('click',closeSummary);
chart.addEventListener('cancel',e=>{e.preventDefault();closeSummary();});
// Resolve the backlog before showing the house. One unlock may expose
// another (e.g. Pupils before Lamp). No purchase or reset is made here.
function arrive(){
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
        const due=waiting(h,v,companySize(),simpleHouse())
          .filter(id=>!s.kitchen || s.encores || !features.has(id) || id==='hard');
        if(!due.length)break;
        for(const id of due)reveal(id);
      }
    }
  }
  // Drain qualified aids once. Narrative beats still play in order.
  collectNews();
  const aidsDue=h.news.filter(m=>m.kind==='aid' && aids[m.id](h));
  const ids=[...new Set(aidsDue.map(m=>m.id))];
  h.news=h.news.filter(m=>!aidsDue.includes(m));
  h.lessonsSeen=[...new Set([...h.lessonsSeen,...ids])];
  arrivalNote=ids.map(id=>W.aidNames[id]);arrivalAge=0;
  receipts.length=autoNotes.length=0;
}
function welcome() {
  const paid=watchSeconds && gapPaid>=60 && has('counter') && (credit || gapPaid>=watchSeconds);
  const signed=(credit<0?'−':'+')+short(Math.abs(credit));
  const summary=paid ? W.creditedAway(signed,Math.floor(gapPaid/60)) :
    !watchSeconds && absence>=300 && has('copy') ? W.leaving : '';
  show('earlyReturn',!!summary);
  hud('earlyReturn',summary);
  $('earlyReturn').dataset.credit=paid?String(credit):'';
  welcomeUntil=ticks+420;
}
function returnFrom(at, until = Date.now()) {
  absence+=Math.max(0,(until-at)/1000);
  const seconds = Math.min(watchSeconds-gapPaid,(until-at)/1000);
  const n = s.work;
  away = watchSeconds ? returnLine(view(s), awayTells, companySize(), h) : '';
  if (!s.completed || !(seconds > 0) || seconds > 1e9) return;
  // Count complete Moon loops at the departing hand's recorded pace,
  // including the hand-off, the pupil's lag and the falling moon.
  const take=selectedTake(1),student=s.jobs[0].student;
  const tape=take && moon.replay(take,undefined,{motor:student?perform(student,take):undefined});
  const loop=tape && HANDOFF+tape.view().copy.path.length-1+DROP;
  gapPaid+=seconds;
  const wallet=s.echoes,funds=s.lifetime;
  offline(s,seconds,(...args)=>{awaySpent+=args[2];autoBuy(...args);},autoReset);
  awayGross+=s.lifetime-funds;
  awayNet+=s.echoes-wallet;
  credit+=Math.floor(s.echoes)-Math.floor(wallet);
  flushAway();
  if (loop) awayTells+=(s.work-n)*HZ/loop;
  const reset=Math.round(awayGross-awaySpent-awayNet);
  away = returnLine(view(s),awayTells,companySize(),h);
  if (has('counter') && awayGross>=1) away+='\n'+W.awayLedger(compact(awayGross),compact(awaySpent),
    (awayNet<0?'−':'+')+compact(Math.abs(awayNet)),reset?compact(reset):'');
}
function hasThread() { return has('thread'); }
let awayTells=0,awayGross=0,awayNet=0,awaySpent=0;
recover(storage.load());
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
  'perform',
  'trick',
  'retake',
  'close',
  'assign',
  'cancel',
])
  hud(id, W[id]);
hud('options', W.settings);
hud('history',W.openBook);hud('readTale',W.storyBook);
for (const id of ['skip','skipSpot']) hud(id,W.skip);
hud('stretch',W.teaching);
hud('prior',W.earlierTakes);
hud('pupilTitle',W.choosePupil);
hud('saveHeading',W.saveGroup);
$('threshold').setAttribute('aria-label',W.threshold);
for (const k of ['keepWay','fromMark','toMark']) hud(k,W[k]);
hud('slower',W.slowerKnocks);
hud('was',W.bitBefore);
hud('nowHand',W.bitAfter);
hud('finishBit',W.goHome);
$('spot').setAttribute('aria-label',W.spot);
for(const id of props) $(id).setAttribute('aria-label',W[id]);
hud('lead', W.titleLead);
hud('last', W.titleLast);
hud('begin', saved ? W.resume : W.begin);
for(const [id,key] of Object.entries(details))if(id!=='begin'||saved)$(id).dataset.detail=W.details[key];
$('history').classList.add('primary');
if(!saved)hud('place',W.beats.moon.join(' '));
hud('version', W.build(version));
hud('paceHint', W.nextPace);
hud('retry', W.again);
hud('alert', W.storage);
show('fresh', saved);
$('settings').setAttribute('aria-label', W.settings);
stage.setAttribute('aria-label', W.stage);
stage.setAttribute('role', 'application');
playZoom({ surface: '#stage:not([data-scene=house])' });
keyBoard(stage, () => current().keys ?? W.keysFor[list[h.job - 1]] ?? W.keys);
rec.notice($('notice'));
rec.notice($('settingsNotice'));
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
  stage.replaceChildren(canvas);
  mounted = surface();
  houseMode = mounted === house;
  // A missing job view is local. A lost context disables that look for
  // this visit. Neither failure changes the player's saved preference.
  activeLook = !lightAvailable && options.look==='c' ? 'a' : mounted === duet ? options.look :
    options.look === failedLook || (options.look === 'c' && !houseMode && !mounted.mountC)
      ? 'a'
      : options.look;
  show('fallback', activeLook !== options.look);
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
const basic=['look','motion','sound','pace'];
const advanced=['handed','haptics','narration','explanations','buying','layout'];
const settingsIds=[...basic];
function settingsPage(more){
  settingsIds.splice(0,settingsIds.length,...(more?advanced:basic));
  $('advanced').setAttribute('aria-expanded',String(more));
  hud('advanced',more?W.simple:W.advanced);
  for(const id of ['reading','restart','saveHeading','saveState'])show(id,more);
  show('leave',!more && canLeave());
  show('paceHint',!more && !title);
  show('recording',!more);
  show('settingsNotice',!more);
  redraw();
}
click('advanced',()=>settingsPage($('advanced').getAttribute('aria-expanded')!=='true'));
for(const [key,label] of Object.entries(W.preferenceGroups))$('choices').style.setProperty('--'+key,JSON.stringify(label));
const drawSettings = prefs.panel($('choices'), {
  only: settingsIds,
  label: (id) => W[id],
  name: (_, value) => W[value],
  onChange(id) {
    options = prefs.snapshot();
    if(id==='layout'){
      if(room==='curtains')room='';
      plan=null;
    }
    if (id === 'look' || id === 'motion' || id === 'handed') {
      stage.dataset.movement=options.motion;
      $('change').dataset.motion = options.motion;
      if (id === 'look') failedLook = null;
      install();
    }
    if (id === 'sound') audio.stop();
    if (h.screen === 'house' && !title) displayHouse();
    updateMeter(view(s));
    draw();
  },
});
const redraw=drawSettings;
system.addEventListener('change', () => {
  options = prefs.snapshot();
  redraw();
  updateMeter(view(s));
  stage.dataset.movement=options.motion;
  $('change').dataset.motion = options.motion;
  install();
  draw();
});
addEventListener('resize', () => {
  if (atHouse()) arrange(true);
  resizeView();
  thread.center();
  measureSlip();
  if (!reading()) draw();
  paper.resize();
});
function measureSlip() {
  const rect = $('card').hidden ? null : $('card').getBoundingClientRect?.();
  const pocket=$('pocket');
  if (rect) pocket.style.setProperty('--card-top',rect.top+'px');
  const above=rect && rect.left>=stage.clientWidth*.1 && !pocket.hidden && room!=='shop' ? pocket.offsetHeight+3 : 0;
  slip = rect && { width: rect.width, left: rect.left, right: rect.right,
    top: rect.top - above - (stage.getBoundingClientRect?.().top ?? 0) };
}
function draw() {
  if (reading()) return;
  try {
    if (paint() !== false || activeLook === 'a') return;
  } catch (error) {
    if (activeLook === 'a') throw error;
  }
  fallback();
  paint();
}
function paint() {
  // Animate the light between the 60 Hz samples used for scoring.
  const time = (ticks + Math.max(0, debt) / 1000) / HZ;
  const scene=moonDemo?.sim.view()??g;
  const frame=scene.phase==='drop'?scene.current?.path?.length-1+scene.t:scene.t;
  const dt=h.job===1 && !title && h.screen==='play' && ['hold','drop'].includes(scene.phase)?
    frame-scene.set.knocks.findLast(t=>t<=frame):Infinity;
  stage.style.translate=options.motion==='full' && dt<21?
    (Math.sin(1.3*dt)*4*(1-dt/21))+'px '+(Math.cos(.88*dt)*3*(1-dt/21))+'px':'';
  stage.dataset.example=moonDemo?(moonDemo.rings?'rings':'nan'):'';
  if (bit?.done()) return drawPair();
  if (mounted === duet) return renderer.draw(g, current(), h.age, sim.original?.());
  if (!houseMode) present();
  if(moonDemo && h.screen==='play' && !title && !bit){
    const pose=moonDemo.sim.view();
    return renderer.draw({...pose,example:true,exampleLift:moonDemo.lift,simple:true},time,slip);
  }
  if (!$('handle').hidden && !title && h.screen==='play' && h.job>1)
    drawGrip($('handle'),stage,current(),demo?.sim.view()??g,pointer!==null,point);
  if (houseMode) {
    spool.plan = atHouse() && plan;
    spool.reels = !spool.plan && has('reels') && jobState().takes.length>1;
    spool.glow = glow;
    spool.bow = ovation?.age;
    spool.student = jobState(ghostJob).student;
    spool.original = selectedTake(ghostJob);
    spool.job = ghostJob;
    spool.thumb = atHouse() && h.previewPart && !room && spool.invite || roster.get(ghostJob).thumb;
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
    spool.preview=room==='shop'?tray:demoProp();
    return renderer.draw(s, ghost.view(), time, houseOptions, moment, age, dragging, spool);
  }
  if (!title && h.job > 1 && h.mode === 'learn') {
    const pose = demo?.sim.view() ?? g;
    if(h.job===8)stage.dataset.tap=demo || !g.ready?'':String(g.offer.loop);
    return renderer.draw({ ...pose, host:true, focus:true, demonstrating:!!demo },time,slip);
  }
  const live = !title && h.job > 1 && h.screen === 'play' && traces.length;
  const pose = live ? { ...g, thread: { links: traces, age: h.intro } } : g;
  return renderer.draw(title ? { ...g, title: true } : h.job>1 && h.screen==='play'?{...pose,host:true}:pose, time, slip);
}
function reveal(name) {
  if (h.unlocked.includes(name)) return;
  h.unlocked.push(name);
  stage.dataset.met=h.unlocked.join(' ');
  if (running) event('promotion', { id: name, job: h.job });
  else awayEvents.push(['promotion',{id:name,job:h.job}]);
}
// Goals and notices share one dispatcher. Opening a destination never
// buys a prop, pays a reset or schedules an order.
function destination(id,to){
  const b=$(id);
  if(b.dataset.to===(to||'') && b.disabled===!to)return;
  b.dataset.to=to||'';
  b.disabled=!to;
  b.setAttribute('role',to?'button':'status');
}
function visit(to,story){
  if(!to || pointer!==null || chart.open || sheet.open || blocked() || title)return;
  if(to==='teach')return atHouse()?openRoom('company'):$('go').click();
  if(!atHouse()){
    if(h.screen==='play' && !sim.done() || first())return;
    home(true);
  }
  if(blocked())return;
  if(resets.includes(to)){
    if(!has(canonical[to]))reveal(canonical[to]);
    if(options.layout==='rooms')return choose(to);
    openRoom('curtains');
    const row=[...$('curtains').children].find(b=>b.dataset.ticket===to);
    if(row){
      row.scrollIntoView?.({block:'center'});
      row.focus?.({preventScroll:true});
      for(const b of $('curtains').children)b.dataset.focus=b===row?'yes':'';
    }
    return;
  }
  if(props.includes(to))return inspect(to);
  if(to==='helper'){
    const n=Number(story?.match(/^helper([1-9])$/)?.[1]);
    if(n && n<=s.completed)h.job=n;
    return openRoom('company');
  }
  if(to==='coach') {
    const task=coachTask();
    if(!task)return;
    h.coached=task.slot;
    h.lastPart=h.chosenPart=h.job=task.job;
    playGhost();
    if(task.mode==='stretch')return startPractice();
    return play(task.mode);
  }
  if(to==='tellings')return $('spools').click();
  if(to==='part' && s.completed<s.job)return enterRig(s.completed+1);
  if(to==='practice')return play('take');
  if(to==='show'){if(!rest('windows','curtain'))play('production');return;}
  if(to==='trick' && has('trick'))return play('trick');
  openRoom('backstage');
}
for(const id of ['climb','resultGoal','sale','banner','flourish','joined','teachHint','milestones']){
  destination(id,null);
  $(id).addEventListener('click',()=>{
    if($(id).hidden || $(id).disabled)return;
    const news=$(id).dataset.news;
    if(news && h.news?.[0]?.id===news && id==='flourish'){
      const item=h.news.shift();
      (item.kind==='story'?h.beats:h.lessonsSeen).push(news);
    }
    visit($(id).dataset.to,news);
  });
}
const sceneStamp=document.createElement('canvas');
let bulletin,shownFor=0;
function collectNews(){
  if(first())return;
  const pending=h.news??=[];
  function add(id,kind){
    const seen=kind==='story'?h.beats:h.lessonsSeen;
    if(seen.includes(id)||pending.some(m=>m.id===id&&m.kind===kind))return;
    if(id==='trick'||kind==='story'||id==='repeatopen'||id==='repeatschool')pending.unshift({id,kind});
    else pending.push({id,kind});
  }
  if(s.completed===1 && !s.encores && !h.copied.includes(1))add('helper1','story');
  // The part itself has a full scene at the first lesson.
  if(h.copied.includes(h.job) && h.job>1)add('helper'+h.job,'story');
  for(const id of readyAids(h)){
    // Arrival, banking, verdicts and the class are taught in their own
    // handoff, first ring, first claim and school scenes.
    if(['watch','teacher','timing','verdict','pupils','compare'].includes(id)||id==='trick' && !has('trick') || id==='buyer' && !has('buyer') ||
      id.startsWith('repeat') && !['repeatopen','repeatschool'].includes(id) && !has('orders'))continue;
    add(id,'aid');
  }
}
function announce(){
  const item=h.news?.[0];
  if(arrivalNote.length && item?.kind!=='story'){
    const names=arrivalNote.length>2?[arrivalNote[0],W.moreAids(arrivalNote.length-1)]:arrivalNote;
    $('flourish').dataset.news='';$('flourish').dataset.story='';
    hud('flourish',W.opened(names));
    $('flourish').title=W.opened(arrivalNote);
    destination('flourish',null);show('flourish',true);
    if(++arrivalAge>=300)arrivalNote=[];
    return true;
  }
  $('flourish').title='';
  if(!item){
    if(!h.buyingNote && has('wick')){
      h.buyingNote=true;
      inform(W.buyingNote[options.buying]);
      checkpoint();
      return true;
    }
    return false;
  }
  const {id,kind}=item;
  if(bulletin!==item){
    bulletin=item;shownFor=0;
    audio.note(kind==='story'?1:3);
    if(kind==='aid')event('promotion',{id,job:h.job});
    if(kind==='story'){
      const c=sceneStamp;
      storyPicture(c,id);
      $('flourish').style.setProperty('--scene','url("'+(c.toDataURL?.()??'')+'")');
    }
  }
  const story=kind==='story';
  const to=story?(id.startsWith('helper')?'helper':'part'):destinations[id];
  $('flourish').dataset.news=id;
  $('flourish').dataset.story=story?'yes':'';
  hud('flourish',story?W.beats[id].join(' '):W.introAids[id]);
  destination('flourish',to);
  show('flourish',true);
  if(++shownFor>=300){
    (story?h.beats:h.lessonsSeen).push(id);
    h.news.shift();checkpoint();
  }
  return true;
}
function notice(id,line,priority=false) {
  if(W.lessons[id] && !first()) return;
  const card=cards[id];
  const item={id,line:line??W.purpose[id]??card.name,medium:card.weight!=='small'||!!W.purpose[id]};
  if (priority || W.purpose[id] || card.weight==='large') {
    if (seal && seal.id!=='flow') {
      if (seal.medium || bannerAge<60) notices.unshift(seal);
      seal=null;
    }
    notices.unshift(item);
  } else notices.push(item);
}
// The slot advances only while the game runs. Re-evaluate a missing
// medal at the press, since a practice or a reset can change the offer.
function coachTask(){
  if(!s.kitchen || !s.encores || !s.completed || !jobState(1).student)return;
  const elapsed=h.kitchenClock-(h.firstBowAt??=h.kitchenClock);
  const slot=Math.max(0,Math.floor(elapsed/(210*60)));
  if(h.coached===slot)return;
  if(!s.tours && slot<5){
    if(!slot)return {slot,job:1,mode:'stretch',line:W.tourNotes[0]};
    if(s.completed<2 || !has('bird'))return;
    if(slot===2)return {slot,job:2,mode:'production',line:W.tourNotes[2]};
    if(slot!==4 && has('trick') && (!s.bands[0] || !s.bands[1]))
      return {slot,job:s.bands[0]?2:1,mode:'trick',line:W.tourNotes[slot]};
    return {slot,job:2,mode:'take',line:W.tourNotes[4]};
  }
  const j=jobState();
  if(j.student && j.student.quality<.9*j.student.target)
    return {slot,job:h.job,mode:h.job===1?'stretch':'take',line:W.drillNow};
}
function banners() {
  const home=h.screen==='house';
  const moon=false; // Keep the hand clear.
  const replay=h.screen==='replay';
  const link=false;
  const free=(!home || $('alert').hidden) && $('styleChoice').hidden && !ovation && !tray && $('sale').hidden && !browsing && !sheet.open && !selected && !preview && !bit && !title &&
    !blocked() && !h.firstDrop && $('card').hidden;
  // Reserve the gesture and the knocks. A hidden tag consumes no time.
  if(home) {
    // The sole hint describes the current primary action. Old scene cues
    // expire on entering the theatre, even if a promotion cut them short.
    notices.length=0;seal=null;show('banner',false);
    if(free && !room && (h.kitchenClock??0)-(h.lessonAt??-3600)>=3600){
      const next=activeBill?.target;
      const intro=stage.dataset.feature;
      const action=intro && intro!==stage.dataset.demo && W.lessons[intro]?intro:
        next==='perform'?'production':next;
      if(action && has(action) && W.lessons[action] && (h.job===1 || !['production','moon','hard','retake','copy'].includes(action))){
        stage.dataset.lessonPart=String(h.job);
        stage.dataset.demo=action;
        stage.dataset.taughtAt=String(h.kitchenClock);
        h.lessonAt=h.kitchenClock;
      }
    }
    if(free && !room && !chart.open && $('earlyReturn').hidden && $('discovery').hidden && announce())return;
    $('flourish').dataset.news='';$('flourish').dataset.story='';
    if(free && !room && !chart.open && $('earlyReturn').hidden && $('discovery').hidden && !h.newPart){
      if(moment==='favorite' && jobState(1).student?.flourishes?.length){
        show('flourish',true);$('flourish').style.opacity='1';
        destination('flourish','helper');hud('flourish',message(view(s)));return;
      }
      const task=coachTask();
      if(task){
        show('flourish',true);$('flourish').style.opacity='1';destination('flourish','coach');
        hud('flourish',task.line);return;
      }
    }
    const hint=free && !room && !chart.open && !h.catchRate && activeBill?.place?.id!=='encore' && $('earlyReturn').hidden && $('discovery').hidden;
    show('flourish',hint);
    if(hint) {
      $('flourish').style.opacity='1';
      const lesson=+stage.dataset.lessonPart===h.job && h.kitchenClock-h.lessonAt<300 && W.lessons[stage.dataset.demo];
      const invite=s.completed===6 && s.job>=7 && view(s).invitations<8;
      if(!lesson && !h.newPart && !invite)show('flourish',false);
      destination('flourish',invite?'show':h.newPart?'part':destinations[stage.dataset.demo]);
      hud('flourish',invite?W.invitations(view(s).invitations):h.newPart?W.newJob(W.stageNames[h.newPart-1]):lesson||'');
    }
    return;
  }
  const fits=item=>free && (item.lesson ? home && !room :
    home && !room && (!item.medium || !activeBill?.place) && item.line.split(/\s+/).length<=9 || replay || !item.medium && (moon || link));
  if (seal && fits(seal)) {
    seal.age=++bannerAge;
    if (seal.lesson ? bannerAge>=300 : seal.medium ? bannerAge>=360 && seal.rest!==restNumber : bannerAge>=180) seal=null;
  }
  if (seal && !fits(seal)) {
    if (seal.medium || bannerAge<60) notices.unshift(seal);
    seal=null;
  }
  if (!seal && notices.length) {
    const next=notices.findIndex(fits);
    if (next>=0) {
      seal=notices.splice(next,1)[0]; bannerAge=seal.age??0; seal.rest??=restNumber;
      const id=seal.medium?'banner':'flourish';
      $(id).dataset.motion=options.motion;
      $(id).dataset.page=seal.id;
      $(id).dataset.weight=cards[seal.id].weight;
      hud(seal.medium?'bannerText':id,seal.line);
      destination(id,list.includes(seal.id)?'part':destinations[seal.id]);
      const picture=!home && cards[seal.id].weight==='large';
      show('medallion',picture || !!seal.lesson);
      if (picture) illustrate($('medallion'),seal.id,1);

    }
  }
  // A lit playbill uses the last available button. Keep the caption
  // in the existing output and put the drawing on the company thread.
  const beside=false;
  show('example',beside); show('strand',!beside);
  if (beside) hud('flourish',seal.line);
  if(seal?.lesson) demonstrateChange($(beside?'example':'medallion'),seal.id,options.motion==='reduced'?1:Math.min(1,bannerAge/115),selectedTake(1)?.path);
  const id=seal?.lesson?seal.id:'';
  const mark=demoProp() || (['production','hard','moon'].includes(id)?'playNext':id==='counter'?'ledger':id?'troupe':'');
  for(const key of [...props,'ledger','playNext','troupe']) $(key).dataset.coach=key===mark?'yes':'';
  for (const id of ['flourish','banner']) {
    show(id,!!seal && (seal.medium && !beside)===(id==='banner'));
    if (seal) $(id).style.opacity=String(options.motion==='reduced'||seal.medium?1:Math.min(1,(180-bannerAge)/26));
  }
}
function grant(id,caption,priority=false) {
  if (!id || has(id)) return;
  reveal(id);
  const guest=id.startsWith('face') || id==='groups';
  if (guest) {
    glow={n:visitors(h),age:0,group:id==='groups'};
    audio.retell(visitors(h));
  } else if (id==='flow') cue('flow');
  else if (id==='opening' || id==='ending') endRun(id);
  else if (id==='order') cue('order');
  if (caption!==false && id!=='offer' && id!=='counter') {
    const line=id==='groups'?W.families:guest?W.arrived(cards[id].name):list.includes(id)?W.newJob(cards[id].name):caption;
    notice(id,line,priority);
  }
  audio.unfold(cards[id].weight,guest?visitors(h):0);
  checkpoint();
}
// Persist the exact side of the paper. An acknowledged card can resume at
// its gesture, but can never return to the front of the book.
function speak() {
  if(chart.open)return;
  const id=h.fold.id;
  paper.read(h);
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
  if (!cards[id]) throw Error('Unknown unlock '+id);
  const full=options.explanations==='fullCards';
  // The result already is a card. The opening lessons and settings
  // always live in their controls, even with expanded explanations.
  const embedded=list.includes(id) || ['forecast','tourChoice','class','open'].includes(id) || reason==='ticket' || (id==='windows' && !full) || id==='thread' && showStage()<2 || ['settings','moon','return','result','telling','last',...motions].includes(id);
  const major=cards[id].weight==='large' && id!=='crowd';
  const now=h.kitchenClock??0;
  // Short misses can bring Nell here before the usual gap between cards.
  if (embedded || !full && id!=='copy' && (!major || now-(h.lastCard??-3600)<3600)) {
    grant(id,embedded?false:undefined);
    return false;
  }
  h.lastCard=now;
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
function enterRig(n) {
  if(n===7 && !view(s).jobs[6].playable) return;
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
  delete h.newPart;
  play(role(n).trained?'take':'learn');
}
function pointOut() {
  const id=h.fold.id;
  const link=id.includes('_') && carried(h.weave??h.job).find(e=>linkId(e)===id);
  const source=link && {link,job:roster.get(link.origin),take:selectedTake(link.origin)};
  paper.use(h,visitors(h),source);
  wake();
}
const previews={forecast:'encore',tourChoice:'tour',class:'school',open:'open',
  hard:'challenge',trick:'trick',retake:'retake',buyer:'auto',auto:'auto'};
function introductionLine(v,id) {
  if(list.includes(id)) return W.coach[list.indexOf(id)];
  const key=previews[id];
  if(resets.includes(key)) {
    const f=currentForecast(v,key);
    if(f.now.gain) return W.quote(W[key],f.now.gain,W.prizes[key]);
    if(key==='open') {
      const rig=v.jobs.find(job=>job.rehearsal.forecast.canReset);
      if(rig) return W.chooseOpening(W.rig[rig.id]);
    }
    return W.goal(compact(Math.ceil(f.next.amount-f.now.amount)),W.currency[Number(key==='open')]);
  }
  if(id==='retake') return W.lastScore(Math.round(role().best.take));
  if(id==='buyer') return W.wickCost(v.licenses.wicks);
  if(id==='auto') return W.automatic(W.wicks,W.helpers[h.job-1]);
  if(id==='hard') return W.challenge;
  return W.gestures[key];
}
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
  else if (['wick','cloth','seats'].includes(id)) touchProp(id==='wick'?'wicks':id);
  else if (id==='compare') audition();
  else if (id==='orders') choose('encore');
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
  if (id==='settings') { h.fold=null; return openSheet(true); }
  if (id==='windows') {
    h.fold=null;
    guideControl('windows');
    play('production');
    return;
  }
  if (id==='school') {
    h.fold=null;
    guideControl('school');
    h.teaching=true;
    play('take');
    return;
  }
  if (id==='order') cue('order');
  h.fold=null;
  if (options.explanations==='fullCards' && h.screen==='house') h.pause=true;
  if (id==='pupils') h.firstDrop=true;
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
    h.manual[a.type]++;
    if(a.type==='open'){
      h.manualOpen[a.job]++;
      if(h.manualOpen[a.job]===3)h.lessonsSeen=h.lessonsSeen.filter(id=>id!=='repeatopen');
    }
    delete h.declined[a.type];
    adoptBest(s);
    event('reset', { ...a, tier: a.type === 'open' ? jobState().rehearsal.record : s[a.type + 's'] });
    cue(a.type);
    audio.knock(true);
  } else if (a.type === 'buy' || a.type === 'license') {
    if(a.type==='buy')h.buys++;
    tickHand();
    event('purchase', { item: a.item, tier: s.gear[a.item], type: a.type });
    audio.note(props.indexOf(a.item) + 1);
  } else event(a.type, { ...a });
  return true;
}
function jobProgress() {
  if (title || h.screen !== 'play' || sim.done()) return 0;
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
const discoveries=[];
let explainUntil=0;
function explain(i,firstTime=false,automatic=false) {
  if(firstTime){
    if(!Array.isArray(h.introduced))h.introduced=[];
    if(h.introduced.includes(i))return;
    h.introduced.push(i);
    discoveries.push(i);return;
  }
  if(!Array.isArray(h.readCoins))h.readCoins=[];
  if(!automatic && !h.readCoins.includes(i)){h.readCoins.push(i);checkpoint();}
  // Let curious players spend from the balance. Leave the first
  // listener's receipt alone until they choose to look.
  if(!i && !automatic && first() && h.rounds===3 && !$('card').hidden && !tray){
    pocket(view(s));
    measureSlip();
    if(!$('pocket').hidden)return;
  }
  if(atHouse() && resetScreen())return explainStop(W.coinHelp[i]);
  if(atHouse() && !$('alert').hidden)return;
  for(const id of ['earlyReturn','flourish','bravo','sale','banner'])show(id,false);
  hud('discovery',W.coinHelp[i]);markCoin($('discovery'),i);
  show('discovery',true);explainUntil=ticks+240;
  // A new balance can appear between theatre refreshes.
  if(atHouse() && !room && !$('climb').hidden)paintGoal('climb',view(s));
}
function showBalances(v){
  balances($('wallet'),v,has('flow') && v.perSecond>0,options.motion,explain,h.readCoins,undefined,ticks);
}
function updateMeter(v, newScreen = false) {
  const visible=!title && !browsing && has('counter') && !blocked() && (!first() || h.rounds>=3);
  show('wallet',visible);
  if(visible) showBalances(v);
  else show('discovery',false);
  pocket(v);
  const bare=atHouse() && !browsing;
  show('counter',false);
  if (bare) {
    show('echo',false);
    hud('ledger',W.houseBalance(short(v.echoes)));
  }
  if (!hasThread() || (small() && h.screen==='replay')) {
    for (const id of ['progress','thread','threadButton','since']) show(id,false);
    return;
  }
  const score = !title && !$('card').hidden && (concise() || ['take', 'production'].includes(h.mode));
  const effect = newScreen && score && h.change ? consequence(h, v, h.change.priorLink, threadEdge(h.job)) : '';
  thread.update(v, h, companySize(), selectedTake, {
    newScreen, home: !title && h.screen === 'house', score, title: title && saved, effect,
    progress: jobProgress(), finished: !title && h.screen === 'play' && sim.done(),
    preview, bare, small:small() || score, ticket: selected, motion: options.motion, hard: h.job === 1 && options.windows === 'hard' && mastered(s),
  });
}
function threadEdge(n) {
  const take = selectedTake(n);
  return take && edges(roster.get(n), take, jobState(n).take.id,jobState(n).student?.flourishes)[0];
}
function browse(open) {
  if (blocked() || open === browsing || (open && !hasThread())) return;
  browsing = open;
  if(open)show('finger',false);
  if (open) {
    if (atHouse()) {room='';tray=false;arrange();}
    if (!title) interrupt();
    for(const id of ['styleChoice','banner','flourish','stretch','skip','setBar']) show(id,false);
    audio.stop();
    show('inspection', true);
  } else {
    thread.close();
    show('since', title && saved && hasThread());
    if (!title) {
      away = '';
      audio.start();
    }
  }
  for (const id of ['stage', 'house', 'card', 'title', 'bank']) $(id).inert = open;
  stage.inert = open || title || houseMode;
  wake();
  show('countIn', returning && !open);
  last = null;
  updateMeter(view(s));
  if (!open) {
    if (atHouse()) displayHouse();
    if (!title && h.screen==='play' && !sim.done()) prompts();
    thread.center();
    measureSlip();
    resizeView();
    if (!title && h.screen==='house' && !has('production')) {
      h.pause=true;
      displayHouse();
    }
  }
}
// Announce new controls at rests. Claims survive saves. A promotion
// includes the new job and its instructions. It never blocks existing play.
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
    if (s.kitchen && features.has(id)) {
      if (!roomForFeature() || !s.encores && id!=='hard') continue;
      featured(id);
    }
    if (rest(id,'house')) return;
    if (id==='pupils') h.firstDrop=true;
  }
  if (s.kitchen && s.encores && !h.retryOffer && h.job===1 && has('compare') && roomForFeature()) {
    featured('retryOffer');
    h.retryOffer=true;
    const goal=Math.min(100,moonScore(jobState().take.parts)+4);
    inform(W.retryOffer(goal),'practice');
  }
  if (s.kitchen) rest(incidental(h),'house');
}
const hardMode = () => has('hard') && h.job === 1 && options.windows === 'hard' && mastered(s);
function sampleWork(job=h.job,hard=hardMode()){
  const history=role(job).samples;
  if(first())return {lesson:true,usual:usualScore(s)};
  if(Array.isArray(history) && history.length && history.length<=3 &&
    history.every(r=>['seconds','banked','score','streak'].every(k=>Number.isFinite(r?.[k]) && r[k]>=0))){
    const mean=k=>history.reduce((total,row)=>total+row[k],0)/history.length;
    return {job,hard:job===1 && hard,usual:Math.round(mean('score')),seconds:mean('seconds'),
      banked:mean('banked'),streak:Math.round(mean('streak'))};
  }
  // Until this part has a live sample, project the player's own take
  // onto one full show. Replace the estimate on the first paid run.
  const usual=job===1 ? usualScore(s) : jobState(job).take ? Math.round(100*jobState(job).take.quality) : null;
  if(usual!=null)return {job,usual,hard:job===1 && hard,seconds:[78,56,56,53,79,64,56,56,54][job-1],
    banked:18*usual/62,streak:Math.round(3*usual/62)};
  return {job,hard:job===1 && hard,seconds:[78,56,56,53,79,64,56,56,54][job-1],banked:18,streak:3};
}
// Personal earnings only. A Show samples this part; Practice quotes a
// perfect run at today's rate. Actual helpers are counted separately.
function estimate(mode,job=h.job,hard=job===1 && has('hard') && options.windows==='hard' && mastered(s)){
  if(mode==='take'){
    const seconds=practiceSeconds[job-1];
    return {seconds,bonus:practiceQuote(s,seconds,1).bonus};
  }
  const work=sampleWork(job,hard);
  return {work,seconds:work.seconds??78,bonus:tellingQuote(s,work).bonus};
}
function propQuote(item,count=1){
  return purchaseQuote(s,item,count,sampleWork());
}
function startText(mode,job=h.job,part=false,retry=false){
  if(mode==='take' && first())return W.again;
  const amount=has('counter') && aids.pay(h) && ['production','take'].includes(mode)
    ? estimate(mode,job).bonus : null;
  return startLabel(mode,job,amount,part,retry);
}
function startControl(id,mode,job=h.job,part=false,retry=false){
  const text=startText(mode,job,part,retry);
  hud(id,text);
  detail(id,mode==='learn'?W.details.lesson:mode==='trick'?W.details.trick:
    mode==='production'?W.details.show:first()?'':W.details.practice(W.helpers[job-1]));
}
function detail(id,line){
  const b=$(id);
  b.dataset.detail=line||'';
  b.setAttribute('aria-label',[b.textContent,line].filter(Boolean).join(' · '));
}
function funding(v, item) {
  const locked = item !== 'wicks' && !has('bought');
  const missing = Math.ceil(v.shop[item].price + (locked ? v.shop.wicks.price : 0) - v.echoes);
  if (missing <= 0) return locked ? W.bothReady : W.readyProp(W[item]);
  const amount = compact(missing);
  if(!aids.pace(h))return W.need(amount);
  const hard = has('hard') && options.windows === 'hard' && mastered(s);
  const times = moon.bankTimes(moon.sets(s.seed, h.n + 1, s.venue, hard), options.pace);
  const full = times.at(-1);
  const earnings = (seconds, pictures, streak) => seconds * v.perSecond +
    productionQuote(s, 1, seconds, pictures, streak, 0, hard).bonus;
  // Include the one-time cheers only on the first pass. Find the first
  // actual rest that covers the balance, even for a very small deficit.
  const first = earnings(full, 7, 3), repeat = earnings(full, 7, 1);
  const passes = missing <= first ? 0 : Math.ceil((missing - first) / repeat);
  const left = missing - (passes ? first + (passes - 1) * repeat : 0);
  const stop = times.find((seconds, i) => earnings(seconds, i + 1, passes ? 1 : i + 1) >= left);
  const windows = Math.ceil(passes * full + (stop ?? full));
  const retakes = 29 * Math.ceil(missing / (29 * v.perSecond + pay(s, 'take', 29, .7)));
  const play = windows <= retakes;
  const action = play ? hard ? W.hardShow : W.perform : W.retake;
  const where = h.job === 1 ? action : W.rig.moon + ' · ' + action;
  return (locked ? W.firstWick : '') + W.progressNote(amount, where, play ? windows : retakes);
}
function message(v) {
  if (moment==='taught' && role().learned) return role().learned;
  if (moment === 'inspect') return introductionLine(v,highlighted);
  if (moment === 'away') return away;
  if (moment === 'flow') return W.flow;
  const favorites=jobState(1).student?.flourishes;
  if(moment==='favorite' && favorites?.length && !h.taughtRequest){
    h.taughtRequest=true;h.requestUntil=h.kitchenClock+420;
  }
  if(moment==='favorite' && favorites?.length && h.kitchenClock<h.requestUntil)return W.askHelp;
  if (moment==='favorite' && favorites?.length)
    return W.request(guestNames[h.shows%Math.max(1,s.listeners??visitors(h))],favorites[h.shows%favorites.length]);

  if (!has('flow')) return W.watchingYou(W.helpers[h.job-1], jobState().attempts);
  if (moment === 'encore') return gain ? W.bowGain(gain, Math.round(v.multipliers.applause)) : W.rebuilding;
  if (moment === 'school') return W.classOf(s.apprentices, W.stageNames[s.classes.at(-1).job - 1]);
  if (moment === 'open') return W.multiplier(v.multipliers.records.toFixed(2));
  if (moment === 'order') return W.ordered;
  if (moment === 'placed') return W.pupilEffect;
  if (moment === 'learned') return W.tale[current().meta.id] ?? W.lessonDone;
  if (moment === 'buy') return W.purchase(W.effect[bought], W.rateLabel(v.perSecond));
  if (moment === 'look') {
    if (props.includes(highlighted)) return funding(v, highlighted);
    if (highlighted === 'reels') return W.saveMore;
    if (highlighted === 'nell') return W.onStage;
    if (highlighted === 'perch') return W.shelfHint;
    if (highlighted === 'jaw') return W.jawHint;
    if (s.schools) return W.rigBoost(W.rig[highlighted], 10 * s.classes.filter(c => c.job === h.job).length,
      h.assignments.filter(id => id === highlighted).length);
    return W.rigChosen(W.rig[highlighted]);
  }
  if (moment === 'rig') {
    const rig = v.jobs.find(j => j.id === highlighted);
    return W.dark[highlighted] ?? (rig.job > companySize() ? W.awaiting(W.rig[highlighted]) :
      rig.school > s.apprentices ? W.darkRig(W.rig[highlighted], rig.school) : W.needJob);
  }

  if (moment === 'needStars') return W.moreStars(gain);
  if (h.firstDrop) return W.gestures.pupils;
  if (has('pupils') && !h.assignments.every(Boolean)) return W.placeHelp;
  if (s.job > s.completed && has(list[s.completed]) && s.completed < companySize()) return W.newPart;
  if (has('school'))
    return has('open') && !has('opening') ? W.openingHelp : W.venue[s.venue];
  if (has('orders') && !has('order') && (s.auto.encore || s.stars >= v.licenses.encore)) return W.learnOrder;
  if (jobState().student && !moment) {
    return helperScoreLine(W.helpers[h.job-1]);
  }
  if (h.job === 1 && !v.shop.wicks.max && !v.forecasts.encore.canReset) {
    if (!s.encores) return has('retake') ? W.work : W.counting;
  }
  return W.liveShow(W.helpers[h.job - 1], W.stageNames[h.job - 1], jobState().take.id);
}
// A goal reads gross receipts, just like the ticket. Shopping cannot
// take away a milestone. Keep the same goal through the first bow.
const crowded=()=>!!(h.news?.length || arrivalNote.length || seal ||
  ['bravo','banner','sale','flourish','earlyReturn','discovery'].some(id=>!$(id).hidden));
function paintGoal(id,v){
  const el=$(id), house=id==='climb', f=v.forecasts;
  const catching=house && h.catchRate>0 && v.perSecond<h.catchRate;
  el.dataset.catching=catching?'yes':'';
  el.title='';
  function set(line,fraction=1,ready=false,to){
    destination(id,to);
    el.style.setProperty('--fill',Math.min(100,Math.floor(100*fraction))+'%');
    el.dataset.ready=ready?'yes':'';
    hud(id,line);
  }
  if(first()){
    if(h.rounds<2)return show(id,false);
    if(h.rounds===2)return set(W.graphHelp);
    return set(h.rounds>=5 && h.practiceTake?W.passRod:W.nextTale(h.rounds),h.rounds/5,false,h.rounds>=5?'teach':null);
  }
  const open=v.jobs[h.job-1].rehearsal.forecast;
  const next=v.completed+1;
  const invite=key=>!h.declined[key] || improved(h.declined[key],deal(resetQuote(s,key,h.job,false)));
  if(!v.encores && f.encore.invited && invite('encore'))return set(W.bowReady,1,true,'encore');
  if(catching && !h.taughtCatch){
    h.taughtCatch=true;h.catchUntil=h.kitchenClock+420;
  }
  if(catching && h.kitchenClock<h.catchUntil)return set(W.catchHelp,v.perSecond/h.catchRate);
  if(catching)return set(W.catching(v.perSecond,h.catchRate),v.perSecond/h.catchRate);
  if(next<=v.job && v.jobs[next-1]?.playable){
    if(!has(list[next-1]))return set(W.nextLesson,0);
    const prepared=h.roles[next]?.trained;
    const line=W.firstGoal(next,0);
    // Keep the full goal on the card and after the announcement clears.
    const summary=h.news?.length || $('flourish').dataset.news || !$('discovery').hidden || !$('earlyReturn').hidden;
    const short=house && (next===2 || (next===3?summary:crowded()));
    if(short)el.title=line;
    return set(short?W.briefGoal(next):line,prepared?.5:0,false,'part');
  }
  if(f.school.canReset && has('class') && invite('school'))return set(W.schoolReady,1,true,'school');
  if(f.tour.canReset && has('tourChoice') && (!v.bookings || !v.schools) && invite('tour'))return set(W.tourReady,1,true,'tour');
  if(open.canReset && has('open') && !has('opening') && invite('open'))return set(W.openReady,1,true,'open');
  if(f.encore.invited && has('forecast') && invite('encore'))return set(W.bowReady,1,true,'encore');
  if(next===7 && v.job>=7 && v.invitations<8)return set(W.invitations(v.invitations),v.invitations/8,false,'show');
  if(v.schools && v.unplaced && has('pupils'))return set(v.unplaced===v.apprentices?W.pickPupils:W.placeNext(v.unplaced),1-v.unplaced/v.apprentices,false,'helper');
  const target=!v.applause?'encore':!v.bookings?'tour':'school';
  const q=f[target];
  if(q.canReset || v.completed===9){
    const best=role().best.take;
    return set(best>=100?W.perfectAgain:!house && h.mode==='take'?W.goalKeep:W.beatScore(best),best/100,false,'practice');
  }
  const total=q.next.amount, done=q.now.amount;
  const left=short(Math.max(0,Math.ceil(total-done)));
  const quote=estimate('production');
  const one=aids.pace(h)?quote.bonus+quote.seconds*v.perSecond:0;
  const count=one?Math.ceil((total-done)/one):0;
  const label=house?W.horizon(left,target):W.resultTarget(left,target);
  set(label+(count>0 && (house ? !crowded() && !coachTask() : h.mode==='production' && h.change?.verse==null)?' · '+W.playsLeft(count):''),done/total,false,'show');
}
function currentForecast(v, id) {
  const f=id === 'open' ? v.jobs[h.job - 1].rehearsal.forecast : v.forecasts[id];
  return f.invited===false && f.canReset ? {...f,canReset:false,small:true} : f;
}
function shortRate(n){return W.echoRate(n);}
const rewardUnit=id=>id==='school'?(has('school')?W.coins[4].toLowerCase():W.newClass):W.prizes[id];
function resetState(id,f){
  if(f.canReset)return {fill:1,text:W.ticketReward(f.now.gain,rewardUnit(id))};
  if(!f.ready)return {fill:0,text:id==='tour'&&!s.applause?W.needApplause:
    id==='school'&&!s.bookings?W.needBookings:id==='open'&&!s.apprentices?W.confirm.school:
    W.showFirst(W.stageNames[Math.min(s.completed,s.job-1)])};
  // A recently rebuilt house must fill up before the next invitation.
  const goal=id==='encore' && s.rebuild ? Math.max(s.rebuild.target,
    f.now.gain>=2 || !s.applause?0:f.next.amount):f.next.amount;
  return {fill:Math.min(1,f.now.amount/goal),text:id==='open'?W.sparkLine(W.number(Math.floor(f.now.amount)),W.number(goal),W.stageNames[h.job-1]):W.resetShort(short(Math.ceil(goal-f.now.amount)),false)};
}
function switchRow(id,text,on,cost,available){
  const button=$(id);
  hud(id,W.switchCost(text,cost));
  button.setAttribute('aria-checked',String(!!on));
  button.disabled=!available;
}
const orderFor=()=>s.orders[selected==='open'?'open'+h.job:selected];
function orderRow(v,f){
  const active=orderFor(), cost=s.auto[selected]?0:v.licenses[selected]??0;
  const unlocked=!!active || (!cost || has('orders')) && aids['repeat'+selected](h) && ( (!cost || has('stars') || s.auto[selected]) &&
    (selected!=='school' || s.schools>0) && (selected!=='open' || f.ready));
  if(unlocked && !has('orders'))reveal('orders');
  show('orders',unlocked);
  show('planOrder',unlocked);
  const lessons=selected==='open'?h.manualOpen[h.job]:selected==='school'?h.manual.school:null;
  show('orderHelp',unlocked || lessons!=null);
  if(!unlocked){
    if(lessons!=null)hud('orderHelp',lessons<3?W.lockedOrder(lessons,selected):W.earnedHint);
    return;
  }
  hud('orderHelp',W.switchHelp);
  switchRow('planOrder',W.repeatNow(W[selected],lessons!=null),active,cost,cost<=s.stars);
  const menu=$('threshold');
  // Freeze the numerical choice while the ticket is open. Reprice the
  // words if the next reward is reached before the player switches on.
  const unit=rewardUnit(selected);
  const thresholds=new Set([f.now.gain,f.next.gain]);
  if(selected==='encore' || selected==='tour')for(const n of [1,2,3])if(n!==2 || selected==='encore')thresholds.add(n);
  if(active?.when==='gain')thresholds.add(active.value);
  if(+menu.value>0)thresholds.add(+menu.value);
  const stamp=[selected,h.job,unit,f.canReset,$('laterShow').hidden,...thresholds,active?.when,active?.value].join('/');
  if(menu.dataset.stamp===stamp)return;
  const chosen=active?.when==='gain'?String(active.value):active?.when || menu.value || 'peak';
  menu.dataset.stamp=stamp;
  const choices=[['peak',W.orderPeak]];
  for(const n of thresholds)if(n>0)choices.push([String(n),n===f.now.gain && f.canReset?W.thisGain:
    n===f.next.gain && !$('laterShow').hidden?W.nextGain:W.repeatGain(n,unit)]);
  if(active?.when==='fall')choices.push(['fall',W.falling(Math.round((1-active.value)*100))]);
  menu.replaceChildren(...choices.map(([value,label])=>{
    const option=document.createElement('option');
    option.value=value;option.textContent=label;
    return option;
  }));
  menu.value=chosen;
}
function ticket(v) {
  for(const id of ['ticket','roomExtras','quote','decide','close'])show(id,!!selected);
  show('route',false);
  show('still',!!selected && resetScreen());
  if(!selected)return;
  if($('still').dataset.chapter!==selected){
    $('still').dataset.chapter=selected;
    paintScene($('stillArt'),selected,480,true);
    hud('stillLine',W.chapters[selected][1]);
  }
  const f=currentForecast(v,selected);
  const name=W.stageNames[h.job-1];
  const q=f.canReset && resetQuote(s,selected,h.job,true,$('ticket').dataset.venue);
  const firstBird=selected==='encore' && q && s.job===1;
  hud('quote',selected==='open'?W.atRig(name):W[selected]+(selected==='school'?' · '+name:firstBird?' · '+W.newBird:''));
  markCoin($('quote'),null);
  const sparks=selected==='open' && f.ready;
  show('sparks',sparks);
  show('required',!q && !sparks);
  if(sparks){
    const total=f.next.amount;
    const amount=f.now.amount;
    hud('sparks',W.sparkLine(W.number(Math.floor(amount)),W.number(total),name));
    markCoin($('sparks'),'sparks');
    $('sparks').style.setProperty('--fill',Math.min(100,100*amount/f.next.amount)+'%');
  }
  show('ticketPay',q);
  const headline=q?'ticketPay':'required';
  hud(headline,resetState(selected,f).text);
  markCoin($(headline),q?prize[selected]:f.ready && selected!=='open'?0:null);
  trade($('trade'),selected,q,options.motion,has('school'));
  const explainRehearsal=selected==='open';
  show('rehearsalHelp',explainRehearsal);
  if(explainRehearsal){
    const gain=v.multipliers.records;
    const text=q?W.recordGain(W.number(100*(q.multiplier/gain-1))):W.recordPay(W.number(100*(gain-1)));
    hud('rehearsalHelp',W.rehearsalHelp+' '+text);
  }
  show('rates',q && aids.recovery(h));
  show('deal',!!q);
  if(q)hud('deal',deal(q).verdict);
  $('rates').dataset.recovery=String(q?.play??0);
  if(q){
    hud('rates',W.progressTime(q.play));
    $('rates').style.setProperty('--fill',Math.round(100*Math.min(1,q.after/Math.max(.00001,q.before)))+'%');
  }
  const quote=estimate('production');
  const oneShow=quote.bonus+quote.seconds*v.perSecond;
  const close=aids.pace(h) && q && selected!=='open' && f.next.amount-f.now.amount<=oneShow && f.next.gain>=q.gain*1.09;
  const discount=selected==='tour' && !q && s.kitchen && !s.tours && has('trick') && s.completed>=2 && (!s.bands[0] || !s.bands[1]);
  show('laterShow',close || discount);
  if(discount)hud('laterShow',W.tourFare);
  if(close)hud('laterShow',W.oneShow(f.next.gain,rewardUnit(selected)));
  orderRow(v,f);
  show('roomExtras',['orders','orderHelp','rates','laterShow','rehearsalHelp'].some(id=>!$(id).hidden));
  const tour=selected==='tour' && !!q;
  show('venues',tour);
  for(const id of ['loft','square']){
    show(id,tour);
    if(tour && !$(id).children.length){
      const art=document.createElement('canvas'), title=document.createElement('strong'), note=document.createElement('span');
      paintSign(art,id);
      title.textContent=W[id];note.textContent=W.venues[id];
      $(id).replaceChildren(art,title,note,document.createElement('b'));
    }
    if(tour){
      const after=structuredClone(s);
      act(after,{type:'tour',job:h.job,venue:id,specialty:h.job});
      const pay=W.venuePay(W.whole(tellingQuote(after,quote.work).bonus));
      $(id).children[3].dataset.post=id;
      $(id).children[3].textContent=pay;
      $(id).setAttribute('aria-label',[W[id],W.venues[id],pay].join(' · '));
    }
    $(id).setAttribute('aria-pressed',String(id===$('ticket').dataset.venue));
  }
  $('reset').dataset.target=selected;
  $('reset').disabled=!q;
  hud('reset',W.confirm[selected]);
  show('route',!q);
  if(!q){
    const target=selected==='tour'&&!s.applause?'encore':selected==='school'&&!s.bookings?'tour':
      selected==='open'&&!s.apprentices?'school':!f.ready?list[s.completed]:'perform';
    $('route').dataset.target=target;
    hud('route',W.confirm[target]??(target==='perform'?startText('production'):W.tryPart(s.completed+1)));
  }
  const go=!!q && deal(q).gain>=10;
  $('reset').classList.toggle('primary',go);
  $('close').classList.toggle('primary',!!q && !go);
}
// A full route at an ordinary score. Use this player's last paid route once known.
function offers(v, job) {
  const book = role();
  const hard = hardMode();
  show('challenge', has('hard') && h.job === 1 && mastered(s));
  hud('challenge', hard ? W.easyShow : W.challenge);
  $('challenge').setAttribute('aria-pressed',String(hard));
  for (const [id,label,mode] of [
    ['perform',hard?W.hardShow:W.playJob(W.rig[job]),'production'],
    ['retake',W.glossary.practice,'take'],
    ['trick',W.trick,'trick'],
  ]) {
    const {seconds:duration,bonus}=mode==='trick'?{seconds:[12,6,16,6,4,6][h.job-1]??10,bonus:0}:estimate(mode);
    const best = Math.floor(mode==='trick'?book.best.trick:book.best.take);
    const waiting = W.duration(Math.round(bonus / v.perSecond));
    const band = s.bands[h.job - 1];
    const stars = mode === 'trick' && band < prizes.length - 1 ? prizes[band + 1] - prizes[band] : 0;
    const history =
      mode === 'production'
        ? best
          ? W.best(best)
          : h.job === 1 ? W.earnPoints : W.showWork
        : stars
          ? W.newTrick(stars)
          : W.best(best);
    let text = W.action(
      label,
      W.duration(duration),
      compact(bonus),
      history,
      awayLimit(s) && has('waiting') && stage.clientWidth >= 820 ? waiting : ''
    );

    if (h.job === 1 && mode === 'take') {
      const score = moonScore(jobState().take.parts);
      const target = Math.min(100, score + 4);
      const gain = (moonFactor(target) - moonFactor(score)).toFixed(2);
      const note = score === 100 ? W.win : s.kitchen ? W.retryOffer(target) : W.tryAgain(score, target, gain);
      text = stage.clientWidth >= 820 ? text + '\n' + note : W.shortRetry(best, note);
    }
    if (h.job === 1 && mode === 'production' && stage.clientWidth < 820)
      text = W.paidExample(short(bonus),sampleWork());
    const action=mode==='trick'?label:startText(mode);
    hud(id,action);
    $(id).dataset.estimate=text;
    $(id).dataset.reward=mode==='production'?liveRange(s,h.job,hard):W.runPay(compact(bonus),duration)+(stars?' · '+W.newTrick(stars):'');
    $(id).setAttribute('aria-label',action);
    if(mode==='production')$('challenge').dataset.reward=liveRange(s,h.job,!hard);

  }
}
function displayHouse(v = view(s)) {
  progress(v);
  if (reading()) return;
  updateMeter(v);
  const takes = jobState().takes;
  const candidate = takes.find((t) => t.id === preview);
  const canShow=h.job===1 && !selected && !candidate && !browsing && !h.firstDrop && !ovation &&
    !sheet.open && !tray && !!jobState().student;
  const promotionDue=!s.encores ? v.forecasts.encore.canReset :
    !s.tours ? v.forecasts.tour.canReset : !s.schools && v.forecasts.school.canReset;
  if (canShow && !promotionDue && !choice && checkedGhost!==ghost && ghostJob===1 && h.pause===false && s.kitchen &&
      (h.lastStyle==null || h.kitchenClock-h.lastStyle>=10800) && roomForFeature() &&
      (h.lastStyle==null || h.styleAnswered || h.kitchenClock-h.lastStyle>=18000)) {
    checkedGhost=ghost;
    choice=divergence(selectedTake(),jobState().student,ghost.view());
    if (choice) {
      h.lastStyle=h.kitchenClock??0;
      h.styleAnswered=false;
      featured('style');
      hud('styleName',W.styleAsk(choice));
    }
  }
  show('styleChoice',room==='company' && canShow && !promotionDue && choice && $('sale').hidden);
  if (room==='company' && canShow && choice && $('sale').hidden) {show('banner',false);show('flourish',false);}
  show('stretch',!selected && !candidate && !browsing && h.job===1 && !!jobState().student && !h.firstDrop);
  show('audition', candidate);
  if(!candidate){show('cancel',false);show('assign',false);}
  show('shelf', !candidate);

  show('props', !candidate);
  hud(
    'story',
    candidate
      ? ''
      : message(v)
  );
  $('house').dataset.motion = options.motion;
  $('house').dataset.hand = options.handed;
  const job = current().meta.id;
  show('nell',!!jobState().take);
  offers(v, job);
  show('rigs', !candidate && !selected && s.encores > 0);
  $('house').dataset.school = s.schools ? 'yes' : '';
  for (const [i, id] of list.entries()) {
    const el = $(id);
    const live = (room!=='bench' || i<s.completed) && i < companySize() && i <= s.completed && i < s.job && v.jobs[i].playable && has(id);
    show(id, live);
    el.dataset.selected = (room==='bench'?h.assignments[chosenPupil]===id:(partCard || h.job)===i+1)?'yes':'';
    el.dataset.new = live && i === s.completed ? 'yes' : '';
    const number = h.assignments.filter(x => x === id).length;
    el.dataset.pupils = number ? String(number) : '';
    el.dataset.ready = live ? 'yes' : '';
    el.setAttribute('aria-label', live && i === s.completed ? W.firstJob(W.rig[id]) : W.rig[id]);
    if (live && !el.children.length) {
      const icon=document.createElement('canvas'), name=document.createElement('span');
      icon.width=icon.height=88;
      icon.setAttribute('aria-hidden','true');
      name.textContent=W.stageNames[i];
      el.append(icon,name,document.createElement('small'),document.createElement('b'));
    }
    if(live){
      const [,name,best,pay]=el.children;
      const tile=room==='backstage';
      best.hidden=!tile && room!=='bench';
      pay.hidden=!tile;
      if(room==='bench'){best.dataset.post=id;best.textContent=placement(id);}else delete best.dataset.post;
      if(tile){
        const score=role(i+1).best.take;
        const amount=W.whole(estimate('production',i+1).bonus);
        if(!score && aids.pay(h) && !h.taughtPreview){h.taughtPreview=true;previewHelp=true;}
        best.textContent=W.tileBest(score);
        pay.hidden=!aids.pay(h);
        pay.textContent=aids.pay(h)?W.tilePay(amount):'';
        markCoin(pay,0);
        el.setAttribute('aria-label',[name.textContent,best.textContent,aids.pay(h)?W.actionPay(amount):''].join(' · '));
      }
      el.setAttribute('aria-pressed',String(el.dataset.selected==='yes'));
      const j=v.jobs[i], skill=j.student?credited(j.student):j.pending?0:j.take?.quality;
      const stamp=el.dataset.selected+'/'+Math.round(100*(skill??-1));
      if(el.dataset.stamp!==stamp){
        el.dataset.stamp=stamp;
        stageSign(el.children[0],i,skill,el.dataset.selected==='yes');
      }
    }
  }
  const goal = props.filter((key) => !v.shop[key].max).sort((a, b) => v.shop[a].price - v.shop[b].price)[0];
  for (const item of props) {
    const el = $(item),
      offer = v.shop[item];
    const quote=has(canonical[item]) && propQuote(item);
    const met=!!quote && quote.rows.some(r=>r.delta>0);
    show(item,met);
    const ready = met && (item === 'wicks' || has('bought')) && !!offer.max;
    el.dataset.goal = item === goal ? 'yes' : '';
    const previous=el.dataset.ready;
    tag(el,v,item,quote?.rows);
    if (ready && previous !== 'yes') {
      heard[item] = ticks / 60;
      audio.prop(item);
    }
    el.dataset.ready = ready ? 'yes' : '';
    el.dataset.selected = highlighted === item ? 'yes' : '';

  }
  for (const [i, id] of resets.entries()) {
    const f = currentForecast(v, id);
    const met=[true,s.encores>0,s.tours>0,s.apprentices>0][i];
    show(id, met && has(['forecast', 'tourChoice', 'class', 'open'][i]));
    $(id).setAttribute('aria-label',W[id]);
    $(id).dataset.ready = f.canReset ? 'yes' : '';
  }
  const unlocked=resets.filter(id=>!$(id).hidden);
  const grouped=options.layout==='classic' && unlocked.length>0;
  if(!grouped){
    for(const id of unlocked)if(id!=='encore')show(id,false);
    if(unlocked.includes('encore'))readyMeter($('encore'),resetState('encore',currentForecast(v,'encore')));
  }
  show('curtain',grouped);
  if(grouped){
    sign($('curtain'),'curtain');
    readyMeter($('curtain'),resetState('encore',currentForecast(v,'encore')));
    for(const id of unlocked)show(id,false);
    const rows=$('curtains');
    if(rows.dataset.keys!==unlocked.join()){
      rows.dataset.keys=unlocked.join();
      rows.replaceChildren(...unlocked.map(id=>{
        const button=document.createElement('button');
        button.dataset.ticket=id;
        sign(button,id);
        const text=document.createElement('small'),value=document.createElement('b'),meter=document.createElement('i');
        text.textContent=W.resetMeaning[id];
        button.append(text,value,meter);
        button.addEventListener('click',()=>{if(room==='curtains' && !blocked())choose(id);});
        return button;
      }));
    }
    const quotes=new Map();
    if(room==='curtains')for(const id of unlocked){
      if(currentForecast(v,id).canReset)quotes.set(id,deal(resetQuote(s,id,h.job,false)));
    }
    const highest=Math.max(...[...quotes.values()].map(q=>q?.gain??-Infinity));
    const tied=[...quotes.values()].filter(q=>q?.gain===highest).length>1;
    for(const button of rows.children){
      const id=button.dataset.ticket, f=currentForecast(v,id), state=resetState(id,f);
      const [,name,meaning,value,meter]=button.children;
      name.textContent=W[id];
      const q=quotes.get(id);
      const lead=quotes.size>1 && q?.gain===highest;
      meaning.textContent=q?q.verdict:W.resetMeaning[id];
      if(lead){
        const tag=document.createElement('em');
        tag.textContent=tied?W.sameDeal:W.largest;
        meaning.append(tag);
      }
      button.dataset.best=lead?'yes':'';
      meaning.hidden=false;
      value.textContent=state.text;
      markCoin(value,coinFor(state.text));
      button.dataset.ready=f.canReset?'yes':'';
      meter.style.setProperty('--fill',100*state.fill+'%');
    }
  }
  $('wicks').dataset.automation=has('buyer') && (aids.buyer(h)||s.auto.wicks)?'yes':'';
  show('trick', has('trick') && h.fold?.id!=='hard');
  show('perform', has('production'));
  show('retake', has('retake'));
  const focusRig = String(Math.min(s.completed + 1, s.job, companySize()));
  if (s.schools && !selected && !candidate && $('rigs').dataset.focus !== focusRig) {
    $('rigs').dataset.focus = focusRig;
    const rig = $(list[+focusRig - 1]);
    if (rig.offsetWidth) $('rigs').scrollLeft = rig.offsetLeft - ($('rigs').clientWidth - rig.offsetWidth) / 2;
  }
  if (s.apprentices !== h.assignments.length) pupils();
  const teaching = has('pupils') && s.apprentices && !candidate && !selected;
  show('pupils', teaching);


  ticket(v);
  if (s.kitchen) {
    show('story',!small() || moment==='inspect' || moment==='taught');
    if (small()) {
      show('challenge',has('hard') && h.job===1 && mastered(s));
      show('retake',has('retake') && (h.fold?.id==='retake' || !has('wick') || h.seenControls.includes('wicks')));
    }
    show('settings',true);
    const target = ['pupils','perform','wicks','encore','trick','tour'].find(k =>
      !h.seenControls.includes(k) && !$(k).hidden && (k !== 'wicks' || v.shop.wicks.max) && (!resets.includes(k) || $(k).dataset.ready==='yes'));
    if (!tutor || h.seenControls.includes(tutor) || ticks-coachTime>=155) guideControl(room || candidate || selected ? null : target);
  }
  refreshFloor(v);
}
function atHouse() { return !title && h.screen==='house'; }

function readyMeter(el,state){
  el.style.setProperty('--ready',Math.floor(100*state.fill)+'%');
  el.dataset.meter=state.fill>=1?'ready':'filling';
  el.title=state.text;
}
let route=[], index=0, handUntil=0, bridgeStamp='', bridgeText='', stripNote='', noteUntil=0;
function explainStop(line){
  stripNote=line;
  noteUntil=ticks+210;
  hud('bridge',line);
}
const resetScreen=()=>options.layout==='rooms' && room==='ticket' && ['tour','school','open'].includes(selected);
const onFloor=()=>atHouse() && ((!room && !selected) || resetScreen()) && !tray && !preview && !browsing &&
  !sheet.open && !chart.open && !blocked() && pointer===null && !dragging && !document.hidden;
const neighbour=dir=>adjacent(route,index,dir);
const viewing=()=>h.previewPart||h.job;
function drawingFor(item,film) {
  const {w,h:height}=plan.stage;
  film.width=w*2;film.height=height*2;
  const c=film.getContext('2d');
  c.scale(2,2);
  if(item.reset){
    const sign=document.createElement('canvas');
    paintSign(sign,item.id,true);
    const side=Math.min(w,height)*.62;
    c.fillStyle='#311624';c.fillRect(0,0,w,height);
    c.drawImage(sign,(w-side)/2,(height-side)/2,side,side);
    return;
  }
  const n=item.part, take=selectedTake(n);
  const t=take && roster.get(n).replay(take,undefined,{original:true});
  paintHouse({c,w,h:height},s,t?t.view():ghost.view(),ticks/60,houseOptions,'',0,null,
    {...spool,plan,reels:false,heard,job:n,thumb:t?roster.get(n).thumb:invitation(n),student:null});
}
function invitation(n) {
  const art=document.createElement('canvas');
  actSign(art,n-1);
  return (c,{x,y,w,h})=>{
    const side=Math.min(w,h)*.76;
    c.drawImage(art,x+(w-side)/2,y+(h-side)/2,side,side);
  };
}
function jump(item,method) {
  if(!item || item.locked || !atHouse())return;
  room=selected='';preview=null;tray=false;partCard=0;
  if(method==='swipe')h.didSwipe=true;
  handUntil=noteUntil=0;
  if(item.reset){
    event('navigate',{method,room:item.id});
    return choose(item.id);
  }
  if(item.part>s.completed && !h.chapters.includes(item.id))return enterRig(item.part);
  delete h.newPart;
  delete h.previewPart;
  h.chosenPart=item.part;
  if(item.part<=s.completed)h.lastPart=h.job=item.part;
  else h.previewPart=item.part;
  highlighted=item.id;
  guideControl(null);
  audio.paper();
  playGhost();
  cue('look');
  displayHouse();
  draw();
  event('navigate',{method,part:item.part});
  checkpoint();
}
function move(direction,method){
  if(!onFloor())return;
  const item=neighbour(direction);
  if(!item)return;
  jump(item,method);
  const transition=options.motion==='reduced'?[{opacity:.35},{opacity:1}]:
    [{transform:'translateX('+direction*22+'%)',opacity:.7},{transform:'translateX(0)',opacity:1}];
  (resetScreen()?$('rooms'):stage).animate?.(transition,{duration:175,easing:'ease-out'});
}
const cancelTravel=installTravel({get:$,enabled:onFloor,step:neighbour,jump,paint:drawingFor,screen:()=>resetScreen()?$('rooms'):null,
  reduced:()=>options.motion==='reduced',hold:id=>inspect(id)});
for(const [i,id] of ['previous','following'].entries()){
  hud(id,W.arrows[i]);
  $(id).setAttribute('aria-label',W[id]);
  click(id,()=>move(i?1:-1,'arrow'));
}
function updateTravel(v) {
  const destination=resetScreen();
  $('house').dataset.destination=destination?selected:'';
  show('travel',!room || destination);
  const marks=$('marks');
  route=itinerary(v,has,companySize(),W,options.layout==='rooms');
  for(const item of route)if(item.reset && item.locked){
    const f=currentForecast(v,item.id);
    if(f.ready)item.name=resetState(item.id,f).text;
  }
  if(!route.some(item=>item.part===h.previewPart && !item.locked && item.part>s.completed))delete h.previewPart;
  index=route.findIndex(item=>destination?item.id===selected:item.part===viewing());
  const current=route[index];
  if(!current)return;
  const stamp=route.map(r=>r.locked?'?'+r.id:r.id).join('/');
  if(marks.dataset.row!==stamp){
    marks.dataset.row=stamp;
    marks.replaceChildren(...route.map((item,i)=>{
      const b=document.createElement('button');
      b.dataset.stop=item.locked?'locked':item.id;
      b.dataset.locked=item.locked?'yes':'';
      b.setAttribute('aria-label',item.locked?W.nextLock(item.name):item.name);
      b.title=b.getAttribute('aria-label');
      if(item.locked)b.textContent=W.lock;
      else {
        const icon=document.createElement('canvas');
        if(item.reset)paintSign(icon,item.id);
        else actSign(icon,item.part-1);
        icon.setAttribute('aria-hidden','true');
        b.append(icon);
      }
      b.addEventListener('click',()=>{
        if(!onFloor())return;
        b.blur();
        if(item.locked)return explainStop(W.nextLock(route[i].name));
        jump(route[i],'mark');
      });
      return b;
    }));
    plan=null;
  }
  for(const [i,b] of [...marks.children].entries()){
    const item=route[i];
    b.setAttribute('aria-current',i===index?'step':'false');
    const id=item.reset?item.id:'encore';
    if(!item.locked || item.reset)readyMeter(b,resetState(id,currentForecast(v,id)));
    if(item.locked)b.title=W.nextLock(item.name);
    if(!item.locked && !item.reset && !has('forecast')){delete b.dataset.meter;b.title=item.name;}
    b.setAttribute('aria-label',item.locked?W.nextLock(item.name):item.reset?item.name+' · '+b.title:
      has('forecast')?item.name+' · '+W.encore+' · '+b.title:item.name);
    b.dataset.ready=!item.locked && b.dataset.meter==='ready'?'yes':'';
  }
  if(destination){
    readyMeter($('quote'),resetState(selected,currentForecast(v,selected)));
    hud('close',W.goHome);
  }else {
    delete $('quote').dataset.meter;
    $('quote').title='';
    hud('close',W.close);
  }
  const stops=route.filter(item=>item.reset && !item.locked);
  const overview=$('directory');
  show('directory',room==='backstage' && stops.length>0);
  if(!overview.hidden && overview.dataset.row!==stamp){
    overview.dataset.row=stamp;
    overview.replaceChildren(...stops.map(item=>{
      const b=document.createElement('button');
      b.textContent=item.name;
      b.addEventListener('click',()=>{if(room==='backstage' && !blocked())jump(item,'overview');});
      return b;
    }));
  }
  $('previous').disabled=!neighbour(-1);
  $('following').disabled=!neighbour(1);
  if(!room && !h.didSwipe && !h.swipeTaught && route.some(r=>r.part===2 && !r.locked) && !chart.open){
    h.swipeTaught=true;
    handUntil=ticks+240;
    checkpoint();
  }
  // Lamp feeds Street, not Call. Call's timing comes from Bite.
  const lamp=viewing()===4 && route.some(r=>r.part===6 && !r.locked);
  const to=lamp?6:Math.max(2,viewing()),from=lamp?4:to===5?3:to-1;
  const source=s.jobs[from-1]?.take;
  const key=[stamp,from,to,source?.id,JSON.stringify(s.jobs[from-1]?.student?.flourishes)].join(':');
  if(bridgeStamp!==key){
    bridgeStamp=key;
    const edge=source && route.some(r=>r.part===to && !r.locked) && carried(to).find(e=>e.origin===from);
    bridgeText=edge?(lamp?W.lampBridge(edge.value):W.bridge(to,edge.value)):'';
  }
  const locked=route.find(r=>r.locked);
  hud('here',current.name);
  hud('bridge',ticks<noteUntil?stripNote:destination?W.roomLink[selected]:!h.didSwipe && route.some(r=>r.part===2 && !r.locked)?W.swipeOnce:bridgeText || (locked?W.nextLock(locked.name):''));
}

function arrange(force=false) {
  const state=browsing?'map':room?'opened':'stage';
  if (!force && plan && plan.era===eraFor(s) && $('theatre').dataset.house===state) return;
  $('theatre').dataset.house=state;
  $('theatre').dataset.era=eraFor(s);
  plan=arrangeFloor($,!!room,eraFor(s));
  if (room==='shop') anchorShop($,plan,tray);
  if (renderer && houseMode) resizeView();
}
function sign(button,id,lit=false) {
  if (!button.children.length) {
    const art=document.createElement('canvas'), name=document.createElement('span');
    art.setAttribute('aria-hidden','true');
    name.textContent=W.signNames[id]??W[id];
    button.append(art,name);
  }
  paintSign(button.children[0],id,lit);
}
function drawFace(el,n,skill) {
  const c=document.createElement('canvas');
  c.width=c.height=88;
  c.setAttribute('aria-hidden','true');
  portrait(c.getContext('2d'),44,44,40,n,skill);
  el.append(c);
}
function liveRange(state,job,hard) {
  const {work,bonus}=estimate('production',job,hard);
  return W.paidExample(W.whole(bonus),work);
}
const demoProp=()=>({wick:'wicks',cloth:'cloth',seats:'seats',buyer:'wicks'})[seal?.id];
function refreshFloor(v) {
  if (!atHouse() || browsing || blocked()) return;
  if (selected) room='ticket';
  else if (preview) room='audition';
  else if (room==='ticket' || room==='audition') room='';
  updateTravel(v);
  const model=activeBill=bill(v,h,companySize(),hardMode(),id=>resetQuote(s,id,h.job,false)?.recommended);
  const {place}=model;
  // Offer a newly playable part once. Inspecting or playing a part
  // supersedes that offer, even if it has no recording yet.
  const newest=Math.min(v.job,v.completed+1,companySize());
  if(newest>v.completed && has(list[newest-1]) && v.jobs[newest-1]?.playable &&
     (h.offeredPart??v.completed)<newest && !room){
    h.offeredPart=h.newPart=newest;
    if(!h.lastPart)h.lastPart=h.job;
  }
  // The filmed part owns both buttons. A new part is a separate invitation.
  collectNews();
  const unsigned=!!h.previewPart;
  const offer=newest>s.completed && (unsigned || h.newPart===newest || h.lastPart===newest);
  $('playNext').classList.toggle('primary',!offer);
  $('tryPart').classList.toggle('primary',offer);
  show('playNext',!room && !unsigned);
  show('tryPart',!room && offer);
  if(offer)startControl('tryPart',h.roles[newest]?.trained?'take':'learn',newest,true);
  if(offer && !room)guideControl('tryPart');
  else if(tutor==='tryPart')guideControl(null);
  show('moonTale',!room && !unsigned);
  startControl('moonTale','take',h.job);
  const target='perform';
  $('playNext').dataset.fresh='';
  model.target=target;
  const worthBow=v.forecasts.encore.invited && has('forecast') && improved(h.declined.encore,deal(resetQuote(s,'encore',h.job,false)));
  const catching=Number.isFinite(h.catchRate) && h.catchRate>0;
  if(catching && v.perSecond>h.catchRate){
    delete h.catchRate; audio.applaud(); inform(W.pastBest);
  }
  show('climb',!room && !blocked());
  if(!room)paintGoal('climb',v);
  const split=unsigned?0:Number(offer)+1;
  arrange($('landing').dataset.split!==String(split));
  $('landing').dataset.split=String(split);
  $('house').dataset.room=room;
  if(room && !$('landing').hidden){
    for(const id of ['nell','troupe','spools',...props]){
      const b=$(id).getBoundingClientRect?.();
      if(b?.width)$(id).dataset.centre=String(b.x+b.width/2);
    }
  }
  show('landing',!room);

  show('rooms',room && room!=='shop');
  show('dismiss',room!=='ticket');
  const placing=room==='bench', helping=room==='company', parts=room==='backstage';
  show('liveAction',parts);
  show('stretch',helping && (jobState().pending || !!jobState().student));
  show('story',false);
  show('backstage',parts);
  show('company',helping);
  show('bench',(placing || helping) && has('pupils') && s.apprentices);
  show('pupilTitle',helping);
  show('pupilName',placing);
  show('rigs',placing || parts);
  show('curtains',room==='curtains');
  show('pupils',has('pupils') && !!s.apprentices && !selected && !preview);
  hud('pupilScroll',W.scrollPupils);
  const row=$('pupils');
  show('pupilScroll',!row.hidden && (placing || helping) && row.scrollWidth>row.clientWidth+1);
  if (place) show('banner',false);
  if (room) {
    show('earlyReturn',false);show('discovery',false);
    show('banner',false);show('flourish',false);show('sale',false);show('bravo',false);
    if(room==='shop') anchorShop($,plan,tray);
  }

  if (room==='bench') {
    show('climb',false);
    const post=h.assignments[chosenPupil];
    hud('roomHelp',W.placement);
    show('roomHelp',true);
    // In Pupils the outline belongs to the selected pupil's post.
    for(const id of props)$(id).dataset.selected=id===post?'yes':'';
    hud('pupilName',chosenPupil==null ? placed : !post ? W.unassigned :
      $(post).hidden ? W.rig[post]??W[post] : '');
  }
  hud('ledger',model.balance);
  $('theatre').dataset.preview=room==='shop'?tray:'';
  $('ledger').dataset.delta=ticks<flashUntil?flash:'';
  const part=h.job-1;
  stage.dataset.job=list[viewing()-1];
  startControl('playNext','production',h.job,true);
  const primary=$('playNext');
  if(primary.dataset.target!==target || primary.dataset.part!==String(part)){
    const icon=document.createElement('canvas');
    if(resets.includes(target)||target==='pupils')paintSign(icon,target==='pupils'?'school':target);
    else actSign(icon,part);
    primary.style.setProperty('--badge','url("'+(icon.toDataURL?.()??'')+'")');
    primary.dataset.target=target;primary.dataset.part=String(part);
  }
  for(const id of ['leftWing','rightWing','landmark'])show(id,false);
  hud('companyName',W.company);
  $('troupe').setAttribute('aria-label',W.company);
  paintSign($('strand'),'parts');
  // Arrivals are linked to the debut, then to choosing a prop or
  // starting a show. The telling button stays available from frame one.
  // Nell, the three familiar props and the first show come first.
  // Open the other rooms after that show or on a deliberate visit to Nell.
  if(!s.tales || h.shows || h.moonShows || s.encores || worthBow || room==='company')h.metParts=true;
  show('troupe',(has('production') || s.encores) && h.metParts);
  const nextProp=props.find(k=>!$(k).hidden && $(k).dataset.ready==='yes');
  const lit=worthBow?(groupedCurtain()?'curtain':'encore'):target==='pupils'?'nell':resets.includes(target)?target:list.includes(target)?'troupe':nextProp??'nell';
  for(const id of [...props,'nell','troupe','curtain',...resets])$(id).dataset.lit=id===lit?'yes':'';
  if(room && !['ticket','shop'].includes(room)){
    const icon={curtains:'curtain',backstage:'parts',company:'face',bench:'helpers',recordings:'tellings',audition:'tellings'}[room];
    const canvas=$('emblem');
    if(icon==='face'){
      canvas.dataset.icon=icon;canvas.width=canvas.height=88;
      portrait(canvas.getContext('2d'),44,44,40,h.job-1,jobState().student?credited(jobState().student):0);
    }else paintSign(canvas,icon);
    const part=partCard||h.job, next=part>s.completed, who=W.helpers[h.job-1];
    hud('roomName',({curtains:W.curtain,backstage:W.locations,company:who,bench:W.signNames.classroom,
      recordings:W.takes,audition:W.archive})[room]);
    hud('roomHelp',placing?W.placement:parts && previewHelp?W.previewHelp:'');
    hud('roomPay','');
    if(room==='audition' && preview)drawComparison(jobState().takes.find(t=>t.id===preview));
    if(room==='recordings'){
      hud('roomHelp',jobState().pending?W.newTelling:W.uses(who));
      hud('roomPay',W.counted(scoreOf(jobState().take)));
    }
    if(helping){
      const j=jobState();
      const best=role().best.take;
      const score=helperLevel(j);
      const target=Math.round(100*(j.student?.target??0));
      show('targetScore',!!j.student);
      hud('targetScore',W.target(target,best));
      $('targetScore').style.setProperty('--fill',target+'%');
      $('targetScore').style.setProperty('--mark',best+'%');
      $('helperScore').style.setProperty('--start',Math.round(100*(j.student?.start??0))+'%');
      hud('stretch',j.pending?W.teachHelper(who):h.job===1?W.teachShort:W.teachAgain);
      $('stretch').dataset.detail=j.pending?W.details.give:W.details.stretch;
      hud('roomHelp',j.pending?W.counted(scoreOf(j.take)):W.does(W.stageNames[h.job-1]));
      show('helperScore',!j.pending);
      hud('roomPay','');
      for(const [key,n,text] of [['helperScore',score,W.tracking(who,score,target)],['bestScore',scoreOf(j.take),W.helperExample(scoreOf(j.take))]]){
        hud(key,text);
        $(key).style.setProperty('--fill',n+'%');
      }
    }
    if(parts){
      startControl('perform',next?(role(part).trained?'take':'learn'):'production',part,true);
      startControl('retake','take',part);
      const band=s.bands[part-1];
      hud('trick',W.trickLine(role(part).best.trick,band===prizes.length-1));
      $('trick').dataset.detail=band===3?W.trickFull:W.trickGoal(band);
      $('trick').dataset.estimate=$('trick').dataset.reward=$('trick').textContent;
      $('trick').setAttribute('aria-label',[$('trick').textContent,$('trick').dataset.detail].join(' · '));
      if(next)for(const id of ['challenge','trick','retake'])show(id,false);
    }
    show('roomHelp',!!$('roomHelp').textContent);
  }
  show('readTale',room==='recordings'||room==='audition');
  show('roomPay',(helping || room==='recordings') && !!$('roomPay').textContent);
  show('sheetHead',room!=='ticket');
  if(room && room!=='ticket' && options.motion==='full'){
    const panel=$(room==='shop'?'pocket':'rooms');
    const source=({curtains:'curtain',backstage:'troupe',recordings:'spools',company:'nell',bench:'nell',shop:tray,audition:'spools'})[room];
    const box=$(source)?.getBoundingClientRect?.();
    if(panel.dataset.from!==source && box){
      panel.style.transformOrigin=(Number($(source).dataset.centre??plan.room.x+plan.room.w/2)-plan.room.x)+'px 0';
      panel.animate?.([{opacity:.3,transform:'translateX(-50%) translateY(12px) scale(.96)'},{opacity:1,transform:'translateX(-50%)'}],{duration:185,easing:'ease-out'});
      panel.dataset.from=source;
    }
  }else {delete $('rooms').dataset.from;delete $('pocket').dataset.from;}
  for (const [i,key] of props.entries()) {
    const priceId=['wickPrice','clothPrice','seatPrice'][i], price=model.prices[key];
    hud(priceId,price||'');
    if(price)$(priceId).setAttribute('aria-label',W.echoPrice(price));
    const el=$(key);
    const level=W.propLevel(W[key],s.gear[key]);
    hud('prop'+i,!room?W[key]:level);
    $('prop'+i).title=level;
    markCoin($(['wickPrice','clothPrice','seatPrice'][i]),0);
    if(!el.dataset.drawn){
      const icon=document.createElement('canvas');paintSign(icon,key);
      el.style.setProperty('--prop','url("'+(icon.toDataURL?.()??'')+'")');el.dataset.drawn='yes';
    }
    const o=v.shop[key];
    el.dataset.balance=String(Math.floor(v.echoes));
    el.dataset.rate=String(v.perSecond);
    el.dataset.cost=String(Math.ceil(o.price));
    el.setAttribute('aria-expanded',String(tray===key));
    if(!el.hidden)tileState(el,key,i,o,v,placing);

  }
  if (!room || room==='backstage') {
    for(const id of resets) {
      if ($(id).hidden) continue;

      sign($(id),id,place?.id===id);
    }
    const name=W.helpers[viewing()-1];
    const pupil=jobState().student;
    const level=pupil?credited(pupil):jobState().pending?0:jobState().take.quality;
    const player=$('nell'), stamp=name+Math.floor(level*100);
    if(player.dataset.stamp!==stamp) {
      player.dataset.stamp=stamp;
      player.replaceChildren();
      drawFace(player,viewing()-1,unsigned?0:level);
      const caption=document.createElement('span');caption.textContent=W.helperTile(name);player.append(caption);
    }
    show('liveHelper',!room && !unsigned && !!pupil);
    if(!room && !unsigned && pupil){
      const rate=v.perSecond*(1-1/earningFactor(jobState()));
      hud('liveHelper',W.tellNow(name,W.stageNames[h.job-1],Math.max(0,rate),Math.round(100*level)));
      $('liveHelper').style.top=plan.climb.y+46+'px';
    }
    $('nell').disabled=$('spools').disabled=unsigned;
    show('spools',h.metParts && !!jobState().take);
    show('inspectProps',options.buying==='quickBuy');
    for(const [i,id] of inspections.entries()) {
      show(id,has(canonical[props[i]]));hud(id,W[props[i]]);
    }
    show('milestones',v.completed===6 && v.job>=7 && v.invitations<8);destination('milestones','show');
    hud('milestones',v.completed===6?W.invitations(v.invitations):'');

    show('mapKey',thread.connected());
    paintSign($('rollArt'),'tellings');
    hud('rollName',W.takes);
    hud('mapKey',W.traceParts);
  }
  if(!room) {
    const count=['troupe','nell','curtain','spools',...resets].filter(id=>!$(id).hidden).length;
    const cols=Math.max(3,count);
    $('places').style.setProperty('--columns',cols);
    $('places').style.setProperty('--rows',Math.ceil(count/cols));
    if(v.completed===6 && v.job>=7 && v.invitations<8 && !h.news?.length && !seal && $('sale').hidden && $('bravo').hidden){
      show('flourish',true);destination('flourish','show');hud('flourish',W.invitations(v.invitations));
    }
  }
}
let partCard=0,placed='';
const groupedCurtain=()=>!$('curtain').hidden;
function openRoom(id) {
  previewHelp=false;
  partCard=h.previewPart||0;
  room=id;tray=false;chosenPupil=null;placed='';
  for(const b of $('pupils').children)b.setAttribute('aria-pressed','false');
  if(id==='company' && !h.metParts){h.metParts=true;checkpoint();}
  audio.paper();
  displayHouse();
  $('contents').scrollTop=0;
}
function closeRoom() {
  partCard=0;
  if (preview) return stopPreview(false);
  if (selected) return choose('');
  if (room==='bench') delete h.firstDrop;
  openRoom('');
}
// Read the top sheet at the start AND the end. A vertical pan which
// began in scrolled content must never dismiss the next sheet.
function topSheet(){
  if(chart.open)return chart;
  if(sheet.open)return sheet;
  if(blocked() || browsing || !room || resetScreen())return null;
  return room==='shop'?$('pocket'):$('rooms');
}
function dismissSheet(panel){
  if(!panel || panel!==topSheet())return;
  if(panel===chart)return closeSummary();
  if(panel===sheet)return closeSheet();
  if(panel===$('pocket'))return $('shutShop').click();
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
for(const dialog of [sheet,chart])dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)dismissSheet(dialog);
});
$('props').addEventListener('contextmenu',e=>{
  if(e.clientX>=24 && e.clientX<=window.innerWidth-24)e.preventDefault();
});
hud('dismiss',W.close);
hud('shutShop',W.close);
click('dismiss',closeRoom);
click('shutShop',()=>{
  if(atHouse())return closeRoom();
  room='';tray=false;pocket(view(s));measureSlip();
});
click('curtain',()=>openRoom('curtains'));
click('troupe',()=>openRoom('backstage'));
for(const [i,id] of ['leftWing','rightWing'].entries()) click(id,()=>{
  if(!s.schools) {
    if(has('tourChoice')) { choose('tour');$('ticket').dataset.venue=i?'square':'loft';ticket(view(s)); }
    return;
  }
  if(eraFor(s)==='school' && !i) return openRoom('bench');
  openRoom('backstage');
});
click('spools',()=>{
  if(has('compare') && jobState().takes.length>1)return audition();
  openRoom('recordings');
});
click('mapKey',()=>thread.explore());
click('landmark',()=>{if (activeBill.place) choose(activeBill.place.id);});
click('tryPart',()=>{
  if(s.completed<s.job)enterRig(s.completed+1);
});
click('moonTale',()=>{
  play('take');
});
click('playNext',()=>{
  if(room==='shop') return closeRoom();
  h.chosenPart=h.job;
  delete h.newPart;
  tried('perform');
  if (!rest('windows','curtain')) play('production');
});
document.addEventListener('click',e=>{
  const panel=topSheet();
  if(!panel || panel===sheet || panel===chart || e.target.closest?.('button,#rooms,#pocket,#sheet'))return;
  dismissSheet(panel);
});
function guideControl(key) {
  if (tutor !== key) { tutor=key; coachTime=ticks; }
  if (W.gestures[key] && !moment && !glow && ticks - coachTime < 155) hud('story',W.gestures[key]);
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
  const w=c.clientWidth, height=c.clientHeight;
  if (c.width!==w || c.height!==height) { c.width=w; c.height=height; }
  const ctx=c.getContext('2d');
  ctx.clearRect(0,0,w,height);
  ctx.save();ctx.translate(x,y);
  if(angle)ctx.rotate(angle);
  handMark(ctx,0,0,size,fade);
  ctx.restore();
}
function pointAt(box,fade,pulse=0) {
  const p=freeEdge(box,window.innerWidth,window.innerHeight,labelBoxes());
  if(!p)return show('finger',false);
  drawHand(p.a+p.dx*(11+pulse),p.b+p.dy*(11+pulse),fade,p.angle,p.size);
}
function demonstrate() {
  if (browsing || sheet.open || chart.open || room) return show('finger',false);
  if(atHouse() && ticks<handUntil && !$('theatre').dataset.moving){
    const box=stage.getBoundingClientRect?.();
    if(box?.width){
      const u=options.motion==='reduced'?.5:((240-handUntil+ticks)%120)/120;
      return drawHand(box.width*(.72-.44*u),box.y+plan.deck-26,.94,-.45,24);
    }
  }
  if (coin && !coin(ticks)) coin=null;
  if (saleUntil && ticks>=saleUntil) { show('sale',false); saleUntil=0; }
  if(moonDemo || first() && h.screen==='play')return show('finger',false);
  if (!has('bought') && !$('pocket').hidden && $('lightWick').classList.contains('primary') && $('lightWick').dataset.ready==='yes') {
    const b=$('lightWick').getBoundingClientRect?.();
    if (b?.width) return pointAt(b,.89);
  }
  if ((title && tutor==='begin') || (tutor==='go' && !$('card').hidden) ||
    (!title && h.job===1 && h.screen==='play' && g.phase==='ready' && ['telling','last','windows','school'].includes(tutor))) {
    const box=(tutor==='go' || tutor==='begin' ? $(tutor) : stage).getBoundingClientRect?.();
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
    const rect = stage.getBoundingClientRect?.() ?? {top:0,left:0};
    const w=stage.clientWidth, height=stage.clientHeight;
    const pose=demo?.sim.view()??g, mark=gripMark(current(),pose);
    const canvas=stage.querySelector?.('canvas')?.getBoundingClientRect?.();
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
      const [dx,dy]=[[0,-1],[-1,0],[1,0],[0,1]][pose.next?.lane??0];
      const flick=pose.phase==='ready' || $('moveCue').textContent===W.partsText.call.start?0:Math.min(1,Math.max(0,(u-.24)*3.4))**2*Math.min(w,picture)*.19;
      x=.5+dx*flick/w;
      py=picture*.455*.835+dy*flick;
    }
    return drawHand(rect.left+x*w,rect.top+py,demo || reduced?.88:Math.max(0,.82-togetherTicks/90));
  }
  if (h.firstDrop && room==='bench' && h.screen==='house' && !title && !dragging && ticks-coachTime>170) {
    tutor='pupils'; coachTime=ticks;
  }
  if (!tutor || h.screen !== 'house' || dragging || ticks-coachTime>155) return show('finger',false);
  const el=$($('tryPart').hidden?'playNext':'tryPart');
  const box=el?.getBoundingClientRect?.();
  if (!box || !box.width || el.disabled || el.hidden || (resets.includes(tutor)||props.includes(tutor)) && el.dataset.ready!=='yes') return show('finger',false);
  const u=options.motion==='reduced' ? 0 : clamp((ticks-coachTime-25)/80);
  if(props.includes(tutor) || tutor==='pupils')return show('finger',false);
  pointAt(box,.9,6*Math.sin(u*Math.PI*2)**2);
}
let ghostJob, ghostTape;
function playGhost() {
  ghostJob = selectedTake() ? h.job : 1;
  const ghostTake = role(ghostJob).library[preview] ?? selectedTake(ghostJob);
  // Before the first saved take the actual, paused Moon lesson is the
  // only image we have. The title never steps it or writes a recording.
  if (title && !ghostTake) {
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
  ghost = job.replay(ghostTake, set, { inherit: inherit(ghostJob),
    motor: !preview && student ? perform(student, ghostTake) : undefined });
}
for (const [i, id] of list.entries())
  click(id, () => {
    if (selected || preview || h.screen !== 'house') return;
    if (room==='bench') return givePart(id);
    const item=route.find(r=>r.part===i+1);
    if(item && !item.locked)jump(item,'parts');
  });
let nanComparing=false;
const scoreOf=t=>Math.round(100*scriptQuality(h.job,t));
function helperScoreLine(who){
  const j=jobState();
  return W.skill(who,helperLevel(j),role().best.take);
}
function drawComparison(candidate){
  const j=jobState(), current=j.take, who=W.helpers[h.job-1];
  const better=!candidate.miss && scoreOf(candidate)>scoreOf(current);
  const tie=scoreOf(candidate)===scoreOf(current);
  const latest=candidate.id===j.takes.at(-1).id;
  hud('roomHelp',nanComparing?W.nanCompare:W.compareHelp);
  hud('usedName',j.pending?W.older:W.uses(who));
  hud('newName',latest?W.newTelling:W.older);
  hud('assign',latest?W.giveNew(who):W.giveEarlier(who));
  hud('cancel',W.close);
  const manual=learningStage(s)===1;
  show('dismiss',false);
  for(const [button,on] of [['assign',better && manual],['cancel',!better || !manual]]){
    show(button,button!=='assign'||manual);
    $(button).classList.toggle('primary',on);
  }
  if(!manual)hud('cancel',W.close);
  const pair=$('pair');
  const stamp=[h.job,current.id,candidate.id].join('/');
  const draw=pair.dataset.pair!==stamp;
  const takes=[current,candidate], rates=takes.map(t=>shortRate(tellingRate(s,h.job,t)));
  // Both paper strips share a scale, including a level hand.
  const lines=draw && takes.map(t=>role().trails?.[t.id]??role().library[t.id].path.map(p=>p[2]));
  const extent=draw && Math.max(.001,...lines.flat().map(Math.abs));
  for(const [i,id] of ['used','new'].entries()){
    const t=takes[i], win=!tie && !!i===better;
    const same=rates[0]===rates[1];
    hud(id+'Rate',i && same?W.samePay:rates[i]);
    hud(id+'Mark',win && !same?W.better:'');
    $(id+'Card').dataset.winner=win && !same?'yes':'';
    if(!draw)continue;
    hud(id+'Score',tie && i?W.tie:W.counted(scoreOf(t)));
    const canvas=$(id+'Line'),c=canvas.getContext('2d'),w=canvas.width,y=canvas.height/2;
    c.clearRect(0,0,w,2*y);
    c.strokeStyle='#b88255';c.lineWidth=2;c.setLineDash([6,6]);
    c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();c.setLineDash([]);
    const points=lines[i];
    c.strokeStyle='#642632';c.lineJoin='round';c.lineWidth=4;c.beginPath();
    for(let x=0;x<w;x++){
      const z=points[Math.round(x*(points.length-1)/(w-1))]/extent;
      c.lineTo(x,y*(1-.84*z));
    }
    c.stroke();
  }
  if(!draw)return;
  pair.dataset.pair=stamp;
  $('oldTellings').scrollLeft=0;
  const others=j.takes.filter(t=>t.id!==current.id && t.id!==candidate.id).reverse();
  show('prior',others.length);
  show('oldTellings',others.length);
  $('oldTellings').replaceChildren(...others.map(t=>{
    const b=document.createElement('button');
    b.textContent=W.savedTake(role().tellings?.[t.id]??t.id,scoreOf(t));
    b.dataset.take=String(t.id);

    b.addEventListener('click',()=>{
      if(room==='audition' && !$('oldTellings').hidden)audition(t.id);
    });
    return b;
  }));
}
function audition(id) {
  const j=jobState();
  const other=j.takes.findLast(t=>t.id!==j.take.id && (!id || t.id===id));
  if(!other)return;
  nanComparing=!h.nanCompared;
  h.nanCompared=true;
  room='';
  preview=other.id;

  $('contents').scrollTop=0;
  playGhost();
  audio.paper();
  displayHouse();
  checkpoint();
}
function touchProp(key) {
  highlighted = key;
  heard[key] = ticks / 60;
  audio.paper();
  cue('look');
  displayHouse();
}
click('nell',()=>{
  openRoom('company');
  playGhost();
  touchProp('nell');
});
function stopPreview(assign) {
  const from=assign?view(s).perSecond:0;
  if (assign && learningStage(s)===1) {
    choice=null;
    const before = takeFactor(h.job, jobState().take).toFixed(2);
    decision({ type: 'assign', job: h.job, id: preview, teach:true });
    if(!jobState().student)handOver();
    adoptBest(s);
    role().previous = { from: before, to: takeFactor(h.job, jobState().take).toFixed(2) };
  }
  preview = null;
  playGhost();
  displayHouse();
  if(assign)inform(assignmentReceipt(from));
  checkpoint();
}
click('assign', () => stopPreview(true));
click('cancel', () => stopPreview(false));
click('route',()=>{
  const target=$('route').dataset.target;
  if(resets.includes(target))return choose(target);
  selected=room='';
  if(list.includes(target))return enterRig(list.indexOf(target)+1);
  play('production');
});
function choose(id) {
  if(selected && selected!==id){
    const q=deal(resetQuote(s,selected,h.job,false,$('ticket').dataset.venue));
    if(q)h.declined[selected]=q;
  }
  noteUntil=0;
  if(selected==='open')h.readRehearsal=true;
  $('ticket').dataset.venue=(h.tourVenue??s.venue)==='square'?'square':'loft';
  $('threshold').value='peak';
  delete $('threshold').dataset.stamp;
  $('contents').scrollTop=0;
  room='';tray=false;
  selected = selected === id ? '' : id;
  const ticketCard={encore:'encore',tour:'tour',school:'specialty'}[selected];
  if (rest(ticketCard,'ticket')) return;
  displayHouse();
  premiere(selected);
  checkpoint();
}
for (const id of resets) click(id, () => choose(id));
click('close', () => choose(''));
for (const item of props)
  click(item, () => {
    if (selected) return;
    if (room==='bench') return givePart(item);
    if(room!=='shop' && quickBuy(item) &&
      view(s).shop[item].max) return purchase(item,item);
    inspect(item);
  });
click('auto', () => {
  const item=tray;
  if (!props.includes(item)) return;
  room='';tray=false;
  if (!s.auto[item]) {
    if (decision({ type: 'license', item })) { if (rest('auto','purchase')) return; }
    else {
      gain = view(s).licenses[item] - s.stars;
      cue('needStars');
      inform(W.moreStars(gain),'trick');
    }
  } else decision({ type: 'buyer', item, enabled: s.paused[item] === true });
  displayHouse();
  if(s.auto[item])inform(W.autoState(W[item],!s.paused[item],W.helpers[h.job-1]));
  checkpoint();
});
function changeOrder(off){
  const target=selected, value=$('threshold').value;
  if(!target || $('orders').hidden || $('planOrder').disabled || blocked() || sheet.open)return;
  if(!off && ['encore','tour'].includes(target) && !s.auto[target] &&
    !decision({type:'license',item:target}))return;
  const when=off?'off':value==='peak'?'peak':'gain';
  if(!decision({type:'order',target,when,job:h.job,value:Number(value)}))return;
  selected='';
  if(!off && rest('order','choice'))return;
  cue('order');
  displayHouse();
  inform(off?W.unscheduled:W.scheduled(W[target],W.helpers[h.job-1]));
  checkpoint();
}
click('planOrder',()=>changeOrder(!!orderFor()));
$('threshold').addEventListener('change',()=>{
  if(selected && orderFor())changeOrder(false);
});

let ovation;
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
function reset(venue) {
  const applause = s.applause;
  const q=selected && resetQuote(s,selected,h.job,true,venue);
  if (!q || selected==='encore' && !view(s).forecasts.encore.invited || !decision({ type: selected, job: h.job, venue, specialty: h.job })) return;
  if (q.target==='encore' && q.after<=q.before)h.catchRate=q.before;
  room='';
  if (selected === 'encore') {
    gain = s.applause - applause;
    bow({...q,applause:q.multiplier,bird:s.encores===1});
  }
  const type=selected;
  selected='';
  // School and opening night may immediately queue a lesson. Remove the
  // old ticket before showModal, even when the next rest suspends drawing.
  ticket(view(s));
  show('rooms',false);
  $('house').dataset.room='';
  receipts.push({...q,watch:type==='tour' && s.tours===WATCH_TOUR});
  reportResets();
  if (type==='encore' && s.encores===1) {h.firstBowAt=h.kitchenClock;h.encoreSet=h.shows;featured('bird');}
  if (type==='tour' && s.tours===WATCH_TOUR) h.firstTourSet=h.shows;
  if (type==='school') {
    pupils();
    if(rest('school','class')) return;
    h.teaching=true;
    return play('take');
  }
  if (type==='open') {
    h.readRehearsal=true;
    if(rest('opening','record')) return;
    endRun('opening');
  }
  displayHouse();
  checkpoint();
}
click('reset', () => reset(selected==='tour'?$('ticket').dataset.venue:undefined));
for(const id of ['loft','square'])click(id,()=>{
  $('ticket').dataset.venue=h.tourVenue=id;
  ticket(view(s));
  checkpoint();
});

function placement(id) {
  if(chosenPupil==null)return '';
  if(h.assignments[chosenPupil]===id)return W.hereAlready;
  const count=s.places[id]??0;
  return W.postEffect(count,props.includes(id) && !s.gear[id] && !s.lasting[id]);
}
function givePart(id) {
  $('pupils').children[chosenPupil]?.placeAt(id);
}
function pupils() {

  while (h.assignments.length < s.apprentices) h.assignments.push(null);
  const rigs = list.slice(0, Math.min(s.completed, companySize()));
  const places = [...props, ...rigs].filter(k=>has(canonical[k]));
  const classes = s.classes.flatMap(c => Array(c.size).fill(W.stageNames[c.job - 1]));
  const figures = h.assignments.map((place, i) => {
    const el = document.createElement('button');
    el.dataset.index=String(i+1);
    const teacher=s.jobs[list.indexOf(place)] ?? s.jobs[s.classes.flatMap(c=>Array(c.size).fill(c.job-1))[i]];
    drawFace(el,i+1,teacher?.student?credited(teacher.student):teacher?.pending?0:teacher?.take?.quality??0);
    el.dataset.placed = place ? 'yes' : '';
    el.setAttribute('aria-pressed',String(chosenPupil===i));


    const pupilCaption=document.createElement('span');
    pupilCaption.textContent=W.pupilNames[i]??W.pupil(i+1);el.append(pupilCaption);
    const label = place ? W.pupilHere(i + 1, W.rig[place] ?? W[place]) : W.pupil(i + 1);
    el.title = W.movePupil(W.pupilAt(W.pupilNames[i]??W.pupil(i+1),label), classes[i]);
    el.setAttribute('aria-label', el.title);
    function placeAt(item) {
      if (!places.includes(item) || blocked() || !has('pupils') || selected || h.screen!=='house' || el.hidden) return;
      const next = h.assignments.slice();
      next[i] = item;
      const counts = {};
      for (const post of next) if (post) counts[post] = (counts[post] ?? 0) + 1;
      const before=view(s).perSecond,old=s.places;
      if (decision({ type: 'place', places: counts })) {
        chosenPupil=null;
        delete h.firstDrop;
        tried('pupils');
        h.assignments = next;
        const after=view(s).perSecond;
        const sparks=key=>W.posts(W.rig[key],100+28*(old[key]??0),100+28*(counts[key]??0));
        const rates=[...new Set([place,item])].filter(key=>key && !props.includes(key)).map(sparks);
        if(before!==after || !rates.length)rates.unshift(W.changedRate(...W.ratePair(before,after)));
        placed=rates.join(' · ');
        cue('placed');
        if(next.every(Boolean)){room='';inform(placed);}
        audio.paper();
        pupils();
        displayHouse();
        checkpoint();
      }
    }
    el.placeAt=placeAt;
    el.addEventListener('pointerdown', (e) => {
      if (room!=='bench' || blocked() || !has('pupils') || dragging || !e.isPrimary || e.button !== 0) return;
      dragging = { id: e.pointerId, x: e.clientX, y: e.clientY - (stage.getBoundingClientRect?.().top ?? 0) };
      $('house').dataset.drag = 'yes';
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === dragging?.id) Object.assign(dragging, { x: e.clientX, y: e.clientY - (stage.getBoundingClientRect?.().top ?? 0) });
    });
    el.addEventListener('pointerup', (e) => {
      if (e.pointerId !== dragging?.id) return;
      dragging = null;
      $('house').dataset.drag = '';
      const hit = document.elementFromPoint?.(e.clientX, e.clientY)?.closest?.('button')?.id;
      if (hit && places.includes(hit)) placeAt(hit);

    });
    for (const name of ['lostpointercapture', 'pointercancel'])
      el.addEventListener(name, (e) => {
        if (dragging?.id !== e.pointerId) return;
        dragging = null;
        $('house').dataset.drag = '';
      });
    el.addEventListener('click', (e) => {
      if(blocked() || selected || !['bench','company'].includes(room))return;
      room='bench';
      chosenPupil=i;
      for(const b of $('pupils').children) b.setAttribute('aria-pressed',String(b===el));
      displayHouse();
      $('contents').scrollTop=0;
    });
    return el;
  });
  $('pupils').replaceChildren(...figures);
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
function advice(take) {
  if (!take.caught) return W[take.verdict + 'Hint'];

  if (take.lift > 15) return W.lateHint;
  if (take.passed) return take.quiet < 16 ? W.jerkHint : W.nextTry;
  if (take.problem === 'hold') return W.holdHint;
  if (take.pictures < 7) return W.steerHint;
  return take.fluidity < 0.7 ? W.jerkHint : W.nextTry;
}
function seconds(take) {
  const s = Math.abs(take.lift) / HZ;
  return s ? s.toFixed(s < 0.05 ? 2 : 1) : 0;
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
const stall = {lightWick:'wicks',hangCloth:'cloth',addSeats:'seats'};
function inform(line,to) {
  destination('sale',to);
  show('discovery',false);show('earlyReturn',false);
  if(room==='shop'){
    hud('shopNote',line);show('shopNote',true);
    $('shopNote').scrollIntoView?.({block:'nearest'});
    return;
  }
  if(atHouse()){
    if(!$('alert').hidden)return;
    for(const id of ['bravo','banner','flourish'])show(id,false);
  }
  hud('sale',line);
  show('sale',true);
  saleUntil=ticks+210;
}
function pocket(v) {
  const shopping=room==='shop' && props.includes(tray);
  for(const id of ['shopHead','shopBody','propArt','shopRows'])show(id,shopping);
  show('shopFoot',true);
  if(!shopping)show('shopNote',false);
  for (const id of ['quoteProp','shutShop']) show(id,shopping);

  show('auto',shopping && shopAid);
  show('autoCost',shopping && shopAid && !s.auto[tray]);
  const canShop=shopping || !first() || (h.rounds>=4 || h.rounds===3 && h.readCoins?.includes(0)) &&
    !(h.rounds===4 && h.kitchenClock<7200 && has('bought'));
  const available=!title && has('counter') && !blocked() && !browsing && canShop;
  const early=first() || !hasThread() || (small() && h.screen==='replay');
  const card=!$('card').hidden;
  show('echo',false);
  // The quick offer promises a fixed pay increase. The Practice floor can override it.
  show('pocket',available && (tray || card && s.kitchen && !s.encores && !h.change?.training && !h.example));
  show('nextProp',false);
  $('counter').disabled=!available;
  $('counter').dataset.learning=v.kitchen && v.perSecond && !has('flow')?'yes':'';
  if (!available) return;
  if (!has('wick')) reveal('wick');
  if (has('bought') && !has('cloth') && (!first() || h.rounds>=5 || h.rounds>=4 && h.kitchenClock>=7200)) {
    reveal('cloth');
    h.screenRound=h.rounds;
  }
  if(first() && has('cloth') && h.rounds>=5 && h.rounds>(h.screenRound??0) && !has('seats'))reveal('seats');
  let items=props.filter(item=>has(canonical[item]) && (!shopping || item===tray) && useful(item));
  if(card && !shopping)items=items.filter(k=>v.shop[k].max>0);
  if(card && !shopping && items.length)items=[offer(v,items).item];
  if(!items.length){show('pocket',false);return;}
  quoted=offer(v,items);
  const meter=early ? $('echo') : $('nextProp');
  meter.dataset.balance=String(Math.floor(v.echoes));
  meter.dataset.cost=String(quoted.cost);
  meter.dataset.missing=String(Math.max(0,quoted.cost-Math.floor(v.echoes)));
  meter.dataset.ready=v.echoes>=quoted.cost?'yes':'';
  meter.dataset.item=quoted.item;
  meter.dataset.rate=String(v.perSecond);
  const balance=W.smallEcho(compact(v.echoes));
  const next=quoted.label;
  if (early) {
    const label=v.perSecond ? W.passive(W.rateLabel(v.perSecond)) : balance;
    hud('echo',v.perSecond?balance+' · '+label:balance);
  } else hud('nextProp',next);
  const open=!$('pocket').hidden;
  for(const id of ['counter','echo']) $(id).setAttribute('aria-expanded',String(open));
  if (!open) { $('pocket').dataset.item='';return; }
  $('pocket').dataset.card=card&&!shopping?'yes':'';
  $('pocket').dataset.item=shopping?tray:'';
  if (shopping) {
    paintSign($('propArt'),tray);
    const o=v.shop[tray];
    hud('quoteProp',W.propTitle(W[tray],s.gear[tray]));
    const single=propQuote(tray);
    const [helper,player]=single.rows;
    const face=$('helperArt');
    const stamp=h.job+'/'+tray;
    if(face.dataset.drawn!==stamp){
      face.width=face.height=88;
      portrait(face.getContext('2d'),44,44,40,h.job-1,.85);
      actSign($('playerArt'),h.job-1);
      face.dataset.drawn=stamp;
    }
    hud('playerLabel',first()?W.yourTelling:W.showEstimate(W.stageNames[h.job-1]));
    hud('helperLabel',W.helperLine(W.helpers[h.job-1]));
    const pair=(row,format)=>W.payLine(...[row.from,row.to].map(format));
    hud('playerGain',pair(player,W.whole));
    hud('helperGain',W.payLine(...W.ratePair(helper.from,helper.to)));
    for(const id of ['helperArt','helperLabel','helperGain'])show(id,!first() && helper.to>0);
    hud('shopPrice',W.echoPrice(short(Math.ceil(o.price))));
    hud('propPrice',W.then(short(Math.ceil(single.next))));
    const cost=s.auto[tray]?0:v.licenses[tray];
    if(cost)hud('autoCost',W.autoCost(cost));
    switchRow('auto',W.automatic(W[tray],W.helpers[h.job-1]),s.auto[tray] && !s.paused[tray],cost,s.stars>=cost);
  }
  for(const [id,item] of Object.entries(stall)) {
    show(id,items.includes(item));
    if (!items.includes(item)) continue;
    tag($(id),v,item,propQuote(item)?.rows);
    const canBuy=v.shop[item].max>0;
    $(id).disabled=shopping && !canBuy;
    $(id).dataset.detail=shopping && canBuy?W.details.one:'';
    $(id).classList.toggle('primary',shopping && canBuy);
    const cost=short(Math.ceil(v.shop[item].price));
    const gain=Math.round(100*propQuote(item).rows[1].gain);
    hud(id,card && !shopping?W.offerProp(W[item],cost,gain):!shopping ? (quickBuy(item)&&canBuy?W.buyLabel(W[item],cost):W.previewButton(W[item])+' · '+cost+' · '+W.then(short(propQuote(item).next))) :
      canBuy?W.buyOne:W.noCoins(Math.ceil(v.shop[item].price-v.echoes)===Math.ceil(v.shop[item].price)?null:short(Math.ceil(v.shop[item].price-v.echoes))));
    $(id).setAttribute('aria-label',$(id).textContent);
    markCoin($(id),card && !shopping?item:0);
  }
  for(const [id,item] of Object.entries(bulkButtons)) {
    const o=v.shop[item];
    show(id,items.includes(item) && shopping);
    $(id).disabled=o.max<=1;
    markCoin($(id),0);
    $(id).classList.toggle('primary',false);
    hud(id,W.maxPreview(o.max,short(Math.ceil(o.bulk))));
    $(id).setAttribute('aria-label',W[item]+' · '+W.maxPreview(o.max,compact(Math.ceil(o.bulk))));
  }
}
for(const id of ['echo','counter']) click(id,()=>{
  if ($('card').hidden || !s.kitchen || s.encores) {
    tray=!tray;
    pocket(view(s));
    if (!tray) { show('sale',false);return; }
  }
  const target=Object.keys(stall).find(key=>stall[key]===quoted.item);
  $(target).focus?.({preventScroll:true});
  inform(W.shopHelp,'wicks');
});
const purchases={};
function tileState(el,key,i,o,v,placing){
  const fraction=Math.min(1,v.echoes/o.price);
  el.style.setProperty('--progress',Math.floor(fraction*100)+'%');
  const paid=purchases[key], automated=s.auto[key] && !s.paused[key];
  const recent=!placing && paid && paid.until>ticks && paid.level===s.gear[key];
  el.dataset.state=placing?'post':recent?'bought':o.max?'available':'saving';
  el.dataset.buyer=automated?'on':s.auto[key]?'paused':'';
  const who=W.helpers[h.job-1];
  const note=placing?placement(key):recent?paid.effect:s.auto[key]?
    W.buyerSaving(who,automated,Math.floor(100*fraction)):'';
  if(!el.tileNote)el.append(el.tileNote=document.createElement('small'));
  const extra=el.tileNote;
  if(placing)extra.dataset.post=key;else delete extra.dataset.post;
  extra.hidden=!note;
  if(extra.textContent!==note)extra.textContent=note;
  if(recent || automated)hud('prop'+i,W.tileLevel(W[key],automated?s.gear[key]+Number(!recent):null,recent));
  if(placing)hud('prop'+i,W[key]);
  if(note)el.setAttribute('aria-description',note);
  else el.removeAttribute?.('aria-description');
}
let flashUntil=0,flash='',shopAid=false;
const inspections=['inspectLight','inspectScreen','inspectSeats'];
function quickBuy(item) {
  return options.buying==='quickBuy';
}
function inspect(item) {
  shopAid=has('buyer') && (aids.buyer(h) || s.auto[item]);
  room='shop';tray=item;
  show('shopNote',false);
  if(atHouse())touchProp(item);
  else { pocket(view(s)); audio.paper(); }
  if(h.priceNote){
    const {prices,target}=h.priceNote;
    if(prices?.[props.indexOf(item)])inform(target==='open'?W.holdPrices:W.priceLine(W[item],...prices[props.indexOf(item)].map(W.whole))+' · '+W.priceReason);
    delete h.priceNote;
    checkpoint();
  }
  $('shopBody').scrollTop=0;
}
inspections.forEach((id,i)=>click(id,()=>inspect(props[i])));
function purchase(item,id,count=1) {
  const before=view(s).perSecond;
  const quote=propQuote(item,count);
  if(!quote)return;
  const [passive,live]=quote.rows;
  const lightGain=live.gain;
  if(!decision({type:'buy',item,count})) return inform(W.need(compact(Math.ceil(view(s).shop[item].price-s.echoes))));
  const values=[W.whole(live.from),W.whole(live.to)];
  const effect=values[0]!==values[1]?W.tilePayChange(...values):W.tileRateChange(passive.from,passive.to);
  purchases[item]={until:ticks+108,level:s.gear[item],effect};
  flashUntil=ticks+94;
  flash=W.profitFlash(view(s).perSecond-before);
  const firstProp=!has('bought');
  if (firstProp) reveal('bought');
  if (options.motion==='full') coin=fly($('flight'),$(atHouse()?item:id),$('wallet').children[0]??$('echo'),ticks);
  if (atHouse()) {bought=item;cue('buy');displayHouse();}
  else if(!$('card').hidden){
    if(first())introduction(g.current);
    startControl('retry',h.mode,h.job,false,true);
  }

  if(room==='shop'){
    const effects=$('shopRows');
    effects.dataset.bought=String(ticks);
    if(options.motion==='full')effects.animate?.([{background:'#97642d'},{background:'transparent'}],{duration:680});
  }else if(!atHouse() || firstProp)inform((firstProp?W.firstLight:W.propGain)(Math.round(100*lightGain)));
  audio.prop(item);
  show('finger',false);
  updateMeter(view(s));
  measureSlip();
  checkpoint();
}
for (const [id,item] of Object.entries(stall)) click(id,()=>{
  if (!has(canonical[item])) return;
  if(room!=='shop' || tray!==item) {
    if(!quickBuy(item) || !view(s).shop[item].max)return inspect(item);
  }
  purchase(item,id);
});
const bulkButtons={maxLight:'wicks',maxScreen:'cloth',maxSeats:'seats'};
for(const [id,item] of Object.entries(bulkButtons)) click(id,()=>{
  if (room!=='shop' || tray!==item || !has(canonical[item]) || view(s).shop[item].max<=1) return;
  purchase(item,id,'max');
});
click('slower',()=>{
  prefs.set('pace','gentler');
  h.gentleOffer=false;
  h.slowConfirmed=true;
  show('slower',false);
  checkpoint();
});
function missedKnocks(t){
  const missed=t.verdict==='early';
  show('missedKnocks',missed);
  if(!missed)return;
  $('missedKnocks').replaceChildren(...W.numbers.map((label,i)=>{
    const mark=document.createElement('b');
    mark.textContent=label;
    mark.dataset.lit=g.set.knocks[i]<t.path.length?'yes':'';
    return mark;
  }));
}
function introduction(t) {
  if(h.rounds>1)missedKnocks(t);
  const offer=has('offer') && !!h.practiceTake;
  show('slower',h.gentleOffer && options.pace!=='gentler');
  show('retry',offer);
  $('card').dataset.solo=offer?'':'yes';
  hud('go',offer?W.passRod:startText('take'));
}

function compactResult(){
  const change=h.change, take=h.job===1 && h.mode==='take'?g.current:null;
  const score=take?take.score:numericScore(result);
  const best=h.mode==='trick'?role().best.trick:h.mode==='learn'?role().best.learn||0:role().best.take;
  const paid=change?.lesson;
  const opening=first() && h.rounds===1;
  const miss=take && !take.caught && W.miss(take.verdict,g.set.knocks.filter(k=>k<take.path.length).length,take.path.at(-1)[3]);
  if(miss)hud('fault',miss);
  const failed=score<85 && miss;
  for(const id of ['advice','change','high','fault','factor','receipt','teachHint','scores'])show(id,false);
  $('kind').dataset.level='';
  show('kind',true);
  hud('kind',opening?moonAnswer(take):h.job===7 && h.mode==='take' && result.passed && s.seen<7?W.firstEnding:take && !s.kitchen?verdict(take):failed || (h.mode==='trick'?result.band?W.trickWon(result.band):W.noBand:
    h.mode==='learn'?(result.passed?W.lessonDone:W.lesson):
    h.mode==='production' && !result.banked?W.noPath:W.closingScore(score)));
  hud('verdict',W.tally(score,best));
  if(!opening && (score<60 || !first()) && h.mode!=='learn'){
    const parts=take?[[W.tipsMeters[0],(take.steady+take.quiet)/60],[W.tipsMeters[1],take.release/40]]:
      Object.entries(result.parts).map(([key,value],i)=>[h.job===1?W.parts[Object.keys(result.parts).indexOf(key)]:key==='economy'?W.bird.pushScore:W.partName(key),value]);
    show('scores',true);
    $('scores').replaceChildren(...parts.map(([name,value])=>{
      const meter=document.createElement('span');
      meter.textContent=name;meter.setAttribute('role','meter');
      meter.setAttribute('aria-label',name);meter.setAttribute('aria-valuenow',Math.round(100*value));
      const track=document.createElement('i');
      track.style.setProperty('--fill',Math.round(100*value)+'%');
      meter.append(track);return meter;
    }));
  }
  const training=change?.training;
  if(training){
    const {from,to}=training;
    $('kind').dataset.level='yes';
    $('kind').style.setProperty('--before',from+'%');
    $('kind').style.setProperty('--after',to+'%');
    hud('kind',W.levelsLearned(W.helpers[h.job-1],from,to));
    const rates=W.practiceRates(...W.ratePair(change.before,change.after));
    hud('factor',rates);
    show('factor',!change.lesson && h.change?.verse==null);
    if(miss)show('fault',true);
  }
  if(change?.bill && h.job===2){
    const b=change.bill;
    hud('factor',W.housePay(b.count,b.reach,h.openingRate,b.level));
    show('factor',true);
  }
  if(change?.helperEchoes>0){
    reveal('waiting');
    show('receipt',true);
    const who=change.nellAlone && h.job===1?W.helpers[0]:W.glossary.helpers;
    hud('receipt',W.earnedDuring(who,change.helperEchoes));
    $('receipt').setAttribute('aria-label',W.earnedLabel(who,change.helperEchoes));
  }
  show('payout',h.mode!=='learn'||change?.firstLesson);
  const equation=paid && !change.legacy && paid.bonus===paid.skill*paid.audience*paid.props &&
    (!first() || h.rounds>=3 && (change.afterAudience>2 || paid.levels));
  if(equation && training && !change.gradeKey){
    const factors=[['grade',paid.skill],['listeners',paid.audience]];
    if(paid.props>1)factors.push(['props',paid.props]);
    const sum=W.sum(factors,paid.bonus);
    hud('payout',sum);$('payout').setAttribute('aria-label',sum);
  }
  else if(equation)receipt($('payout'),paid,change.gradeKey);
  else {
    const total=h.mode==='learn'?W.unpaid:paid?W.paid(W.exact(paid.bonus)):opening?W.missed:change?.coin?W.coin:h.mode==='trick'?W.stars(h.earned||0):
      change?.burst?W.paid(W.exact(change.liveEchoes??change.burst)):score?W.missed:W.noPay;
    $('payout').setAttribute('aria-label',change?.bill?W.liveSum(change.bill):total);
    hud('payout',total);
    if(opening && paid && Number.isInteger(paid.bonus) && paid.bonus>0 && paid.bonus<=20){
      const lights=$('echoLights');
      show('echoLights',true);
      $('payout').dataset.count='yes';
      lights.replaceChildren(...Array.from({length:paid.bonus},()=>document.createElement('i')));
      if(echoCount){
        for(let i=0;i<echoCount.shown;i++)lights.children[i].dataset.lit='yes';
        if(echoCount.shown)hud('payout',W.paid(echoCount.shown));
        else lightEchoes();
      }
      else for(const lamp of lights.children)lamp.dataset.lit='yes';
    }
  }
  // The transfer decision is the only goal on the fifth card.
  if(first() && $('go').textContent===W.passRod){
    show('resultGoal',false);show('teachHint',true);
  }
}
function moonAnswer(t){
  if(t.verdict==='wide')return W.fellWide(t.path.at(-1)[3]);
  return t.held?W.held:W.answers[!t.caught?t.verdict:t.score>=85?'perfect':t.score>=60?'caught':'close'];
}
// The wallet already owns the entire payment. Only the illustration runs
// on the presentation clock. A reload shows all lights, never a second grant.
function lightEchoes(){
  const lights=$('echoLights');
  if(lights.hidden || $('card').hidden){echoCount=null;return;}
  const now=performance.now();
  echoCount.start??=now;
  if(now-echoCount.start>=780 || options.motion==='reduced'){
    for(let i=echoCount.shown;i<lights.children.length;i++)lights.children[i].dataset.lit='yes';
    hud('payout',W.paid(lights.children.length));
    audio.light(lights.children.length,true);
    echoCount=null;
    return;
  }
  if(echoCount.wait-->0)return;
  const lamp=lights.children[echoCount.shown++];
  lamp.dataset.lit=lamp.dataset.new='yes';
  const last=echoCount.shown===lights.children.length;
  hud('payout',W.paid(echoCount.shown));
  audio.light(echoCount.shown,last);
  if(last)echoCount=null;
  else echoCount.wait=1;
}
const concise=()=>s.kitchen && (h.kitchenClock??0)<15*3600;
function scoreCard() {
  if (first()) return introduction(g.current);
  if (small() || concise()) return littleCard(g.current);
  const practice = g.phase === 'practice';
  const take = g.current;
  hud('kind', take.score>=85?W.closingScore(take.score):verdict(take));
  hud('verdict', practice ? timing(take) : W.total(take.score));
  $('card').dataset.mode = g.phase;
  show('kind',true);
  $('high').hidden = $('scores').hidden = $('factor').hidden = practice;
  $('retry').hidden = false;
  if (!practice) {
    hud('high', take.score===h.best.take ? W.bestLabel : W.best(h.best.take));
    hud('factor', W.factor(take.pictures, 7));
    const parts = [take.steady, take.release, take.quiet];
    const why = [
      W.aim(Math.floor(100 * take.inside)),
      timing(take),
      W.smooth(Math.round(100 * take.fluidity), take.penalty),
    ];
    $('scores').replaceChildren(
      ...parts.map((n, i) => {
        const cell = document.createElement('div'),
          label = document.createElement('span');
        const value = document.createElement('b'),
          reason = document.createElement('p');
        label.textContent = W.parts[i];
        value.textContent = W.outOf(n, [40, 40, 20][i]);
        reason.textContent = why[i];
        cell.append(label, value, reason);
        return cell;
      })
    );
  }
  hud('advice', practice && take.caught ? W.lift : advice(take));
  const retained = !practice && h.change && !h.replaced;
  if (retained) hud('factor', W.detail(W.factor(take.pictures, 7), W.kept));
  if(h.mode!=='learn' && h.atCurtain && view(s).perSecond<h.atCurtain && h.rebuiltBy) {
    hud('factor',W.resetCause(W[h.rebuiltBy],h.atCurtain,view(s).perSecond));
    show('factor',true);
  }
  hud('go', h.teaching ? W.goHome : practice ? W.next : retained ? W.replay : W.teach);
}
const canStop=()=>!s.kitchen || h.job!==1 || (h.moonShows??h.shows)>=2;
function setControls() {
  const prod=h.screen==='play' && h.mode==='production' && !sim.done() && !browsing;
  show('setBar',prod && !moonDemo);
  if(prod){
    const left=h.job===1 ? g.set.route.passages*g.set.gusts.length-g.attempted : remaining(h.job,g);
    hud('remaining',(h.job===1?W.leftToPlay:W.partsLeft)(Math.max(0,left)));
  }
  $('bank').disabled=true;
  show('bank',prod && canStop());
  if (!prod || !canStop()) return show('bankGuide',false);
  const open=pointer===null && !!g.bank && (h.job!==1 || g.phase==='ready');
  const guide=!h.bankTaught && h.job===1 && s.kitchen && !!g.bank;
  show('bankGuide',guide);
  if (guide) {
    hud('bankGuide',open ? W.bankChoice : W.bankHint);
    if (open) h.bankAsked=true;
  }
  if (h.bankAsked && !open) h.bankTaught=true;
  $('bank').disabled=!open;
  show('bank',open);
  if(!open && !moonDemo && h.job===1 && !h.bankTaught){show('bankGuide',true);hud('bankGuide',W.bankHint);}
  hud('bank',W.bankNow);
}
// Instructions persist across individual beats. Motion, sound and
// judgments report the current beat without replacing the instruction.
let lastMove=-Infinity,moveIndex=0;
function movePrompt(){
  if(h.job===1 || h.screen!=='play' || sim.done())return;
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
function prompts() {
  movePrompt();
  setControls();
  if(moonDemo){
    stage.dataset.guide='together';
    stage.dataset.motion=moonDemo.rings?'':'0';
    show('part',false);show('cues',true);show('tip',false);
    hud('line',moonDemo.rings?W.ride:W.nanRule);hud('caption',$('line').textContent);
    return;
  }
  if (bit) {
    show('cues',!bit.done());show('part',false);
    hud('line',g.phase==='ready'?W.holdBit:W.practiseGust(bit.n));
    show('lessonMarks',!bit.done());
    return;
  }
  if(shortHold && g.phase==='ready'){
    stage.dataset.hold='ready';
    show('part',false);show('tip',false);show('cues',true);
    hud('line',W.keepHolding);hud('caption',W.keepHolding);return;
  }
  if (first()) {
    let line;
    const count = g.set.knocks.filter(k => k <= g.t).length;
    const x = g.path.at(-1)?.[3] ?? 0;
    if (g.phase==='drop') {
      const t=g.current;
      line=g.t<IMPACT && !t.held?'':moonAnswer(t);
    } else if (g.grace) line=W.recover;
    else if (g.phase==='ready') line=g.path.length?W.regrip:guided()?W.yourOrder:h.slowConfirmed && h.pace==='gentler'?W.slowConfirmed:h.rounds===1?(g.holdHint?W.secondTale:W.draught):!h.knowsWind?W.nanShort:!h.knowsKnock?W.nanThree:W.secondTale;
    else if (count) line=W.count[count-1];
    else if(g.set.draught && g.t<90) line=W.nanWind;
    else if (!guided() && (h.rounds===1 || !h.knowsWind) && g.t<120) line=W.nanWind;
    else if (correction(x)) line=correction(x)>0?W.right:W.left;
    else if (g.t>=g.set.first-150) line=W.storyLines[4];
    else if (!guided() && !h.knowsKnock && g.t>g.set.first-330) line=W.storyLines[3];
    else line=guided()?W.storyLines[g.motion??0]:W.mark;
    stage.dataset.guide = g.guide ?? '';
    stage.dataset.motion = g.motion ?? '';
    stage.dataset.hold = g.phase;
    show('cues',true);
    show('part',false);
    show('tip',false);
    hud('line',line);
    hud('caption',line);
    return;
  }
  if (small() && h.screen==='play' && !(g.bank && g.phase==='ready')) {
    const prod=h.mode==='production';
    const count = g.set.knocks.filter(k=>k<=g.t).length;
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
        stage.dataset.guide = phase;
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
  const count = g.set.knocks.filter((k) => k <= t).length;
  const near = g.step && t >= g.set.first - 120;
  const playing = phase === 'hold' || phase === 'ready';
  const inDrop = phase === 'drop' && t < IMPACT;
  $('cues').dataset.beat = g.step && (playing || phase === 'copy' || inDrop) ? 'yes' : '';
  if (playing) {
    if (g.step) line = W.lift;
    if (phase === 'ready') {
      if (g.grace) {
        line = W.wait;
        tip = W.recover;
      } else if (g.path.length) {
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
    } else if (!take.caught) tip = advice(take);
  } else if (phase === 'echo') {
    label = '';
    line = t >= echoedAt(g) ? W.reply : '';
    if (t > echoedAt(g) + 33) tip = W.inside;
  } else if (phase === 'window') {
    line = W.copyCause;
    label = '';
  }
  $('cues').hidden = !playing && !['handoff', 'copy', 'drop', 'echo', 'window'].includes(phase);
  if (h.teaching) label = W.classReady;
  if (g.mode === 'production' || g.mode === 'trick') {
    const prod = g.mode === 'production';
    label = prod ? W.route(g.index + 1, g.set.route.passages, g.streak, Math.floor(g.work)) : W.trick;
    if (playing && !near && !g.grace) {
      line = g.phase === 'ready' ? (g.bank?W.resumeWindow:W.ready) : g.rest && prod && g.bank ? W.rest : W.window;
      if (prod && !g.index && t < 170) tip = W.bankHelp;
      if (prod && !g.index && t >= 170 && t < 360 && jobState().rehearsal.bestStreak < 3) tip = W.three;
      if (g.lastBeat && t - g.lastBeat.at < 42) tip = g.lastBeat.ok ? W.steadyNow : W.broke;
    }
    if (prod && playing) {
      if (g.phase === 'ready' || t % 12 === 0 || g.lastBeat?.at === t || !g.quote) {
        const { now, work, best, then, expected, streak } = sim.preview();
        const price = (seconds, points, run) =>
          productionQuote(s, 1, seconds, points, run, h.openingRate, h.set.hard).bonus;
        const bank = Math.floor(price(now, work, best));
        const add = Math.max(0, Math.floor(price(then, expected, streak)) - bank);
        g.quote = [W.shortEchoes(bank), W.shortEchoes(add)];
      }
      label = has('flow') && (h.shows || !s.kitchen) ? W.crossing(g.streak, ...g.quote) : '';
      if (!has('flow') && !near) {
        line = g.phase==='ready' ? (g.bank?W.resumeWindow:W.ready) : W.firstShow;
        tip = '';
      }
    }
    if(prod && !canStop()){
      label=tip='';
      if(!near && !g.grace)line=W.ride;
    }
    if (canStop() && g.bank && g.phase === 'ready') {
      hud('bank', W.bankValue(...g.quote));
      show('bankGuide',false);
      line=W.riskRing(g.quote[1]);
      label=W.bankChoice;
      tip = '';
    }
  }
  $('tip').hidden = !tip;
  $('part').hidden = !label;
  hud('part', label);
  hud('line', line);
  hud('tip', tip);
  hud('caption', W.caption([line, tip, label, ...current().captions(g)]));
}
function numericScore(r) {
  return h.job === 1 && r.take ? moon.unpack(r.take).score : Math.round(quality(r.parts) * 100);
}
function littleCard(take) {
  const prod=h.mode==='production';
  for (const k of ['kind','factor','scores','high','homeNow','change','receipt']) show(k,false);
  for (const k of ['retry','advice']) show(k,true);
  hud('verdict',prod ? W.productionTotal(Math.floor(h.change.points),Math.floor(h.best.production)) : W.tally(take.score,h.best.take,h.improved));
  hud('advice',prod ? W.shortParts(result.hits,result.streak) : W.two(take));
  if (!prod && !take.caught) {
    show('kind',true);
    missedKnocks(take);
    hud('kind',W.miss(take.verdict,g.set.knocks.filter(k=>k<take.path.length).length,take.path.at(-1)[3]));
  } else if (prod) {
    // Let the new guest's name replace the redundant live-show caption.
    show('kind',!(result.banked && h.change?.house && h.change.afterAudience>h.change.house));
    hud('kind',result.hits ? result.banked ? W.production : W.noPath : W.noHit);
  }
  if(!prod && take.score>=60){
    const fault=$('kind').hidden?'':$('kind').textContent;
    hud('kind',W.closingScore(take.score));show('kind',true);
    hud('fault',fault);show('fault',!!fault);
  }
  hud('go',prod ? W.homeNow : W.teach);
}
function resultCard() {
  if(h.mode==='production' && h.change?.bill) {
    show('payout',true);
    hud('payout',W.liveSum(h.change.bill));
  }
  if(h.job===1 && h.mode==='production'){
    littleCard();
    hud('verdict',W.tally(Math.round(100*quality(result.parts)),h.best.take,h.improved));
    return;
  }
  const { mode, parts, band, streak, hits, attempts } = result;
  const prod = mode === 'production',
    trick = mode === 'trick',
    learn = mode === 'learn';
  const id = current().meta.id;
  $('card').dataset.mode = 'result';
  show('kind',true);
  for (const k of ['high', 'factor', 'scores', 'retry']) show(k, true);
  hud(
    'kind',
    prod
      ? h.job === 1
        ? W.streak(streak, hits, attempts, h.change?.cheers)
        : h.change?.burst
          ? W.answer
          : W.production
      : trick
        ? band
          ? W.trickWon(band)
          : W.noBand
        : learn
          ? result.passed
            ? W.lessonDone
            : W.lesson
          : W.takeJob(W.rig[id])
  );
  hud('verdict', prod ? W.pointsEarned(Math.floor(h.change?.points ?? 0)) : W.total(numericScore(result)));
  const best=Math.floor(role().best[mode]||0);
  const matched=(prod?Math.floor(h.change?.points??0):numericScore(result))===best;
  hud('high',matched?W.bestLabel:prod?W.bestPoints(best):W.best(best));
  hud(
    'factor',
    prod
      ? (h.job === 1 ? W.heldPoints : W.pointsEarned)(Math.floor(h.change?.points ?? result.banked)) +
          (h.replaced ? ' · ' + W.learnedTake : '')
      : trick
        ? h.earned
          ? W.stars(h.earned)
          : W.starsBest(s.bands[h.job - 1])
        : result.passed
          ? h.replaced
            ? W.learnedTake
            : W.sameTake
          : W.practise
  );
  show('factor', !learn && (!prod || h.job === 1 || h.replaced) && (!trick || has('stars')));
  if (prod && h.job!==1 && h.replaced) hud('factor',W.learnedTake);
  const grades=new Map();
  for(const [i,[part,value]] of Object.entries(parts).entries()){
    if(trick && h.job===2 && part==='rhythm')continue;
    const grade=W.pct(Math.round(value*100));
    if(!grades.has(grade))grades.set(grade,[]);
    grades.get(grade).push(h.job===1?W.parts[i]:W.partName(part));
  }
  $('scores').replaceChildren(...Array.from(grades,([grade,names])=>{
    const cell=document.createElement('div'),label=document.createElement('span'),b=document.createElement('b');
    label.textContent=W.tiedParts(names);
    b.textContent=grade;
    cell.append(label,b);
    return cell;
  }));
  const weakest = Object.keys(parts).reduce((low, k) => (parts[k] < parts[low] ? k : low));
  hud(
    'advice',
    h.job === 1
      ? prod
        ? !hits
          ? W.noHit
          : !result.banked
            ? W.noPath
            : W.productionHelp[weakest]
        : W.bandTip
      : (current().tips?.[result.tip] ?? W.tips[id]?.[result.tip] ?? W.jobTip[id] ?? W.tale[id])
  );
  if (trick && h.job===2) hud('advice',W.bird.pumps(result.pumps));
  if (concise()) {
    for (const key of ['kind','factor','homeNow']) show(key,false);
    if (prod) hud('verdict',W.pointsEarned(Math.floor(h.change?.points??0)));
    if (trick) hud('verdict',W.total(numericScore(result)));
    show('advice',false);
  } else show('advice',true);
  if (trick && has('stars') && h.earned) {
    show('factor',true);
    hud('factor',W.stars(h.earned));
  }
  if (has('ending') && h.job === 7 && mode === 'take' && result.passed && s.seen < 7) {
    hud('kind', W.firstEnding);
    hud('advice', W.finalAnswer);
  }
  if(h.mode!=='learn' && h.atCurtain && view(s).perSecond<h.atCurtain && h.rebuiltBy) {
    hud('factor',W.resetCause(W[h.rebuiltBy],h.atCurtain,view(s).perSecond));
    show('factor',true);
  }
  hud('go', h.teaching ? W.goHome : learn && !lessonPassed(result) ? W.goHome : learn ? W.acts[h.job-1] : h.mode === 'take' && selectedTake() && !h.copied.includes(h.job)
    ? h.replaced ? W.teachHelper(W.helpers[h.job - 1]) : W.replay : W.goHome);
}
function showChange() {
  const change = h.change;
  const visible = (!concise() || change?.factor>change?.oldFactor) && !first() && (!s.kitchen || has('factor') || change?.factor>change?.oldFactor) && !$('card').hidden && !!change && ['production', 'take', 'trick'].includes(h.mode);
  const itemize = !title && !$('card').hidden && !!change && has('counter') &&
    Number.isFinite(change.waiting) && !first() && h.mode!=='learn';
  show('receipt',itemize);
  if (itemize) {
    reveal('waiting');
    hud('receipt',W.earnedBy(Math.floor(change.liveEchoes??change.burst),Math.floor(change.helperEchoes??change.waiting)));
  }
  const raised=change?.oldFactor && +change.factor.toFixed(2) > +change.oldFactor.toFixed(2);
  if(visible && raised && !has('factor')){reveal('factor');featured('factor');}
  if (visible && !raised && change.before?.toFixed(2)===change.after?.toFixed(2)) return show('change',false);
  show('change', visible);
  if (!visible) return;
  hud(
    'change',
    !change.before
      ? W.takeRate(W.rig[current().meta.id], change.factor)
      : raised && (h.job===1 || W.chartRate(change.before)===W.chartRate(change.after))
        ? W.newRate(change.oldFactor,change.factor)
        : W.change(change.before, change.after)
  );
  $('change').dataset.motion = options.motion;
}
function showScreen() {
  if (reading()) return;
  returning = 0;
  tray=false; room=''; chosenPupil=null;
  saleUntil=0;
  show('sale',false);
  show('countIn', false);
  wake();
  for (const k of ['styleChoice','lessonMarks','flourish','banner','stretch','skip','slower','pocket','setBar','duo']) show(k,false);
  guideAge=readyTicks=0;
  show('bankGuide',false);
  show('title', title);
  if (title || h.screen!=='house') {choice=null;ovation=null;show('bravo',false);}
  show('bill',title);
  show('showFlight',false);show('moveCue',false);lastMove=-Infinity;moveIndex=0;
  show('joined',false);show('listener',false);show('learnLine',false);
  $('tools').open=false;show('tools',false);
  show('missedKnocks',false);
  show('fault',false);
  show('replaySpeed',false);show('endCopy',false);
  show('fresh',false);
  show('version',title);
  show('notice',title);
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
  stage.dataset.guide = '';stage.dataset.tap='';
  stage.dataset.marks = '0';
  $('card').dataset.first = first() ? 'yes' : '';
  $('card').dataset.solo='';
  show('settings',true);
  const home = h.screen === 'house' && !title;
  if (!home) {plan=null;$('theatre').dataset.house='';}
  const report = h.screen === 'result' && !title;
  const score = !title && h.screen === 'play' && sim.done() && !bit;
  stage.inert = title || home || report && !(h.job===1 && h.rounds>5);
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
  show('card', report || score);
  if(!report && !score)echoCount=retelling=null;
  show('reviewClip',false);show('teachNow',false);show('lessonNews',false);show('verse',false);
  show('nextAction',false);show('payout',false);$('payout').dataset.equation='';
  show('echoLights',false);$('payout').dataset.count='';
  show('homeNow', !first() && (report || score) && !h.teaching && s.completed &&
    (h.mode === 'learn' || (h.mode === 'take' && selectedTake())));
  hud('caption', score && !first() ? W.caption(current().captions(g)) : '');
  show('since', title && saved && hasThread());
  if (title && saved) {
    hud('since', h.settled!=null && awayTells<1 && awayGross<1 ? W.settled(compact(h.settled)) : away);
    hud('place', W.place);
  }
  for (const id of ['bank', 'tip', 'cues', 'inheritance', 'payoff']) show(id, false);
  if (title) {
    if (houseMode) playGhost();
    if(saved) {
      updateMeter(view(s),true);
      for(const id of ['progress','thread','settings','since','pocket','echo']) show(id,false);
    } else updateMeter(view(s), true);
    resizeView();
    draw();
    return;
  }
  demo = null;
  if (h.screen === 'play' && h.job > 1 && h.mode === 'learn') {
    togetherTicks = 0;
    if (current().bots && !role().trained && !role().shown) {
      demo = { sim: current().create({mode:'learn',seed:s.seed,set:h.set,pace:h.pace,inherit:inherit()}), age:0 };
    }
  }
  if (h.screen === 'replay') payoff();
  if (home || report) {
    playGhost();
    if (home) {
      pupils();
      displayHouse();
      if (reading()) return;
    } else resultCard();
  } else {
    if (score) scoreCard();
    else prompts();
  }
  showChange();
  if (!$('card').hidden) {
    if (!first() && !h.teaching && h.mode!=='learn' && h.copied.includes(h.job)) {
      let action='actAgain';
      if(h.mode==='trick' && aids.buyer(h) && s.stars>=2 && !s.auto.wicks) action='auto';
      else if(h.mode==='production' && h.job===1 && mastered(s) && !hardMode()) action='challenge';
      else if(h.job===1 && jobState().student && h.mode==='production') action='moreSkill';
      hud('nextAction',action==='challenge'?W.openParts:action==='auto'?W.openLight:W[action]);
      $('nextAction').dataset.action=action;show('nextAction',action!=='actAgain');
    }
    if ($('go').textContent===W.goHome || $('go').textContent===W.homeNow)show('homeNow',false);
    const showNell=first() && $('go').textContent===W.passRod;
    show('teachHint',showNell);
    if(showNell){
      const n=h.tellings?.[jobState().take?.id]??h.practiceRound;
      hud('teachHint',n && n!==h.rounds?W.nellBest(n):W.nellLearns);
    }
    const solo=$('retry').hidden || showNell;
    $('retry').classList.toggle('primary',!solo);
    $('go').classList.toggle('primary',solo);
    $('resultBody').scrollTop=0;
  }
  updateMeter(view(s), true);
  if (h.screen === 'play' && h.job > 1) {
    traces = transfer(thread.incoming(h.job), selectedTake);
    cueTicks = 0;
    if (h.mode !== 'learn') showIntro();
  }
  const failedFlight=report && h.job===2 && !result.passed;
  if(failedFlight && !clip){
    // Demonstrate the failed passage on the original wind, including
    // after a reload. Practice never runs the payment path.
    const options={mode:h.mode,seed:s.seed,set:h.set,pace:h.pace,inherit:inherit()};
    const guide=current().create(options), film=passage(current(),options);
    const target=Math.min(29,Math.max(0,result.problemFlight??0));
    let start=0;
    for(let t=0;t<18000 && !guide.done();t++){
      const v=guide.view();
      if(v.i===target && v.t===0)start=t;
      const input=current().bots.careful(guide);
      guide.step(input);film.log(input,v);
      if(v.i>target)break;
    }
    clip=film.excerpt(start+150);
  }
  if((report || score) && clip && !first() && (h.mode==='take' || failedFlight)) {
    show('reviewClip',true);show('loop',true); show('practise',true);show('nextAction',false);
    hud('practise',W.againBit);hud('loopTitle',W.watchBit);
    if(report) {show('advice',true);show('homeNow',false);}
    if(h.change?.burst>0) {
      reveal('waiting');show('receipt',true);
      hud('receipt',W.earnedBy(Math.floor(h.change.liveEchoes??h.change.burst),Math.floor(h.change.helperEchoes??h.change.waiting)));
    }
    loop=practiceLoop($,current(),{...options,cast,sound:audio},clip);
    loop.draw();
  }
  startControl('retry',h.mode,h.job,false,true);
  if(report && h.mode==='trick' || report && h.job===2 && h.mode!=='production'){
    show('kind',false);
    hud('verdict',W.outcome(h.mode==='trick'?W.trick:W.flight,numericScore(result)));
  }
  if(report && h.job===2){
    if(failedFlight){
      show('advice',true);
      const f=clip.view().f;
      hud('advice',W.bird.slide(f.sign>0?W.bird.right:W.bird.left));
      show('nextAction',false);
    }
    reveal('waiting');
    show('receipt',true);
    hud('receipt',W.earnedBy(Math.floor(h.change?.liveEchoes??0),Math.floor(h.change?.helperEchoes??0)));
    show('homeNow',false);
    if(h.mode==='learn' && result.passed){
      show('retry',true);show('homeNow',true);
      $('go').classList.add('primary');
    }else if(h.mode==='take' && selectedTake() && !h.copied.includes(2)){
      show('homeNow',true);
      hud('go',W.teachHelper(W.helpers[1]));
    }else hud('go',W.goHome);
  }
  const scored=report || score;
  show('resultGoal',scored);
  if(scored){
    const change=h.change;
    if(change?.coin)hud('receipt',W.coin);
    if(change?.bill && !$('receipt').hidden){
      const other=change.helperEchoes;
      show('receipt',other>0);
      if(other>0)hud('receipt',W.helpersPaid(other));
    }
    if(h.improved && !$('verdict').textContent.includes(W.recordLabel)){
      show('high',false);
      hud('verdict',$('verdict').textContent+' · '+W.recordLabel);
    }
    const guest=guestNames[change?.guestSeat];
    if(first() && h.rounds===5 && !guest){
      show('joined',true);
      hud('joined',W.meetNell);
    }else if(guest){
      show('joined',true);
      // A late first listener can arrive on Nell's own telling.
      if(first() && h.rounds===5)hud('teachHint',W.meetNell);
      hud('joined',change.guestSeat===2 || change.guestSeat>=change.beforeAudience ?
        W.joined([guest]) : W.lessonFan(guest));
    }
    const v=view(s);
    paintGoal('resultGoal',v);
    if(!first() && v.forecasts.encore.invited && h.bowAnnounced!==s.encores){
      h.bowAnnounced=s.encores;
      audio.applaud();
      event('bowReady',{gain:v.forecasts.encore.now.gain});
    }
    if(!first() && v.forecasts.encore.invited && !s.encores && (!h.declined.encore||improved(h.declined.encore,deal(resetQuote(s,'encore',h.job,false))))){
      reveal('forecast');
      hud('nextAction',W.seeBow);show('nextAction',true);
      $('nextAction').dataset.action='seeBow';
    }
    if($('resultGoal').textContent===$('go').textContent ||
       h.mode==='learn' && $('go').textContent===W.acts[h.job-1] ||
       !$('nextAction').hidden && $('nextAction').dataset.action==='seeBow')show('resultGoal',false);
  }
  if(scored && g.phase!=='practice'){
    if(h.mode==='learn' && lessonPassed(result))hud('go',startText('take'));
    const c=h.change;
    if(c && c.afterAudience>c.beforeAudience){
      show('joined',true);
      const label=c.guestSeat===2?W.joined([guestNames[2]]):first() && h.rounds===5?W.meetNell:'';
      hud('joined',W.nextCrowd(label,c.afterAudience));
    }
    compactResult();
    if(h.job===7 && h.mode==='take' && result.passed && s.seen<7){
      hud('kind',W.firstEnding);show('kind',true);
    }
    if(first() && !$('retry').hidden){
      detail('retry',W.details.again);detail('go',W.details.give);
    }
    if(!first()){
      if(h.mode==='take' && !h.teaching)hud('go',!h.copied.includes(h.job) && selectedTake()?
        (jobState().student?W.watchPupil(W.helpers[h.job-1]):W.teachHelper(W.helpers[h.job-1])):W.goHome);
      const advance=h.mode==='learn' && lessonPassed(result) ||
        h.mode==='take' && !h.teaching && !h.copied.includes(h.job) && !!selectedTake();
      $('go').classList.toggle('primary',advance);
      $('retry').classList.toggle('primary',!advance);
      detail('go',advance?h.mode==='learn'?W.details.practice(W.helpers[h.job-1]):W.details.give:W.details.back);
      show('homeNow',s.completed && advance);
      if(!advance){hud('go',W.goHome);detail('go',W.details.back);}
    }
    if(h.mode==='trick' && !h.earned){
      show('payout',true);
      hud('payout',s.bands[h.job-1]===3?W.trickFull:W.trickMiss(numericScore(result),h.trickTarget??0,s.bands[h.job-1]));
      $('payout').setAttribute('aria-label',$('payout').textContent);
      hud('kind',W.noBand);
    }
    if(h.mode==='take' && s.completed && !first() && !(h.job===1?sim.result():result).passed){
      const why=h.job===1 ? advice(g.current) :
        current().tips?.[result.tip] ?? W.tips[current().meta.id]?.[result.tip] ?? W.jobTip[current().meta.id];
      hud('advice',why || W.tale[current().meta.id]);show('advice',true);
      show('fault',false);
      show('payout',true);
      const paid=W.paid(W.exact(h.change.liveEchoes));
      hud('payout',paid);$('payout').setAttribute('aria-label',paid);
      $('payout').dataset.equation='';
    }
    destination('joined',first() && $('joined').textContent.includes(W.meetNell)?'teach':null);
    destination('teachHint',first()?'teach':null);
    showLearning();
    if(h.change?.verse!=null && !h.change.training && result?.passed && h.job!==7 && h.mode!=='trick'){
      show('kind',false);
      if(!$('teachNow').hidden)show('receipt',false);
    }
    show('verse',h.change?.verse!=null);
    if(h.change?.verse!=null)hud('verse',W.verses[h.change.verse]);
    const change=c,guest=guestNames[change?.guestSeat],notes=[];
    if(change?.gradeKey)notes.push(W.gradeAward);
    if(change?.topGrade && !change.gradeKey)notes.push(W.gradeKey());
    if(h.mode==='trick' && (!h.taughtStar || change?.starKey)){
      h.taughtStar=true;
      if(change)change.starKey=true;
      notes.push(W.firstStar);
    }
    if(guest){
      show('listener',true);
      portrait($('listenerFace').getContext('2d'),40,40,36,change.guestSeat,1);
      if(change.guestSeat===2)notes.push(W.audienceGain);
    }
    if(h.mode!=='trick' && change?.reading<=3){
      if(change.training && !(h.job===7 && result?.passed && s.seen<7)){
        const {from,to}=change.training;
        hud('kind',W.learnedLine(W.helpers[h.job-1],from,to));
        hud('factor',W.helpRate+' · '+W.practiceRates(...W.ratePair(change.before,change.after)));
        show('factor',true);
      }
      if(change.helperEchoes>0){
        const who=change.nellAlone?W.helpers[0]:W.glossary.helpers;
        hud('receipt',W.inWallet(who,change.helperEchoes));
        $('receipt').setAttribute('aria-label',$('receipt').textContent);
        show('receipt',true);
      }
    }
    if(h.job===2 && h.mode!=='trick' && result?.parts?.rhythm!=null){
      const {rhythm,landing,economy}=result.parts;
      if(rhythm<=Math.min(landing,economy)){
        hud('advice',W.rhythmTip);show('advice',true);
      }
    }
    if(h.job===1 && h.rounds>5 && g.current && !g.set.calm)notes.push(W.tipLine);
    if(notes.length){show('learnLine',true);hud('learnLine',notes.join(' '));}
    destination('resultGoal',null);
    destination('teachHint',null);
    destination('joined',null);
    hud('toolsTitle',W.moreTools);
    show('tools',['teachNow','practise','nextAction','slower'].some(id=>!$(id).hidden));
  }
  hud('exitScene',first()?W.backArrow:W.backStage);
  $('exitScene').setAttribute('aria-label',first()?W.backTitle:W.leave);
  show('exitScene',h.screen==='replay' || h.screen==='play' && (!sim.done() || !!bit));
  if (h.screen==='play' && !sim.done() && !bit) {
    show('handle',h.job>1 && ![5,8].includes(h.job));
    stage.style.setProperty('--picture',pictureHeight(h.job)*100+'%');
  }
  measureSlip();
  if (mounted !== surface()) install();
  else resizeView();
  checkpoint();
}
function play(mode, again = false) {
  chartExpanded=false;
  cancelTravel();delete h.previewPart;delete h.firstDrop;
  partCard=0;moonDemo=null;shortHold=false;
  if(!first()){ h.lastPart=h.chosenPart=h.job; delete h.newPart; }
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
  h.atCurtain=view(s).perSecond;
  h.startLevel=helperLevel(jobState());
  h.startReach=liveReach(s);
  h.startRehearsal=jobState().rehearsal.level;
  delete h.rebuiltBy;
  h.openingRate = mode === 'production' ? liveUnit(s) : 0;
  h.openingLevels=props.reduce((n,k)=>n+s.gear[k],0);
  h.bareRate=mode==='production' && h.openingLevels ?
    liveUnit({...s,gear:{wicks:0,cloth:0,seats:0},auto:{}}) : h.openingRate;
  h.waiting = 0;
  h.idleBeforeGrip=0;
  h.change = null;
  h.replaced = false;
  delete h.example;trail=[];
  point = { x: 0.5, y: 0.5 };
  cue('');
  h.mode = mode;
  h.intro = 0;
  h.screen = 'play';
  h.played = Math.max(h.played,h.job);
  sim = current().create({
    mode,
    seed: s.seed,
    set: h.set,
    pace: h.pace,
    inherit: inherit(),
    practice: repeatPractice,
  });
  if (mode==='production') sim=runSet(h.job,sim);
  g = sim.view();
  audio.paper();
  sceneStart=ticks;
  clip=null;
  capture=mode==='take'?passage(current(),{mode,seed:s.seed,set:h.set,pace:h.pace,inherit:inherit()}):null;
  if(h.job===1 && s.kitchen && !again && ((guided() && !h.nanShown) || (mode==='production' && !h.ringsShown))){
    const rings=mode==='production';
    moonDemo={rings,age:0,sim:moon.create({mode,seed:s.seed,set:h.set,pace:h.pace})};
  }
  if (first() && mode==='take') {
    if(h.rounds===1) { audio.gust(); h.knowsWind=false; }
    if (guided()) {g.motion=0;g.guide='together';reveal('still');}
    else if (!has('last')) reveal('last');
    if (!has('telling')) reveal('telling');
  }
  showScreen();
  if(mode==='learn' || guided())premiere(list[h.job-1]);
}
function home(comparing=false) {
  bit=null;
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
  const parts=Object.values(t?.parts??r.parts);
  const sample=trail.length?Array.from({length:Math.min(trail.length,100)},(_,i)=>
    trail[Math.floor(i*trail.length/Math.min(trail.length,100))]):[];
  const style=t?Object.values(t.style).slice(0,4).map(n=>clamp(n,-1,1)):
    [sample.reduce((a,b)=>a+b,0)/Math.max(1,sample.length)/1000];
  if(!act(s,{type:'take',job:h.job,parts,style,taught:!before,pending:!before,archive:archive?mode:null,
      miss:!t?.passed && !r?.passed && !r?.banked}) || !j.takes.includes(j.last))return false;
  const id=j.last.id;
  if(!t && sample.length)(book.trails??={})[id]=sample;
  book.library[id]=motion;
  (book.sets??={})[id]=t?h.set:book.sets[previous.id];
  if(h.job===1){
    h.lastTrace=id;
    (book.tellings??={})[id]=fromOffer?h.practiceRound:mode==='take'?(h.tellingNumber??h.rounds)+1:id;
  }
  if(first() && before && (!before.passed || takeFactor(h.job,j.last)>takeFactor(h.job,previous)))
    act(s,{type:'assign',job:h.job,id});
  if(!archive && !first() && learningStage(s)>1 && !j.student){
    handOver();
    h.example={id,score:scoreOf(j.take),auto:true};
  }
  if(archive){
    reveal('reels');reveal('compare');
    if(mode==='take' && j.student && (t?.passed || r?.passed)){
      // Watching improves the current script only, never an unchosen target.
      learn(j.student,[{...j.take,quality:scriptQuality(h.job,j.take)}],0,true);
    }
    adoptBest(s);
    h.example={id,prior:scoreOf(previous),score:scoreOf(j.last),auto:j.take.id===id};
  }
  if(!archive)for(const key of Object.keys(book.library))if(!j.takes.some(t=>String(t.id)===key)){
    delete book.library[key];delete book.sets[key];
    if(book.tellings)delete book.tellings[key];
  }
  return j.take?.id===id;
}
function handOver(){
  const j=jobState();
  if(j.student)return;
  enrol(j,false,true);
  if(learningStage(s)===1)s.choices=(s.choices??0)+1;
  adoptBest(s);
}
function showLearning(){
  const j=jobState(),e=h.example,who=W.helpers[h.job-1];
  const offer=e && !j.last?.miss && j.student && learningStage(s)===1 && e.score>scoreOf(j.take);
  show('teachNow',offer);
  if(offer){
    hud('teachNow',W.learns(who,scoreOf(j.take),e.score));
    show('resultGoal',true);
    show('nextAction',false);
    if(!h.change?.training && h.job!==7)show('kind',false);
  }
  const sections=j.student?.sections;
  const news=sections?W.sectionsLine(sections.ids.map((id,i)=>W.sourcePart(
    h.job===1?W.parts[i]:W.partName(current().meta.parts[i]),id))):
    e?.auto?W.learning(who):'';
  show('lessonNews',!!news);
  hud('lessonNews',news);
}
function assignmentReceipt(from){
  const rates=W.changedRate(...W.ratePair(from,view(s).perSecond));
  return W.helpers[h.job-1]+' · '+rates;
}
click('teachNow',()=>{
  const from=view(s).perSecond;
  if(!h.example || learningStage(s)!==1 || !decision({type:'assign',job:h.job,id:h.example.id,teach:true}))return;
  h.example.auto=true;
  adoptBest(s);
  showLearning();
  show('lessonNews',true);hud('lessonNews',assignmentReceipt(from));
  audio.note(2);checkpoint();
});
function teach() {
  startRun();
  if (h.job===1 && !has('knock')) reveal('knock');
  if (!selectedTake() && h.job===1 && h.practiceTake) keep(h.practiceTake,true);
  if(!jobState().student && h.example && learningStage(s)===1 && !jobState().last?.miss)
    act(s,{type:'assign',job:h.job,id:h.example.id});
  handOver();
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
function payoff() {
  show('replaySpeed',h.copied.includes(h.job));
  hud('replaySpeed',fast ? W.watch : W.quick);
  if (h.performer) {
    $('payoff').dataset.answer=h.age>=(h.job===1 && !h.copied.includes(1)?debutTicks:answerAt)?'yes':'';
    const pupil = h.performer;
    show('payoff',true);
    const who = W.helpers[h.job-1];
    hud('habit', h.age < 200 ? W.watchingYou(who,pupil.examples) :
      h.job === 1 && !h.copied.includes(1) ? W.stumble :
      helperScoreLine(who));
    if(s.kitchen && h.job===1 && !h.copied.includes(1)) {
      hud('habit',h.age<150?W.nervous:h.age<330?W.copiedWind:h.age<615?W.copiedEnd:W.stumble);
      hud('profit',h.age>=150 && h.age<615?W.compareLine:h.age>=615?W.inHouse(who):'');
    } else hud('profit','');
    if(!h.copied.includes(h.job) && h.age<260){
      const id='helper'+h.job;
      if(!h.beats.includes(id))h.beats.push(id);
      hud('profit',W.beats[id].join(' '));
    }
    return;
  }
  const answer = h.age >= answerAt;
  const factor = takeFactor(h.job, jobState().take);
  const u = options.motion === 'reduced' ? 1 : clamp((h.age - answerAt) / 55);
  const multiplier = 1 + (factor - 1) * u;
  show('payoff', true);
  $('payoff').dataset.answer = answer ? 'yes' : '';
  hud('habit', answer ? W.answerRate(W.audiences[Math.min(h.job, list.length - 1)], W.rateLabel(view(s).perSecond)) :
    W.caption([W.helpers[h.job - 1], sim.trait]));
  hud('profit', answer ? W.costFactor(multiplier.toFixed(2)) :
    '');
}
function showIntro() {
  const intro = h.intro < 180;
  const showing = (h.job<=2 && intro || cueTicks > 0) && traces.length && !g.bank;
  show('inheritance', showing);
  if (showing) hud('inheritance', h.job<=2 && intro ? W.sceneLink[current().meta.id] : liveCue);
}
const helperLevel=j=>j.student?Math.round(100*credited(j.student)):0;
const completedMoon=t=>t.score>0 && t.pictures>0 && !['early','late'].includes(t.verdict);
const lessonPassed=r=>!!r?.passed && numericScore(r)>0;
function finish() {
  const r = sim.result(),
    job = h.job,
    book = role(),
    j = jobState();
  const oldFactor = takeFactor(job, j.take);
  const priorLink = thread.read(job);
  const before = view(s).perSecond,
    wallet = s.echoes,
    funds = s.lifetime,
    prior = j.rehearsal.points;
  const { seconds, work, streak, banked, hits, attempts, passed, parts } = r;
  const house=s.listeners;
  const nellAlone=s.completed===1;
  const beforeAudience=listeners(s);
  let lesson,bill;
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
    if (
      !act(s, {
        type: 'production',
        job,
        seconds,
        creditedSeconds: r.creditedSeconds,
        streak,
        banked,
        openingRate: h.openingRate,
        hard: job === 1 && h.set?.hard === true,
      })
    )
      throw Error('Invalid production');
    book.n = Math.max(book.n, (h.set ?? g.set.route).n);
    if(job===1)h.moonShows=(h.moonShows??h.shows)+1;
    if (banked > 0) {
      h.shows++;
      book.lastShow = { seconds, points: j.rehearsal.points - prior };
      book.samples=[...(Array.isArray(book.samples)?book.samples.slice(-2):[]),
        {score:Math.round(100*quality(parts)),seconds:r.creditedSeconds??seconds,banked,streak}];
    }
    h.replaced = keep(r.take,false,r);
    const score=numericScore(r);
    h.improved=high>0 && score>high;
    book.best.take=Math.max(high,score,...j.takes.map(scoreOf));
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
      const each=Math.floor(Math.min(plain,rate*span*4.45)/beforeAudience);
      const total=Math.floor(s.echoes)-Math.floor(wallet);
      bill={each,count:beforeAudience,reach:h.startReach??liveReach(s),level:h.startRehearsal,work:plain-each*beforeAudience,levels:h.openingLevels,
        gear:full-plain,streak:extra-full,hard:total-extra,total};
    }
    event('production', {
      job,
      n: book.n,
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
    h.triedTrick = true;
    const old = s.stars;
    h.trickTarget=book.best.trick;
    if (r.band && (numericScore(r)>h.trickTarget || h.trickTarget===100)) act(s, { trick: job, band: r.band });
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
      if(h.rounds===1 && lesson)echoCount={shown:0,wait:0};
      milestones();
    }
    if (!has('result')) {
      reveal('result');
      h.lastCard=h.kitchenClock;
      audio.unfold('large');
    }
    if (h.rounds>=5 && !has('offer')) grant('offer',W.askMoon,true);
  }
  if(h.mode==='take' && !passed) {
    clip=capture?.excerpt();

  }
  const partial=h.mode==='take' && !passed && numericScore(r)>0;
  const payable=passed || partial;
  if (!first() && payable && (before || h.mode==='take') && (h.mode==='take' || h.mode==='trick' && h.earned>0)){
    const score=numericScore(r);
    const idle=Math.max(0,h.waiting-(h.idleBeforeGrip||0));
    if(h.mode==='take'){
      book.lastPractice={seconds,score};
      lesson=practiceQuote(s,seconds,score/100,idle);
    }
    if(!act(s,{type:'performance',mode:h.mode,job,seconds,quality:lesson?score/100:quality(parts),idle,partial}))
      throw Error('Invalid performance');
  }
  if(s.kitchen && (first() || s.listeners)){
    h.watchers=listeners(s);
    for(let n=1;n<=Math.min(8,h.watchers);n++){
      if(first())reveal('face'+n);
      else grant('face'+n,false);
    }
    if(h.watchers===12)grant('groups');
  }
  if (has('copy')) milestones();
  if(!first() && h.job===1 && mastered(s) && !has('hard')) {reveal('hard');featured('hard');}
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
      reading,firstLesson,training,nellAlone,topGrade,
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
    if(explainGrade)h.sawGrades=true;
    // The house can grow by two. Meet one person at a time. Let someone
    // who already paid for an earlier telling applaud a later performance.
    const seat=h.metListeners??(first()?2:beforeAudience);
    const welcome=first()?h.rounds>=3 && s.listeners>2 && seat===2 && !!lesson :
      h.mode==='production' && banked>0 || h.mode==='take' && passed;
    if(welcome && seat<s.listeners && guestNames[seat]){
      h.change.guestSeat=seat;
      h.metListeners=seat+1;
      glow={n:seat+1,age:0};
      audio.retell(seat+1);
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
  if (!rest(reward,'result')) {
    showScreen();
    if (reward==='counter') {
      if(!first())inform(W.echoesExplained);
      echoSound();
    }
  }
}
function beginGame() {
  title = false;
  if (saved && !running && !document.hidden) {returnFrom(loadedAt);arrive();}
  if (!saved) audio.start();
  startRun();
  if (h.screen === 'play' || h.screen === 'replay') g = sim.view();
  if (away && gapPaid>=60 && h.screen === 'house') cue('away');
  last = null;
  guideControl(null);
  if (h.fold) {
    selected=h.screen==='house'?'':h.fold.ticket;
    if (h.fold.phase==='read') return speak();
    showScreen();draw();pointOut();
    return;
  }
  if (h.screen==='play' && h.job===1 && h.mode==='production' && s.kitchen && !h.ringsShown && !sim.done() && !g.index && !g.path.length){
    moonDemo={rings:true,age:0,sim:moon.create({mode:h.mode,seed:s.seed,set:h.set,pace:h.pace})};
  }
  if (guided() && !sim.done() && !g.path.length && g.phase==='ready') return play('take');
  if (h.screen==='house' && h.settled!=null) {
    if (h.settled) cue('answer');
    delete h.settled;
  }
  showScreen();
  if(h.inScene){
    if(resets.includes(h.inScene) && atHouse())choose(h.inScene);
    else premiere(h.inScene);
  }
}
addEventListener('pointerdown', () => {
  if (!sheet.open && !browsing && !blurred) audio.start();
}, { capture: true, once: true });
click('begin', beginGame);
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
click('stretch',()=>{
  if(jobState().pending && room==='company'){
    room='';
    h.mode='take';
    delete h.example;
    return teach();
  }
  if(h.job!==1)return play('take');
  if(!choice || $('styleChoice').hidden)return startPractice();
  event('flourish',{job:1,gust:choice.n,kept:false});
  startPractice(choice.n);
});
click('keepWay',()=>{
  if (!keepFlourish(jobState().student,choice)) return;
  event('flourish',{job:1,gust:choice.n,kept:true});
  room='';
  inform(W.againStyle(W.guests[0],choice));
  h.styleAnswered=true; h.lastStyle=h.kitchenClock;
  choice=null;
  audio.applaud();
  glow={n:visitors(h),age:0};
  playGhost();
  displayHouse();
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
  show('duo',true);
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
  const u=options.motion==='reduced'?1:clamp(bitClock/60);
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

click('perform', () => {if(partCard>s.completed)return enterRig(partCard);if(!rest('windows','curtain')) play('production');});
click('challenge', () => {
  if (h.job !== 1 || !mastered(s)) return;
  prefs.set('windows', hardMode() ? 'usual' : 'hard');
  displayHouse();
  checkpoint();
});
click('retake', () => play('take'));
click('trick', () => play('trick'));
click('bank', () => {
  if (!sim.done() && pointer===null && g.bank && (h.job!==1 || g.phase==='ready')) {
    h.bankTaught=true;
    sim.step({ key: 'bank' });
    g = sim.view();
    if (sim.done()) finish();
  }
});
click('nextAction',()=>{
  const action=$('nextAction').dataset.action;
  if(action==='actAgain') return play('take');
  if(action==='challenge') {
    home();reveal('hard');return openRoom('backstage');
  }
  home();
  if(blocked()) return;
  if(action==='seeBow'){home();if(!blocked())choose('encore');return;}
  if(action==='auto'){reveal('buyer');return inspect('wicks');}
  if(action==='moreSkill') startPractice();
});
click('homeNow', () => {
  if (!s.completed) return;
  home();
});
click('go', () => {
  if (first() && h.mode === 'take' && (!has('offer') || !h.practiceTake)) {
    event('retry',{ job:1, mode:'take' });
    return play('take',true);
  }
  if (h.mode === 'learn' && h.job>1 && !lessonPassed(result)) return home();
  if(h.mode!=='learn' && h.copied.includes(h.job) && !h.teaching)return home();
  if (h.teaching) {
    event('class', { job: h.job, passed: (h.screen === 'result' ? result : sim.result()).passed });
    cue('school');
    home();
  } else if (h.mode === 'learn') play('take');
  else if (h.mode === 'take' && selectedTake()) teach();
  else if (h.screen === 'result') home();
  else teach();
});
click('retry', () => {
  event('retry', { job: h.job, mode: h.mode });
  play(h.mode, true);
});
function clearGrip() {
  const old = pointer;
  pointer = null;
  keys.clear();
  steer.reset();
  if (typeof old === 'number' && stage.hasPointerCapture(old)) stage.releasePointerCapture(old);
}
let touch, capture, clip, loop, drill=false;
click('practise',()=>{ if(clip && loop) { drill=true; $('theatre').appendChild?.($('loop')); loop.begin(); } });
click('stopLoop',()=>{ if(drill) { drill=false;loop.stop();$('reviewClip').append($('loop')); } });
for(const [type,kind] of [['pointerdown','down'],['pointermove','move'],['pointerup','up'],['pointercancel','up']])
  $('loop').addEventListener(type,e=>{if(drill)loop.input(e,kind);});
function position(x, y) {
  const rect = stage.getBoundingClientRect?.();
  point = {
    x: clamp((x - (rect?.left ?? 0)) / stage.clientWidth),
    y: clamp((y - (rect?.top ?? 0)) / stage.clientHeight),
  };
  if(touch){
    if(h.job===6)touch.direct??=point.y<pictureHeight(6);
    if(touch.direct)point.y=clamp(point.y/pictureHeight(6));
    else point=touchPoint(h.job,point.x,point.y,touch);
  }
  else if(h.job===8){
    const picture=canvas.getBoundingClientRect?.();
    if(picture?.height)point.y=clamp((y-picture.top)/picture.height);
  }
  $('handle').style.setProperty('--grip',point.x*100+'%');
}
function finishExample(){
  if(!moonDemo)return;
  if(moonDemo.rings)h.ringsShown=true;
  else h.nanShown=true;
  moonDemo=null;
}
function begin(id, x, y) {
  if (
    title ||
    blocked() ||
    browsing ||
    sheet.open ||
    h.screen !== 'play' ||
    (h.job === 1 && g.phase !== 'ready') ||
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
  finishExample();shortHold=false;
  returning = 0;
  show('countIn', false);
  if(!g.tickCount && !g.t)sceneStart=ticks;
  pointer = id;
  keyAge = 0;
  earlyLift = false;
  edge = trim = 0;
  previousX = origin = x;
  if (tray) {tray=false; pocket(view(s));}
  if (h.job === 1) {
    hand = base = g.path.at(-1)?.[2] ?? 0;
    h.slowConfirmed=false;
    sim.grip();
    if (bit && g.t===bit.start) bitCount=90;
    stage.dataset.hold = g.phase;
    prompts();
  } else if (id !== 'key') {
    position(x, y);
    if (strokeJob()) strokes.push({ ...point, down: true });
  } else if (h.job === 4) point = { ...g.hand };
  else if (h.job === 9) point = { ...current().primary(g) };
  audio.start();
  audio.paper();
  setControls();
}
function interrupt() {
  if (title || blocked()) return;
  clearGrip();
  pendingKey = undefined;
  strokes.length = 0;
  dragging = null;
  $('house').dataset.drag = '';
  sim.pause?.();
  if (h.screen === 'play') g = sim.view();
  audio.cancel();
  if (!title && h.screen === 'play' && !sim.done()) prompts();
  checkpoint();
}
const travel = (dx) => dx / radius(stage.clientWidth, stage.clientHeight);
const limit = () => (g.set.route ? 5 : 3.5);
const aim = (v) => {
  hand = clamp(v + trim, -limit(), limit());
};
stage.addEventListener('pointerdown', (e) => {
  if (blocked() || !e.isPrimary || e.button !== 0 || pointer !== null) {
    e.stopImmediatePropagation();
    return;
  }
  advance(e.timeStamp);
  if (h.screen === 'replay') return speedUp();
  touch=e.pointerType==='touch'?{}:null;
  begin(e.pointerId, e.clientX, e.clientY);
  if (pointer === e.pointerId) stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', (e) => {
  if (pointer !== e.pointerId) return;
  advance(e.timeStamp);
  if (h.job !== 1) return position(e.clientX, e.clientY);
  if (e.clientX === previousX) return;
  edge =
    e.pointerType === 'mouse'
      ? 0
      : e.clientX <= 10 && e.clientX < previousX
        ? -1
        : e.clientX >= stage.clientWidth - 10 && e.clientX > previousX
          ? 1
          : 0;
  previousX = e.clientX;
});
const steer = drag(stage, {
  playing: () => h.job === 1 && pointer !== null && pointer !== 'key',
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
    if (pointer !== e.pointerId) return;
    if (name !== 'pointerup') {
      interrupt();
      return;
    }
    advance(e.timeStamp);
    if (h.job === 1) aim(base + travel(e.clientX - origin));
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
function canLeave() {
  if (!title && h.screen==='play' && !sim.done()) return true;
  if (title || !s.completed || !has('copy') || h.screen === 'house') return false;
  return h.copied.includes(h.job) || (h.screen !== 'replay' && (h.mode !== 'take' || !selectedTake()));
}
function openSheet(firstVisit=false) {
  if (sheet.open) return;
  interrupt();
  if (!has('settings')) reveal('settings');
  audio.stop();
  settingsPage(false);
  hud('back',W.back);
  show('leave', canLeave());
  show('audience',visitors(h)>0);
  hud('audience',W.meetAudience);

  show('paceHint', !title);
  show('readNext',false);show('closeBook',false);show('book',false);show('preferences',true);hud('options',W.settings);
  $('preferences').scrollTop=0;
  sheet.showModal();
  const finger=$('bookHand');
  finger.hidden=!firstVisit;
  if (firstVisit) {
    finger.dataset.motion=options.motion;
    const c=finger.getContext('2d');
    c.clearRect(0,0,60,62);
    handMark(c,25,13,34,1);
  }
  wake();
}
let bookIndex=0,storyPages=[],fromTellings=false;
click('audience',()=>openBook(true));
click('history',()=>openBook(false));
click('readTale',()=>{
  openSheet();
  fromTellings=true;
  openBook(false);
});
click('readNext',()=>{
  if(++bookIndex>=storyPages.length){closeSheet();return;}
  drawBook();
});
function storyPicture(canvas,id){
  if(id.startsWith('helper')){
    canvas.width=canvas.height=88;
    portrait(canvas.getContext('2d'),44,44,39,Number(id.slice(6))-1,.3);
  }else if(W.chapters[id]){canvas.width=480;canvas.height=320;paintScene(canvas,id,480,true);}
  else illustrate(canvas,id,1);
}
function drawBook(){
  const id=storyPages[bookIndex], article=document.createElement('article');
  article.dataset.page=id;
  const art=document.createElement('canvas'),copy=document.createElement('div');
  storyPicture(art,id);
  for(const line of W.beats[id]??W.chapters[id].slice(1,3)){
    const p=document.createElement('p');p.textContent=line;copy.append(p);
  }
  if(h.chapters.includes(id)){
    const replay=document.createElement('button');
    replay.textContent=W.replayScene;
    replay.addEventListener('click',()=>{if(!cinema.open && sheet.open)scenes.start(id,true);});
    copy.append(replay);
  }
  article.append(art,copy);
  $('bookPages').replaceChildren(article);
  const last=bookIndex===storyPages.length-1;
  article.dataset.last=last?'yes':'';
  hud('bookPurpose',W.bookReward+' '+W.pageCount(bookIndex+1,storyPages.length)+(last?' '+W.endStory:''));
  hud('readNext',last?(fromTellings?W.bookDone:W.finishBook):W.readStory);
  $('readNext').dataset.detail=last?'':W.readPageHint;
  $('back').dataset.detail=W.leaveBook;
  $('book').scrollTop=0;
  show('back',true);
}
function openBook(audience) {
  show('bookHand',false);
  show('bookPurpose',!audience);
  show('bookPages',true);
  show('readNext',!audience);
  if(audience)album($('bookPages'),remembered(h).filter(id=>/^face|^groups$|^crowd$/.test(id)),selectedTake(1)?.path);
  else{
    storyPages=Object.keys(W.beats).filter(id=>id==='moon'||h.beats.includes(id) ||
      (id.startsWith('helper')?h.copied.includes(Number(id.slice(6))):has(id)));
    for(const id of h.chapters)if(!storyPages.includes(id))storyPages.push(id);
    bookIndex=0;
    drawBook();
  }
  show('preferences',false);
  show('book',true);
  hud('options',audience?W.audience:W.album);
  hud('back',audience?W.changeSettings:W.close);
  show('back',true);
  hud('closeBook',W.close);show('closeBook',audience);
  $('book').scrollTop=0;
  $(audience?'back':'readNext').focus?.();
}
function closeSheet() {
  if (!$('book').hidden) {
    $('bookPages').replaceChildren();
    show('readNext',false);show('closeBook',false);show('book',false);show('preferences',true);hud('options',W.settings);
    sheet.scrollTop=0;
    delete $('back').dataset.detail;
    hud('back',W.back);
    show('back',true);
    if(!fromTellings){$('history').focus?.();return;}
    fromTellings=false;
  }
  sheet.close();
  wake();
  last = null;
  if (!title && !blurred && !document.hidden && !browsing) audio.start();
  $('settings').blur();
  draw();
}
click('settings', openSheet);
click('back', closeSheet);
click('closeBook',()=>{closeSheet();closeSheet();});
sheet.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeSheet();
});
click('leave', () => {
  if (!canLeave()) return;
  if (browsing) browse(false);
  closeSheet();
  exitScene();
});
hud('exitScene',W.backStage);$('exitScene').setAttribute('aria-label',W.leave);
click('exitScene',exitScene);
click('replaySpeed',speedUp);
function exitScene(){
  moonDemo=null;interrupt();
  if(!s.completed || first()) {
    // Before the first handoff the theatre is still Nan's table.
    flushSave(true);
    title=true;saved=true;hud('begin',W.resume);$('begin').dataset.detail=W.details.begin;
    showScreen();
    return;
  }
  home();
}
function startFresh() {
  if (!confirm(W.resetAsk)) return;
  if (browsing) browse(false);
  endRun('restart');
  awayEvents = [];
  if (sheet.open) closeSheet();
  pending=false; receipts.length=autoNotes.length=0; credit=gapPaid=absence=0; choice=null; seal=bit=retelling=null; notices.length=0;
  h = fresh();
  s = h.company;
  glow = demo = tutor = null;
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
  hud('begin',W.begin);delete $('begin').dataset.detail;hud('place',W.beats.moon.join(' '));show('fresh',false);
  showScreen();
  reveal('moon');
}
click('fresh', startFresh);
click('restart', startFresh);
addEventListener('blur', () => {
  blurred = true;
});
onLeave(() => {
  light(false);
  audio.stop();
  if (title) return;
  if (document.hidden && hiddenAt === null) {hiddenAt = Date.now();watchSeconds=awayLimit(s);}
  interrupt();
  flushSave();
  last = null;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || title || hiddenAt === null) return;
  credit=awayGross=awayNet=awaySpent=awayTells=gapPaid=absence=0;
  returnFrom(hiddenAt);
  if(chart.open)chart.close();
  if(sheet.open)sheet.close();
  if(browsing)browse(false);
  tray=false; room=selected=''; partCard=0; chosenPupil=preview=null;
  show('sale',false);show('discovery',false);
  arrive();
  if(atHouse()){playGhost();displayHouse();}
  else updateMeter(view(s));
  welcome();
  hiddenAt = null;
  last = null;
  if (!sheet.open && !browsing && !blurred) audio.start();
  if (!blocked() && h.screen === 'play' && !sim.done()) {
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
  blurred = false;
  wake();
  last = null;
  if (!title && !sheet.open && !document.hidden && !browsing) audio.start();
});
addEventListener('pagehide', () => endRun('leave'));
const action = (e) => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', (e) => {
  if(!$('endCopy').hidden && !sheet.open && action(e)){e.preventDefault();if(!e.repeat)$('endCopy').click();return;}
  if(cinema.open){if(action(e)){e.preventDefault();if(!e.repeat)$('sceneSkip').click();}return;}
  if (onControl(e) || chart.open) return;
  if(onFloor() && !e.altKey && !e.ctrlKey && !e.metaKey && ['ArrowRight','ArrowLeft'].includes(e.key)){
    e.preventDefault();
    if(!e.repeat)move(e.key==='ArrowRight'?1:-1,'key');
    return;
  }
  if(drill){if(action(e)||isPauseKey(e)) $('stopLoop').click(); return;}
  if (blocked()) {
    e.preventDefault();
    if (action(e) && !e.repeat) $(reading()?'unfold':'spot').click();
    return;
  }
  if (sheet.open) {
    if (isPauseKey(e) || action(e)) {
      e.preventDefault();
      if (!e.repeat) action(e) && !$('readNext').hidden ? $('readNext').click() : closeSheet();
    }
    return;
  }
  if (browsing) {
    if (action(e) || isPauseKey(e)) {
      e.preventDefault();
      if (!e.repeat) browse(false);
    }
    return;
  }
  if (isPauseKey(e)) {
    e.preventDefault();
    if(room==='shop')return $('shutShop').click();
    if (!sheet.open && atHouse() && room) return closeRoom();
    if (!e.repeat) sheet.open ? closeSheet() : openSheet();
    return;
  }
  if (sheet.open) return;
  if (demo) return;
  if (!title && h.job !== 1 && h.screen === 'play') {
    if (!e.repeat && e.key.toLowerCase() === 'b' && !$('bank').hidden) return $('bank').click();
    if (h.job === 5 && (action(e) || /^Arrow|^[wasd]$/i.test(e.key)) && ($('bank').hidden || $('bank').disabled)) {
      e.preventDefault();
      if (!e.repeat && pointer === null) strokes.push({ key: action(e) ? 'start' : e.key, firm: e.shiftKey });
      return;
    }
    if (!action(e)) {
      if (e.key.startsWith('Arrow')) e.preventDefault();
      pendingKey = h.job === 9 && /^s$/i.test(e.key) ? 'split' :
        h.job === 7 && /^c$/i.test(e.key) ? 'continue' : e.key;
    }
  }
  if (action(e)) {
    e.preventDefault();
    if (e.repeat || pointer !== null) return;
    if(room==='shop')return $(Object.keys(stall).find(id=>stall[id]===tray)).click();
    if (title) beginGame();
    else if (h.screen === 'house') {
      if (preview) stopPreview($('assign').classList.contains('primary'));
      else if (selected) {
        const confirm=$('reset');
        (confirm.disabled?$('route'):$('close').classList.contains('primary')?$('close'):confirm).click();
      }
      else if (room) {
        if (tray) $(Object.keys(stall).find(id=>stall[id]===tray)).click();
        else if(room==='backstage' && !$('perform').hidden)$('perform').click();
        else if(room==='company' && !$('stretch').hidden)$('stretch').click();
        else closeRoom();
      } else $($('tryPart').hidden?'playNext':'tryPart').click();
    } else if (!$('card').hidden) $($('go').classList.contains('primary')?'go':'retry').click();
    else if (h.screen === 'replay') speedUp();
    else if (bit?.done()) $('finishBit').click();
    else if (!$('bank').hidden && !$('bank').disabled) $('bank').click();
    else if (g.phase === 'ready' || h.job !== 1) {
      keyStep = h.job === 7 && e.shiftKey ? 2 : 1;
      begin('key', 0);
    }
  } else if (pointer === 'key' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    keys.add(e.key);
  }
});
addEventListener('keyup', (e) => {
  keys.delete(e.key);
  if (pointer === 'key' && action(e)) clearGrip();
});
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
  stage.dataset.hold = g.phase;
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
click('showFlight',()=>{
  if(h.job!==2 || g.stalled<270 || demo || sim.done())return;
  const ghost=current().create({mode:'learn',seed:s.seed,set:h.set,pace:h.pace,inherit:inherit()});
  for(let t=0;t<1800 && ghost.view().i<g.i && !ghost.done();t++)ghost.step(current().bots.careful(ghost));
  demo={sim:ghost,age:0,flight:g.i};
  show('showFlight',false);
  prompts();
});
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
      if(pointer !== null && strokeJob()) strokes.push({...point,down:true});
      prompts();
      checkpoint();
    }
    return;
  }
  if (h.mode === 'learn' && pointer !== null) togetherTicks++;
  if (sim.done()) return;
  if (pointer === 'key') {
    const speed = h.job === 9 ? .003 : .015;
    point.x = clamp(point.x + speed * (+keys.has('ArrowRight') - +keys.has('ArrowLeft')));
    point.y = clamp(
      point.y + (g.cue === 'down' ? 0.0034 : speed) * (+keys.has('ArrowDown') - +keys.has('ArrowUp'))
    );
  }
  if (pointer === 'key' && h.job === 4) {
    point.x = clamp(point.x, 0.08, 0.92);
    point.y = clamp(point.y, 0.565, 0.893);
  }
  if (pointer === 'key' && h.job !== 9 && current().primary)
    point = { ...current().primary(g, keyAge++ * keyStep) };
  const old = g.phase, oldTick = g.tickCount ?? g.t;
  const command = strokes.shift() ?? { ...point, down: pointer !== null, key: pendingKey };
  const input={ ...command, aspect: stage.clientWidth / stage.clientHeight };
  // Damp touch jitter on the lamp's narrow track. First contact stays
  // immediate. Record the same filtered position the projection uses.
  if(touch && h.job===4 && g.phase!=='ready' && input.down){
    input.x=.75*input.x+.25*g.hand.x;
    input.y=.75*input.y+.25*g.hand.y;
  }
  if(h.mode==='production' || h.mode==='take')trail.push(Math.round(1000*clamp(input.x??0)));
  sim.step(input);
  if(h.job===2 && sim.view().t===sim.view().f?.onset-60 && oldTick!==sim.view().tickCount){audio.gust();tickHand();}
  if(h.mode==='take') capture?.log(input,sim.view());
  pendingKey = undefined;
  g = sim.view();
  if (h.mode==='production' && sim.rest?.() && sim.rest()!==h.lastBank) {
    h.lastBank=sim.rest();
    checkpoint();
  }
  const intro = h.intro < 180;
  if (intro) h.intro++;
  if (cueTicks > 0) cueTicks--;
  if ((g.tickCount ?? g.t) !== oldTick || h.intro === 1) {
    const names = current().reads?.(g) ?? [];
    thread.pulse(current().meta.id, names);
    // Discrete events get a short caption in the space reserved for Bank.
    if (names.length > 1) {
      const link = traces.find(t => names.includes(t.label) && (t.label === W.links.beat || t.label === W.links.drop));
      if (link) {
        $('threadButton').dataset.timing=measure(link);
        liveCue = link.label === W.links.drop ? W.releaseCue : W.peckCue;
        cueTicks = 78;
      }
    }
  }
  if (h.mode !== 'learn' && (intro || cueTicks || !$('inheritance').hidden)) showIntro();
  stage.dataset.hold = g.phase ?? 'play';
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
function animate() {
  if(moonDemo && h.screen==='play' && !bit){
    const {sim:example,rings}=moonDemo;
    const end=rings?300:480;
    const tick=++moonDemo.age;
    const pose=example.view();
    // Pause on the first actual crossing. Release the rod and take
    // it again. The sample runs on a separate, uncredited simulation.
    if(rings && canStop() && !moonDemo.lifted && pose.bank){
      moonDemo.lifted=true;
      example.step({down:false});
      hud('line',W.demoLift);
      hud('caption',W.demoLift);
      return;
    }
    if(rings && moonDemo.lifted && (moonDemo.gap??0)<46){
      const gap=moonDemo.gap=(moonDemo.gap??0)+1;
      moonDemo.lift=Math.sin(gap*Math.PI/46);
      if(gap===30){hud('line',W.demoPress);hud('caption',W.demoPress);}
      return;
    }
    const until=Math.floor((tick-(moonDemo.gap??0))*(rings?300:pose.set.third+70)/end);
    while(!example.done() && (pose.tickCount||0)<until){
      example.step(moon.bots.careful(example));
      if(rings && pose.bank && !moonDemo.lifted)break;
      if(pose.phase==='hold' && pose.set.knocks.includes(pose.t))audio.knock();
      if(pose.phase==='drop' && pose.t===IMPACT)audio.knock(true);
    }
    if(tick>=end){finishExample();prompts();}
    return;
  }
  if (h.screen === 'replay') return replayFrame();
  if (h.job !== 1) return advanceJob();
  const phase = g.phase,
    step = g.step;
  if (sim.done())return;
  if(phase==='ready' && pointer===null && !g.grace){
    if(first() && h.rounds===1 && !g.path.length && ++readyTicks===72){
      g.holdHint=true;
      prompts();
    }
    return;
  }
  if (pointer === 'key')
    aim(hand + 0.075 * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))));
  else if (pointer !== null && edge) {
    const before = hand;
    hand = clamp(hand + edge * 0.045, -limit(), limit());
    trim += hand - before;
  }
  if(s.kitchen && h.mode==='take' && !bit && phase==='hold' && pointer===null && g.t<90){
    play('take',true); shortHold=true;prompts();return;
  }
  if (guided() && phase==='hold') {
    const motion=g.t<150?0:g.t<300?1:g.t<450?2:g.t<g.set.first-60?3:4;
    if (options.narration==='available' && (g.t===0 || motion!==g.motion)) audio.tell(W.storyLines[motion]);
    if (motion!==g.motion) {
      g.motion=motion;g.guide='together';
      reveal(motions[motion]);
      checkpoint();
    }
  }
  if (first() && g.phase==='hold' && (g.t===150 || g.t===480)) {
    const id=incidental(h);
    if (id) grant(id);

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
    $('lessonMarks').style.setProperty('--played',100*(g.t+1-bit.start)/300+'%');
  }
  const input={x:.5+hand/10,y:.5,down:pointer!==null};
  const taught=sim.step(input);
  if(!bit && h.mode==='take') capture?.log(input,g);
  if (bit) {
    if (bit.done()) finishPractice(taught);
    return;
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
    event('take', { job: h.job, mode: h.mode, ...stats(t) });
    if (h.mode === 'take') {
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
      if (g.wait) audio.knock();
      if (options.narration === 'available') audio.tell(W.prompt);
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
    stage.dataset.hold = g.phase;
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
    else grant(gift,n===19?W.flow:W.gifts[gifts.indexOf(n)],true);
  }
  if (n>1 && !first()){
    if(n<=8 && !gift && !has('flow'))notice('wick',W.lantern(n));
    audio.retell(n);
  }
  event('echo',{n});
}
function milestones() {
  if (!s.kitchen) return;
  const count=Math.min(19,Math.floor(s.lifetime));
  while (h.counted<count) celebrate(h.counted+1);
  if (has('copy') && !has('flow') && count>=19) grant('flow',W.flow,true);
}
function echoSound() {
  const set=g.set;
  if (!set?.knocks?.length || !g.current) return;
  const impact=g.current.path.length-1+IMPACT;
  const notes=[...set.knocks,impact].map(t=>t-Math.min(set.first,impact));
  retelling={at:0,notes};
  glow={n:1,age:0};
}
function tick() {
  if(cinema.open){if(!blurred)scenes.step();return;}
  if (blocked() || chart.open) return;
  if (glow && ++glow.age > 90) glow = null;
  ticks++;
  if (ticks-savedAt>=120) show('saved',false);
  if (s.completed) {
    const start = s.lifetime;
    step(s, 1 / 60,autoBuy,autoReset);
    if (has('copy') && s.lifetime>=1 && !has('counter')) {
      reveal('counter');
      if(!first())inform(W.echoesExplained);
    }
    if (has('copy') && h.counted<19) milestones();
    if (Math.floor(s.echoes)!==Math.floor(s.echoes-(s.lifetime-start)) && !browsing && has('counter')) updateMeter(view(s));
    if (h.screen === 'play' && !sim.done() && !blurred && !sheet.open && !browsing && !returning) {
      const earned=s.lifetime-start;
      h.waiting=(h.waiting||0)+earned;
      // A player can leave the moon untouched indefinitely. Include that
      // income in the wallet, but only match income during the actual take.
      if(h.job===1 && h.mode==='take' && g.phase==='ready' && pointer===null)
        h.idleBeforeGrip=(h.idleBeforeGrip||0)+earned;
    }
    if(receipts.length || autoNotes.length)reportResets();
  }
  if(ticks>=welcomeUntil)show('earlyReturn',false);
  if(ticks>=explainUntil) {
    show('discovery',false);
    if(discoveries.length && atHouse() && !room && !sheet.open && !browsing && $('earlyReturn').hidden && $('sale').hidden && !ovation)
      explain(discoveries.shift(),false,true);
  }
  if(chart.open)return;
  if (!sheet.open && !blurred) thread.advance();
  if (!sheet.open && !blurred && !browsing) {
    if (returning) {
      if (!--returning) show('countIn', false);
      else hud('countIn', W.countIn[3 - Math.ceil(returning / 30)]);
      return;
    }

    if(clip && (drill || !$('reviewClip').hidden) && !$('loop').hidden) loop.step();
    h.kitchenClock=(h.kitchenClock??0)+1;
    if(echoCount)lightEchoes();
    if (retelling) {
      const {at,notes}=retelling;
      notes.forEach((t,i)=>{if(t===at) {audio.knock(i===3);glow={n:1,age:0};}});
      if (++retelling.at>Math.max(...notes)) retelling=null;
    }
    if (bit && !bit.done() || demo || h.screen==='replay' || h.screen==='play' && h.mode==='learn' && hint()) {
      if (++guideAge>=120 && (h.screen!=='replay' || h.copied.includes(h.job))) show('skip',true);
    } else show('skip',false);
    if (bit?.done()) bitClock++;
    paintBow();
    banners();
    age += 1 / 60;
    if (moment === 'answer' && [15, 28, 40, 54].includes(Math.round(age * 60)))
      audio.note([15, 28, 40, 54].indexOf(Math.round(age * 60)));
    if (moment === 'encore' && [60, 78, 93, 105].includes(Math.round(age * 60)))
      audio.note([60, 78, 93, 105].indexOf(Math.round(age * 60)));
    if (moment && age > (moment==='favorite'?7:moment === 'away' ? 5 : 2.35)) {
      if (moment === 'away') {
        away = '';
        show('since', false);
      }
      cue('');
    }
    if (houseMode) {
      ghost.step({});
      ghostAge++;
      const pose = ghost.view();
      if (!preview && ghostJob > 1) {
        const job = roster.get(ghostJob);
        thread.pulse(job.meta.id, job.reads?.(pose) ?? []);
      }
      if (ghostJob === 1 && pose.phase === 'drop' && pose.t === IMPACT) audio.knock(true);
      if (ghost.done() || (ghostJob === 1 && pose.phase === 'echo')) {
        if (ghost.rewind && !jobState(ghostJob).student) { ghost.rewind(); ghostAge = 0; }
        else playGhost();
      }
      if (h.screen === 'house' && ticks % 12 === 0) displayHouse();
    } else animate();
  }
  if (!blocked() && ticks % 15 === 0 && h.screen !== 'house') {
    const v = view(s);
    progress(v);
    updateMeter(v);
  }
  if (ticks % 180 === 0) checkpoint();
}
function advance(ms) {
  if (!Number.isFinite(ms) || document.hidden || title && !cinema.open) return;
  if (last === null) last = ms;
  const delta = Math.max(0, ms - last);
  last += delta;
  if (delta > 500 && !cinema.open) {
    step(s, delta / 1000,autoBuy,autoReset);
    interrupt();
    return;
  }
  debt += (cinema.open?Math.min(500,delta):delta) * 60;
  while (debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function frame(now) {
  mark('frame');
  advance(now);
  if(echoCount && now-echoCount.start>=780)lightEchoes();
  if (!document.hidden && !sheet.open) {
    if (!blocked() && title && (saved || browsing) && !blurred && now - (frame.prev ?? -100) >= 1000 / 60 - 0.1) {
      frame.prev = now;
      thread.advance();
    }
    if (!blocked() && !title && !houseMode && h.screen !== 'replay' && h.job === 1 && !bit && !blurred && !browsing) {
      if (g.phase === 'hold' || g.phase === 'copy') audio.rhythm(g.set, g.t + debt / 1000);
      else if (g.phase === 'drop' && g.t < IMPACT)
        audio.rhythm(g.set, (g.copy || g.current).path.length - 1 + g.t + debt / 1000);
    }
    if (!browsing && !blurred) {
      mark('draw');
      if(cinema.open){end('draw');end('frame');requestAnimationFrame(frame);return;}
      if (blocked()) paperFrame(now);
      else { draw(); demonstrate(); if(clip && (drill || !$('reviewClip').hidden) && !$('loop').hidden)loop.draw(); }
      end('draw');
    }
  }

  end('frame');
  requestAnimationFrame(frame);
}
install();
showScreen();
if (!saved) reveal('moon');
else {
  if (!has('return')) reveal('return');
  beginGame();
  welcome();
  if(h.watchPending && s.tours===WATCH_TOUR)receipts.push({watch:true});
  reportResets();
  checkpoint();
}
requestAnimationFrame(frame);
}
