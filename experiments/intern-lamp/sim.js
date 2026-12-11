// Time is supplied in seconds. All player actions, including tool releases, go through act().
export const VERSION = '0.3.0';
export const SITES = ['steps', 'kiln', 'quay'];
export const METHODS = ['still', 'draft'];
export const FAULTS = ['gust', 'crack', 'dry'];
export const STAMPS = ['hood', 'brace', 'feed'];
export const WATCH = 11, WATCHES = 6, PROOF = 5.4, EXPOSURE = 3, LEG = 1.2;
export const SETTLE = .85, PROMOTION = 2.8, STREET_GOAL = 9;
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const mean = a => a.reduce((sum, n) => sum + n, 0) / a.length;
const wave = n => 1 - Math.abs(1 - ((n % 2) + 2) % 2);
export const grade = error => clamp(1 - Math.abs(error) * 2.5);

function noise(seed, index) {
  let x = (seed + Math.imul(0x9e3779b9, index + 1)) >>> 0;
  x = Math.imul(x ^ x >>> 16, 0x21f0aaad);
  x = Math.imul(x ^ x >>> 15, 0x735a2d97);
  return ((x ^ x >>> 15) >>> 0) / 4294967296;
}
export function task(seed, serial, exam = false) {
  const d = [0, 1, 2].map(i => noise(seed, serial * 3 + i));
  return exam ? [.77 + d[0] * .1, .14 + d[1] * .1, .37 + d[2] * .22]
    : [.23 + .47 * d[0], .32 + .39 * d[1], .3 + d[2] * .39];
}
export function fresh(seed = 2971) {
  return { version: VERSION, seed: seed >>> 0, stage: 'cover', time: 0, light: 0, produced: 0,
    serial: 0, round: 0, pieces: 0, best: 0, book: [], last: null, craft: null, hold: null,
    method: 'still', pupil: null, proof: null, signed: 0, hired: false,
    route: [], trip: null, trips: 0, lastRoute: [0, 1], delivered: [0, 0, 0],
    streetLights: [0,0,0], promotion: null, feedback: null, misses: 0,
    focus: null, tool: null, rules: [], faults: [], handDone: false, ruleDone: false,
    signal: [], ships: 0, response: null, storm: null, result: null };
}
function make(s, method) {
  s.stage = 'bench'; s.method = method; s.hold = null; s.feedback = null; s.misses = 0;
  const blank = task(s.seed, s.serial++);
  s.craft = { blank, target: recipe(blank, method), values: [], since: s.time, started: s.time };
}
function recipe(blank, method) {
  const [wick, oil, spark] = blank;
  return method === 'draft' ? [wick - .14, oil, spark] : [wick, oil + .13, spark];
}
export function instrument(s) {
  if (s.stage === 'storm' && s.storm.phase === 'craft') {
    const {step, remaining} = relightInfo(s);
    if (step === 0) return s.hold?.v ?? .13;
    return wave(step === 1 ? (s.time-(s.hold?.at ?? s.time))/3.4 : (5-remaining)/2.65);
  }
  const c = s.craft;
  if (s.stage === 'detail' && s.tool === 'hand' && s.focus === 2)
    return wave((s.time - (s.hold?.at ?? s.time)) / 3.4);
  if (!c) return 0;
  if (!c.values.length) return s.hold?.v ?? (s.response==='retry'?s.feedback?.value:undefined) ?? .13;
  if (c.values.length === 1) return wave(Math.max(0,s.time - Math.max(c.since+SETTLE,s.hold?.at ?? s.time)) / 3.4);
  return wave(Math.max(0,s.time - c.since - SETTLE) / 2.65);
}
function lamp(s, value) {
  const c = s.craft;
  c.values.push(value); c.since = s.time;
  if (c.values.length < 3) return;
  const errors = c.values.map((v, i) => v - c.target[i]);
  const record = { id: s.serial, method: s.method, blank: [...c.blank], target: [...c.target], values: [...c.values], errors,
    q: Math.round(100 * mean(errors.map(grade))), seconds: s.time - c.started };
  s.last = record; s.best = Math.max(s.best, record.q);
  s.book.push(record); s.pieces++; s.stage = 'print';
}
export function teachingPlates(s, method) {
  const matches = s.book.filter(p => p.method === method);
  const latest = matches.at(-1);
  if (!latest) return [];
  const best = matches.reduce((a,b) => b.q >= a.q ? b : a);
  return best === latest ? [best] : [best,latest];
}
export function model(s, method, plateId) {
  const choices = teachingPlates(s, method);
  const selected = plateId === undefined ? choices.at(-1) : choices.find(p => p.id === plateId);
  if (!selected) return null;
  const other = s.book.filter(p => p.method === method && p.id !== selected.id)
    .sort((a,b) => b.q-a.q || b.id-a.id)[0];
  const plates = other ? [selected,other] : [selected];
  const errors = plates[0].errors.map((a, i) => plates.length === 1 ? a : .75 * a + .25 * plates[1].errors[i]);
  // The offset is the player's habitual cut, fill and timing relative to each mark.
  const q = Math.round(100 * mean(errors.map(grade)));
  const flaw = errors.map(Math.abs).indexOf(Math.max(...errors.map(Math.abs)));
  const amounts = p => [clamp((p.blank[0] - p.values[0]) / .14), clamp((p.values[1] - p.blank[1]) / .13)];
  const habits = amounts(plates[0]).map((v,i) => plates.length === 1 ? v : .75*v + .25*amounts(plates[1])[i]);
  return { method, errors, q, flaw, habits, plates: plates.map(p => p.id), example: plates[0] };
}
export function copyPlate(pupil,target) {
  const values=target.map((v,i)=>clamp(v+pupil.errors[i]));
  return {values,q:Math.round(mean(values.map((v,i)=>grade(v-target[i])))*100)};
}
function audition(s, method, plateId) {
  const pupil = model(s, method, plateId);
  if (!pupil) return false;
  s.pupil = pupil; s.stage = 'proof';
  const target = recipe(task(s.seed, s.round + 100, true), method);
  const {values,q}=copyPlate(pupil,target);
  s.feedback = null;
  s.proof = { target, values, q, elapsed: 0, pass: q >= 48, complete: false, test: null,
    load: {draft:0,still:0}, samples: { draft: 0, still: 0 } };
  return true;
}
export function supply(s, route = s.lastRoute) {
  if (!s.pupil || !route.length) return { request: 0, built: 0, received: [0, 0, 0] };
  const request = route.length === 1 ? 3 : 5;
  const q = s.pupil.q / 100;
  const built = Math.min(request, Math.max(1, Math.floor((1 + q * 4.4) - Math.abs(s.pupil.errors[1]) * 4)));
  const received = [0, 0, 0];
  // A direct run loads the whole cart for one landing. A circuit reserves the first two for its first stop.
  received[route[0]] = route.length === 1 ? built : Math.min(2, built);
  if (route.length === 2) received[route[1]] = Math.max(0, built - 2);
  return { request, built, received };
}
export const demand = (s, trip = s.trips) => [[3, 0, 0], [0, 2, 3], [2, 0, 3]][trip % 3];
export const deliveryScore = (need, received) => received.reduce((n, v, i) => n + Math.min(need[i], v), 0);
export const streetCount = s => s.streetLights.reduce((n,v) => n+v,0);
export function baseRate(s) { return s.hired ? (.25 + s.pupil.q / 100) * supply(s).built / 3 : 0; }
export function earn(s, seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0 || !s.hired || s.stage === 'street') return;
  produce(s, seconds);
}
function produce(s, seconds) {
  s.light += baseRate(s) * seconds;
  s.produced += supply(s).built * seconds / 5;
}
function coast(s) {
  s.stage = 'coast'; s.focus = null; s.tool = null; s.trip = null; s.hold = null;
  s.faults = FAULTS.map(kind => ({ kind, handled: false, hand: false }));
}
export const repairMark = [ .31, .69, .57 ];
export const bands = misses => ({hit:.085, near:misses >= 3 ? .85 : misses ? .36 : .24});
function releaseTool(s,value,target,step,validStroke) {
  const distance = Math.abs(value-target), band=bands(s.misses);
  const verdict = !validStroke ? 'miss' : distance <= band.hit ? 'hit' : distance <= band.near ? 'near' : 'miss';
  s.feedback = {verdict,value,target,step,at:s.time};
  s.misses = verdict === 'miss' ? s.misses+1 : 0;
  return verdict;
}
// One windward district, three landings. Fluttering glass and a fluttering wick look alike to a rule.
export function ruleEffect(s, kind) {
  if (kind === 'dry') return s.rules.includes('feed') ? 1 : 0;
  const stamp = s.rules.findLast(r => r !== 'feed');
  if (!stamp) return 0;
  return (kind === 'crack') === (stamp === 'brace') ? 1 : -1;
}
export function exceptionLevel(s, i, watch = 0) {
  const f = s.faults[i];
  if (f.hand && watch < handWatches(f,i)) return 2;
  return 1 + ruleEffect(s, f.kind);
}
function handWatches(f,i) {
  return Math.max(1,[1,6,3][i] - Number(f.fit === 'near'));
}
export const tended = (s,i) => exceptionLevel(s,i) === 2;
export const wardRule = s => s.faults.some(f => ruleEffect(s,f.kind) > 0);
function refreshWard(s) {
  // Keep the existing save fields in step with the ward after a stamp is moved or lifted.
  s.ruleDone=wardRule(s);
  s.faults.forEach((f,i)=>{f.handled=tended(s,i);});
}
export const ready = s => s.handDone && wardRule(s) && s.ships > 0 && s.faults.every((_,i) => tended(s,i));
export function pattern(s) {
  const bit = noise(s.seed, 70 + s.ships) > .5 ? 1 : 0;
  return [bit, 1 - bit, s.ships % 2 === 0 ? 1 - bit : bit];
}
function resolveFault(s, hand, stamp = null) {
  const f = s.faults[s.focus];
  if (hand) {
    f.hand = true; f.fit = s.feedback.verdict; f.value=s.feedback.value;
    f.quality=Math.round(100*grade(f.value-repairMark[s.focus]));s.handDone = true;
  }
  const matches = (stamp === 'feed') === (f.kind === 'dry');
  const effect = matches ? ruleEffect(s, f.kind) : 0;
  refreshWard(s);
  if (hand) s.response = 'mended';
  else if (!effect) s.response = 'unmatched';
  else if (effect > 0) s.response = 'sealed';
  else s.response = f.hand ? 'protected' : 'misfire';
  s.tool = null; s.hold = null;
}
// Coast view before the watch orders arrive.
export function windows(s, watch = s.storm?.watch ?? 0) {
  if(s.stage==='end')return s.result.grid;
  if (s.stage === 'storm') return s.storm.phase === 'report' ? s.storm.final : watchGrid(s,watch,s.storm);
  const { errors, q, habits } = s.pupil;
  const stores = supply(s).received;
  const out = [];
  for (let i = 0; i < 12; i++) {
    const site = Math.floor(i / 4), n = i % 4;
    const weather = (site + n + Math.floor(watch / 2)) % 2 === 0 ? 'draft' : 'still';
    const skill = weather === 'draft' ? 1 - Math.abs(errors[0]) * 2.5 : 1 - Math.abs(errors[1]) * 2.5;
    const lesson = .43 * skill + .25 * q / 100 + (.40 * habits[weather === 'draft' ? 0 : 1] - .08);
    const bar = .69 + noise(s.seed, 400 + i + watch * 17) * .16;
    let reason = lesson >= bar ? weather : 'out';
    if (reason === 'out' && n === 0 && stores[site] >= 2) reason = 'cart';
    if (n === 3 && s.faults.length) {
      const e = exceptionLevel(s, site, watch);
      if (e < 2) reason = 'out';
      else reason = s.faults[site].hand && watch < handWatches(s.faults[site],site) ? 'hand' : 'rule';
    }
    if ((n === 1 || n === 2) && s.faults.length && exceptionLevel(s,site,watch) === 0) reason = 'out';
    if (reason==='out' && site===0 && watch===0 && n===2 && s.faults[0]?.fit==='hit') reason='hand';
    if (reason === 'out' && n === 1 && site < s.ships && watch === site + 2) reason = 'ship';
    out.push(reason);
  }
  return out;
}
export const lit = grid => grid.filter(x => x !== 'out').length;
// Each almanac row lists the hazards at Steps, Kiln and Quay, then the
// boards each landing needs for all four windows. Two boards fit on the tender.
const ALMANAC = [
  [['draft','still','swell'], [3,2,1]],
  [['swell','draft','still'], [3,1,2]],
  [['still','swell','draft'], [1,2,3]],
  [['draft','swell','still'], [2,1,3]],
  [['still','swell','draft'], [3,2,1]],
  [['swell','still','draft'], [2,3,1]]
];
export const CARGO = {draft:'wick',still:'oil',swell:'glass'};
export const BOARD_LIMIT = 2;
const siteId = id => Number.isInteger(id) && id >= 0 && id < 3;
export function forecast(s, watch = s.storm.watch) {
  const [hazards,costs] = ALMANAC[watch];
  return hazards.map((hazard,i) => {
    const j = hazard === 'draft' ? 0 : 1;
    const habit = s.pupil.habits[j] * grade(s.pupil.errors[j]);
    // Wren has two lamps. The actual cut or fill on the teaching plates decides how many last.
    const wren = hazard === 'swell' ? 0 : Math.min(2,Math.round(habit*5));
    return {hazard,cargo:CARGO[hazard],cost:costs[i],wren};
  });
}
export function relightInfo(s) {
  const z=s.storm, step=z.watch===1 ? 1 : z.watch===4 ? 0 : null;
  if(step===null)return null;
  const site=ALMANAC[z.watch][0].indexOf('swell');
  return {site,step,target:task(s.seed,220+z.watch)[step],remaining:z.remaining};
}
export function watchGrid(s,watch,plan) {
  const grid=[];
  for(const [site,f] of forecast(s,watch).entries()){
    const boards=plan.boards[site];
    const shutter=Math.min(4, Math.floor(4*(boards/f.cost)**2));
    const cart=plan.cart===site && plan.cargo===f.cargo ? Math.min(4,supply(s,[site]).built+1) : 0;
    const local=exceptionLevel(s,site,watch);
    for(let n=0;n<4;n++){
      let reason=n<f.wren ? f.hazard : n<cart ? 'cart' : n<shutter ? 'shutter' : 'out';
      if(n===3 && reason!=='out'){
        if(local<2)reason='out';
        else if(reason!==f.hazard)reason=s.faults[site].hand && watch<handWatches(s.faults[site],site) ? 'hand' : 'rule';
      }
      if(reason==='out' && site<s.ships && watch===site+2 && n===2)reason='ship';
      if(f.hazard==='swell' && (watch===1 || watch===4) && n===3)
        reason=plan.fit==='hit' ? 'relit' : 'out';
      grid.push(reason);
    }
  }
  return grid;
}
export const nightGrade = score => score>=83 ? 'beacon' : score>=45 ? 'harbor' : 'lost';
function newOrders(z) {
  Object.assign(z,{phase:'plan',cart:null,cargo:null,boards:[0,0,0],fit:null,remaining:5});
}
export function beginNight(s) {
  s.stage='storm'; s.focus=null; s.tool=null; s.hold=null; s.result=null; s.feedback=null;
  s.storm={watch:0,log:[],final:[],lampSeconds:0,byReason:{}};
  newOrders(s.storm);
}
function commitWatch(s) {
  const z=s.storm;
  z.final=watchGrid(s,z.watch,z);
  const seconds=lit(z.final)*WATCH;
  z.lampSeconds+=seconds;
  for(const why of z.final)if(why!=='out')z.byReason[why]=(z.byReason[why]??0)+WATCH;
  z.log.push({watch:z.watch,grid:[...z.final],seconds});
  z.phase='report';
}
function nightAction(s,type,id) {
  const z=s.storm;
  if(type==='bell' && z.phase==='report'){
    if(++z.watch===WATCHES){
      s.stage='end';s.result={score:Math.round(100*z.lampSeconds/(12*WATCHES*WATCH)),grid:z.final,reasons:z.byReason};
    }else newOrders(z);
    return true;
  }
  if(z.phase!=='plan')return false;
  if(type==='cargo' && Object.values(CARGO).includes(id)){z.cargo=id;return true;}
  if(type==='cart' && siteId(id)){z.cart=id;return true;}
  if(type==='shutter' && siteId(id)){
    const used=z.boards.reduce((a,b)=>a+b,0);
    if(used<BOARD_LIMIT && z.boards[id]<forecast(s)[id].cost)z.boards[id]++;
    else if(z.boards[id])z.boards[id]=0;
    else return false;
    return true;
  }
  if(type==='relight' && relightInfo(s) && z.fit===null){
    z.phase='craft';s.hold=null;s.misses=0;s.feedback=null;return true;
  }
  if(type==='commit'){commitWatch(s);return true;}
  return false;
}
export function advance(s, seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  earn(s, seconds); s.time += seconds;
  if (s.promotion) {
    const used=Math.min(seconds,PROMOTION-s.promotion.elapsed);
    s.promotion.elapsed+=used; seconds-=used;
    if(s.promotion.elapsed>=PROMOTION)s.promotion=null;
    if(seconds<=0)return;
  }
  if (s.stage === 'proof') {
    const p = s.proof;
    if (p.test) p.samples[p.test] = Math.min(p.load[p.test]*EXPOSURE/2, p.samples[p.test] + seconds);
    p.elapsed = Math.min(PROOF, p.elapsed + seconds);
    if (!p.complete && p.elapsed >= PROOF && METHODS.every(m => p.samples[m] >= EXPOSURE)) { s.proof.complete = true; return { type: 'audition', pass: s.proof.pass }; }
  }
  if (s.stage === 'street' && s.trip) {
    produce(s, Math.min(seconds,LEG-s.trip.elapsed));
    s.trip.elapsed = Math.min(LEG, s.trip.elapsed + seconds);
    if (s.trip.elapsed >= LEG) {
      const { received } = supply(s, s.trip.route);
      const before=streetCount(s);
      s.streetLights = s.streetLights.map((n,i)=>Math.min(3,n+received[i]));
      s.lastLit=streetCount(s)-before;
      s.delivered = received; s.lastDemand = demand(s); s.trips++; s.trip = null;
      s.response = 'delivered';
    }
  }
  if (s.stage === 'storm' && s.storm.phase === 'craft') {
    const z=s.storm;
    z.remaining=Math.max(0,z.remaining-seconds);
    if(z.remaining===0){z.fit='miss';z.phase='plan';s.hold=null;}
  }
}
export function act(s, a) {
  const { type, id, v } = a;
  if (type === 'start' && s.stage === 'cover') { make(s, 'still'); return true; }
  if (type === 'cancel') { s.hold = null; return true; }
  if(s.promotion) {
    if(type!=='skipPromotion')return false;
    s.promotion=null;return true;
  }
  if (type === 'down' || type === 'move' || type === 'up') {
    if (!Number.isFinite(v) || v < 0 || v > 1) return false;
    const bench = s.stage === 'bench', repair = s.stage === 'detail' && s.tool === 'hand';
    const relight=s.stage==='storm' && s.storm.phase==='craft' ? relightInfo(s) : null;
    if (!bench && !repair && !relight) return false;
    if (type === 'down') { s.hold = { at: s.time, start: v, v }; return true; }
    if (!s.hold) return false;
    s.hold.v = v;
    if (type === 'move') return true;
    const step = relight ? relight.step : bench ? s.craft.values.length : s.focus === 2 ? 1 : 0;
    const value = step === 0 ? v : instrument(s);
    const stroke = Math.abs(v - s.hold.start);
    s.hold = null;
    // Browser input supplies CSS travel; other callers use the 276-unit bench ruler.
    if(step===0 && (bench || relight) && (a.travel ?? stroke*276)<8)return false;
    const swipe = step!==2 || stroke >= (s.misses>=3 ? .045 : .12);
    const result=releaseTool(s,value,relight?relight.target:bench?s.craft.target[step]:repairMark[s.focus],step,swipe);
    if (!swipe) { s.response = 'swipe'; return false; }
    if(relight){s.storm.fit=result;s.storm.phase='plan';return true;}
    if (bench) {
      if (step===0 && result==='miss') { s.response='retry';return true; }
      if (step>0 && s.time<s.craft.since+SETTLE) {s.response='waitMark';return true;}
      lamp(s, value); s.response = 'stroke'; s.misses=0;
    }
    else if (result!=='miss') resolveFault(s, true);
    else { s.response = 'retry'; }
    return true;
  }
  if (s.stage === 'proof' && !s.proof.complete && type==='speed' && s.proof.elapsed<PROOF) {
    s.proof.elapsed=Math.min(PROOF,s.proof.elapsed+PROOF/3);return true;
  }
  if (s.stage === 'proof' && !s.proof.complete && type === 'test' && METHODS.includes(id) && s.proof.elapsed >= PROOF) {
    const p=s.proof;
    if(p.samples[id]>=EXPOSURE)return false;
    p.test=id;
    if(p.load[id]<2) p.load[id]++;
    else p.samples[id]=EXPOSURE;
    return true;
  }
  if (s.stage === 'print' || (s.stage === 'proof' && s.proof.complete)) {
    if (type === 'make' && METHODS.includes(id)) { make(s, id); return true; }
    if (type === 'teach' && s.pieces >= 2) {
      const plate = s.book.find(p => p.id === id);
      return plate ? audition(s, plate.method, plate.id) : METHODS.includes(id) && audition(s,id);
    }
  }
  if (s.stage === 'proof' && s.proof.complete && s.proof.pass && type === 'sign') {
    s.signed++; s.round++;
    if (s.signed === 3) { s.hired = true; s.stage = 'street'; s.response = null; s.promotion={elapsed:0}; }
    else { s.pieces = 0; make(s, s.round === 1 ? 'draft' : 'still'); }
    return true;
  }
  if (s.stage === 'street') {
    if (type === 'stop' && SITES[id] && Number.isInteger(id)) {
      if (s.route.includes(id)) { s.route = s.route.slice(0, s.route.indexOf(id) + 1); }
      else s.route = [...(s.route.length >= 2 ? [] : s.route), id];
      return true;
    }
    if (type === 'clear') { s.route = []; return true; }
    if (type === 'dispatch' && s.route.length && !s.trip) {
      s.lastRoute = [...s.route]; s.trip = { route: s.route, elapsed: 0 }; s.route = []; s.response = null; return true;
    }
    if (type === 'checkpoint' && streetCount(s)>=STREET_GOAL && !s.trip) { coast(s); s.promotion={elapsed:0}; return true; }
  }
  if (s.stage === 'coast') {
    if (type === 'visit' && Number.isInteger(id) && id >= 0 && id <= 3) {
      s.focus = id; s.stage = id === 3 ? 'ship' : 'detail'; s.tool = null; s.response = null; s.feedback=null; s.misses=0; return true;
    }
    if (type === 'night' && ready(s)) { beginNight(s); s.promotion={elapsed:0}; return true; }
  }
  if (['ship', 'detail'].includes(s.stage) && type === 'back') {
    s.stage = 'coast'; s.focus = null; s.tool = null; s.hold = null; s.response = null; return true;
  }
  if (s.stage === 'detail') {
    if (type === 'tool' && ['hand','rule'].includes(id)) { s.tool = id; s.response = null; s.hold = null; return true; }
    if (type === 'lift' && s.tool === 'rule' && s.rules.includes(id)) {
      s.rules = s.rules.filter(r => r !== id); refreshWard(s); s.response = 'lifted'; return true;
    }
    if (type === 'stamp' && s.tool === 'rule' && STAMPS.includes(id)) {
      if (!s.rules.includes(id) && s.rules.length === 2) return false;
      s.rules = [...s.rules.filter(r => r !== id), id];
      resolveFault(s, false, id); return true;
    }
  }
  if (s.stage === 'ship' && type === 'flash' && [0, 1].includes(id) && s.ships < 3) {
    const p = pattern(s);
    s.signal.push(id); s.response = null;
    if (s.signal.at(-1) !== p[s.signal.length - 1]) { s.signal = []; s.response = 'signalRetry'; s.misses++; }
    else if (s.signal.length === 3) { s.ships++; s.light = Math.max(0, s.light - 1); s.signal = []; s.response = 'moored';s.misses=0; }
    return true;
  }
  if(s.stage==='storm')return nightAction(s,type,id);
  if(s.stage==='end' && type==='retryNight'){beginNight(s);return true;}
  return false;
}

