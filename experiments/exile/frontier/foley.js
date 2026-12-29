// Short mono effects. Most are generated locally. A contact has an impulse, the
// resonances of the struck material and a little displaced grit or water.
// The fixed sample rate and bounded cache keep work off later motion frames.
import { mulberry32 } from '../../kit/seed.js';

export const FOLEY_RATE=24000;
const variants=8,TAU=Math.PI*2;
const sizes={
  'hoof-road-front':.25,'hoof-road-hind':.29,'hoof-turf-front':.27,'hoof-turf-hind':.30,
  'hoof-wood-front':.25,'hoof-wood-hind':.28,'hoof-water-front':.34,'hoof-water-hind':.34,
  'foot-road':.27,'foot-turf':.28,'foot-wood':.26,'foot-water':.32,
  'chop':.32,'timber':.54,'cut-grain':.40,'grain':.62,'nibble':.36,'fish':.43
};

// A difference of two cascaded low-pass filters, with a finite attack and tail.
function burst(out,r,at,duration,level,low,high,attack,decay){
  const begin=Math.round(at*FOLEY_RATE),n=Math.min(out.length-begin,Math.round(duration*FOLEY_RATE));
  const a=1-Math.exp(-TAU*low/FOLEY_RATE),b=1-Math.exp(-TAU*high/FOLEY_RATE);
  const fade=1-Math.exp(-1/(attack*FOLEY_RATE)),ring=Math.exp(-1/(decay*FOLEY_RATE));
  let lo=0,hi=0,lo2=0,hi2=0,incoming=0,tail=1;
  for(let i=0;i<n;i++){
    const white=2*r()-1;
    lo+=(white-lo)*a;hi+=(white-hi)*b;
    lo2+=(lo-lo2)*a;hi2+=(hi-hi2)*b;
    incoming+=(1-incoming)*fade;tail*=ring;
    out[begin+i]+=(hi2-lo2)*level*incoming*tail*Math.min(1,(n-i)/36);
  }
}

// A brief body impulse supplies the weight at the instant of contact.
// Use brief, irregular decays instead of a sustained note.
function modes(out,r,at,level,resonances){
  const begin=Math.round(at*FOLEY_RATE),tune=.76+r()*.52;
  for(const [frequency,decay,weight] of resonances){
    const length=decay*(.75+r()*.5);
    const n=Math.min(out.length-begin,Math.round(length*6*FOLEY_RATE));
    const phase=TAU*frequency*tune*(.88+r()*.24)/FOLEY_RATE;
    const ring=Math.exp(-1/(length*FOLEY_RATE));
    let tail=1;
    for(let i=0;i<n;i++){
      out[begin+i]+=Math.sin(i*phase)*level*weight*tail*Math.min(1,i/20,(n-i)/36);
      tail*=ring;
    }
  }
}

const body=[[131,.019,1],[223,.014,.59],[331,.008,.32],[463,.005,.16]];
const horn=[[457,.011,1],[763,.008,.62],[1301,.004,.29]];
const plank=[[172,.025,.85],[283,.019,1],[419,.012,.61],[637,.008,.41],[947,.004,.19]];
const buckle=[[2193,.011,1],[3713,.007,.57],[5099,.004,.31]];

// Individual dry fragments tumble after the initial impact. Their broad
// spectrum never rings at a fixed frequency. Later fragments fall quieter.
function granules(out,r,at,count,spread,level,low,high){
  for(let i=0;i<count;i++){
    const offset=r()**1.4,time=at+spread*offset;
    burst(out,r,time,.033,level*(.35+.65*r())*(1-.60*offset),low,high,.001,.003+.007*r());
  }
}

function waterContact(out,r,weight,drag){
  // A depressed mass of water, displaced spray and smaller droplets
  // falling back. No periodic bubble pitch at each horse step.
  burst(out,r,0,.19,.90*weight,75,590,.0018,.041);
  modes(out,r,0,.14*weight,body);
  burst(out,r,.005,.17,.69*weight,350,2900,.003,.035);
  const splashAt=.022+r()*.025;
  burst(out,r,splashAt,.25,.44*drag,1050,6200,.012,.065);
  granules(out,r,splashAt,8+Math.floor(r()*8),.19,.19*drag,450,6500);
}

