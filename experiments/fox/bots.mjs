import {reference,adjacent,elapsed as referenceElapsed} from './pace-calc.mjs';
import {advice,autoSeconds,rate,showSeconds} from './sim.js';
import assert from 'node:assert/strict';
import {runSet} from './sets.js';
import { quality, learn as teach } from './take.js';
import { performances } from './week-hands.mjs';
import { applyOrder, trickBand, invitations, create, step, offline, awayLimit, act, view, enrol, telling, liveUnit } from './sim.js';
import { checkJob } from './contract.mjs';
import { companySize, roster } from './test-roster.mjs';
import { report as novice, openingRuns,criticRun } from './newcomer.mjs';
import { visit, play } from './page-bot.mjs';
import { BEAT } from './econ.js';
import { pathToFileURL } from 'node:url';

const day = 86400,
  slot = 30;
const lineup = {
  a: [1, 30, 0.8],
  b: [2, 5, 0.8],
  c: [3, 10, 0.8],
  d: [1, 15, 0.8],
  e: [3, 10, 0.6],
  f: [3, 10, 0.95],
};
const goals = {
  knock: 2,
  copy: 2,
  counter: 2.5,
  wick: 5,
  forecast: 7,
  bird: 8,
  stars: 12,
  auto: 13,
  bite: 17,
  order: 24,
  school: 27,
  lamp: 28,
  opening: 30,
};

// A single visit has no later opportunity to staff the second reset.
// Spend a real slot on a more accurate retry. Score it as the page does.
function medalRetry(n,seed,venue){
  const job=roster.get(n);
  const g=job.create({mode:'trick',seed,set:job.sets(seed,1,venue),pace:'standard',inherit:{}});
  for(let i=0;i<slot*60 && !g.done();i++)g.step(job.bots.careful(g));
  assert.ok(g.done() && g.result().passed);
  const r=g.result();
  return {score:quality(r.parts),seconds:r.seconds};
}
const gear = ['wicks', 'cloth', 'seats'];
const learn = [2, 3, 3, null, null, null, 12, 12, 8];
const measured = n => n >= 4 && n <= 6;
const slots = seconds => Math.ceil(seconds / slot) * slot;
const take = (job, q) => ({ job, parts: [q, q], style: [0.25, -0.1] });
function finite(object) {
  if (typeof object === 'number') return Number.isFinite(object);
  if (object && typeof object === 'object') return Object.values(object).every(finite);
  return true;
}

