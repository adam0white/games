import { musicSwitch, sound } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

export function soundtrack(rec, lang, on, playing) {
  const music = musicSwitch({ rec, lang, buttons: ['music'] });
  const audio = sound({ on, music: { preset: 'river', volume: .52, bpm: 78, key: 2, seed: 71, on: playing } });
  const { fx, bump } = feedback({ canSound: on });
  const { tone, noise } = audio;
  function cue(s) {
    const phase = s.phase;
    fx(phase, () => {
      if (phase === 'counter' || phase === 'group' && s.guest.action !== 'visit') {
        tone(440,.31,.08,'triangle',-152);
        tone(294,.39,.055);
      } else if (phase === 'report' && s.logs.at(-1).discovery) {
        for (const f of [587,740,880]) tone(f,.52,.046,'triangle',14);
      } else if (phase === 'plan' || phase === 'found') {
        noise(.21,.047,1240);
        tone(392,.32,.065,'sine',170);
      } else {
        tone(phase === 'tickets' ? 659 : 494,.13,.06,'triangle',55);
      }
    }, () => bump('#cash'));
  }
  return { music, audio, cue };
}
