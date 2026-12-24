// Every sound of the game, made in code. One name for each thing that happens on the page.
import { sound } from '../kit/audio.js';

export function cues(on) {
  const snd = sound({ on, music: { preset: 'bell', bpm: 72, volume: .2, seed: 77 } });
  const run = (list, gap, len, vol, wave) => { for (const [i, hz] of list.entries()) setTimeout(() => snd.tone(hz, len, vol, wave), i * gap); };
  return {
    unlock: () => snd.unlock(),
    tap() { snd.tone(520, .05, .035, 'triangle', 90); },                                   // any button outside the room
    step() { snd.tone(420, .06, .05, 'triangle', 60); },
    bump() { snd.tone(150, .09, .08, 'square', -50); },                                    // a block or the edge: you did not move
    ask() { snd.tone(330, .09, .07, 'sine', -40); setTimeout(() => snd.tone(277, .16, .07, 'sine', -50), 110); },      // she shakes her head, nothing is paid
    no() { snd.tone(240, .18, .09, 'triangle', -70); snd.tone(180, .22, .06, 'sine', -40); },      // she refused, and it cost
    own() { snd.tone(520, .1, .05, 'sine', 120); snd.tone(660, .12, .04, 'sine', 90); },
    got() { run([660, 880, 1175], 70, .3, .05, 'sine'); },
    click() { snd.tone(300, .08, .07, 'square', -90); },
    door() { run([587, 880], 80, .22, .05, 'triangle'); },                                 // one of the two stands on a door
    won() { run([392, 523, 659, 784, 1047], 90, .5, .05, 'triangle'); },
    star(i) { snd.tone([784, 988, 1319][i] || 784, .35, .06, 'sine'); },
    lost() { snd.tone(220, .5, .08, 'triangle', -90); },
    undo() { snd.tone(360, .05, .04, 'sine', -60); },
    back(n) { run([440, 494, 554, 622, 698, 784].slice(0, Math.min(6, n + 1)), 55, .12, .05, 'triangle'); },
    hint() { snd.tone(740, .18, .05, 'sine', 80); },
  };
}