// No bot knows the targets, future prices or future income. Each half-minute
// includes a short management decision. A new part alternates with old shows
// and rehearsal practice from the call onwards. Carry unfinished takes over.
export function run(name, days, omit = 0, trace = false, seed = 173, fixed = false, kitchen = false, observe, policy = {}) {
  const [visits, length, q] = policy.schedule ?? lineup[name];
  // Preserve the 0.38 visit control: same hand and clocks, no rebuilding
  // minute, no new star sources and the old eight-star Tour licence.
  const control=policy.prior===true;
  const reset=control?s=>{delete s.burstLeft;}:policy.reset;
  const route = policy.route ?? 'stock', allows = item => !policy.controls || policy.controls.includes(item);
  let lessons=0;
  // Keep the comparison route's Light → Screen → Seats order. The grouped
  // switch buys all three now. Resume each at its old decision point.
  const grouped=gear.every(allows) && !policy.props;
  const threshold = target => route==='late' ? (target==='tour'?3:target==='encore'?2:1) : 1;
  const s = create(seed),
    first = {},
    unlock = {},
    signed = {},
    week = [],
    minutes = [];
  if (kitchen) s.kitchen=true;
  const mark = (k) => {
    first[k] ??= active / 60;
  };
  let active = 0,
    time = 0,
    study = 0,
    rotation = 0,
    sequence = 0,
    safe = true;
  let atWeek, lastVisit, ended, firstSchool;
  const attempts = new Set(), shows = Array(10).fill(0);
  function real(n) {
    return measured(n) ? performances(q, seed, s.venue)[n] : null;
  }
  const doIt = (a) => {
    const before=s.personal??0;
    policy.before?.(a,s,active,time);
    const wallet=s.stars;
    if(control&&a.type==='license'&&a.item==='tour')s.stars+=view(s,false).licenses.tour-8;
    if (!act(s, a)) throw new Error(JSON.stringify(a));
    if(control){
      reset(s);
      if(a.type==='production'||a.type==='open')s.stars=wallet;
    }
    policy.action?.(a,s,(s.personal??0)-before,active,time);
    return a.type;
  };
  const record = () => {
    observe?.(s,active,time);
    const point = { minute: active / 60, day: Math.floor(time / day) + 1 };
    for(let i=1;i<=Math.min(s.job,s.completed+1);i++)
      if(i!==7||invitations(s)===8)unlock[i]??=point;
    for (let i = 1; i <= s.completed; i++) signed[i] ??= point;
    if (s.job >= 2) mark('bird');
    if (s.job >= 3) mark('bite');
    if (s.job >= 4) mark('lamp');
    if (s.completed >= 7) ended ??= active / 60;
  };
  const elapsed = (seconds) => {
    offline(s, seconds,policy.purchase,reset);
    time += seconds;
    observe?.(s,active,time,true);
  };
  function manage(v) {
    if(control)v.licenses.tour=8;
    if (kitchen && !first.wick && v.shop.wicks.max) {
      mark('wick');
      return doIt({type:'buy',item:'wicks'});
    }
    // Equip the first helper before buying other licenses.
    if (allows('wicks') && s.stars >= (policy.props||grouped?v.licenses.props:v.licenses.wicks) && !s.auto.wicks &&
        (!grouped || s.bands.some(Boolean))) {
      mark('auto');
      if(grouped){
        doIt({type:'props'});
        for(const item of gear.slice(1))doIt({type:'buyer',item,enabled:false});
        return 'license';
      }
      return doIt(policy.props ? {type:'props'} : { type: 'license', item: 'wicks' });
    }
    for (const type of ['school', 'tour', 'encore']) {
      // Progression is a reason to accept a dip even when income advice says wait.
      // Only take a Bow or Tour for the next part or class (gates below).
      if (v.forecasts[type].now.gain < threshold(type)) continue;
      if (type === 'school' && !policy.worth && allows('encore') && !s.orders.encore && !omit && !s.schools && s.stars>=v.licenses.encore) continue;
      if (type === 'tour' && allows('wicks') && !s.auto.wicks) continue;
      // The hand can progress early even with Repeat enabled. A legacy
      // threshold order remains a separate comparison policy.
      if (s.orders[type] && s.orders[type].when!=='peak' || !v.forecasts[type].canReset) continue;
      if (type === 'encore' && s.applause) continue;
      if (type === 'tour' && s.bookings) continue;
      doIt({ type, venue: s.tours % 2 ? 'loft' : 'square', specialty: s.focus });
      if (type === 'school') {
        mark('school');
        firstSchool ??= s.apprentices;
        const n = Math.floor(s.apprentices / 3);
        if(!policy.worth)doIt({ type: 'place', places: route==='buyer' ? {wicks:s.apprentices} : { wicks: n, cloth: n, seats: s.apprentices - 2 * n } });
      }
      return type;
    }
    if(policy.worth && v.unplaced && s.gear.wicks){
      // The first class tends Light. Later classes split Screen and Seats.
      const k=firstSchool;
      const w=Math.min(s.apprentices,k),c=Math.floor((s.apprentices-w)/2);
      if(w===s.apprentices || gear.every(k=>s.gear[k]))
        return doIt({type:'place',places:{wicks:w,cloth:c,seats:s.apprentices-w-c}});

    }
    if (!policy.worth && s.tours && s.completed >= 3) {
      for (const item of ['encore', 'tour', 'cloth', 'seats']) {
        // The repeat-trick route saves for both orders before staffing more props.
        if(grouped && s.paused[item] && (route!=='grinder' || s.auto.tour && s.stars>=v.licenses[item])){
          doIt({type:'buyer',item,enabled:true});
          return 'license';
        }
        if (!allows(item) || s.auto[item] || s.stars < v.licenses[item]) continue;
        doIt({ type: 'license', item });
        if (!gear.includes(item)) {
          doIt({ type: 'order', target: item, when: ['stock','early','late'].includes(route) ? 'gain' : 'peak',
            value: route==='early'?1:route==='late'?threshold(item):3 });
          mark('order');
        }
        if (item==='encore' && allows('tour') && !s.auto.tour && s.stars>=v.licenses.tour) continue;
        return 'license';
      }
    }
    const stage = v.jobs.find(
      (j) =>
        j.job !== omit &&
        j.rehearsal.forecast.canReset &&
        j.rehearsal.forecast.now.gain >= (j.rehearsal.openings ? 4 : 1)
    );
    if (stage) {
      mark('opening');
      return doIt({ type: 'open', job: stage.job });
    }
    if (s.job >= 8 && s.echoes >= v.nextVariation) return doIt({ type: 'variation' });
    for (const item of gear)
      if ((!s.auto[item] || s.paused[item]) && v.shop[item].max) {
        if (item === 'wicks') mark('wick');
        return doIt({ type: 'buy', item, count: 'max' });
      }
    return '';
  }
  for (let d = 0; d < days; d++) {
    for (let visit = 0; visit < visits && (name !== 'a' || d === 0); visit++) {
      elapsed(d * day + (visit * day) / visits - time);
      let events = 0;
      const log = Array(9).fill(0);
      let remaining = length * 60;
      while (remaining > 0) {
        const next = s.completed + 1;
        const lesson = route==='teacher' && s.completed>=2 && lessons<3;
        const grind = route==='grinder' && s.completed>=2 && s.bands[0] && s.bands[1];
        const retry=name==='a' && s.completed>=3 && s.bands.slice(0,3).every(Boolean) ?
          s.bands.findIndex((n,i)=>i>=1 && i<=2 && n<3)+1 : 0;
        const trick = retry || (policy.worth ? (s.encores && s.completed && s.completed===s.job && !attempts.has(s.completed) ? s.completed : 0) : grind ? 1 : s.completed >= 2 ? s.bands.findIndex((b, i) => i < s.completed && !b && !attempts.has(i + 1)) + 1 : 0);
        const studyTime = kitchen && next===1 ? (policy.scoredOpening ? (q>.9 ? 120 : q<.7 ? 180 : 150) : q>.9 ? 150 : q<.7 ? 210 : 180) : measured(next) && next <= s.job ? slots(real(next).study) :
          next <= 4 ? 60 * learn[next - 1] : Math.ceil(learn[next - 1] * (0.8 / q) ** 2 * 2) * 30 + 30;
        const learning = (next!==7||invitations(s)===8) && next <= s.job && (policy.worth || next <= 4 || rotation++ % 3 === 0);
        const list = s.jobs.filter((j) => j.take && j.job !== omit);
        const live = !lesson && !learning && !trick && remaining >= 120 && list.length;
        const j = live && list[policy.newest ? list.length-1 : fixed ? 0 : sequence++ % list.length];
        const attempt = live && shows[j.job];
        const performanceRoute = live && real(j.job);
        const show = performanceRoute && (attempt ? performanceRoute.retry : performanceRoute.shows)[attempt < 9 ? 0 : attempt < 39 ? 1 : 2];
        let duration = Math.min(
          remaining,
          learning ? Math.min(120, studyTime - study) : lesson || trick ? 30 : show ? slots(show.elapsed) : live && kitchen && !s.encores ? 90 : live ? 150 : remaining
        );
        if (live && !show && !(kitchen && !s.encores) && remaining - duration < 120 && remaining <= 300) duration = remaining;
        remaining -= duration;
        const job = learning ? next : trick || j?.job;
        if(policy.newest && job){
          const last=next===7 && invitations(s)<8?6:Math.min(next,s.job);
          assert.equal(job,last,'revisited a previous part');
        }
        if (job) log[job - 1] += duration / 60;
        const openingRate = live ? liveUnit(s) : 0;
        // Observe purchases between passages, never mint work from a partial show.
        for (let k = 0; k < duration; k += slot) {
          const dt = Math.min(slot, duration - k);
          if(!live && !trick && !lesson && !learning) policy.gap?.(active,time,dt);
          step(s, dt,policy.purchase,reset);
          active += dt;
          time += dt;
          let action = '';
          if(kitchen && next===1 && active>=45) mark('knock');
          if(kitchen && next===1 && active>=105 && !first.counter) {if(policy.scoredOpening)telling(s,q);
            else while(s.lifetime<5)telling(s); // Legacy six-echo fixture, five before the Light purchase.
            mark('counter');}
          if(kitchen && next===1 && policy.scoredOpening && first.counter) {
            const completed=Math.floor(5*(study+k+dt)/studyTime);
            while(s.tales<completed)telling(s,q);
          }
          if (k + dt === duration) {
            if (learning) {
              study += duration;
              if (study >= studyTime) {
                const performance = real(next)?.take;
                doIt(performance ? { job: next, parts: Object.values(performance.parts),
                  style: Object.values(performance.take.style).slice(0, 4).map(v => Math.max(-1, Math.min(1, v))) } : take(next, q));
                enrol(s.jobs[next - 1]);
                if (kitchen && next===1) { while(s.lifetime<6) telling(s); }
                if (performance) doIt({ type: 'performance', mode: 'take', job: next,
                  seconds: performance.seconds, quality: performance.score });
                if (next === 2 || next === 3)
                  doIt({ type: 'performance', mode: 'take', job: next, seconds: kitchen ? 75 : 150, quality: q });
                doIt({ type: 'reveal', job: next });
                study = 0;
                rotation = 0;
                action = 'take';
              }
            } else if (lesson) {
              teach(s.jobs[0].student,[],0,'stretch');
              lessons++;
              action='teach';
            } else if (trick) {
              attempts.add(trick);
              if(!s.tried)doIt({type:'attempt',job:trick});
              const result = retry?medalRetry(trick,seed,s.venue):real(trick)?.trick;
              const band=trickBand(Math.round((result?.score??q)*100));
              if (!grind && band>s.bands[trick-1]) doIt({ trick, band });
              if (result?.passed) doIt({ type: 'performance', mode: 'trick', job: trick,
                seconds: result.seconds, quality: result.score });
              if (!grind && trick <= 3)
                doIt({
                  type: 'performance',
                  mode: 'trick',
                  job: trick,
                  seconds: retry?result.seconds:[21, 6, 16][trick - 1],
                  quality: retry?result.score:q,
                });
              mark('stars');
              action = grind ? '' : 'trick';
            } else if (show) {
              if (duration >= show.elapsed) {
                shows[j.job]++;
                const { seconds, creditedSeconds, streak, banked } = show;
                doIt({ type: 'production', job: j.job, score:Math.round(show.score*100),passed:show.passed,seconds, creditedSeconds, streak, banked, openingRate });
              }
            } else if (live) {
              const streak = Math.floor((8 * q) / (1.05 - q));
              const banked = (duration / 3.9) * q * q * (1 + Math.sqrt(streak) / 2);
              doIt({ type: 'production', job: j.job, score:Math.round(q*100),passed:true,seconds: duration, streak, banked, openingRate });
            }
          }
          const v = view(s);
          for (const key of ['knock', 'copy', 'counter', 'forecast']) if (v.flags[key]) mark(key);
          // The player has one hand. Shop between window sets, never
          // while dragging the moon or holding a later job's controls.
          if (!action && (!kitchen || !live || k+dt===duration)) action = manage(v);
          // At departure settle a ready class after placing its required order.
          if (action==='license' && remaining===0 && k+dt===duration && !s.schools && view(s).forecasts.school.canReset)
            action=manage(view(s));
          if (action && action !== 'trick') events++;
          record();
          if (trace && (active <= 1800 || action === 'school' || action === 'take'))
            console.log(
              active / 60,
              action,
              s.job,
              s.apprentices,
              v.perSecond.toFixed(2),
              Math.round(s.school.gross)
            );
        }
      }
      if (d < 7) minutes.push(log);
      if (d < 7) week.push(events);
      lastVisit = s.job;
    }
    if (name!=='a') elapsed((d + 1) * day - time);
    else if (!d && days>1) elapsed(days*day-time);
    safe &&= finite(view(s));
    if (d === 6) {
      const f = view(s).forecasts.school;
      atWeek = {
        job: s.job,
        completed: s.completed,
        size: s.apprentices,
        gross: s.school.gross,
        ready: f.canReset ? f.now.gain : 0,
        next: f.next.amount,
      };
    }
    if (policy.untilNight && signed[9]) break;
    if ((omit || policy.stop) && ended) break;
  }
  return { minutes, first, firstSchool, unlock, signed, ended, atWeek, safe, week, lastVisit, s };
}

