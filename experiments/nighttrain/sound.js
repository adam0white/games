import { sound, musicSwitch } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

// Every sound is made here from tones and noise: hammers, a bell, a whistle.
export function audio(on, rec, lang) {
  const music = musicSwitch({ rec, lang, buttons: ['music'] });
  const snd = sound({ on, music: { preset: 'lantern', bpm: 72, volume: .2, seed: 41 } });
  const { fx, bump } = feedback({ canSound: on });
  const cues = {
    select() { snd.tone(440, .1, .05, 'triangle', 90); },
    yes() { snd.tone(523, .12, .05, 'triangle', 60); snd.tone(784, .16, .03, 'sine'); },
    no() { snd.tone(294, .2, .08, 'triangle', -90); snd.tone(220, .26, .05, 'sine', -60); },
    coin() { snd.tone(1320, .07, .04, 'square'); snd.tone(1760, .1, .03, 'square'); },
    send() { for (const [i, hz] of [196, 196, 247].entries()) setTimeout(() => { snd.noise(.05, .25, 1800); snd.tone(hz * 4, .08, .05, 'square', -200); }, i * 130); },
    built() { for (const hz of [392, 494, 587]) snd.tone(hz, .5, .04, 'sine'); },
    broke() { snd.noise(.4, .3, 400); snd.tone(147, .6, .09, 'sawtooth', -40); },
    hurt() { snd.noise(.6, .4, 300); snd.tone(110, .7, .1, 'triangle', -50); },
    whistle() { snd.tone(740, .9, .07, 'square', 30); snd.tone(932, .9, .05, 'square', 30); snd.noise(.9, .08, 3000); },
    chuff() { snd.noise(.09, .2, 900); },
    won() { for (const [i, hz] of [392, 494, 587, 784, 988].entries()) setTimeout(() => snd.tone(hz, 1.1, .04, 'sine'), i * 140); },
    lost() { snd.tone(196, 1.2, .08, 'triangle', -70); snd.tone(147, 1.4, .06, 'sine', -40); },
  };
  return { snd, music, cue(id, el) { fx(id, cues[id], el ? () => bump(el) : null); } };
}
