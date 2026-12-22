import { sound, musicSwitch } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

export function score(on, rec, lang) {
  const music=musicSwitch({rec,lang,buttons:['music']});
  const snd=sound({on,music:{preset:'bell',bpm:76,volume:.26,seed:76}});
  const {fx,bump}=feedback({canSound:on});
  const cues={
    select(){snd.tone(587,.146,.058,'triangle',-82);},
    answer(){snd.tone(392,.23,.075,'triangle',196);snd.tone(784,.214,.032,'sine',98);},
    no(){snd.tone(294,.291,.079,'triangle',-63);snd.tone(466,.246,.037,'sine',-75);},
    shutter(){
      snd.noise(.055,.43,3240);
      snd.tone(154,.079,.14,'triangle',-86);
      setTimeout(()=>snd.noise(.093,.22,1430),88);
    },
    print(){snd.noise(.23,.064,690);for(const hz of [392,494,587,880])snd.tone(hz,.6,.027);},
    ready(){snd.tone(880,.095,.023);},
  };
  return {snd,music,play(name,el){fx(name,cues[name],el?()=>bump(el):null);}};
}
