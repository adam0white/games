import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fresh, act, advance, earn, METHODS, SITES, supply, demand, deliveryScore,
  windows, lit, pattern, exceptionLevel, repairMark, PROOF, EXPOSURE, LEG, WATCH, SETTLE, PROMOTION, streetCount, STREET_GOAL, forecast, watchGrid, relightInfo, BOARD_LIMIT, ready } from './sim.js';

const copy = structuredClone;
const fmt = s => Math.floor(s / 60) + 'm ' + String(Math.round(s % 60)).padStart(2, '0') + 's';

// A fresh player inspects each plate, draws all three commissions, retakes a proof once
// and replies to all three incoming hulls. The direct player skips those optional tasks.
// Reading/locating time is explicit. Tool values come from pointer positions and elapsed time.
export function play({ accuracy = .95, method = 'draft', pourBias = 0, direct = false, seed = 2971, fixedCrew = false, firstVisit=false } = {}) {
  const s = fresh(seed), timeline = {}, stamps = [], strokes = [];
  const read = direct ? .45 : 2.3;
  let gap = 0, longest = 0, checkpoint, preNight;
  const board={coast:[],storm:[]};
  function wait(t) {
    while (t > 1e-7) {
      const dt = Math.min(.2, t);
      if (s.hired && s.stage !== 'end') {
        gap = worthwhile(s) ? 0 : gap + dt;
        longest = Math.max(gap, longest);
      }
      advance(s, dt); t -= dt;
    }
  }
  function send(type, id) {
    const before=s.stage,ships=s.ships,flags=s.signal.length;
    const orders=before==='storm' ? lit(watchGrid(s,s.storm.watch,s.storm)) : null;
    assert.ok(act(s, typeof type === 'object' ? type : { type, id }), 'input rejected: ' + JSON.stringify([s.stage, type, id]));
    if((before==='detail' && ((type.type==='up' && s.response==='mended') || (type==='stamp' && s.response==='sealed'))) ||
       (before==='ship' && type==='flash' && (s.ships>ships || s.signal.length>flags)))board.coast.push(s.time);
    if(before==='storm' && ['cargo','cart','shutter'].includes(type) && lit(watchGrid(s,s.storm.watch,s.storm))>orders)board.storm.push(s.time);
    if(before==='storm' && type.type==='up' && s.storm.fit==='hit')board.storm.push(s.time);
  }
  const point = (type, v) => send({ type, v });
  function press(type, id) { wait(read); send(type, id); }
  function completeLamp(quality) {
    const offset = (1 - quality) / 2.5;
    const targets = s.craft.target;
    wait(direct ? .18 : .85); point('down', .08); wait(.65);
    point('move', targets[0] + offset); point('up', targets[0] + offset);
    wait(SETTLE); point('down', .45);
    wait(3.4 * Math.max(.01, targets[1] - offset + pourBias)); point('up', .45);
    const desired = targets[2] + offset;
    // Read the striker on one return stroke; a player who knows it catches the outward stroke.
    const release = (direct ? desired : 2 - desired) * 2.65;
    wait(SETTLE + release - .3); point('down', .21); wait(.3); point('up', .66);
    strokes.push(s.last.seconds);
  }
  function examine(lesson) {
    press('teach', lesson);
    if(direct){while(s.proof.elapsed<PROOF)press('speed');}else wait(PROOF+.01);
    for (const condition of METHODS) {
      press('test',condition);wait(EXPOSURE/2);
      press('test',condition);wait(EXPOSURE/2+.01);
    }
  }
  send('start');
  for (let round = 0; round < 3; round++) {
    const lesson = round === 0 ? 'still' : round === 1 ? 'draft' : method;
    // The third pair is the player's selected coast lesson.
    completeLamp(accuracy);
    press('make', lesson); completeLamp(accuracy);
    if (!direct && round > 0) { press('make', lesson); completeLamp(Math.min(.99, accuracy + .015)); }
    examine(lesson);
    if (!direct && round === 0) {
      press('make', lesson); completeLamp(Math.min(.99, accuracy + .025));
      examine(lesson);
    }
    press('sign');
  }
  timeline.handoff = s.time;
  function promotion(){if(direct)send('skipPromotion');else wait(PROMOTION);}
  promotion();
  for (let leg=0;streetCount(s)<STREET_GOAL;leg++) {
    assert.ok(leg<12,'cart must light all nine windows');
    const remaining=SITES.map((_,i)=>i).filter(i=>s.streetLights[i]<3);
    const order=remaining.filter(i=>demand(s)[i]);
    const stops=direct||!order.length?remaining.slice(0,1):order.slice(0,2);
    for (const id of stops) press('stop', id);
    press('dispatch'); wait(LEG + .01);
  }
  const finalDelivery={route:[...s.lastRoute],light:s.light};
  press('checkpoint'); timeline.coast = s.time;promotion(); checkpoint = copy(s);
  for (const id of [1, 0, 2]) {
    press('visit', id);
    if(id===0&&!direct){
      press('tool','hand');
      if(firstVisit){
        point('down',.1);wait(.8);point('up',.93);
        assert.equal(s.feedback.verdict,'miss');wait(read);
      }
      const fit=repairMark[id]+(firstVisit?.14:0);
      point('down',.1);wait(.8);point('move',fit);point('up',fit);
      assert.equal(s.feedback.verdict,firstVisit?'near':'hit');
    }
    if (id === 0 || (id === 2 && !direct)) {
      press('tool', 'rule'); press('stamp', id === 0 ? 'hood' : 'feed');
    } else {
      press('tool', 'hand'); point('down', .1);
      wait(id === 2 ? 3.4 * repairMark[id] : 1); point('up', id === 2 ? .1 : repairMark[id]);
    }
    press('back');
  }
  press('visit', 3);
  for (let i = 0; i < (direct ? 1 : 3); i++) {
    const code = pattern(s);
    if(firstVisit && i===0)press('flash',1-code[0]);
    for (const bit of code) press('flash', bit);
  }
  press('back'); assert.ok(ready(s));
  press('night'); timeline.night = s.time;promotion(); preNight = copy(s);
  while(s.stage==='storm'){
    const z=s.storm,w=z.watch;
    const plan=fixedCrew ? {cart:w%3,cargo:'glass',boards:[0,0,0]} : bestPlan(s,w);
    // Loading changes no window until a destination is selected. A correct dispatch and
    // a well-placed shutter each count once, when their first window actually changes.
    press('cargo',plan.cargo);press('cart',plan.cart);
    for(const [i,n] of plan.boards.entries())for(let j=0;j<n;j++)press('shutter',i);
    if(relightInfo(s) && !fixedCrew){
      press('relight');const {step,target}=relightInfo(s);
      wait(.65);point('down',.05);
      wait(step===1?3.4*target:.4);point('up',step===1?.05:target);
    }
    press('commit');press('bell');stamps.push(z.log.at(-1).grid);
  }
  return { s, checkpoint, preNight, timeline, stamps, longest, strokes, board, finalDelivery };
}

