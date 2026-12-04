// Lantern's menu music (round fifteen): oscillators only, quiet, sparse, and slow to repeat. The owner heard the old menu sound
// as static; it was a noise bed. These checks read the loop's plan and a stand-in audio context, so they run in node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { menuPlan, menuMusic, MENU_PEAK, CHORDS, CYCLE } from '../experiments/lantern/menu-music.js?v=1';

const plan = menuPlan(600, 7);

test('only sine and triangle notes, inside 40 Hz to 2.5 kHz, with soft attacks', () => {
  assert.ok(plan.length > 0);
  for (const n of plan) {
    assert.ok(['sine', 'triangle'].includes(n.type), `type ${n.type}`);
    assert.ok(n.freq >= 40 && n.freq <= 2500, `freq ${n.freq}`);
    assert.ok(n.attack >= 0.01, `attack ${n.attack}`);
    assert.ok(n.vol > 0 && n.dur > 0);
  }
  for (const n of plan.filter(n => n.kind === 'pad')) assert.ok(n.attack >= 1.5, 'pads swell in slowly');
});

test('the notes playing at once never add up past 0.2 (and stay under MENU_PEAK)', () => {
  let peak = 0;
  for (let t = 0; t < 600; t += 0.05) {
    const sum = plan.filter(n => n.at <= t && t < n.at + n.dur).reduce((a, n) => a + n.vol, 0);
    peak = Math.max(peak, sum);
  }
  assert.ok(peak < 0.2, `peak ${peak}`);
  assert.ok(peak <= MENU_PEAK + 1e-9, `peak ${peak} over the stated bound ${MENU_PEAK}`);
  assert.ok(MENU_PEAK < 0.2);
});

test('sparse: a few bell notes a minute, and the whole loop well under one note a second', () => {
  const bells = plan.filter(n => n.kind === 'bell').length / 10, all = plan.filter(n => n.kind !== 'partial').length / 10; // a bell's quiet partial is part of its note
  assert.ok(bells >= 8 && bells <= 30, `bells a minute ${bells}`);
  assert.ok(all <= 60, `notes a minute ${all}`);
});

test('slow evolution: at least eight distinct chords, and passes do not repeat their bells', () => {
  assert.ok(new Set(CHORDS.map(c => [...c].sort().join(','))).size >= 8);
  const bellsOf = k => plan.filter(n => n.kind === 'bell' && n.at >= k * CYCLE && n.at < (k + 1) * CYCLE).map(n => `${(n.at - k * CYCLE).toFixed(2)}:${n.freq.toFixed(1)}`).join(' ');
  assert.notEqual(bellsOf(0), bellsOf(1));
  assert.deepEqual(menuPlan(600, 7), plan, 'the same seed plans the same loop');
});

// A stand-in AudioContext that records what is made and every gain ramp.
function fakeContext() {
  const made = [], param = v => ({ value: v, ramps: [], setValueAtTime(x) { this.ramps.push(['set', x]); }, linearRampToValueAtTime(x) { this.ramps.push(['lin', x]); }, exponentialRampToValueAtTime(x) { this.ramps.push(['exp', x]); }, cancelScheduledValues() {} });
  const node = kind => { const n = { kind, connect: x => x, disconnect() {}, start() {}, stop() {} }; made.push(n); return n; };
  return {
    made, currentTime: 0, destination: node('destination'),
    createGain() { return Object.assign(node('gain'), { gain: param(1) }); },
    createOscillator() { return Object.assign(node('osc'), { type: 'sine', frequency: param(440) }); },
    createBiquadFilter() { return Object.assign(node('filter'), { type: 'lowpass', frequency: param(350), Q: param(1) }); },
    createBuffer() { made.push({ kind: 'buffer' }); throw new Error('no buffers'); },
    createBufferSource() { made.push({ kind: 'bufferSource' }); throw new Error('no buffer sources'); },
  };
}

test('the loop makes no noise source, and off brings its master gain to 0', () => {
  const ac = fakeContext(), m = menuMusic(ac, ac.destination, { seed: 3 });
  m.set(true);
  for (let i = 0; i < 40; i++) { ac.currentTime += 0.25; } // the scheduler's own timer is real; one pump at start already ran
  assert.ok(ac.made.some(n => n.kind === 'osc'), 'it plays notes');
  assert.ok(!ac.made.some(n => n.kind === 'buffer' || n.kind === 'bufferSource'), 'no buffer, so no noise bed');
  assert.ok(ac.made.filter(n => n.kind === 'osc').every(n => ['sine', 'triangle'].includes(n.type)));
  assert.deepEqual(m.master.gain.ramps.at(-1), ['lin', 1], 'on fades up');
  m.set(false);
  assert.deepEqual(m.master.gain.ramps.at(-1), ['lin', 0], 'off fades the master to 0');
  m.stop();
  assert.deepEqual(m.master.gain.ramps.at(-1), ['lin', 0]);
});
