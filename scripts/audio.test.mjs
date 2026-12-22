import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sound } from '../experiments/kit/audio.js';

function audioPage(t, pitches = []) {
  t.after(() => { delete globalThis.window; delete globalThis.addEventListener; });
  const starts = [];
  const node = type => ({
    connect: dest => dest, start: () => starts.push(type), stop() {},
    frequency: { setValueAtTime(f) { pitches.push(f); }, exponentialRampToValueAtTime() {} }, Q: {},
    gain: { cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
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

for (const action of ['unlock', 'release']) test(`${action} keeps ${action === 'unlock' ? 'one cue' : 'the synchronous group'} only while fresh`, async t => {
  const starts = audioPage(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { sound } = await import(`../experiments/kit/audio.js?clock=${action}`);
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
    const expected = scenario === 'fresh' ? ['tone', 'noise'] : scenario === 'noise' ? ['noise', 'tone', 'noise'] : [];
    assert.deepEqual(starts.splice(0), action === 'unlock' ? expected.slice(0, 1) : expected, scenario);
  }
});

test('release preserves chords and deferred transitions across nested unlocks exactly once', async t => {
  const pitches = [];
  audioPage(t, pitches);
  for (const [game, notes] of [
    ['Night Bells', ['unlock', 'release', 523.25, 523.25 * 2.01, 523.25 * 3]],
    ['Thankful', ['release', 'unlock', 523.25, 784]],
    ['Two Advisors card', ['release', 392, 660]],
    ['Two Advisors day', ['release', 392, 523]],
    ['Two Advisors season end', ['release', 392, 'unlock']],
    ['Alibi', ['release', 'unlock', 392, 523]],
  ]) {
    const s = sound(), ac = s.unlock();
    ac.state = 'running'; s.hold();
    for (const note of notes) typeof note === 'number' ? s.tone(note) : s[note]();
    await Promise.resolve();
    s.tone(999); // outside the handler
    assert.deepEqual(pitches, [], game);
    ac.state = 'running'; ac.dispatchEvent(new Event('statechange'));
    for (const attempt of ac.attempts) attempt.resolve();
    await Promise.resolve();
    assert.deepEqual(pitches.splice(0), notes.filter(Number.isFinite), game);
  }
});

test('a release has one absolute deadline even if a nested unlock and later notes come near expiry', async t => {
  const starts = audioPage(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { sound } = await import('../experiments/kit/audio.js?deadline');
  const s = sound(), ac = s.unlock();
  ac.state = 'running'; s.hold(); s.release();
  now = 10; s.tone(392);
  now = 140; s.unlock(); s.noise();
  now = 150; ac.state = 'running'; ac.dispatchEvent(new Event('statechange'));
  assert.deepEqual(starts, []);
});

test('slowing the game clock after module load cannot extend a cue deadline', async t => {
  const starts = audioPage(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { sound } = await import('../experiments/kit/audio.js?slow');
  t.mock.method(performance, 'now', () => now * 0.1);
  const s = sound(), ac = s.unlock();
  s.tone(440);
  now = 151; ac.state = 'running'; ac.dispatchEvent(new Event('statechange'));
  assert.deepEqual(starts, []);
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

// Run the pages' own setup and recovery code without mounting their UI.
const page = path => readFileSync(new URL('../experiments/' + path, import.meta.url), 'utf8');

test('Night Sand can hush after the noise gain was created but the grit source failed', t => {
  audioPage(t);
  const src = page('small/night-sand/main.js');
  const build = new Function('sound', 'save', `
    let inkFlow = 1, noiseGain, noiseFilter, gritGain, gritFilter;
    ${src.slice(src.indexOf('const audio = sound('), src.indexOf('// The hiss follows'))}
    return { audio, hush, flow: () => inkFlow };`);
  const { audio, hush, flow } = build(sound, { sound: true });
  const fail = t.mock.method(window.AudioContext.prototype, 'createBuffer');
  fail.mock.mockImplementationOnce(() => { throw Error('grit'); }, 1);
  assert.equal(audio.unlock(), null);
  assert.equal(fail.mock.callCount(), 2);
  hush();
  assert.equal(flow(), 0);
  assert.ok(audio.unlock());
  hush();
});

test('Ducklings only publishes the water gain once the source starts', t => {
  audioPage(t);
  const src = page('ducklings/index.html');
  const build = new Function('sound', 'data', `
    ${src.slice(src.indexOf('let water = null, mus'), src.indexOf('const tone = (...a)'))}
    return { snd, water: () => water };`);
  const { snd, water } = build(sound, { sound: true });
  t.mock.method(window.AudioContext.prototype, 'createBufferSource', () => ({
    connect: dest => dest, start() { throw Error('water'); },
  }));
  assert.equal(snd.unlock(), null);
  assert.equal(water(), null);
});

test('Lantern starts only the recovered score with the current river seed and keeps it on later resumes', t => {
  audioPage(t);
  const src = page('lantern/index.html'), starts = [];
  const music = ac => ({ volume() {}, start(seed) { starts.push({ ac, seed }); } });
  let fail = true;
  const menuMusic = () => { if (fail) throw Error('menu music'); return {}; };
  const build = new Function('sound', 'music', 'menuMusic', `
    const read = () => null, s = { seed: 731 }, paused = true;
    ${src.slice(src.indexOf('let water, waterGain'), src.indexOf('function soundSet('))}
    const RESUME_LOOK = 500, mouseAt = null, show = () => {}, goOn = () => {}, setTimeout = () => {};
    const $ = () => ({ querySelector: () => ({}), style: { setProperty() {} }, classList: { remove() {}, add() {} } });
    let resumeAt = 0, resumeTimer, target, slide, lookFrom;
    ${src.match(/function resume\(\) \{[\s\S]*?\n\}/)[0]}
    return { snd, begin() { audio(); song?.start(s.seed); }, resume() { resumeAt = 0; snd.hold(); resume(); },
      output: () => master?.gain.value };`);
  const game = build(sound, music, menuMusic);
  game.begin();
  assert.equal(game.snd.ctx, null);
  assert.deepEqual(starts, [], 'no scheduler on the closed context');
  assert.equal(game.output(), undefined);
  fail = false;
  game.resume();
  assert.ok(game.snd.ctx);
  assert.equal(game.output(), 0);
  game.resume();
  assert.deepEqual(starts, [{ ac: game.snd.ctx, seed: 731 }]);
});
