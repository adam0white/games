import { sound, musicSwitch } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

export function audio(on, rec, lang) {
  const music = musicSwitch({rec,lang,buttons:['music']});
  const snd = sound({on,music:{preset:'river',bpm:96,volume:.23,seed:122}});
  const {fx,bump} = feedback({canSound:on});
  const cues = {
    select() { snd.tone(510,.135,.06,'triangle',130); },
    answer() { snd.tone(370,.22,.09,'triangle',-108); snd.tone(555,.24,.03,'sine',-162); },
    bell() { for (const hz of [330,660,988,1357]) snd.tone(hz,.76,.036); },
    pass() { snd.noise(.13,.28,940); snd.tone(182,.12,.08,'triangle',-58); },
    splash() { snd.noise(.38,.32,2350); snd.tone(610,.16,.047,'sine',310); snd.song?.ember(); },
    fall() { snd.noise(.56,.43,520); snd.tone(110,.52,.105,'triangle',-52); },
    won() { for (const hz of [392,494,587,784]) snd.tone(hz,1.3,.04,'sine'); },
  };
  return { snd,music,cue(id,el) { fx(id,cues[id],el?()=>bump(el):null); } };
}
