import { HZ } from './jobs/moon/lesson.js';
import { sound } from '../kit/audio.js';

// All cues start on the kit's unlocked context. Keep the room on a
// separate gain so switching sound off never leaves a drone behind.
export function makeSound(enabled) {
  let room;
  const audio = sound({ on: enabled, setup(ac) {
    room = ac.createGain();
    room.gain.value = 0.003;
    room.connect(ac.destination);
    for (const hz of [87.3, 131.1, 132.4]) {
      const tone = ac.createOscillator();
      tone.frequency.value = hz;
      tone.connect(room);
      tone.start();
    }
  } });
  function start() {
    if (!enabled()) return;
    audio.release();
    const ac = audio.unlock();
    if (room && ac) room.gain.setTargetAtTime(0.003, ac.currentTime, 0.08);
  }
  // One short struck-wood sample, scheduled three times on the same
  // clock. The intervals cannot stretch when a render frame is slow.
  let wood, scheduled;
  const taps = [];
  function cancel() {
    for (const { source, at } of taps) {
      if (at > audio.ctx.currentTime) source.stop();
    }
    taps.length = 0;
    scheduled = null;
  }
  function rhythm(set, t) {
    const ac = audio.ctx;
    if (!ac || !enabled() || !set.step || t < set.first - HZ / 2 || t > set.third || scheduled === set) return;
    cancel();
    if (!wood) {
      wood = ac.createBuffer(1, Math.ceil(ac.sampleRate * 0.26), ac.sampleRate);
      const data = wood.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const s = i / ac.sampleRate;
        const a = 2 * Math.PI * (208 * s - 90 * s * s);
        data[i] = Math.min(1, 1200 * s) * (0.29 * Math.sin(a) * Math.exp(-28 * s) +
          0.14 * Math.sin(a * 1.59) * Math.exp(-44 * s) + 0.09 * Math.sin(a * 0.5) * Math.exp(-23 * s) +
          0.18 * Math.sin(a * 5.8) * Math.exp(-180 * s) + 0.12 * Math.sin(a * 11.4) * Math.exp(-300 * s));
      }
    }
    scheduled = set;
    const now = ac.currentTime;
    for (const k of set.knocks) {
      if (k < t) continue;
      const source = ac.createBufferSource(), at = now + (k - t) / HZ;
      source.buffer = wood;
      source.connect(ac.destination);
      source.start(at);
      taps.push({ source, at });
    }
  }
  function stop() {
    cancel();
    if (room && audio.ctx) room.gain.value = 0;
    audio.hold();
  }
  function paper() {
    audio.noise(0.12, 0.044, 3700);
    audio.noise(0.26, 0.036, 1770);
  }
  function knock(answer = false) {
    const root = answer ? 272 : 208;
    audio.noise(0.032, 0.17, 1230);
    audio.tone(root, 0.19, 0.2, 'sine', -37);
    audio.tone(root * 1.59, 0.13, 0.091, 'sine', -64);
    audio.tone(root * 3.08, 0.053, 0.041, 'triangle', -95);
    audio.tone(root * 0.5, 0.27, 0.047, 'sine', -14);
  }
  return { start, stop, paper, knock, rhythm, cancel,
    prop(item) {
      if (item === 'wicks') audio.noise(.24, .055, 1280);
      else if (item === 'cloth') paper();
      else {
        audio.tone(178, .29, .047, 'triangle', -44);
        audio.tone(353, .25, .017, 'sine', -78);
      }
    },
    gust: () => audio.noise(0.45, 0.025, 610),
    echo() { knock(true); audio.tone(816, 1.9, 0.038, 'sine', 6); },
    note(i) {
      const f = [392, 493.88, 587.33, 783.99][i];
      audio.tone(f, 0.94, 0.042);
      audio.tone(f * 2, 0.42, 0.009);
    }
  };
}
