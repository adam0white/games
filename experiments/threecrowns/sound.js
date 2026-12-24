import { sound, musicSwitch } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

// Every sound is made here from tones and noise: planks, glasses, a little rain.
export function audio(on, rec, lang) {
  const music = musicSwitch({ rec, lang, buttons: ['music'] });
  const snd = sound({ on, music: { preset: 'lantern', bpm: 66, volume: .2, seed: 73 } });
  const { fx, bump } = feedback({ canSound: on });
  const after = (ms, play) => setTimeout(play, ms);
  const cues = {
    tick() { snd.noise(.03, .12, 2600); snd.tone(330, .05, .03, 'triangle'); },
    back() { snd.tone(262, .08, .03, 'triangle', -40); },
    select() { snd.tone(440, .1, .05, 'triangle', 90); },
    yes() { snd.tone(523, .12, .05, 'triangle', 60); snd.tone(784, .16, .03, 'sine'); },
    no() { snd.tone(294, .2, .07, 'triangle', -90); snd.tone(220, .26, .04, 'sine', -60); },
    planks() { for (const i of [0, 1, 2]) after(i * 110, () => { snd.noise(.05, .22, 1500); snd.tone(180 + i * 20, .08, .06, 'square', -60); }); },
    sit() { cues.planks(); after(360, () => { snd.tone(659, .14, .04, 'triangle'); snd.tone(1319, .3, .025, 'sine'); }); }, // planks, then two glasses
    idea() { for (const [i, hz] of [392, 523, 659].entries()) after(i * 90, () => snd.tone(hz, .18, .045, 'triangle', 30)); },
    ribbon() { snd.tone(587, .2, .04, 'sine', 200); after(160, () => snd.tone(880, .3, .035, 'sine')); },
    crown() { for (const [i, hz] of [523, 659, 784].entries()) after(i * 120, () => snd.tone(hz, .6, .045, 'triangle')); },
    crown2() { for (const [i, hz] of [587, 740, 880, 1175].entries()) after(i * 115, () => snd.tone(hz, .7, .045, 'triangle')); }, // a step higher than the first crown
    bell() { for (const i of [0, 1, 2]) after(500 + i * 620, () => { snd.tone(196, 1.5, .06, 'sine', -3); snd.tone(541, .7, .016, 'sine'); }); }, // the last turn begins: three strokes
    finale() { // planks, everybody gets up, and the lamps come on one after another
      cues.planks(); after(420, () => snd.noise(.5, .1, 900));
      for (const [i, hz] of [392, 440, 494, 587, 659, 784, 880, 988, 1175].entries()) after(900 + i * 130, () => snd.tone(hz, .5, .035, 'triangle'));
      after(2150, () => { for (const hz of [392, 587, 784, 1175]) snd.tone(hz, 1.4, .035, 'sine'); });
    },
    kept() { for (const hz of [494, 587, 784]) snd.tone(hz, .6, .035, 'sine'); },
    broke() { snd.noise(.35, .25, 500); snd.tone(165, .7, .08, 'triangle', -50); },
    rain() { snd.noise(1.4, .2, 1200); after(500, () => snd.noise(.9, .15, 700)); },
    rest() { snd.tone(247, .4, .04, 'sine', -30); },
    won() { for (const [i, hz] of [392, 494, 587, 784, 988].entries()) after(i * 140, () => snd.tone(hz, 1.1, .04, 'sine')); },
    lost() { snd.tone(196, 1.2, .08, 'triangle', -70); snd.tone(147, 1.4, .06, 'sine', -40); },
  };
  return { snd, music, cue(id, el) { fx(id, cues[id], el ? () => bump(el) : null); } };
}
