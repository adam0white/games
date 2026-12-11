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
  function stop() {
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
  return { start, stop, paper, knock,
    gust: () => audio.noise(0.45, 0.025, 610),
    echo() { knock(true); audio.tone(816, 1.9, 0.038, 'sine', 6); },
    note(i) {
      const f = [392, 493.88, 587.33, 783.99][i];
      audio.tone(f, 0.94, 0.042);
      audio.tone(f * 2, 0.42, 0.009);
    }
  };
}