// A run contains only JSON data. Interrupted gestures restart at the same unfinished stroke.
export function restore(raw) {
  if (!raw || !['0.1.0','0.2.0',VERSION].includes(raw.version) || !Number.isInteger(raw.seed)) return null;
  const phases = ['cover','bench','print','proof','street','coast','detail','ship','storm','end'];
  const triple = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  const plate = p => p && METHODS.includes(p.method) && triple(p.values) && triple(p.target) && triple(p.blank) && triple(p.errors);
  if (!phases.includes(raw.stage) || !Number.isFinite(raw.time) || !Number.isFinite(raw.light) ||
      !Number.isFinite(raw.produced) || !Array.isArray(raw.book) || !raw.book.every(plate) ||
      !Array.isArray(raw.route) || !Array.isArray(raw.lastRoute) || !Array.isArray(raw.rules) || !Array.isArray(raw.faults)) return null;
  if (raw.stage !== 'cover' && (!raw.craft || !triple(raw.craft.target) || !Array.isArray(raw.craft.values))) return null;
  if (raw.stage === 'print' && !plate(raw.last)) return null;
  if ((raw.hired || raw.stage === 'proof') && (!plate(raw.pupil?.example) || !triple(raw.pupil.errors) ||
      !Array.isArray(raw.pupil.habits) || !Array.isArray(raw.pupil.plates) || !triple(raw.proof?.values) || !raw.proof.samples)) return null;
  if (['coast','detail','ship','storm','end'].includes(raw.stage) && (raw.faults.length !== 3 || !raw.hired)) return null;
  if (!raw.faults.every((f,i)=>f && f.kind===FAULTS[i]))return null;
  if (raw.stage === 'detail' && ![0,1,2].includes(raw.focus)) return null;
  if (['storm','end'].includes(raw.stage) && (!raw.storm || !Array.isArray(raw.storm.log))) return null;
  if (raw.stage === 'end' && raw.result?.grid?.length !== 12) return null;
  const s={...fresh(raw.seed),...structuredClone(raw),version:VERSION,hold:null};
  if(s.faults.length)refreshWard(s);
  if(raw.version==='0.1.0'){
    s.streetLights=s.delivered.map(v=>Math.min(3,v));
    if(s.proof){
      s.proof.elapsed=Math.min(PROOF,s.proof.elapsed*PROOF/12);
      s.proof.load={draft:0,still:0};
      for(const m of METHODS){
        s.proof.samples[m]=Math.min(EXPOSURE,s.proof.samples[m]*EXPOSURE/4);
        if(s.proof.samples[m] || s.proof.test===m)s.proof.load[m]=2;
      }
    }
    if(s.trip)s.trip.elapsed=s.trip.elapsed*LEG/12;
  }
  if(raw.version==='0.2.0' && s.trip)s.trip.elapsed*=LEG/5;
  if(s.stage==='storm'){
    const z=s.storm;
    if(!Number.isInteger(z.watch)||z.watch<0||z.watch>=WATCHES||
        !Number.isFinite(z.lampSeconds)||!z.byReason||typeof z.byReason!=='object')return null;
    if(raw.version!==VERSION){
      const old=z;
      beginNight(s);
      Object.assign(s.storm,{watch:old.watch,log:old.log,byReason:old.byReason,lampSeconds:old.lampSeconds});
    }else{
      if(!['plan','report','craft'].includes(z.phase)||!triple(z.boards)||
          !z.boards.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=ALMANAC[z.watch][1][i])||
          z.boards.reduce((a,b)=>a+b)>BOARD_LIMIT||![null,'hit','near','miss'].includes(z.fit)||
          !(z.cart===null||siteId(z.cart))||!(z.cargo===null||Object.values(CARGO).includes(z.cargo))||
          !Number.isFinite(z.remaining)||z.remaining<0||z.remaining>5||
          (z.phase==='craft'&&!relightInfo(s))||(z.phase==='report'&&z.final?.length!==12))return null;
    }
  }
  return s;
}
