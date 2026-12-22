import test from 'node:test';
import assert from 'node:assert/strict';
import { sound } from '../experiments/kit/audio.js';

function audioPage(t) {
  t.after(() => { delete globalThis.window; delete globalThis.addEventListener; });
  const starts = [];
  const node = type => ({
    connect: dest => dest, start: () => starts.push(type), stop() {},
    frequency: { setValueAtTime() {} }, Q: {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
  });
  globalThis.addEventListener = () => {};
  globalThis.window = { AudioContext: class {
    state = 'suspended'; currentTime = 0; sampleRate = 100;
    ready = Promise.withResolvers();
    resume() { return this.ready.promise; }
    async suspend() { this.state = 'suspended'; }
    createOscillator() { return node('tone'); }
    createBufferSource() { return node('noise'); }
    createBuffer() { return { getChannelData: () => [] }; }
    createBiquadFilter() { return node(); }
    createGain() { return node(); }
  } };
  return starts;
}

test('browser suspension drops stale effects, a kit release keeps its immediate cues', async t => {
  const starts = audioPage(t);
  const s = sound(), cues = () => { s.tone(440); s.noise(); };
  cues(); s.ctx.state = 'interrupted'; cues();
  assert.deepEqual(starts, []);
  s.ctx.state = 'running'; cues();
  s.hold(); cues();
  assert.deepEqual(starts, ['tone', 'noise']);
  s.release(); cues(); // resume() has not updated state yet
  assert.deepEqual(starts, ['tone', 'noise', 'tone', 'noise']);
  await Promise.resolve();
  cues();
  assert.equal(starts.length, 4, 'no further effects on a frozen clock');
});

test('only the first fresh cue from the unlock handler plays after resume', async t => {
  const starts = audioPage(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const scenario of ['fresh', 'expired', 'later', 'muted', 'held', 'noise']) {
    let on = true;
    const s = sound({ on: () => on }), ac = s.unlock();
    if (scenario === 'later') await Promise.resolve();
    if (scenario === 'noise') s.noise();
    s.tone(660); s.noise();
    assert.deepEqual(starts, [], 'nothing scheduled on the suspended clock');
    if (scenario === 'muted') on = false;
    if (scenario === 'held') s.hold();
    now += scenario === 'expired' ? 500 : 30;
    ac.state = 'running';
    ac.ready.resolve();
    await ac.ready.promise;
    assert.deepEqual(starts.splice(0), scenario === 'fresh' ? ['tone'] : scenario === 'noise' ? ['noise'] : [], scenario);
  }
});
