import test from 'node:test';
import assert from 'node:assert/strict';
import { sound } from '../experiments/kit/audio.js';

test('browser suspension drops stale effects, a kit release keeps its immediate cues', async () => {
  const starts = [];
  const node = type => ({
    connect: dest => dest, start: () => starts.push(type), stop() {},
    frequency: { setValueAtTime() {} }, Q: {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
  });
  globalThis.addEventListener = () => {};
  globalThis.window = { AudioContext: class {
    state = 'suspended'; currentTime = 0; sampleRate = 100;
    resume() { return new Promise(() => {}); }
    async suspend() { this.state = 'suspended'; }
    createOscillator() { return node('tone'); }
    createBufferSource() { return node('noise'); }
    createBuffer() { return { getChannelData: () => [] }; }
    createBiquadFilter() { return node(); }
    createGain() { return node(); }
  } };
  try {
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
  } finally { delete globalThis.window; delete globalThis.addEventListener; }
});
