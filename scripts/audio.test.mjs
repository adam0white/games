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
  globalThis.window = { AudioContext: class extends EventTarget {
    state = 'suspended'; currentTime = 0; sampleRate = 100;
    attempts = [];
    resume() {
      const attempt = Promise.withResolvers();
      this.attempts.push(attempt);
      return attempt.promise;
    }
    async close() { this.state = 'closed'; }
    async suspend() { this.state = 'suspended'; }
    createOscillator() { return node('tone'); }
    createBufferSource() { return node('noise'); }
    createBuffer() { return { getChannelData: () => [] }; }
    createBiquadFilter() { return node(); }
    createGain() { return node(); }
  } };
  return starts;
}

test('browser suspension and hold drop effects, running audio plays all cues immediately', async t => {
  const starts = audioPage(t);
  const s = sound(), cues = () => { s.tone(440); s.noise(); };
  cues(); s.ctx.state = 'interrupted'; cues();
  assert.deepEqual(starts, []);
  s.ctx.state = 'running'; cues();
  s.hold(); cues();
  assert.deepEqual(starts, ['tone', 'noise']);
  s.release();
  await Promise.resolve();
  cues();
  assert.deepEqual(starts, ['tone', 'noise'], 'no later effects on a frozen clock');
  s.ctx.state = 'running';
  s.ctx.attempts.at(-1).resolve();
  await Promise.resolve();
  assert.equal(starts.length, 2);
});

test('any successful resume or running state change consumes the unlock cue once', async t => {
  const starts = audioPage(t);
  for (const first of ['rejected', 'pending', 'statechange']) {
    const s = sound(), ac = s.unlock();
    s.tone(440);
    const [unlock, tone] = ac.attempts;
    if (first === 'rejected') { unlock.reject(new Error('blocked')); await Promise.resolve(); }
    ac.state = 'running';
    if (first === 'statechange') ac.dispatchEvent(new Event('statechange'));
    else tone.resolve();
    await Promise.resolve();
    assert.deepEqual(starts.splice(0), ['tone'], first);
    unlock.resolve(); tone.resolve();
    ac.dispatchEvent(new Event('statechange'));
    await Promise.resolve();
    assert.deepEqual(starts, [], 'no duplicate cue');
  }
});

for (const action of ['unlock', 'release']) test(`only the first fresh cue from the ${action} handler plays after resume`, async t => {
  const starts = audioPage(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const scenario of ['fresh', 'expired', 'later', 'muted', 'held', 'noise']) {
    let on = true;
    const s = sound({ on: () => on }), ac = s.unlock();
    if (action === 'release') {
      ac.state = 'running'; ac.attempts[0].resolve();
      await Promise.resolve();
      s.hold(); s.release();
    }
    if (scenario === 'later') await Promise.resolve();
    if (scenario === 'noise') s.noise();
    s.tone(660); s.noise();
    assert.deepEqual(starts, [], 'nothing scheduled on the suspended clock');
    if (scenario === 'muted') on = false;
    if (scenario === 'held') s.hold();
    now += scenario === 'expired' ? 150 : 30;
    ac.state = 'running';
    for (const attempt of ac.attempts) attempt.resolve();
    await Promise.resolve();
    assert.deepEqual(starts.splice(0), scenario === 'fresh' ? ['tone'] : scenario === 'noise' ? ['noise'] : [], scenario);
  }
});

test('failed setup closes the unpublished context and the next tap builds a new one', t => {
  audioPage(t);
  const contexts = [];
  const s = sound({ setup(ac) {
    contexts.push(ac);
    if (contexts.length === 1) throw new Error('node creation failed');
  } });
  assert.equal(s.unlock(), null);
  assert.equal(s.ctx, null);
  assert.equal(contexts[0].state, 'closed');
  const ac = s.unlock();
  assert.equal(contexts.length, 2);
  assert.notEqual(ac, contexts[0]);
  assert.equal(ac, contexts[1]);
  assert.equal(s.ctx, ac);
});