// Include counters, flags, stocks, pending work and choices, not just the wallet.
export function relative(a, b) {
  if (a === b) return 0;
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) / Math.max(1, Math.abs(a), Math.abs(b));
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return Infinity;
  if (Object.keys(a).length !== Object.keys(b).length) return Infinity;
  return Math.max(0, ...Object.keys(a).map((k) => relative(a[k], b[k])));
}

// Compare the former score with the page score at the same hand speed.
// Exercise the automatic close, not the uncapped contract sandbox.
export function playLengths(){
  const rows=[];
  for(const [n,job] of roster){
    const play=(mode,short=false,bot='careful')=>{
      const set=n===1 && mode==='take'?{tale:6,lead:true,short:true}:
        {...job.sets(12,1,'kitchen'),...(short?{short:true}:{})};
      const base=job.create({mode,set,seed:12,inherit:{},pace:'standard'});
      const sim=mode==='production'?runSet(n,base):base;
      let frames=0;
      while(!sim.done() && frames<18000){sim.step(job.bots[bot](sim));frames++;}
      return {...sim.result(),elapsed:frames/60,done:sim.done()};
    };
    const old=play('take'), changed=[5,6,7].includes(n);
    const now=changed?play('take',true):old;
    const show=play('production');
    assert.equal(show.elapsed,showSeconds[n-1],job.meta.id+' calculator show duration');
    assert.ok(show.done && show.elapsed<=91 && show.banked>0,job.meta.id+' Show '+show.elapsed);
    assert.ok(now.done && now.passed && now.elapsed<=91,job.meta.id+' Practice '+now.elapsed);
    if(changed){
      assert.ok(old.elapsed>91);
      for(const bot of ['still','repeat','primary']){
        const bad=play('take',true,bot);
        assert.ok(!bad.passed && !bad.take?.passed,job.meta.id+' '+bot);
      }
      for(const r of [old,now]){
        job.unpack(r.take);
        const replay=job.replay(r.take,job.sets(12,10,'square'));
        for(let i=0;i<18000 && !replay.done();i++)replay.step({});
        assert.ok(replay.done(),job.meta.id+' replay');
      }
    }
    rows.push({part:job.meta.id,previous:old.elapsed.toFixed(1),practice:now.elapsed.toFixed(1),
      show:show.elapsed.toFixed(1),check:'PASS'});
  }
  console.table(rows);
  return rows;
}
// Identical 65-point hands, three ten-minute visits. The player can take
// a funded progression reset early. Only the rotation of shows differs.
export function newestWalk(){
  function walk(newest,visits=3){
    const playable=[],elapsed=[];
    const r=run('c',visits===3?160:2,0,false,173,false,true,(s,t,clock)=>{
      for(let n=1;n<=Math.min(s.job,s.completed+1);n++)if(n!==7||invitations(s)===8){
        playable[n-1]??=t/60;
        elapsed[n-1]??=clock/60;
      }
    },{scoredOpening:true,schedule:[visits,10,.65],route:'stock',worth:true,props:true,newest,untilNight:true});
    return {...r,playable,elapsed};
  }
  const steady=walk(false), latest=walk(true);
  // Before editing, same seed, hand, visits and invitation gate on 0.35.0.
  const before=[0,7.5,13.5,20,53,127,350,532.5,2862.5,7.5,13.5,20,22];
  const {first:f}=latest;
  const after=[...latest.playable,f.bird,f.bite,f.school,f.opening];
  const labels=[...Array.from(roster.values(),job=>job.meta.id),'Bow','Tour','School','Opening night'];
  console.table(labels.map((part,i)=>({part,'0.35.0':before[i],'0.44.4':after[i]})));
  assert.equal(latest.playable.length,9);
  for(const i of [1,2,3,9,10,11,12])assert.ok(Math.abs(after[i]/before[i]-1)<=.1,labels[i]);
  assert.deepEqual(after,reference);
  assert.deepEqual(latest.elapsed,referenceElapsed);
  const blocks=walk(true,144),g=blocks.first;
  assert.deepEqual(blocks.playable,blocks.elapsed);
  assert.deepEqual([...blocks.playable,g.bird,g.bite,g.school,g.opening],adjacent);
  const table=[];
  for(let i=2;i<=9;i++){
    const minutes=which=>[steady,latest].map(r=>r[which][i]?.minute);
    const [base,unlock]=minutes('unlock'), [first,signed]=minutes('signed');
    table.push({part:roster.get(i).meta.id,base,unlock,first,signed});
    for(const ratio of [unlock/base,signed/first])assert.ok(Math.abs(ratio-1)<=.15,JSON.stringify(table.at(-1)));
  }
  console.table(table);
  return table;
}
// Compare the trigger to the actual marginal income, including the
// regression where an eager third +1 bought only an 11% improvement.
export function automationWalk(){
  const s=create(173);
  const play=a=>assert.ok(act(s,a),JSON.stringify(a));
  play(take(1,1));step(s,2880);play({type:'encore'});play(take(2,1));
  step(s,6000);play({type:'tour'});play(take(3,1));play({trick:1,band:3});
  play({type:'license',item:'encore'});
  assert.equal(s.orders.encore.when,'peak');
  play({type:'order',target:'encore',when:'off'});
  const initial=s.encores, greedy=structuredClone(s), both=structuredClone(s);
  play({type:'order',target:'encore',when:'peak'});
  let due=0;
  for(let t=1;t<=3600;t++){
    step(greedy,1);act(greedy,{type:'encore'});
    step(s,1,null,null,()=>{due||=t+3;return true;});
    const before=rate(s), copy=structuredClone(s);
    const worth=act(copy,{type:'encore'}) && rate(copy)>=1.15*before;
    assert.equal(!!due,worth,'notice at '+t);
    if(t===due){assert.ok(applyOrder(s,'encore'));due=0;}
  }
  const automatic=s.encores-initial, manual=greedy.encores-initial;
  assert.ok(automatic>0 && manual>automatic);
  console.log('PASS 60 min Bows',automatic,'worthwhile vs',manual,'greedy');
  // Start a new class, then bank enough receipts for both peak orders.
  // A Bow unlocks a profitable Tour here even without a temporary dip.
  for(const a of [{trick:2,band:3},{trick:3,band:3},{type:'license',item:'tour'}])
    assert.ok(act(both,a));
  step(both,12000);
  assert.ok(act(both,{type:'school'}));
  step(both,1500000);
  for(const target of ['encore','tour'])assert.ok(act(both,{type:'order',target,when:'peak'}));
  const resets=[];
  for(let t=1;t<=3600;t++){
    step(both,1,null,(_,k)=>resets.push([k,t]));
    if(t===1){
      const {quotes:{tour},best}=advice(both);
      assert.ok(tour.previous===0 && tour.gain>=1 && tour.sameProps>=1.15*tour.before);
      assert.equal(best,undefined);
      assert.ok(act(structuredClone(both),{type:'tour'}),'manual Tour still available');
    }
  }
  assert.deepEqual(resets.slice(0,2),[['encore',1],['tour',121]]);
  assert.ok(resets.slice(2).some(([k])=>k==='encore'));
  const gap=Math.min(...resets.slice(1).map(([,t],i)=>t-resets[i][1]));
  assert.ok(gap>=120);
  console.log('PASS both peak orders, 60 min',resets,'minimum gap',gap,'s');
  const shop=create(173);
  assert.ok(act(shop,take(1,1)));step(shop,3400);
  assert.ok(act(shop,{type:'buy',item:'wicks'}));assert.ok(act(shop,{type:'encore'}));
  assert.ok(act(shop,take(2,1)));assert.ok(act(shop,{type:'props'}));
  // Run a high-income company. Replenish one spent rig before prices
  // outgrow the fixture. Never touch the timer, even at rehearsal beats.
  const counts=[];
  shop.stars=9;shop.followers=1e5;
  for(const period of [8,4,2,1]){
    if(period!==8)assert.ok(act(shop,{type:'faster'}));
    assert.equal(autoSeconds(shop),period);
    let bought=0;
    for(let t=1;t<=1800;t++){
      if(Math.max(...Object.values(shop.gear))>=8)shop.gear={wicks:0,cloth:0,seats:0};
      assert.ok(rate(shop)>Math.min(...Object.values(view(shop).shop).map(p=>p.price)));
      step(shop,1,()=>bought++);
      assert.equal(bought,Math.floor(t/period),'at '+t+' s, period '+period);
    }
    counts.push(bought);
  }
  console.log('PASS 30 min with affordable props, 8 / 4 / 2 / 1 s',counts.join(' / '));
}

