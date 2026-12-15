import {through} from './harness.mjs';
// Run the actual page listeners, including pointer capture, against the
// last unmodified 0.4.0 desktop page-bot save. Freeze only the away clock.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { page, trace } from './harness.mjs';
import { handFor } from './page-bot.mjs';
import { roster, list, loadJobs, companySize } from './test-roster.mjs';
import { act, view, step, restore } from './sim.js';
import { cards, linkId } from './unlock.js';
import { edges, measure } from './thread.js';
import { words as W } from './text.js';
import { copyTicks } from './copy.js';

const raw = gunzipSync(readFileSync(new URL('./page-040.json.gz', import.meta.url))).toString();
const old = JSON.parse(raw);
const now = Date.now;
Date.now = () => old.at;
const w = 414, h = 725;
const load = data => page(w, h, JSON.stringify(data));
const saved = p => p.state();
const begin = async data => {
  const p = await load(data);
  assert.equal(p.get('begin').textContent, W.resume);
  through(p); p.click('begin'); through(p);
  p.frame();
  return p;
};
function clean(p) {
  for (const id of ['liveHelper','playNext','moonTale','climb','advice','habit','caption'])
    assert.doesNotMatch(p.get(id).textContent, /undefined|NaN|\[object Object\]/, id);
}
function perform(p, n, mode) {
  const data = saved(p);
  assert.equal(data.run.mode, mode);
  assert.equal(data.run.job, n);
  const phases=new Set();
  const hand = handFor(data, w, h, p.event);
  for (let tick = 0; tick < 24000 && p.get('card').hidden; tick++) {
    phases.add(p.get('stage').dataset.guide);
    hand();
    p.frame();
    through(p);
  }
  if(mode==='learn') assert.deepEqual([...phases],['show','wait','try'],list[n-1]);
  const { result, run } = saved(p);
  assert.ok(result?.passed, list[n-1] + ' ' + mode + ' ' + JSON.stringify(result?.parts));
  assert.equal(run.screen, 'result');
  if(mode==='learn'){
    assert.ok(p.get('plot').hidden && !p.get('verdict').textContent);
    assert.equal(p.get('kind').textContent,W.coachWords.complete);
    return result;
  }
  if(run.change?.guided){
    assert.ok(p.get('plot').hidden && p.get('scores').hidden && !p.get('verdict').textContent);
    assert.equal(p.get('payout').textContent,mode==='production'?W.guidedFee(W.exact(run.change.liveEchoes)):W.guided);
    clean(p);
    return result;
  }
  // A shared grade may span several named parts. Check every label/value pair.
  const grades=p.get('scores').children.flatMap(el=>el.getAttribute('role')==='meter'
    ?[[el.getAttribute('aria-label'),el.getAttribute('aria-valuenow')+'%']]
    :el.children[0].textContent.split(' · ').map(name=>[name,el.children[1].textContent]));
  assert.deepEqual(grades.sort(),roster.get(n).meta.parts.map((key,i)=>
    [W.coachWords.names[n-1][i],Math.round(result.parts[key]*100)+'%']).sort());
  clean(p);
  return result;
}
function place(p, index, id) {
  p.goPage('school');
  const post=k=>['wicks','cloth','seats',...list].indexOf(k);
  const old=saved(p).run.assignments[index];
  if(old)p.get('pupils').children[post(old)].children[1].click();
  p.place(post(id));
  assert.ok(saved(p).run.assignments.includes(id));
}
// Make the next class affordable by earning, never by changing job ids.
function fund(s, target) {
  const f = view(s).forecasts[target];
  assert.ok(f.ready);
  for (let n=0; !view(s).forecasts[target].canReset && n<8; n++)
    step(s, view(s).forecasts[target].next.seconds + 0.1);
  assert.ok(view(s).forecasts[target].canReset, target+' forecast');
}
function prepareClass(s) {
  for (const target of ['encore', 'tour']) {
    if (s.bookings || (s.applause && target === 'encore')) continue;
    fund(s, target);
    assert.ok(act(s, { type: target, venue: 'loft' }));
  }
  fund(s, 'school');
}
function enroll(s, size) {
  while (s.apprentices < size) {
    prepareClass(s);
    assert.ok(act(s, { type: 'school', specialty: 2 }));
  }
}
try {
  assert.equal(old.run.company.version, '0.4.0');
  let p = await page(w, h, raw);
  assert.equal(p.get('stage').dataset.scene, 'house');
  // Capture the exact settlement before the first earned frame.
  const current=saved(p);
  const ops = trace(p.frame);
  const afterFrame=step(structuredClone(current.run.company),1/60);
  assert.equal(saved(p).run.company.lifetime,afterFrame.lifetime);
  assert.ok(ops.some(([op]) => op === 'drawImage') && ops.some(([op]) => op === 'fillRect'));
  assert.equal(p.state().run.company.version,'0.44.1');
  through(p); p.click('begin'); through(p);
  const migrated=structuredClone(current.run.company);
  for(const j of migrated.jobs.filter(j=>j.take)) {
    const {quality,target}=j.student;
    assert.ok(quality >= .69*target && quality <= .72*target);
    delete j.student;
  }
  assert.equal(current.run.screen,'house');
  assert.equal(current.scene,null);
  for(let i=1;i<=3;i++){
    const book=h=>i===1?h:h.roles[i];
    const j=migrated.jobs[i-1];
    assert.deepEqual(j.takes,old.run.company.jobs[i-1].takes);
    const a=book(current.run).library[j.take.id], b=book(old.run).library[j.take.id];
    for(const k of ['job','seed','ticks'])assert.equal(a[k],b[k]);
  }
  assert.ok(migrated.echoes>=old.run.company.echoes);
  assert.equal(migrated.lifetime-old.run.company.lifetime,current.run.change.burst);
  assert.ok(migrated.jobs[0].rehearsal.points>=old.run.company.jobs[0].rehearsal.points);
  for (const k of ['job','mode','assignments']) assert.deepEqual(current.run[k], old.run[k]);
  for (const k of ['completed','job','schools','encores','tours','gear','applause','bookings'])
    assert.deepEqual(migrated[k],old.run.company[k]);
  for (const [i,j] of migrated.jobs.entries()) assert.deepEqual(j.takes,old.run.company.jobs[i].takes);
  p=await load(current);through(p);p.click('begin');through(p);
  assert.equal(saved(p).run.company.lifetime,migrated.lifetime);
  console.log('PASS real 0.4.0 production → 0.44.1, three libraries and one settlement across two reloads');

  const six = await loadJobs(async id => {
    const n = list.indexOf(id) + 1;
    if (n === 7) throw Object.assign(Error('absent'), {code:'ERR_MODULE_NOT_FOUND'});
    const job = roster.get(n);
    return [job, job];
  });
  assert.ok(!six.has(7) && six.has(6));
  const prev = roster.get(7);
  roster.delete(7);
  assert.equal(companySize(), 6);
  if (prev) roster.set(7, prev);
  assert.deepEqual(list.slice(3), ['lamp','call','street','answer','towns','night']);
  assert.deepEqual(view(current.run.company).jobs.slice(3).map(j => j.school), [5,9,11,12,13,15]);

  place(p, 0, 'bird');
  const before = saved(p);
  const baseline = structuredClone(before.run.company);
  const boosted = structuredClone(baseline);
  assert.ok(act(baseline, {type:'place', places:{}}));
  for (const s of [baseline, boosted]) step(s, 300);
  const delta = s => s.jobs[1].rehearsal.points - before.run.company.jobs[1].rehearsal.points;
  assert.ok(delta(baseline) > 0 && Math.abs(delta(boosted) / delta(baseline) - 1.28) < 1e-7);
  place(p,saved(p).run.assignments.indexOf('bird'),'seats');
  assert.equal(saved(p).run.company.places.bird, undefined);
  console.log('PASS one paper pupil moves between a rehearsal and a prop, helper gains 28%');

  for (let n = 4; n <= companySize(); n++) {
    const data = saved(p), s = data.run.company;
    s.orders = {};
    const required = view(s).jobs[n-1].school;
    enroll(s, required);
    assert.ok(s.job >= n && s.apprentices >= required);
    assert.equal(view(s).jobs[n-1].playable, true);
    if (n < 9) assert.equal(view(s).jobs[n].playable, false);
    assert.deepEqual(restore(s), s);
    p = await begin(data);
    if (n === 5) {
      p.goPage('school');assert.ok(p.get('pupils').children.length>=6);
      place(p, 5, 'lamp');
    }
    const id = list[n - 1];

    assert.ok(saved(p).run.unlocked.includes(id),id);
    p.click(id); through(p);
    perform(p, n, 'learn');
    p.click('go'); through(p);
    perform(p,n,'take');assert.ok(saved(p).run.change.guided);p.click('retry');through(p);
    const take = perform(p, n, 'take');
    const result = saved(p);
    assert.equal(result.run.company.completed, n);
    const incoming=[];
    for (let source=1;source<=n;source++) {
      const stored=source===1?result.run:result.run.roles[source];
      const takeId=result.run.company.jobs[source-1].take.id;
      incoming.push(...edges(roster.get(source),stored.library[takeId],takeId)
        .filter(edge=>edge.target===n).map(linkId));
    }
    assert.deepEqual(incoming.sort(),Object.keys(cards).filter(k=>k.startsWith(id+'_')).sort());
    assert.ok(incoming.every(k=>result.run.unlocked.includes(k) || result.run.after?.some(m=>m.kind==="unlock" && m.id===k)),id+' missing a link');
    assert.equal(view(result.run.company).flags.ending, n >= 7);
    if (n === 7) assert.ok(p.get('kind').textContent && p.get('verdict').textContent);
    for (const edge of edges(roster.get(n), take.take, 1)) {
      assert.ok(edge.target && edge.from && Number.isFinite(edge.value));
      assert.doesNotMatch(measure(edge), /NaN|undefined/);
    }
    p.click('go'); through(p);
    p.frames(84);
    clean(p);
    p.click('settings');
    const mid = saved(p);
    assert.equal(mid.run.screen, 'replay');
    p = await begin(mid);
    p.frames(copyTicks - mid.run.age); through(p);
    assert.ok(!p.get('house').hidden);
    assert.equal(saved(p).run.company.seen, n);
    assert.ok(saved(p).run.copied.includes(n));
    clean(p);
    console.log('PASS', id, 'lesson, take, promotion, mid-copy reload, house · save chars', p.store.get(p.key).length);
    if (n <= 6) {
      p.click('perform');
      perform(p,n,'production');assert.ok(saved(p).run.change.guided);p.click('retry');through(p);
      const show = perform(p, n, 'production');
      assert.ok(show.banked > 0);
      p.click('go'); through(p);
      const paid = saved(p).run.company;
      p.click('open');
      assert.equal(p.get('partTitle').dataset.job,String(n));through(p);
      const after = saved(p).run.company;
      assert.ok(after.jobs[n-1].rehearsal.record > paid.jobs[n-1].rehearsal.record);
      assert.equal(after.jobs[n-1].rehearsal.points, 0);
      // Other parts can rehearse during the hold. Compare with the same
      // elapsed company time and no opening, down to sub-tick roundoff.
      const observed=after.work-paid.work;
      assert.ok(Math.abs(observed-37/60)<.02,observed);
      // The harness batches six ticks per paint. The 600 ms hold
      // commits before ticks 31–36. Compare receipts with
      // an independent frame-by-frame opening and all other fields
      // with no opening, as their rehearsal must remain unaffected.
      const opened=structuredClone(paid);
      for(let tick=1;tick<=Math.round(observed*60);tick++){
        if(tick===31)assert.ok(act(opened,{type:'open',job:n}));
        step(opened,1/60);
      }
      step(paid,observed);
      for(let i=0;i<n-1;i++)paid.jobs[i].earnedEchoes=opened.jobs[i].earnedEchoes;
      const earlier=state=>JSON.parse(JSON.stringify(state.jobs.slice(0,n-1),(_,v)=>
        typeof v==='number'?Number(v.toPrecision(9)):v));
      assert.deepEqual(earlier(after),earlier(paid));
      p.click('trick');
      assert.ok(perform(p, n, 'trick').band > 0);
      p.click('go'); through(p);
      console.log('PASS', id, 'production, single opening, trick');
      if (n === 4) {
        const school = saved(p);
        prepareClass(school.run.company);
        p = await begin(school);
        p.click('bird'); through(p);
        p.click('school'); through(p);
        assert.equal(p.get('classReset').dataset.target,'school');
        p.click('reset'); through(p);
        const teaching = saved(p);
        assert.equal(teaching.run.teaching, true);
        assert.equal(teaching.run.company.classes.at(-1).job, 2);
        const reload=await begin(teaching);
        assert.equal(saved(reload).run.screen,'house');
        p=await begin(school);
        p.click('bird');through(p);p.click('school');through(p);p.click('reset');through(p);
        perform(p, 2, 'take');
        p.click('go'); through(p);
        const trained = saved(p).run;
        assert.equal(trained.screen, 'house');
        assert.equal(trained.company.classes.at(-1).job, 2);
        const prior = structuredClone(trained.company);
        prior.classes.at(-1).job = 1;
        const live = s => {
          const points = () => s.jobs[1].rehearsal.points;
          const before = points();
          assert.ok(act(s, { type: 'production', job: 2, seconds: 150, streak: 1, banked: 10 }));
          return points() - before;
        };
        assert.ok(Math.abs(live(trained.company) / live(prior) - 1.1) < 1e-6);
        console.log('PASS Bird specialty, reload while teaching, +10% to live Bird points');
      }
    }
  }
} finally {
  Date.now = now;
}
