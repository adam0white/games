import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { jobs } from './econ.js';
import { earningFactor } from './sim.js';
import { keepFlourish, learn, perform, quality, validate, retime, summary } from './take.js';
import { environment, trace } from './harness.mjs';
import * as cast from './cast/index.js';

export async function checkJob(id) {
  assert.match(id, /^[a-z][a-z0-9-]*$/);
  const url = new URL('./jobs/' + id + '/rules.js', import.meta.url);
  assert.doesNotMatch(
    readFileSync(url, 'utf8'),
    /\b(Date|performance|document|window)\s*[.(]|Math\s*\.\s*random/
  );
  const { meta, create, replay, sets, bots, carried } = await import(url);
  assert.equal(meta.id, id);
  const seed = 12,
    changed = sets(seed, 10, 'square');
  function play(bot, mode = 'take', n = 1) {
    const sim = create({ seed, mode, set: sets(seed, n), inherit: {}, pace: 'standard' });
    for (let k = 0; k < 19000 && !sim.done(); k++) sim.step(bot(sim));
    const r = sim.result();
    for (const part of meta.parts) assert.ok(r.parts[part] >= 0 && r.parts[part] <= 1, part);
    return { ...r, done: sim.done() };
  }
  // The first pointer lift once let a zero-score Bite lesson pass.
  // Probe the public result on every job, independently of the host.
  const lesson=play(bots.careful,'learn');
  assert.ok(lesson.done && lesson.passed && quality(lesson.parts)>0,id+' lesson');
  let lessonFrames=0;
  const early=sim=>lessonFrames++<5 ? bots.careful(sim) : {down:false,x:.5,y:.7};
  for(const hand of [early,bots.still,bots.repeat,bots.primary]){
    const r=play(hand,'learn');
    assert.ok(!r.passed && !r.take?.passed,id+' unearned lesson');
  }
  console.log('PASS',id,'positive lesson, early lift and three idle hands rejected');
  for (const mode of ['take', 'production']) {
    const a = play(bots.careful, mode),
      b = play(bots.sloppy, mode);
    const score = (r) => (mode === 'take' ? quality(r.parts) : r.work);
    assert.ok(a.done && a.passed && score(a) > 0 && score(a) >= 1.5 * score(b), mode);
    if (mode === 'production') assert.ok(id==='moon'?a.seconds>=40 && a.seconds<=90:a.seconds >= 120 && a.seconds <= 300);
    console.log('PASS', id, mode, 'careful / sloppy', score(a).toFixed(3), score(b).toFixed(3));
    for (const k of ['still', 'repeat', 'primary']) {
      const r = play(bots[k], mode);
      assert.ok(!r.passed && !r.take?.passed, k + ' passed ' + mode);
      if (k === 'still') assert.equal(score(r), 0);
      if (mode === 'production') assert.equal(r.banked, 0, k + ' earned a bonus');
      console.log('PASS', id, mode, k, 'failed to pass');
    }
  }
  const good = play(bots.careful),
    t = JSON.parse(JSON.stringify(good.take));
  assert.ok(validate(t) && t.passed);
  assert.deepEqual(t, good.take);
  assert.deepEqual(retime(t, t.anchors), t);
  assert.ok(!validate({ ...t, path: t.path.slice(1) }));
  assert.ok(quality(good.parts) > quality(play(bots.retry).parts));
  for (const key of meta.parts) {
    const [a, b] = bots.isolate[key].map((bot) => play(bot).parts);
    assert.ok(a[key] < b[key], key);
    assert.deepEqual({ ...a, [key]: b[key] }, b);
  }
  const pair = bots.styles.map((bot) => play(bot).take);
  assert.equal(quality(pair[0].parts), quality(pair[1].parts));
  assert.notDeepEqual(summary(pair[0]), summary(pair[1]));
  for (const take of [...pair, t]) {
    const facts = JSON.parse(JSON.stringify(summary(take, 17)));
    assert.equal(facts.takeId, 17);
    assert.equal(facts.job, id);
    const links = carried(facts);
    assert.ok(links.length > 0);
    assert.deepEqual(links, JSON.parse(JSON.stringify(links)));
    assert.deepEqual(links, carried(JSON.parse(JSON.stringify(facts))));
    for (const link of links) {
      assert.deepEqual(Object.keys(link).sort(), ['from', 'label', 'to', 'value']);
      assert.ok(Number.isFinite(link.value) && link.label.length > 0);
      const { anchor, tick } = link.from;
      assert.ok(Number.isInteger(tick) && tick >= 0 && tick <= take.ticks);
      assert.equal(take.anchors[take.path[tick][0]].name, anchor);
    }
  }
  assert.notDeepEqual(...pair.map(t => carried(summary(t))));
  const pupil = () => ({ efficiency: jobs[meta.number - 1].efficiency, phrase: 0 });
  const start = learn(pupil(), [t], 0);
  assert.equal(perform(start, t).quality,.3 * quality(t.parts));
  const styled={...structuredClone(start),quality:.92*start.best};
  const earning=()=>earningFactor({job:meta.number,student:styled});
  const baseline=earning();
  const swing=n=>({n,side:'left',offsets:Array(30).fill(.31)});
  for (let n=1;n<=3;n++) {
    assert.ok(keepFlourish(styled,swing(n)));
    assert.ok(!keepFlourish(styled,swing(n)));
    assert.equal(perform(styled,t).quality,.92*start.best);
    assert.ok(Math.abs(earning()/baseline-(1+n*.03))<1e-8,'style pays even at cap');
  }
  assert.ok(!keepFlourish(styled,swing(4)));
  if (id==='moon') {
    const withStyle=carried({...summary(t),flourishes:styled.flourishes});
    for (const edge of withStyle) assert.deepEqual(edge.flourishes,[1,2,3].map(n=>({n,side:'left'})));
    assert.deepEqual(withStyle.map(({flourishes,...e})=>e),carried(summary(t)));
  }
  const watching = learn(structuredClone(start), [t], 6, true);
  const practising = learn(structuredClone(start), [t], 6);
  assert.ok(watching.quality > practising.quality + .1 * quality(t.parts));
  const styleMemory = (a,b) => learn(pupil(), [
    { quality:a, style:{lean:-1} }, {quality:b, style:{lean:1}}
  ],6);
  assert.ok(styleMemory(.6,.6).style.lean>0 && styleMemory(.8,.2).style.lean<0);
  const raised = learn(pupil(),[{quality:.4,style:{lean:0}}],7200);
  assert.ok(raised.target <= .4);
  learn(raised,[{quality:.9,style:{lean:.3}}],0,true);
  assert.ok(raised.target > .4 && raised.quality>.4 && raised.quality<=.9);
  const student = structuredClone(start);
  for (let k = 0; k < 300; k++) {
    const q = perform(student, t).quality;
    learn(student, [], 6);
    assert.ok(student.quality >= q && student.quality <= quality(t.parts));
  }
  assert.ok(student.quality > .55 * quality(t.parts));
  const styles = pair.map(example => perform(learn(pupil(), [example], 600, true), changed).style);
  if (JSON.stringify(pair[0].style) !== JSON.stringify(pair[1].style)) assert.notDeepEqual(...styles);
  const rehearsing = replay(t, changed, { motor: perform(start, t) });
  for (let i=0; i<19000 && !rehearsing.done(); i++) rehearsing.step();
  assert.ok(rehearsing.done());
  assert.deepEqual(t, good.take);
  console.log('PASS', id, 'learned quality, ceiling, habits, watching and changed set');
  const get = environment(),
    canvas = get('stage'),
    ctx = canvas.getContext('2d');
  const { mount, thumb } = await import('./jobs/' + id + '/view.js');
  const renderer = mount(canvas, { look: 'a', cast, sound: {}, motion: 'full' });
  renderer.resize();
  function frames(t) {
    const s = replay(t, changed),
      result = [];
    for (let i = 0; !s.done() && i < 10000; i++) {
      s.step({});
      if (i % 61 === 0) {
        const v = s.view();
        result.push(trace(() => thumb(ctx, { x: 0, y: 0, w: 160, h: 120 }, v, cast)));
        if (i % 305 === 0) renderer.draw(v, i / 60);
      }
    }
    assert.ok(s.done());
    return result;
  }
  frames(pair[0]); // Warm sprite caches before comparing draw calls.
  const first = frames(pair[0]);
  assert.deepEqual(first, frames(pair[0]));
  assert.notDeepEqual(first, frames(pair[1]));
  renderer.dispose();
  console.log('PASS', id, 'round trip, retry, isolated parts, distinct drawn replays');
  const shows = [1, 10, 40].map((n) => sets(seed, n));
  for (const k of ['motion', 'crossing', 'cue']) assert.equal(new Set(shows.map((s) => s[k])).size, 3, k);
  for (const s of shows) {
    assert.deepEqual(sets(seed, s.n), s);
    assert.ok(play(bots.careful, 'production', s.n).passed);
    console.log('PASS set', s.n, JSON.stringify(s));
  }
  assert.ok(play(bots.careful, 'trick').band > 0 && !play(bots.still, 'trick').band);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await checkJob(process.argv[2] || 'moon');
