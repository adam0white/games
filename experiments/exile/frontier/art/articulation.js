import { sat, lerp, random, TAU } from './forms.js';
const ease = t => sat(t) ** 2 * (3-2*sat(t));

// Give each person a stable pace, blink interval and favoured side. The
// rhythm follows a successor's identity even if they inherit the same role.
function voice(p){
  const rand=random((p.identity??p.seed)+'/voice');
  return {pace:.873+.279*rand(),force:.82+.18*rand(),period:3.53+1.65*rand(),
    side:Math.sign(p.likeness?.slant)||1,phase:TAU*rand()};
}

// Silent English dialogue. Encode contacts, rounded vowels, spread vowels
// and glides once per line. This is an estimate from spelling. No recording
// or text leaves the game. A contact must last long enough to be seen on a
// slow device. Adjacent vowels can run together without a reset to rest.
const readings=new Map(Object.entries({
  a:'uh',i:'ai',ill:'ail',im:'aim',id:'aid',ive:'aiv',are:'ar',you:'yoo',your:'yor',youre:'yor',could:'kud',would:'wud',should:'shud',
  one:'wun',ones:'wuns',once:'wuns',two:'too',to:'too',do:'doo',who:'hoo',of:'uv',off:'of',
  some:'sum',come:'kum',son:'sun',love:'luv',brother:'bruther',other:'uther',blood:'blud',
  water:'wawter',again:'agen',said:'sed',says:'sez',have:'hav',give:'giv',live:'liv',
  through:'throo',enough:'enuf',rough:'ruf',cough:'kof',though:'tho',tough:'tuf',hour:'our',
  shoes:'shooz',work:'werk',word:'werd',wore:'wor',wool:'wul',people:'peepul',build:'bild',
  eye:'i',eyes:'iz',mine:'main',find:'faind',kind:'kaind',child:'chaild',blind:'blaind',bread:'bred',friend:'frend',head:'hed',ready:'redy',
  laugh:'laf',half:'haf',world:'werld',bought:'bawt',brought:'brawt',knew:'noo',debt:'det',
  here:'heer',there:'thair',where:'wair',why:'wai',my:'mai',by:'bai',we:'wee',me:'mee',be:'bee',
}));
function sounds(word){
  const plain=word.replace(/['’]/g,'');
  const text=readings.get(plain)??plain.replace(/ph/g,'f').replace(/igh/g,'ai')
    .replace(/mb$/,'m').replace(/([aeiouy][^aeiouy])ed$/,'$1d')
    // Horse, change, bridge and twelve end on consonants. Keep the last
    // vowel in little and the extra syllable in horses and changes.
    .replace(/([^aeiouy][cgvsz])e$/,'$1')
    .replace(/i([^aeiouy])e(s?)$/,'ai$1$2').replace(/([aeouy][^aeiouy])e(s?)$/,'$1$2');
  return text.replace(/^y(?=[aeiou])/,'').match(/[bmp]+|[fv]+|[aeiouy]+|w|[^bmpfvaeiouyw]+/g)||[];
}
function phrasing(line,p,v){
  const rand=random(p.seed+'/'+line);
  const keys=[],accents=[],questions=[];
  let time=0,next=0;
  function key(duration,open=0,lip=0,seal=0,bite=0,tongue=0){
    time+=duration*v.pace;
    keys.push({time,open,lip,seal,bite,tongue});
  }
  key(0);
  key(.065+.037*rand());
  const words=line.toLowerCase().match(/[a-z]+(?:['’][a-z]+)*|\d+|[.?!,;:—–…]+/g)||[];
  for(const [i,word] of words.entries()){
    if(/^[.?!,;:—–…]/.test(word)){
      if(word.includes('?'))questions.push({time});
      key(.102);
      key((/[.?!…]/.test(word)?.319:.147)+.067*rand());
      next=time;
      continue;
    }
    const pace=.882+.218*rand();
    const units=sounds(word);
    for(const unit of units){
      if(/^[bmp]/.test(unit)){
        key(.065*pace,0,0,1);
        key(unit[0]==='m'?.104:.079,0,0,1);
      }else if(/^[fv]/.test(unit)){
        key(.071*pace,.123,-.52,0,1);
        key(.078*pace,.15,-.58,0,1);
      }else if(unit==='w'){
        key(.079*pace,.246,.98);
      }else if(/^[aeiouy0-9]/.test(unit)){
        const glide=/^(ai|ou|oi)/.test(unit);
        const round=/^(o|au)/.test(unit),spread=/^[eiy]/.test(unit)&&!glide;
        const strong=time>=next;
        const pressure=(strong?.929:.787)+.066*rand();
        const open=pressure*(round?.836:spread?.635:1);
        const lip=round?.989:spread?-.941:-.215;
        key(.089*pace,open,lip);
        if(strong){
          accents.push({time,strength:.65+.35*rand()});
          next=time+.619+.531*rand();
        }
        key((strong?.101:.074)*pace,open*.962,lip);
        if(glide)key(.081*pace,open*.58,unit==='ou'?.98:-.83);
      }else if(unit.includes('th')){
        key(.058*pace,.235,-.23,0,0,1);
        key(.057*pace,.26,-.22,0,0,1);
      }else key(.064*pace,.213,-.108,0,0,/[lntd]/.test(unit)?.45:0);
    }
    // Move straight to the next sound. Separate adjacent vowels and
    // release the last consonant before a pause.
    const following=words[i+1]??'';
    if(!/^[a-z0-9]/.test(following)||(/^[aeiouy]/.test(units.at(-1))&&/^[aeiouy]/.test(following)))
      key(.043*pace,/^[bmp]/.test(units.at(-1))?0:.136);
  }
  key(.104);
  return score(keys,accents,questions);
}

function score(keys,accents,questions=[]){
  // A nod can accompany each stressed vowel. A reach needs a longer
  // preparation and return. Leave brief replies to the face alone.
  const gestures=[];
  let last=0;
  for(const beat of accents){
    if(beat.time-last<(beat.strength>.8?1.86:2.98))continue;
    gestures.push(beat);
    last=beat.time;
  }
  return {keys,accents,gestures,questions};
}

// Sample absolute times so a skipped frame or a preview scrub cannot move
// a phrase boundary. No strings are processed in the frame loop.
function after(keys,time){
  let lo=0,hi=keys.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(keys[mid].time<=time)lo=mid+1;
    else hi=mid;
  }
  return lo;
}

// Optional, authored ARPABET targets. Times are visible centres in seconds
// on the clip clock. Use 'sil' on both sides of a breath. These are pose
// targets, not letters or loudness. An unvoiced /p/ must still close the lips.
const targets=new Map();
for(const [phones,open,lip=0,seal=0,bite=0,tongue=0] of [
  ['sil',0],['M B P',0,0,1],['F V',.13,-.44,0,1],
  ['TH DH',.25,-.23,0,0,1],['T D N L',.28,-.19,0,0,.45],['K G HH',.28,-.19],['S Z',.17,-.58],
  ['SH CH JH ZH',.25,.48],['Y',.32,-.41],['R',.32,.34],['W',.27,.94],
  ['IY',.49,-.91],['IH EH EY',.65,-.62],['AE',.86,-.54],
  ['AA',.98,-.16],['AH',.67,-.13],['ER',.54,.24],
  ['AO',.78,.78],['OW',.68,.9],['UW UH',.39,.97],
])for(const phone of phones.split(' '))targets.set(phone,{open,lip,seal,bite,tongue});

function recorded(track){
  const {duration,cues}=track;
  if(!Number.isFinite(duration)||duration<=0||!Array.isArray(cues)||!cues.length)return;
  const quiet=targets.get('sil');
  const keys=[{time:0,...quiet}],accents=[];
  let last=0;
  for(let i=0;i<cues.length;i++){
    if(!Array.isArray(cues[i]))return;
    const [time,phone,stress=0]=cues[i],pose=targets.get(phone);
    if(!pose||!Number.isFinite(time)||!(time>last&&time<duration)||
       !Number.isFinite(stress)||stress<0||stress>1)return;
    if(stress)accents.push({time,strength:stress});
    const next=cues[i+1]?.[0]??duration;
    if(!Number.isFinite(next)||next<=time)return;
    // Bound anticipation and release independently. A 70 ms bilabial
    // plateau is legible even at 15 Hz. Never shorten the next contact.
    const dwell=pose.seal?.035:pose.bite?.029:pose.tongue===1?.023:pose===quiet?0:.012;
    const lead=Math.min(dwell,(time-last)*.34);
    const tail=Math.min(dwell,(next-time)*.34);
    if(time-last>.26&&pose!==quiet&&keys.at(-1).open===0&&keys.at(-1).seal===0)
      keys.push({time:time-.14,...quiet});
    keys.push({time:time-lead,...pose});
    if(tail)keys.push({time:time+tail,...pose});
    if(next-time>.26&&pose!==quiet&&(i+1===cues.length||cues[i+1]?.[1]==='sil'))
      keys.push({time:time+.15,...quiet});
    last=time;
  }
  keys.push({time:duration,...quiet});
  // Optional clip times in seconds, one per question on its final word.
  // Ignore invalid gaze cues without losing a valid mouth performance.
  const questions=[];
  if(Array.isArray(track.questions))for(const time of track.questions){
    if(!Number.isFinite(time)||time<=(questions.at(-1)?.time??0)||time>=duration)
      return score(keys,accents);
    questions.push({time});
  }
  return score(keys,accents,questions);
}

// Sample the three keys at t-40 ms, t and t+40 ms on the dialogue
// clock. An 8 ms bias toward the previous vowel lets the mandible
// follow the lip margins. Never move a held closure or a contact.
function jawTravel(previous,current,next){
  const {open,seal,bite}=current;
  if(!open||seal||bite)return open;
  const before=previous?.open??open,after=next?.open??open;
  const carry=.26*(before-open)+.06*(after-open);
  return open+Math.min(1,open/.24)*carry;
}
function sample(keys,t,force,out){
  const right=after(keys,t);
  if(!right||right===keys.length){
    out.open=out.lip=out.seal=out.bite=out.tongue=0;
    return false;
  }
  const u=keys[right-1],w=keys[right],f=ease((t-u.time)/(w.time-u.time));
  out.seal=lerp(u.seal,w.seal,f);
  out.bite=lerp(u.bite,w.bite,f);
  out.tongue=lerp(u.tongue,w.tongue,f);
  out.open=force*lerp(u.open,w.open,f);
  out.lip=lerp(u.lip,w.lip,f);
  return true;
}

export function delivery(a,state){
  const {p}=a,v=a.voice??=voice(p);
  const {time=0,start=0,line,track}=state.utterance??state;
  if(line!==v.line||track!==v.track){
    v.release=v.gesture||0;
    v.held=v.ask||0;
    v.line=line;
    v.track=track;
    v.phrase=typeof line==='string'?(track&&recorded(track))||phrasing(line,p,v):null;
  }
  v.jaw=v.tongue=v.open=v.lip=v.seal=v.bite=v.accent=v.nod=v.gesture=v.blink=v.x=v.y=v.turn=v.ask=0;
  v.active=false;
  if(state.reduced)return v;
  if(v.phrase){
    const {keys,accents,gestures,questions}=v.phrase,t=time-start;
    // Meet the listener's gaze on the last word and wait for the answer.
    // Two short questions can share the same look. Release it gradually
    // when a reply interrupts the first one.
    const i=after(questions,t),last=questions[i-1],next=questions[i];
    v.ask=Math.max(v.held*ease(1-t/.36),ease(t/.28)*Math.max(
      last?ease((last.time+1.06-t)/.917):0,next?ease((t+.529-next.time)/.428):0));
    if(line&&sample(keys,t,v.force,v)){
      v.active=true;
      sample(keys,t-.04,v.force,v.before??={});
      sample(keys,t+.04,v.force,v.after??={});
      v.jaw=jawTravel(v.before,v,v.after);
    }
    const beat=accents[after(accents,t+.237)-1];
    if(beat){
      const d=t-beat.time;
      v.accent=beat.strength*ease((d+.237)/.194)*ease((.399-d)/.412);
      v.nod=beat.strength*ease((d+.074)/.219)*ease((.414-d)/.269);
    }
    // Keep the position of an interrupted gesture through the first frame
    // of the reply. After the last stroke, the hands settle to listen.
    const stroke=gestures[after(gestures,t+.46)-1];
    if(stroke){
      const d=t-stroke.time;
      v.gesture=stroke.strength*ease((d+.46)/.46)*ease((.68-d)/.605);
    }else if(v.release)v.gesture=v.release*ease(1-t/.44);
  }
  // The eyes keep their own clock across lines. Vary the fixation and
  // move the eyes first, then the head. Occasionally follow a glance
  // with a second half blink. Always open a conversation with eyes up.
  const cycle=Math.floor(time/v.period),phase=v.phase+cycle*2.39996;
  const local=time-cycle*v.period;
  const blink=local-v.period*(.563+.171*Math.sin(phase));
  const first=1-ease((Math.abs(blink)-.018)/(blink<0?.074:.127));
  const second=Math.cos(phase*1.47)>.774?.728*(1-ease(Math.abs(blink-.294)/.092)):0;
  v.blink=Math.max(first,second);
  const side=Math.cos(phase)<0?-1:1;
  const shift=local-.318-.16*Math.sin(1.317*phase);
  const fix=ease(shift/.083)*ease((.94-shift)/.106);
  const glance=blink+.212,hold=.42+.14*Math.sin(phase*1.937);
  const away=ease(glance/.087)*ease((hold-glance)/.108);
  const glanceWeight=1-.86*v.ask;
  v.turn=side*ease((glance-.077)/.18)*ease((hold+.098-glance)/.21)*glanceWeight;
  v.x=side*(.00107*away-.000345*fix)*glanceWeight;
  v.y=((state.mood==='concern'?-.000764:-.00041)*away+.000132*fix)*glanceWeight;
  return v;
}