export function hands(){
  const rows=[];
  for(const [,job] of roster){
    const row={part:job.meta.id};
    for(const hand of ['careful','still','repeat','primary']){
      const failures=[];
      for(const mode of ['learn','take','production','trick','show']){
        const raw=job.create({mode:mode==='show'?'production':mode,seed:12,set:job.sets(12,1),inherit:{},pace:'standard'});
        const sim=mode==='show'?runSet(job.meta.number,raw):raw;
        for(let i=0;i<19000 && !sim.done();i++)sim.step(job.bots[hand](sim));
        const r=sim.result();
        const won=mode==='trick'?!!r.band:!!r.passed;
        if(hand==='careful'?!won || !sim.done():won || r.take?.passed || (mode==='production' || mode==='show') && r.banked)
          failures.push(mode);
      }
      row[hand]=failures.length?'FAIL '+failures.join(','):'PASS';
    }
    rows.push(row);
  }
  console.table(rows);
  assert.equal(rows.length,9);
  assert.ok(rows.every(({part,...hands})=>Object.values(hands).every(x=>x==='PASS')));
}

async function report() {
  hands();
  automationWalk();
  if(process.argv.includes('--hands'))return;
  (await import('./pace-calc.mjs')).optionalRows();
  await (await import('./access-bots.mjs')).accessBots();
  newestWalk();
  playLengths();
  let errors = 0;
  function row(ok, name, result) {
    console.log((ok ? 'PASS' : 'FAIL') + '  ' + name.padEnd(26) + result);
    if (!ok) errors++;
  }
  for (const q of [0.6, 0.8, 0.95]) {
    const sample = performances(q, 173, 'square');
    for (const [n, p] of Object.entries(sample)) {
      row(p.take.passed, roster.get(+n).meta.id + ' · ' + q, 'take ' +
        Math.round(p.first * 100) + ' → ' + Math.round(p.take.score * 100) +
        ', band ' + p.trick.band + ', show ' + p.shows[0].banked.toFixed(2) +
        ' → ' + p.retry[0].banked.toFixed(2));
    }
  }
  // Keep the legacy schedules as controls. Re-run the same week gates
  // with the counted prelude and the new opening receipts.
  for(const kitchen of [false,true]) {
  console.log(kitchen?'Guided kitchen':'Returning house (control)');
  const simulate=(name,days,omit=0,fixed=false)=>run(name,days,omit,false,173,fixed,kitchen);
  const runs = {};
  for (const name of Object.keys(lineup)) runs[name] = simulate(name, name === 'c' ? 365 : name === 'a' ? 7 : 24);
  const { a, b, c, d, e, f } = runs;
  // Preserve the historical gates on the old budget. Pin every changed
  // live result separately so the new policy cannot silently drift.
  const prior=kitchen?null:run('c',65,0,false,173,false,false,undefined,{prior:true,untilNight:true});
  if(prior)row(prior.ended>=240 && prior.ended<=480 &&
    prior.unlock[8].day>=14 && prior.unlock[8].day<=35 && prior.unlock[9].day>=45 && prior.unlock[9].day<=120,
    '0.38 budget control',prior.ended+' min, Towns / Night days '+prior.unlock[8].day+' / '+prior.unlock[9].day);
  // Compare progress to the next single pupil. When the first is
  // banked, next.amount jumps to the price of two and the old fraction
  // drops from 1 to 1/5.6. Credit a full step until School opens.
  const progress = ({atWeek:w}) => w.size + (w.ready?1:w.gross/w.next);
  const conditions = {
    a: a.atWeek.job === 4 && a.atWeek.job === a.lastVisit && a.atWeek.ready >= 2,
    b: kitchen ? b.atWeek.completed>=7 && b.ended<=70 : b.atWeek.job === 6 && b.atWeek.completed >= 5,
    c: kitchen ? c.atWeek.completed>=7 && c.ended>=80 && c.ended<=100 : c.atWeek.job === 7 && c.atWeek.completed >= 6 && c.ended === 212,
    d: kitchen ? d.atWeek.completed>=7 && b.ended<c.ended && c.ended<d.ended : progress(b) < progress(d) && progress(d) < progress(c),
    // Clumsy play now keeps its successful sections. Compare the
    // guided route directly with 0.36.1, allowing a faster finish.
    e: Number.isFinite(e.ended) && (kitchen ? e.ended>c.ended && e.ended<=170 : e.ended>=c.ended*1.25),
    f: Number.isFinite(f.ended) && f.ended <= c.ended * (kitchen?.92:.75),
  };
  console.log('      Visits/day • minutes • q  Day 7 job / apprentices / term     First ending (active min)');
  for (const [name, r] of Object.entries(runs)) {
    const [v, m, q] = lineup[name],
      w = r.atWeek;
    const label = name + '  ' + v + ' × ' + m + (name === 'a' ? ' once' : ' daily') + '  ' + q;
    const gain = w.ready ? '+' + w.ready + ' banked' : ((100 * w.gross) / w.next).toFixed(2) + '%';
    const end = r.ended ? r.ended + ' on day ' + r.signed[7].day : '—';
    row(conditions[name] && r.safe, label, (w.job + ' / ' + w.size + ' / ' + gain).padEnd(34) + end);
  }
  if(!kitchen)console.log('NOTE  At 30 min/day, day 7 ends at 210 min. The 0.38 minimum of 240 min falls on day 8.');
  console.log('      First half hour           Active minute / target');
  let prev = 0;
  const schedule=kitchen ? {knock:1,counter:2,wick:2,copy:3,forecast:7,bird:8,stars:12,auto:13,bite:17,order:24,school:27,lamp:28,opening:30} : goals;
  for (const [key, goal] of Object.entries(schedule)) {
    const t = c.first[key];
    row(t >= prev && t <= 30 && Math.abs(t - goal) <= goal * 0.4, key, t + ' / ' + goal);
    prev = t;
  }
  row(c.firstSchool === 5, 'First class', c.firstSchool);
  for (const [job, lo, hi] of kitchen?[[5,2,2],[6,2,3],[7,2,3],[8,3,4],[9,4,5]]:[
    [5, 2, 2],
    [6, 3, 4],
    [7, 6, 8],
    [8, 12, 12],
    [9, 38, 38],
  ]) {
    const p = c.unlock[job] ?? {};
    row(p.day >= lo && p.day <= hi, 'Job ' + job, 'day ' + p.day + ', minute ' + p.minute);
  }
  const count = c.week.filter(Boolean).length;
  row(
    count === 21,
    'Week one opportunities',
    count + '/21 visits, minimum ' + Math.min(...c.week) + ' actions'
  );
  row(c.safe && c.s.completed === 9, 'Finite through day 365', c.s.apprentices + ' apprentices');
  row(
    c.s.jobs.every((j) => j.rehearsal.record > 0),
    'Published records',
    c.s.jobs.map((j) => j.rehearsal.record).join(' ')
  );
  console.log(
    '      Rehearsal omitted         First ending (active min)     Full run points/beat, you vs helper'
  );
  for (const j of view(c.s).jobs) {
    const omit = simulate('c', 24, j.job);
    const missing = omit.s.jobs[j.job - 1].rehearsal;
    const { playedRate, helperRate } = j.rehearsal;
    row(
      omit.ended <= 720 &&
        !missing.record &&
        !missing.you.beats &&
        playedRate > 0 &&
        helperRate > 0 &&
        Math.abs(playedRate - helperRate) > 1e-8,
      j.job + ' ' + j.id,
      String(omit.ended).padEnd(30) + (playedRate * BEAT).toFixed(3) + ' vs ' + (helperRate * BEAT).toFixed(3)
    );
  }
  console.log('      c sitting / minutes      Moon Bird Bite Lamp Call Street Answer Other');
  for (const [i, minutes] of c.minutes.entries()) {
    const total = minutes.reduce((s, n) => s + n, 0);
    row(
      total <= 10,
      'day ' + (1 + Math.floor(i / 3)) + ' · ' + (1 + (i % 3)),
      [...minutes.slice(0, 7), 10 - total].map((n) => n.toFixed(1).padStart(5)).join(' ')
    );
  }
  const mean = c.minutes.reduce((sum, log) => sum + Math.max(...log), 0) / 210;
  const fixed = simulate('c', 24, 0, true);
  row(mean <= 0.6, 'Mean largest share', (100 * mean).toFixed(1) + '%');
  row(kitchen?fixed.ended>=c.ended:fixed.ended > c.ended, 'Spread vs moon only', c.ended + ' vs ' + fixed.ended + ' active minutes');
  }
  // Give the button bot one perfect take so it can actually use controls.
  // A fixed gesture with no required path gets a zero part from the hand game.
  const primary = (s) => {
    if (s.reveals.length) return { type: 'reveal', job: s.reveals[0] };
    if (!s.encores) return { type: 'encore' };
    return { type: 'tour' };
  };
  const probes = {
    Still: () => null,
    'Repeat gesture': () => ({ job: 1, parts: [1, 0], style: [0] }),
    'Primary every second': primary,
    'Repeat perfect take': () => take(1, 1),
    'Repeat live': () => ({ job: 1, seconds: 1, quality: 1 }),
    'Repeat buy': () => ({ type: 'buy', item: 'wicks' }),
    'Repeat encore': () => ({ type: 'encore' }),
    'Repeat tour': () => ({ type: 'tour' }),
    'Repeat school': () => ({ type: 'school' }),
    'Repeat trick': () => ({ trick: 1, band: 3 }),
  };
  for (const [name, press] of Object.entries(probes)) {
    const state = create(173);
    const cold = name === 'Still' || name === 'Repeat gesture' || name === 'Repeat perfect take';
    if (!cold) act(state, take(1, 1));
    for (let i = 0; i < 3 * 8; i++) {
      for (let t = 0; t < 600; t++) {
        step(state, 1);
        act(state, press(state));
      }
      offline(state, day / 3 - 600);
    }
    row(
      state.job <= 2 && state.completed <= 1 && (!cold || name === 'Repeat perfect take' || !state.completed),
      name,
      'job ' + state.job + ', ' + state.completed + ' signed'
    );
  }
  const saved = run('c', 15).s;
  const away = structuredClone(saved),
    seconds = day + 13.125;
  step(away, seconds);
  for (let i = 0; i < day; i++) step(saved, 1);
  for (let i = 0; i < 105; i++) step(saved, 0.125);
  const error = Math.max(relative(away, saved), relative(view(away), view(saved)));
  row(error <= 1e-6, 'Bulk vs 86,505 steps', 'max relative error ' + error.toExponential(3));
  if (process.argv.includes('--week')) {
    if (errors) process.exitCode = 1;
    return;
  }
  const moon = roster.get(1);
  for (const player of ['still', 'repeat', 'primary']) {
    for (const set of [{tale:1},{tale:2},{tale:3},{tale:1,short:true,lead:true,calm:true},{tale:2,short:true,lead:true,draught:true},{tale:3,short:true,lead:true}]) {
      const sim=moon.create({mode:'take',seed:12,set});
      for(let t=0;t<4800 && !sim.done();t++) sim.step(moon.bots[player](sim));
      row(!sim.result().passed && !sim.result().take?.passed,
        (set.short?'Opening ':'Telling ')+set.tale+' · '+player, 'cannot pass');
    }
    for (const hard of [false, true]) {
      const sim = moon.create({ mode: 'production', seed: 12, set: moon.sets(12, 1, 'kitchen', hard) });
      for (let tick = 0; tick < 19000 && !sim.done(); tick++) sim.step(moon.bots[player](sim));
      const r = sim.result();
      row(!r.passed && !r.take?.passed && r.banked === 0,
        (hard ? 'Hard' : 'Natural') + ' windows · ' + player, r.banked + ' banked');
    }
  }
  const score=await (await import('./screenshot-loop.mjs')).screenshotLoop();
  row(score>30,'screenshot-loop · 2.5 s',score+' · guided, grade hidden');
  await import('./shop-check.mjs');
  await import('./cue-check.mjs');
  await (await import('./lesson-bots.mjs')).lessonBots();
  await openingRuns();
  await criticRun();
  await (await import('./house-budget.mjs')).houseBudget(run);
  await (await import('./guided-hand.mjs')).trainingCheck();
  const {disclosure}=await import('./disclosure.mjs');
  await disclosure(120,true);
  await disclosure();
  for (let n = 1; n <= companySize(); n++) await checkJob(roster.get(n).meta.id);
  for (const [w, h] of [
    [414, 725],
    [1222, 883],
  ])
    await visit(w, h);
  if (companySize() >= 2) {
    console.log('     Installed jobs · 60 Hz');
    await play(414, 725);
    if (companySize() >= 3) {await novice(); await (await import('./newcomer.mjs')).tapBudget();}
    await play(1222, 883);
    await play(390, 844);
  }
  if (errors) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await report();