// Clone and exercise real inputs on the measured post-handoff path. A changed destination
// must change actual orders, projected supplies, work at a fault, signal, or scored windows.
export function worthwhile(s) {
  if (s.stage === 'street') {
    const placements = SITES.map((_, id) => {
      const b = copy(s); act(b, { type: 'stop', id }); return supply(b, b.route).received.join(',');
    });
    return new Set(placements).size > 1;
  }
  if (['coast','detail','ship'].includes(s.stage)) {
    const coast = copy(s);
    if (coast.stage !== 'coast') act(coast,{type:'back'});
    if (ready(coast)) return act(coast,{type:'night'});
    // Entering a location only counts if a legal local action affects a future lamp or a ship.
    const potential = t => [0,2,4].flatMap(w => windows(t, w)).join(',');
    const before = potential(coast);
    for (const [i] of SITES.entries()) {
      const test = copy(coast);
      act(test,{type:'visit',id:i}); act(test,{type:'tool',id:'hand'});
      act(test,{type:'down',v:.12}); advance(test, i === 2 ? repairMark[i]*3.4 : .1);
      act(test,{type:'up',v:i===2?.12:repairMark[i]});
      if (potential(test) !== before || ready(test) !== ready(coast)) return true;
      for(const id of ['hood','brace','feed']){
        const stamp = copy(coast); act(stamp,{type:'visit',id:i}); act(stamp,{type:'tool',id:'rule'});
        if(act(stamp,{type:'stamp',id}) && potential(stamp)!==before)return true;
      }
    }
    if (!act(coast,{type:'visit',id:3})) return false;
    const oldShips=coast.ships, code=pattern(coast);
    for(const id of code.slice(coast.signal.length)) act(coast,{type:'flash',id});
    return coast.ships>oldShips;
  }
  if(s.stage==='storm'){
    const z=s.storm;
    if(z.phase==='report')return act(copy(s),{type:'bell'});
    if(z.phase==='craft'){
      const trial=copy(s),{step,target}=relightInfo(trial);
      if(step===1 && target*3.4>=z.remaining)return false;
      act(trial,{type:'down',v:.01});
      if(step===1)advance(trial,target*3.4);
      act(trial,{type:'up',v:step===1?.01:target});
      return trial.storm.fit==='hit';
    }
    const fronts=forecast(s);
    const grids=fronts.map((f,i)=>{
      const trial=copy(s);
      if(!act(trial,{type:'cargo',id:f.cargo})||!act(trial,{type:'cart',id:i}))return '';
      return windows(trial,z.watch).join(',');
    });
    return new Set(grids).size>1;
  }
  return false;
}

