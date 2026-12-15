// Moon reads controls and drawing commands only. Optional jobs use their
// contract hands with a separate simulation. The house checks the payoff
// in the receipt before deciding to repeat a show.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

import {runSet} from './sets.js';
import { fingerY } from './hands.js';
import { radius } from './jobs/moon/theatre.js';
import { page, trace, turn } from './harness.mjs';
import { words as W } from './text.js';
import { act, step, view,liveUnit,terms } from './sim.js';
import * as moon from './jobs/moon/rules.js';
import { roster, companySize, list } from './test-roster.mjs';

// Fork the current show. Cash and equipment can reset in either branch.
// Compare gross receipts, with no credit for a future improvement in the take.
export function compare(company, job = moon, n = 1, inherit = {}) {
  const { seed, venue } = company;
  const base = job.create({
    mode: 'production',
    seed,
    set: job.sets(seed, n, venue),
    pace: 'standard',
    inherit,
  });
  const sim=company.kitchen?runSet(job.meta.number,base):base;
  for (let t = 0; !sim.done() && t < 19000; t++) sim.step(job.bots.careful(sim));
  const { seconds, creditedSeconds, streak, banked, passed } = sim.result();
  assert.ok(sim.done() && passed && seconds >= (company.kitchen?40:job.meta.number===1?40:120) && seconds <= (company.kitchen?91:job.meta.number===1?90:180));
  const idle = step(structuredClone(company), seconds),
    live = step(structuredClone(company), seconds,undefined,undefined,()=>true);
  assert.ok(
    act(live, {
      type: 'production',
      job: job.meta.number,
      seconds,
      creditedSeconds,
      streak,
      banked,
      openingRate: liveUnit(company),terms:terms(company,job.meta.number,'production'),
    })
  );
  return (live.lifetime - idle.lifetime) / (idle.lifetime - company.lifetime);
}

// Keep the exact first-player comparison available after new rigs ship.
// The job integration checks separately exercise the complete registry.
export async function visit(w, h, verbose = false) {
  const installed = new Map(roster);
  try {
    for (const n of roster.keys()) if (n > 1) roster.delete(n);
    return await play(w, h, verbose);
  } finally {
    for (const [n, job] of installed) roster.set(n, job);
  }
}

export function prior(run) {
  return Object.fromEntries(
    run.company.jobs
      .filter((j) => j.take)
      .map(({ job, take }) => [list[job - 1], (job === 1 ? run : run.roles[job]).library[take.id]])
  );
}

// For installed jobs drive their public bot against a second, identical
// simulation. Only normalised pointer commands reach the page.
export function lessonHand(event) {
  let held=false;
  return ()=>{
    const finger=document.getElementById('finger'),tip=finger.tip;
    const down=!!tip && !finger.hidden && finger.dataset.press==='yes' &&
      document.getElementById('stage').dataset.guide!=='show';
    if(held||down)event(!held?'down':down?'move':'up',tip?.x??0,undefined,tip?.y??0);
    held=down;
  };
}
export function handFor(save, w, h, event, player) {
  const { run, scene } = save,
    job = roster.get(run.job);
  if(run.mode==='learn')return lessonHand(event);
  let sim = job.create({ ...scene, inherit: prior(run), checkpoint: scene });
  // Follow the page clock, including stops for the first two sections.
  if(run.mode==='production'){
    const book=run.job===1?run:run.roles[run.job];
    sim=runSet(run.job,sim,!book.guidedShow && !book.lastShow && book.best.show===undefined);
  }
  let held = false;
  return () => {
    const stage=document.getElementById('stage');
    if(stage.dataset.guide==='show' || stage.dataset.armed==='no')return;
    if (sim.done() && run.mode === 'learn' && run.job === 9) {
      held=false;
      sim=job.create({mode:'learn', set:run.set, seed:run.company.seed, pace:run.pace, inherit:prior(run)});
    }
    if(stage.dataset.wait){
      if(held)event('up',w/2);
      held=false;
      if([5,6,7,8].includes(run.job)){
        event('down',w/2);event('up',w/2);
      }
    }
    const move = (player ?? job.bots.careful)(sim);
    // Start and continue Call with the same pointer used to flick.
    // Enter is a latched hand, so mixing it into a pointer run loses the grip.
    const input = run.job===5 && move.key==='start'
      ? {down:true,x:.5,y:.72} : move;
    if (held || input.down)
      event(
        !held ? 'down' : input.down ? 'move' : 'up',
        run.job === 5 ? w / 2 + ((input.x ?? 0.5) - 0.5) * Math.min(w, h) : (input.x ?? 0.5) * w,
        undefined,
        w<=600 ? h*(run.job===8 && sim.view().phase==='ready'?.3*.65:fingerY(run.job,input.y??(run.job===5?.72:.5),w/h)) : run.job === 5 ? h * 0.72 + ((input.y ?? 0.72) - 0.72) * Math.min(w, h) : (input.y ?? 0.5) * h
      );
    held = !!input.down;
    sim.step(input);
  };
}