function hoofContact(out,r,surface,front){
  // The forelimbs carry more weight. Hind feet drive off the ground and
  // displace more grit and grass. Each take varies both contact and drag.
  const weight=(front?1.05:.80)*(.77+.43*r()),drag=(front?.68:1.09)*(.65+.73*r());
  switch(surface){
    case 'road':
      modes(out,r,0,.27*weight,body);
      modes(out,r,0,.17*weight,horn);
      burst(out,r,0,.095,.87*weight,115,1170,.001,.019);
      burst(out,r,0,.045,.51*weight,780,3900,.0007,.008);
      burst(out,r,.022+r()*.019,.19,.33*drag,340,3100,.009,.045);
      granules(out,r,.014,8+Math.floor(r()*8),.145,.19*drag,850,4800);
      break;
    case 'turf':
      modes(out,r,0,.25*weight,body);
      burst(out,r,0,.14,1.08*weight,68,860,.002,.028);
      burst(out,r,.006,.11,.44*weight,330,1850,.004,.027);
      burst(out,r,.015+r()*.025,.23,.47*drag,650,3900,.018,.058);
      granules(out,r,.025,10+Math.floor(r()*10),.17,.17*drag,1200,5000);
      break;
    case 'wood':
      modes(out,r,0,.30*weight,plank);
      burst(out,r,0,.13,1.02*weight,85,890,.0008,.024);
      burst(out,r,0,.042,.55*weight,620,3300,.0006,.010);
      burst(out,r,.028+r()*.029,.139,.34*drag,350,2470,.009,.036);
      granules(out,r,.039,4+Math.floor(r()*5),.11,.12*drag,1100,4200);
      break;
    case 'water':waterContact(out,r,weight,drag);break;
  }
  // The saddle shifts just behind some contacts. Leather scrapes more
  // often than a buckle taps. Each is much quieter than the ground.
  if(r()<.78){
    const loose=.039+r()*.064;
    burst(out,r,loose,.15,(.09+r()*.07)*drag,350,2250,.012,.039);
    if(r()<.39)modes(out,r,loose+.011,.043,buckle);
  }
}

function footContact(out,r,surface){
  // Heel and toe share a step. A soft sole compresses first, then rolls
  // onto the toes and brushes the floor for longer than a bare hoof.
  const weight=.73+r()*.39,drag=.75+r()*.54,toe=.044+r()*.045;
  if(surface==='water'){waterContact(out,r,.56*weight,.70*drag);return;}
  const wood=surface==='wood',turf=surface==='turf';
  modes(out,r,0,.12*weight,wood?plank:body);
  burst(out,r,0,.115,.73*weight,76,wood?960:turf?650:810,.003,.025);
  burst(out,r,0,.078,.28*weight,350,wood?2600:1600,.002,.016);
  burst(out,r,toe,.19,.43*drag,wood?300:510,turf?4200:3050,.014,.050);
  if(!wood)granules(out,r,toe,8+Math.floor(r()*7),.135,.15*drag,950,4800);
}

function timber(out,r){
  // Lengths of cut wood knock, slide a little, and settle against the pile.
  const first=.83+r()*.30;
  for(const [at,weight] of [[0,.78*first],[.071+r()*.062,.34+r()*.20],[.19+r()*.079,.19+r()*.16]]){
    modes(out,r,at,.30*weight,plank);
    burst(out,r,at,.12,1.09*weight,84,920,.001,.024);
    burst(out,r,at,.069,.61*weight,420,3400,.0008,.017);
    granules(out,r,at+.014,8,.085,.21*weight,950,5100);
  }
  burst(out,r,.045,.30,.29*first,350,2180,.025,.078);
  burst(out,r,.19,.30,.21*first,510,3900,.025,.079);
}

function pressurePulse(out,r,at,weight,frequency){
  // The pocket of displaced water relaxes downwards over a few cycles.
  const begin=Math.round(at*FOLEY_RATE),n=Math.min(out.length-begin,Math.round(.095*FOLEY_RATE));
  const start=frequency*(.91+.18*r()),ring=Math.exp(-1/(.020*FOLEY_RATE));
  let phase=0,tail=1;
  for(let i=0;i<n;i++){
    phase+=TAU*start*(.64+.36*Math.exp(-i/(.017*FOLEY_RATE)))/FOLEY_RATE;
    out[begin+i]+=weight*Math.sin(phase)*tail*Math.min(1,i/32,(n-i)/36);
    tail*=ring;
  }
}

function plop(out,r,at,weight,frequency){
  // A small pressure pulse and the release of water around the float.
  // The quick line click has no sustained pitch.
  modes(out,r,at,.18*weight,[[193,.009,1],[337,.007,.61],[563,.004,.22]]);
  pressurePulse(out,r,at+.002,.24*weight,frequency);
  burst(out,r,at,.11,1.0*weight,110,1470,.0017,.019);
  burst(out,r,at+.003,.103,.55*weight,510,3400,.001,.025);
  granules(out,r,at+.015,5,.065,.16*weight,810,4800);
}

