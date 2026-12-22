import { sound, musicSwitch } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

// Every sound is a few tones or a burst of noise. A soft bed plays under it.
export function audio(on, rec, lang) {
  const music = musicSwitch({ rec, lang, buttons:['music'] });
  const snd = sound({ on, music:{ preset:'flute', bpm:104, volume:.22, seed:33 } });
  const { fx, bump } = feedback({ canSound:on });
  const cues = {
    select() { snd.tone(620, .09, .05, 'triangle', 90); },
    no() { snd.tone(300, .16, .07, 'square', -90); snd.tone(210, .2, .05, 'triangle', -40); },
    sub() { snd.tone(440, .1, .05, 'triangle', 220); snd.tone(660, .14, .04, 'triangle', 110); },
    whistle() { snd.tone(2100, .34, .045, 'square', 60); snd.tone(2250, .34, .03, 'square', -40); },
    kick() { snd.noise(.07, .3, 700); snd.tone(150, .12, .1, 'triangle', -70); },
    thud() { snd.noise(.12, .34, 420); snd.tone(120, .2, .1, 'triangle', -50); },
    goal() { snd.noise(1.1, .22, 1500); for (const [i, hz] of [523, 659, 784, 1047].entries()) snd.tone(hz, .5 + i * .12, .05, 'triangle'); },
    groan() { snd.noise(.7, .16, 500); snd.tone(196, .7, .07, 'sawtooth', -70); },
    won() { for (const hz of [392, 523, 659, 784, 1047]) snd.tone(hz, 1.2, .04, 'sine'); snd.noise(1.4, .18, 1700); },
    lost() { for (const hz of [330, 262, 196]) snd.tone(hz, 1, .05, 'triangle', -30); },
  };
  return { snd, music, cue(id, el) { fx(id, cues[id], el ? () => bump(el) : null); } };
}