export async function play(w, h, verbose) {
  const { get, click, event, frame, state, store, key, place,skipScene,leave,target:rungTarget } = await page(w, h);
  const stage = get('stage'),
    seen = [],
    times = {};
  let t = 0,
    x = w / 2,
    from = x,
    to = x,
    liftAt = Infinity,
    seed = 12,
    held = false,
    lastSave,
    count = 0;
  const ratios = [],
    receipts = [];
  let idle = 0,
    streak = 0,
    longest = 0,
    blocked = false,
    tried = false,
    rewarding = false;
  let start, lastProduction, started, hand;
  const mounted = new Set(),
    comparisons = [];
  const integrated = companySize() > 1;
  let curtain = 0;
  let last = '',
    order = false,
    first = true,
    tricked = false,
    auto = false,
    toured = false,
    schooled = false,
    opened = false;
  const log = (...a) => {
    if (verbose) console.log((t / 60).toFixed(1), ...a);
  };
  const clock = () => Math.floor(t / 3600) + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0');
  function observe() {
    if (lastSave === store.get(key) || !get('paper').hidden) return;
    lastSave = store.get(key);
    const save = state();
    order ||= save.run.unlocked.includes('order');
    schooled ||= save.run.unlocked.includes('school');
    if (!save.run.unlocked.includes('thread')) {
      assert.ok(get('progress').hidden && get('thread').hidden);
      for (const k of save.run.unlocked) times[k] ??= clock();
      return;
    }
    if(['play','result'].includes(save.run.screen))assert.ok(get('progress').hidden && get('threadButton').hidden);
    else if(save.run.screen==='house')assert.ok(!get('wallet').hidden && [W.frame.next,''].includes(get('climb').dataset.label));
    if (save.run.company.completed && started == null) started = t - Math.round(save.run.company.work * 60);
    if (save.run.screen === 'result' && save.result.mode === 'production' && !save.run.change?.guided && lastProduction !== start) {
      lastProduction = start;
      const total = save.run.company.lifetime - start;
      const burst = save.run.change?.burst ?? 0;
      rewarding = burst > 0;
      receipts.push(burst / (total - burst));
      log('paid',save.run.job,burst,save.run.openingRate,'passive',total-burst,'ratio',receipts.at(-1));
    }
    for (const id of save.run.unlocked)
      if (!times[id]) {
        times[id] = clock();
        log(id);
      }
  }
  const visible=id=>!get(id).hidden;
  const ready=id=>['encore','tour','school'].includes(id)?get('curtain').dataset[id]==='yes':
    list.includes(id)?stage.dataset.met.split(' ').includes(id):visible(id) && get(id).dataset.ready==='yes';
  const tap=id=>{log(id,get(id)?.textContent);click(id);};
  function manage(){
    if(integrated && t<curtain){blocked=true;return;}
    const {run}=state(),c=run.company;
    if(get('drawer').open && !get('ladder').hidden){
      const target=rungTarget();
      const suffix=target==='encore'?'':target;
      assert.ok(!get('terms'+suffix).hidden);
      assert.equal(get('rates'+suffix).hidden,false);
      if(target==='tour'){tap('loft');toured=true;}
      else {
        tap('reset');
        if(target==='encore'){first=false;curtain=t+142;}
        if(target==='school')schooled=true;
      }
      return;
    }
    if(first && ready('encore'))return tap('encore');
    if(!first && !tricked && visible('stars'))return tap('trick');
    if(!auto && c.stars>=3 && c.tried){
      tap('propBuyer');auto=true;return;
    }
    if(schooled && view(c).unplaced){place();return;}
    if(schooled && !opened && run.page!=='stage')return tap('moon');
    if(schooled && !opened && !get('openingRow').hidden && !get('open').disabled){
      assert.ok(c.jobs[0].rehearsal.points>=6);tap('open');opened=true;return;
    }
    for(const name of list.slice(1,Math.min(4,companySize()))){
      if(!mounted.has(name) && ready(name) && (name!=='lamp'||opened)){
        mounted.add(name);tap(name);return;
      }
    }
    if(auto && !toured && ready('tour'))return tap('tour');
    if(toured && !order && ready('encore') && (c.auto.encore||c.stars>=8)){
      if(!c.auto.encore){
        tap('stars');
        const bow=get('wares').children.flatMap(r=>r.children).find(b=>b.dataset.action==='license-encore');
        bow.click();tap('close');
      }
      tap('encore');tap('planOrder');tap('close');
      order=!!state().run.company.orders.encore;
      return;
    }
    if(toured && !schooled && ready('school'))return tap('school');
    if(run.page!=='stage')return tap('moon');
    for(const k of ['wicks','cloth','seats'])if(ready(k))return tap(k);
    // Try once. Repeat for an actual payout, or to open a required
    // trick or order. Do not fill a dead interval with unpaid replays.
    if (tried && !rewarding && !(!first && !visible('stars')) && !(toured && !order)) {
      blocked = true;
      return;
    }
    tried = true;
    tap('perform');
    start = state().run.company.lifetime;
    if(verbose) {
      const c=state().run.company;
      log('audience',c.encores,c.tours,c.pulse,!!c.rebuild,c.gear,liveUnit(c));
    }
  }
  function samplePay(at) {
    if (![8,15,22,28].includes(at/3600)) return;
    const {run}=state(), company=run.company;
    if(verbose) log('checkpoint',company.encores,company.schools,company.pulse,!!company.rebuild,company.gear,liveUnit(company),view(company).perSecond,company.auto);
    const scores=company.jobs.filter(j=>j.take).map(j=>compare(company,roster.get(j.job),1,prior(run)));
    ratios.push(Math.min(...scores));
    comparisons.push(scores);
  }
  turn({get});
  click('begin');
  frame();
  t=0;
  while (t < 30 * 3600) {
    if(get('scene').open){skipScene();continue;}
    if(get('returnChart').open){
      log('receipt',get('cameBack').textContent);
      click('closeChart');
    }
    if (visible('paper') || visible('inspection')) {
      const k=visible('unfold') ? get('unfold').dataset.page : stage.dataset.prompt;
      log('paper',k);
      const span=Math.min(visible('unfold')?65:21,30*3600-t);
      for(let i=0;i<span;i++) {frame(); samplePay(t+i+1);}
      t+=span;
      if(k==='windows') start=state().run.company.lifetime;
      if(k==='order') order=true;
      if(k==='school') schooled=true;
      assert.ok(turn({get}));
      count=0;
      continue;
    }
    blocked = false;
    const phase = stage.dataset.hold;
    if (phase !== last) {
      last = phase;
      count = 0;
    }
    if (visible('card')) {
      if (count >= 15) {
        const verdict = get('kind').textContent;
        log(verdict, get('verdict').textContent, get('payout').textContent);
        const {run}=state();
        if (verdict === W.noBand || run.change?.guided && run.unlocked.includes('copy') && run.mode!=='learn') {
          tap('retry');
          if(run.mode==='production')start=state().run.company.lifetime;
        } else {
          if ([1,2,3].some(n=>verdict===W.trickWon(n))) tricked = true;
          // This hand plays one trick, then returns to work.
          tap(get('go').textContent===W.frame.nextTrickButton?'homeNow':'go');
        }
        count = 0;
      }
    } else if (visible('house')) {
      if (count >= 15) {
        manage();
        count = 0;
      }
    } else if (stage.dataset.guest !== 'yes' && (phase === 'ready' || phase==='hold' && stage.dataset.mode==='production') && !held) {
      if (count >= 15) {
        held = true;
        seen.length = 0;
        from = to = x = w / 2;
        liftAt = Infinity;
        event('down', x);
      }
    }
    if(held && visible('card')){event('up',x);held=false;}
    if(held && stage.dataset.wait){event('up',x);event('down',x);}
    if (held) {
      if (t >= liftAt) {
        event('up', x);
        held = false;
      } else {
        if (seen.length >= 5 && seen.length % 3 === 2) {
          const old = seen.at(-5);
          seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
          from = x;
          to = old.pointer - old.error + (seed >= 2 ** 31 ? 6 : -6);
        }
        const u = (((seen.length + 1) % 3) + 1) / 3;
        x = Math.round(Math.max(11, Math.min(w - 11, from + (to - from) * u * u * (3 - 2 * u))));
        event('move', x);
      }
    }
    // 60Hz rendering and rules. The simulated hand corrects at 20Hz.
    const span = Math.min(held ? 3 : 15, 30 * 3600 - t);
    let ops;
    for (let i = 0; i < span; i++) {
      const passive =
        !visible('card') &&
        !visible('house') &&
        ['handoff', 'copy', 'drop', 'echo', 'window', 'closed'].includes(stage.dataset.hold);
      if (blocked || passive) {
        idle++;
        longest = Math.max(longest, ++streak);
      } else streak = 0;
      if (stage.dataset.guest === 'yes' && !get('returnChart').open) {
        hand ??= handFor(state(), w, h, event);
        hand();
      } else hand = null;
      if (held && i === span - 1) ops = trace(() => frame());
      else frame();
      samplePay(t+i+1);
    }
    t += span;
    count += span;
    if (held) {
      const end = ops.findLastIndex(([op]) => op === 'drawImage');
      const ring = ops.find(([op,,,r]) => op === 'arc' && Math.abs(r - radius(w,h)*1.56)<.001);
      if (ring) {
        const pos = ops
          .slice(0, end)
          .filter(([op]) => op === 'translate')
          .at(-2)[1];
        seen.push({ pointer: x, error: pos - ring[1] });
      }
      if (get('line').textContent === W.count[2]) liftAt = Math.min(t + 15, liftAt);
    }
    observe();
  }
  const share = idle / t;
  const pass = longest <= 40 * 60 && share <= 0.15;
  console.log(
    pass ? 'PASS' : 'FAIL',
    w + '×' + h,
    'longest wait',
    (longest / 60).toFixed(2) + 's',
    'waiting',
    (100 * share).toFixed(2) + '%'
  );
  const more = ratios.length === 4 && ratios.every((x) => x >= 5);
  console.log(
    more ? 'PASS' : 'FAIL',
    'careful production / idle at 8, 15, 22, 28 min',
    ratios.map((x) => x.toFixed(2) + '×').join(' ')
  );
  if (integrated)
    console.log(
      'Moon / Bird / Bite / Lamp per checkpoint',
      comparisons.map((a) => a.map((x) => x.toFixed(2)).join('/')).join(' ')
    );
  console.log('Page hand · completed shows vs idle', receipts.map((x) => x.toFixed(2) + '×').join(' '));
  assert.ok(pass && more && receipts.length > 0 && receipts.every((x) => x >= 5));
  console.log(schooled && opened ? 'PASS' : 'FAIL', w + '×' + h, times);
  assert.ok(schooled && opened, 'Expected school and opening by 30 minutes');
  assert.equal(mounted.size, Math.min(4, companySize()) - 1);
  const orderOf = Object.keys(times);
  const must = [
    'knock',
    'counter',
    'stars',
    'wick',
    'copy',
    'bought',
    'forecast',
    'encore',
    'trick',
    'auto',
    'tourChoice',
    'tour',
    'class',
    'school',
    ...(companySize()>=4 ? ['lamp'] : []),
    'opening',
  ];
  for(const id of list.slice(companySize())) assert.ok(!orderOf.includes(id),id+' absent');
  assert.deepEqual(orderOf.filter(k=>must.includes(k)),must);
  assert.equal(state().run.assignments.filter(Boolean).length, 5);
  assert.ok(state().run.company.jobs.some(j => j.rehearsal.record > 0));
  const checkpoint = state();
  // Persist pagehide, since active hands never idle-save.
  const resumed = await page(w, h, leave());
  if(!resumed.get('paper').hidden) turn(resumed);
  resumed.click('begin');
  assert.equal(resumed.state().run.company.apprentices, 5);
  assert.equal(
    resumed.state().run.company.jobs[0].rehearsal.record,
    checkpoint.run.company.jobs[0].rehearsal.record
  );
  if (checkpoint.run.mode==='production' && checkpoint.scene) assert.equal(resumed.state().run.screen,'play');
  assert.deepEqual(resumed.state().scene?.path, checkpoint.scene?.path);
  return { times, state: checkpoint, longest: longest / 60, share, ratios };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [w, h] of [[414, 725], [320, 568], [390, 844], [1280, 720], [1222, 883]])
    await play(w, h, process.argv.includes('--trace'));
}
