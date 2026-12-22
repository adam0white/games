import { sound, musicSwitch } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

// Two mono loops on the kit clock. Sparse, fast decays make wood snaps.
// The slower envelope on the wind keeps it moving between orders.
function loop(ac, master, hz, fire) {
  const src=ac.createBufferSource(), filter=ac.createBiquadFilter(), level=ac.createGain();
  const rate=ac.sampleRate, buf=ac.createBuffer(1,rate*4,rate);
  const samples=buf.getChannelData(0), decay=Math.exp(-1/(rate*.006));
  let pop=0;
  for (let i=0; i<samples.length; i++) {
    if (fire) pop=Math.random()<13/rate ? .25+.75*Math.random() : pop*decay;
    const envelope=fire ? pop : .72+.28*Math.sin(2*Math.PI*i/samples.length);
    samples[i]=(Math.random()*2-1)*envelope;
  }
  filter.type='bandpass';
  filter.frequency.value=hz;
  level.gain.value=0;
  src.buffer=buf;
  src.loop=true;
  src.connect(filter).connect(level).connect(master);
  src.start();
  return level.gain;
}

// Schedule in audio time, so a pause also pauses the space between notes.
function motif(ac, master, notes) {
  if (ac?.state!=='running') return;
  const now=ac.currentTime;
  for (const [delay,hz,duration] of notes) {
    const at=now+delay, tone=ac.createOscillator(), voice=ac.createGain();
    tone.type='triangle';
    tone.frequency.value=hz;
    voice.gain.setValueAtTime(0,at);
    voice.gain.linearRampToValueAtTime(.085,at+.015);
    voice.gain.exponentialRampToValueAtTime(.0001,at+duration);
    tone.connect(voice).connect(master);
    tone.start(at);
    tone.stop(at+duration);
  }
}

export function audio(on, rec, lang) {
  const music = musicSwitch({rec,lang,buttons:['music']});
  const score={preset:'river',bpm:96,volume:.23,seed:122};
  const audible=()=>on() && !document.hidden && window.navigator?.userActivation?.hasBeenActive!==false;
  let master, wind, crackle, heat=null;
  function bed(totalHeat) {
    heat=totalHeat;
    if (!crackle) return; // The kit waits for a gesture. Audio setup can also fail.
    const now=master.context.currentTime;
    wind.setTargetAtTime(heat===null ? 0 : .095,now,.05);
    // At most six burning roofs with ten heat each. Ruins are silent.
    crackle.setTargetAtTime(heat ? .27*Math.sqrt(heat/60) : 0,now,.05);
  }
  function setup(ac) {
    master=ac.createGain();
    master.gain.value=.72;
    // All sources, including the kit score, pass through the same soft
    // limiter. Even coincident cues from rapid taps stay below full scale.
    const limit=ac.createWaveShaper();
    limit.curve=Float32Array.from({length:1025},(_,i)=>Math.tanh(i/512-1));
    master.connect(limit).connect(ac.destination);
    score.dest=master;
    wind=loop(ac,master,330,false);
    crackle=loop(ac,master,1850,true);
    bed(heat);
  }
  const snd=sound({on:audible,setup,music:score,dest:()=>master});
  document.addEventListener('visibilitychange',()=>{
    if (master) master.gain.value=document.hidden ? 0 : .72;
  });
  const {fx,bump} = feedback({canSound:audible});
  const cues = {
    select() { snd.tone(510,.135,.06,'triangle',130); },
    answer() { snd.tone(370,.22,.09,'triangle',-108); snd.tone(555,.24,.03,'sine',-162); },
    bell() { for (const hz of [330,660,988,1357]) snd.tone(hz,.76,.036); },
    pass() { snd.noise(.13,.28,940); snd.tone(182,.12,.08,'triangle',-58); },
    splash() { snd.noise(.27,.32,2050); snd.tone(610,.16,.047,'sine',310); },
    hiss() { snd.noise(.62,.13,4900); },
    fall() {
      snd.noise(.56,.38,520);
      for (const hz of [196,393,528,812]) snd.tone(hz,1.25,.052);
    },
    lost() { snd.tone(165,.56,.10,'triangle',-55); },
    kept() { motif(snd.ctx,master,[[0,988,.38],[.115,659,.67]]); },
    won() { motif(snd.ctx,master,[[0,196,1.2],[.13,247,1],[.26,294,1],[.4,392,1.2]]); },
  };
  return { snd,music,bed,cue(id,el) { fx(id,cues[id],el?()=>bump(el):null); } };
}