export function renderFoley(kind,seed){
  const out=new Float32Array(Math.ceil(FOLEY_RATE*sizes[kind])),r=mulberry32(seed);
  if(kind.startsWith('hoof-')){
    const [,surface,leg]=kind.split('-');hoofContact(out,r,surface,leg==='front');
  }else if(kind.startsWith('foot-'))footContact(out,r,kind.slice(5));
  else switch(kind){
    case 'chop':
      modes(out,r,.023,.30,plank);
      burst(out,r,0,.12,.31,310,2150,.014,.028);
      burst(out,r,.023,.10,1.03,95,910,.001,.022);
      burst(out,r,.023,.070,.67,650,4400,.0007,.014);
      granules(out,r,.035,14,.17,.24,1050,5300);
      break;
    case 'timber':timber(out,r);break;
    case 'cut-grain':
      burst(out,r,0,.24,.71,850,5100,.022,.069);
      granules(out,r,.014,28,.23,.27,1200,6200);
      burst(out,r,.066,.28,.29,530,3800,.029,.079);
      break;
    case 'grain':
      // Dry kernels trickle down the side of a sack, and the cloth settles.
      burst(out,r,0,.46,.62,950,5700,.033,.118);
      granules(out,r,.020,82,.34,.33,900,6500);
      burst(out,r,.25,.30,.44,180,1470,.018,.079);
      granules(out,r,.29,14,.20,.14,1150,6800);
      break;
    case 'nibble': {
      // The float dips twice: a small plop, then a more definite tug.
      const second=.112+r()*.024;
      plop(out,r,0,.72,545);
      burst(out,r,second-.012,.048,.40,1550,4900,.001,.009);
      plop(out,r,second,1.02,475);
      break;
    }
    case 'fish':
      // The fish flips and splashes on being pulled clear of the water.
      for(const [at,level] of [[0,.66],[.12,.41],[.19,.28]]){
        burst(out,r,at,.18,level,160,2800,.002,.045);
        burst(out,r,at+.011,.12,level*.71,1100,6200,.004,.033);
        granules(out,r,at+.018,5,.065,level*.29,600,5700);
      }
      modes(out,r,.145,.12,body);
      break;
  }
  // Leave headroom for the paired contacts of a trotting horse.
  for(let i=0;i<out.length;i++)out[i]*=.82;
  return out;
}

// The kit supplies the already-unlocked context, the same directional lane
// as its tones/noise, and the Sound switch. No timer or independent context.
export function foley({context,destination,enabled}){
  const buffers=new Map(),voices=new Set(),prior=new Map();
  const r=mulberry32(731821);
  let owner=null;
  // Two original animal calls made with Sound. The kit starts the load
  // once, inside the gesture that creates the context. Don't queue late
  // replies. An unavailable sample must not silence the other effects.
  const calls=new Map();
  function loadCalls(ctx,request=fetch){
    return Promise.all(['nicker','hound'].map(async kind=>{
      try{
        const path='./calls/'+kind+'.wav';
        const response=await request(new URL(path,import.meta.url));
        if(!response.ok)return;
        const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
        if(buffer.duration>0&&buffer.duration<=1)calls.set(kind,{buffer,ctx,next:0});
      }catch{} // Optional, including the first offline visit.
    }));
  }
  function end(voice){
    if(!voices.delete(voice))return;
    voice.source.disconnect();voice.gain.disconnect();
  }
  function stop(){
    for(const voice of voices){
      try{voice.source.stop();}catch{}
      end(voice);
    }
  }
  function play(kind,level,delay=0){
    const ctx=context();
    if(!enabled()||ctx?.state!=='running'||!(level>0))return;
    const call=calls.get(kind);
    if(call?call.ctx!==ctx||call.next>ctx.currentTime:!Object.hasOwn(sizes,kind))return;
    let voice;
    try{
      if(owner!==ctx){stop();buffers.clear();prior.clear();owner=ctx;}
      let buffer=call?.buffer;
      if(!buffer){
        let bank=buffers.get(kind);
        if(!bank)buffers.set(kind,bank=[]);
        let slot=Math.floor(r()*variants);
        if(slot===prior.get(kind))slot=(slot+1)%variants;
        prior.set(kind,slot);
        if(!bank[slot]){
          const data=renderFoley(kind,slot+4823);
          bank[slot]=ctx.createBuffer(1,data.length,FOLEY_RATE);
          bank[slot].getChannelData(0).set(data);
        }
        buffer=bank[slot];
      }
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;
      source.playbackRate.value=call?.buffer ? .96+r()*.08 : .90+r()*.21;
      gain.gain.value=level*(.84+r()*.31);
      voice={source,gain};voices.add(voice);
      source.connect(gain).connect(destination()??ctx.destination);
      source.onended=()=>end(voice);
      source.start(ctx.currentTime+delay);
      if(call)call.next=ctx.currentTime+(kind==='nicker'?6:3);
    }catch{if(voice)end(voice);} // An unavailable device stays quiet.
  }
  return {play,stop,loadCalls};
}