function plans(s,w) {
  const list=[],fronts=forecast(s,w);
  for(const cart of [null,0,1,2]){
    const loads=cart===null ? [null] : ['wick','oil','glass'];
    for(const cargo of loads){
      for(let a=0;a<=BOARD_LIMIT;a++)for(let b=0;b<=BOARD_LIMIT-a;b++){
        for(let c=0;c<=BOARD_LIMIT-a-b;c++){
          const boards=[a,b,c];
          if(boards.some((n,i)=>n>fronts[i].cost))continue;
          const p={cart,cargo,boards,fit:'hit'};
          list.push({...p,n:lit(watchGrid(s,w,p))});
        }
      }
    }
  }
  return list;
}
function bestPlan(s,w) {
  return plans(s,w).sort((a,b)=>b.n-a.n || a.boards.reduce((x,y)=>x+y)-b.boards.reduce((x,y)=>x+y))[0];
}
const fmtPlan=p=>SITES[p.cart]+' '+p.cargo+' / '+p.boards.flatMap((n,i)=>n?[SITES[i]+'×'+n]:[]).join('+');
function committedCount(preNight,w,plan) {
  const s=copy(preNight);
  const press=(type,id)=>assert.ok(act(s,{type,id}),type);
  while(s.storm.watch<w){press('commit');press('bell');}
  press('cargo',plan.cargo);press('cart',plan.cart);
  for(const [i,n] of plan.boards.entries())for(let j=0;j<n;j++)press('shutter',i);
  if(relightInfo(s)){
    press('relight');
    const {step,target}=relightInfo(s);
    act(s,{type:'down',v:.04});if(step===1)advance(s,3.4*target);
    assert.ok(act(s,{type:'up',v:step===1?.04:target}));
  }
  press('commit');
  return lit(s.storm.final);
}
function tapNight(preNight,seed) {
  const s=copy(preNight);
  let x=seed>>>0;
  const pick=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.floor(x/4294967296*3);};
  while(s.stage==='storm'){
    act(s,{type:'cargo',id:['glass','wick','oil'][pick()]});act(s,{type:'cart',id:pick()});
    for(let i=0;i<2;i++)act(s,{type:'shutter',id:pick()});
    if(relightInfo(s)){
      act(s,{type:'relight'});act(s,{type:'down',v:.5});act(s,{type:'up',v:.5});advance(s,5);
    }
    assert.ok(act(s,{type:'commit'}));assert.ok(act(s,{type:'bell'}));
  }
  return s.result.score;
}

export function measure() {
  const results = [];
  const row = (name, ok, evidence) => results.push({ result: ok ? 'PASS' : 'FAIL', check: name, evidence });
  const idle = fresh(), obvious = fresh();
  act(idle, { type: 'start' });
  // Matches the cover's main action then the center of the large bench instrument. Never drags.
  for (let i = 0; i < 1500; i++) {
    if (obvious.stage === 'cover') act(obvious, { type: 'start' });
    else { act(obvious, { type: 'down', v: .5 }); act(obvious, { type: 'up', v: .5 }); }
    advance(obvious, 1); advance(idle, 1);
  }
  const runs = [.6, .8, .95].map(accuracy => play({ accuracy }));
  const c = runs[2], d = play({ direct: true });
  row('do nothing', !idle.hired && idle.book.length === 0, '25m, 0 lamps');
  const matched = copy(c.s); advance(matched, 1500 - matched.time);
  row('obvious at 1 Hz', obvious.stage === 'bench' && obvious.craft.values.length === 0 && obvious.light < .8 * matched.light,
    '25m: trim at ' + obvious.stage + ', ' + obvious.light + ' light vs ' + matched.light.toFixed(0));
  for (const [i, r] of runs.entries()) {
    const q = r.s.book.reduce((n, p) => n + p.q, 0) / r.s.book.length;
    row(['sloppy','practiced','careful'][i], r.s.stage === 'end' && r.timeline.handoff >= 180 && r.timeline.handoff <= 360
      && Math.abs(q - [60, 80, 95][i]) <= 3, q.toFixed(1) + '% • handoff ' + fmt(r.timeline.handoff) + ' • end ' + fmt(r.s.time));
  }
  row('pace spread', Math.max(...runs.map(r => r.s.time)) / Math.min(...runs.map(r => r.s.time)) <= 1.5,
    (Math.max(...runs.map(r => r.s.time)) / Math.min(...runs.map(r => r.s.time))).toFixed(2) + '×');
  row('careful slice', c.s.time >= 360 && c.s.time <= 540, 'coast ' + fmt(c.timeline.coast) + ' • storm ' + fmt(c.timeline.night) + ' • end ' + fmt(c.s.time));
  const cold=play({firstVisit:true,accuracy:.92});
  row('first visit with recovery',cold.s.stage==='end' && cold.s.time>=360 && cold.s.time<=540,
    'missed cowl, loose fit, wrong flag • end '+fmt(cold.s.time));
  row('direct slice', d.s.stage === 'end', 'handoff '+fmt(d.timeline.handoff)+' • end '+fmt(d.s.time)+' • one ship');
  for (const [layer,start,end] of [['coast',c.timeline.coast,c.timeline.night],['storm',c.timeline.night,c.s.time]]) {
    const events=c.board[layer],seconds=end-start, rate=60*events.length/seconds;
    const starts=[start,...events.map(t=>t+.0001)].filter(t=>t+60<=end);
    const minimum=starts.length?Math.min(...starts.map(t=>events.filter(e=>e>=t && e<t+60).length)):null;
    row(layer+' board touches',rate>=8 && (minimum===null || minimum>=8),
      events.length+' / '+seconds.toFixed(1)+'s = '+rate.toFixed(1)+'/min'+(minimum===null?'':' • lowest 60s '+minimum));
  }
  row('learned craft', Math.max(...c.strokes) < 12, Math.max(...c.strokes).toFixed(1) + 's slowest careful lamp');
  row('decision gap', Math.max(...runs.map(r => r.longest)) < 8, Math.max(...runs.map(r => r.longest)).toFixed(1) + 's, sampled at ≤0.2s');
  row('Long Night', c.s.storm.log.length === 6 && c.s.storm.log.every(w=>w.seconds===lit(w.grid)*WATCH), '66s scored • ' + (c.s.time-c.timeline.night).toFixed(1) + 's in stage');
  const a = play({ method: 'still', fixedCrew: true }), b = play({ method: 'draft', fixedCrew: true });
  const view = r => r.stamps.at(-1).map(w => w === 'out' ? '·' : '●').join('').match(/.{4}/g).join('/');
  row('same seed and orders', view(a) !== view(b), 'Steps/Kiln/Quay: still ' + view(a) + ' vs draft ' + view(b));
  for (const r of [a,b]) {
    const p = r.s.pupil;
    row('lesson ' + p.method, p.plates.length > 0, 'trace ' + p.errors.map(x => x.toFixed(3)).join('/') + ' • last watch ' + view(r));
  }
  const grids = [a,b].map(r => windows(r.preNight, 0));
  const better = [0,1].map(side => grids[side].findIndex((reason, n) => reason !== 'out' && grids[1-side][n] === 'out'));
  row('still / draft', better.every(n => n >= 0), better.map((n, i) => METHODS[i] + ' holds ' + SITES[Math.floor(n/4)] + ' ' + (1+n%4)).join(' • '));
  const one = supply(c.s, [0]), two = supply(c.s, [0, 2]);
  const compareRoutes = need => [one,two].map(x => deliveryScore(need, x.received));
  const r1 = compareRoutes([3,0,0]), r2 = compareRoutes([2,0,3]);
  row('direct / circuit', r1[0] > r1[1] && r2[1] > r2[0], 'steps order ' + r1.join('/') + ' • split order ' + r2.join('/'));
  function treatment(id, stamp) {
    const b = copy(c.checkpoint); act(b,{type:'visit', id}); act(b,{type:'tool',id:stamp ? 'rule' : 'hand'});
    if (stamp) act(b,{type:'stamp', id:stamp});
    else { act(b,{type:'down',v:.1}); advance(b,id===2 ? 3.4 * repairMark[id] : .5); act(b,{type:'up',v:repairMark[id]}); }
    return { b, value: exceptionLevel(b, id, 4), slots: b.rules.length };
  }
  const gust = [treatment(0), treatment(0,'hood')];
  // Give both policies the useful hood and enough empty slots to write the BEST crack rule.
  // Compare the whole ward. The rule cannot distinguish these two flutter signatures.
  function crackPolicy(hand) {
    const b=copy(gust[1].b);act(b,{type:'back'});act(b,{type:'visit',id:1});
    act(b,{type:'tool',id:hand?'hand':'rule'});
    if(hand){act(b,{type:'down',v:.1});act(b,{type:'up',v:repairMark[1]});}
    else act(b,{type:'stamp',id:'brace'});
    return SITES.reduce((sum,_,i)=>sum+exceptionLevel(b,i,4),0);
  }
  const crack=[crackPolicy(true),crackPolicy(false)];
  row('hand / standing rule', crack[0]>crack[1] && gust[0].value<gust[1].value,
    'crack: ward hand/splint ' + crack.join('/') + ' • gust hand/hood ' + gust.map(t=>t.value).join('/'));
  const dry = [treatment(2),treatment(2,'feed')];
  row('mixed fault', dry[0].slots < dry[1].slots && dry[0].value < dry[1].value, 'hand: 0 slots, 3 watches • feed: 1 slot, 6 watches');
  const outcomes = [0,1,2].map(i => ['hood','brace','feed'].map(k => treatment(i,k).value));
  row('hood / brace / feed', outcomes.every((v,i) => v[i] > Math.max(...v.filter((_,j) => j!==i))), 'gust, crack, dry: ' + outcomes.map(v=>v.join('/')).join(' • '));
  const midWind=play({method:'draft',accuracy:.79}).preNight,midBurn=play({method:'still',accuracy:.79}).preNight;
  for(let w=0;w<6;w++){
    const noCommonWinner=(windState,burnState)=>{
      const windPlans=plans(windState,w),burnPlans=plans(burnState,w);
      const windMax=Math.max(...windPlans.map(p=>p.n)),burnMax=Math.max(...burnPlans.map(p=>p.n));
      return !windPlans.some((p,i)=>p.n===windMax && burnPlans[i].n===burnMax);
    };
    const wind=bestPlan(b.preNight,w),burn=bestPlan(a.preNight,w);
    const windCross=committedCount(b.preNight,w,burn),burnCross=committedCount(a.preNight,w,wind);
    assert.equal(committedCount(b.preNight,w,wind),wind.n);assert.equal(committedCount(a.preNight,w,burn),burn.n);
    row('A1 watch '+(w+1), wind.n>windCross && burn.n>burnCross && noCommonWinner(b.preNight,a.preNight) && noCommonWinner(midWind,midBurn),
      'wind '+fmtPlan(wind)+' '+wind.n+'>'+windCross+'; burn '+fmtPlan(burn)+' '+burn.n+'>'+burnCross);
  }
  const taps=Array.from({length:256},(_,i)=>tapNight(c.preNight,i));
  const careless=tapNight(c.preNight,2971);
  const avg=taps.reduce((a,b)=>a+b)/taps.length;
  row('A4 same apprenticeship',careless<45 && avg<45 && c.s.result.score>80,
    'tap-anywhere '+careless+'% (256-seed mean '+avg.toFixed(1)+'%) / careful '+c.s.result.score+'%');
  const under=play({method:'still',pourBias:-.21,fixedCrew:true});
  row('same recipe, early pour',view(under)!==view(a) && supply(under.s).built<=supply(a.s).built,
    'deep pour '+view(a)+' • underfill '+view(under));
  const pair=supply(c.preNight,[0,2]).received, reverse=supply(c.preNight,[2,0]).received;
  row('route order',pair[2]>reverse[2] && reverse[0]>pair[0], 'Steps first '+pair.join('/')+' • Quay first '+reverse.join('/'));
  const ship=copy(c.checkpoint);
  act(ship,{type:'visit',id:3});
  for(const id of pattern(ship))act(ship,{type:'flash',id});
  const moor=copy(ship);
  for(const id of pattern(moor))act(moor,{type:'flash',id});
  const contribution=(state)=>Array.from({length:6},(_,w)=>windows(state,w)).flat().filter(x=>x==='ship').length;
  // The second ship serves the kiln in watch four. Either recipe may already keep its window lit.
  const extra=[a,b].map(r=>{
    const solo=copy(r.checkpoint);
    act(solo,{type:'visit',id:3});for(const id of pattern(solo))act(solo,{type:'flash',id});
    const fleet=copy(solo);for(const id of pattern(fleet))act(fleet,{type:'flash',id});
    return contribution(fleet)-contribution(solo);
  });
  row('next ship / preserve light',ship.light===moor.light+1 && Math.max(...extra)>0,
    'one more berth costs 1 light • adds '+Math.max(...extra)+' window-watch');
  const stampTime=d.timeline.handoff,copiedQ=d.s.pupil.q;
  row('repeat / accept a plate',c.s.pupil.q>copiedQ && c.timeline.handoff>stampTime,
    'direct '+copiedQ+'% • re-demonstrated '+c.s.pupil.q+'%');
  const online = copy(c.preNight), away = copy(c.preNight);
  for (let i=0;i<3600;i++) advance(online,1);
  earn(away,3600);
  row('idle parity', Math.abs(online.light - away.light) < 1e-7 && away.storm.watch === 0 && away.storm.phase === 'plan', away.light.toFixed(1) + ' light, watch still open');
  console.table(results);
  if (results.some(r => r.result === 'FAIL')) process.exitCode = 1;
  return results;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) measure();
