// Save format 2. The key order is part of the format. Unknown keys still
// round-trip. Money, skill and scores keep the full precision of a Number.
const keys = ('points parts beats 1 quality best job take id seed n score live helper age venue peak motion crossing cue level learn takes attempts last rehearsal stocks idle liveSkill bestStreak move record openings you 2 set levels pace hz v efficiency phrase target habits 0 examples start 3 lesson skill audience props bonus training scores student library mode ticks passed trick production readings sets receipt floor from to short wicks cloth seats spec timed shown trained trails lastPractice seconds size sections ids gross spread swing flights arranged air release clearance calm stride lead gear encore tour school sharpness opening weather sky rail narrow drift tolerance 4 draught tale waiting after kind lamps 5 6 7 8 near far verse run company version solo classes work pulse lifetime echoes lasting stars bands auto paused orders applause bookings encores tours schools apprentices places variations familiarity guest completed reveals seen focus jobs streak pot area crews voices overlap chain phase style index screen selected copy copied intro chapters unlocked book rest fold assignments earned receipts buys manual open manualOpen 9 terms rate startLevel startReach startRehearsal openingRate openingLevels bareRate idleBeforeGrip change reading play before house factor cheers burst liveEchoes helperEchoes replaced kitchenClock tellingNumber previousHand practiceTake practiceRound lastTrace tellings performer pause teaching shownLessons news heldReset chosenPart lastPart scene result at sources knock speeds entrances together wobble side distance shake hasCall delay unbroken single knocks used landed timing tempos pauses offset pieces continuity classRig followers ovation guestSeat line roles path top moves inputs rounds successes watchers counted played seenControls page partsJob shows restarts lastPractice lessonsSeen declined storyAt atCurtain firstTourSet encoreSet firstBowAt featureAt lastCard triedTrick ringsShown nanShown slowConfirmed improved knowsWind knowsKnock lastLate weak gentleOffer sawGrades metListeners screenRound liveTime moonShows lastShow samples trickTarget bankAsked bankTaught retryOffer orderOffered deferred skies credited lastBeat grace wait regripped creditStart practiceTo off houseAge levelsPressed records').split(' ');
const index=new Map(keys.map((k,i)=>[k,i+1]));
const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
function uint(out,n){
  while(n>=128){out.push(128+n%128);n=Math.floor(n/128);}
  out.push(n);
}
function reader(bytes){
  let i=0;
  function byte(){if(i>=bytes.length)throw Error('Short save');return bytes[i++];}
  function number(){
    let n=0;
    for(let m=1;m<=2**49;m*=128){const b=byte();n+=m*(b&127);if(b<128)return n;}
    throw Error('Bad integer');
  }
  function block(n){
    if(n>bytes.length-i)throw Error('Short block');
    i+=n;return bytes.subarray(i-n,i);
  }
  return {byte,number,block,more:()=>i<bytes.length};
}
function checksum(bytes){
  let h=2166136261;
  for(const x of bytes)h=Math.imul(h^x,16777619);
  return h>>>0;
}
// Back references to repeated sets, repeated labels and previous samples.
// Literal blocks are at most 128 bytes. Limit expansion before allocating.
function compress(src){
  // The last offset of each four-byte sequence. Linear probing keeps
  // collisions exact and preserves the byte stream of the old Map.
  const out=[];
  const recent=new Uint32Array(2**Math.ceil(Math.log2(Math.max(8,src.length*2)))),mask=recent.length-1;
  const word=i=>(src[i]<<24)|(src[i+1]<<16)|(src[i+2]<<8)|src[i+3];
  let start=0,i=0;
  function literal(end){
    while(start<end){
      const next=Math.min(start+128,end);
      out.push(next-start-1,...src.slice(start,next));start=next;
    }
  }
  while(i+3<src.length){
    const k=word(i);
    let slot=Math.imul(k^(k>>>16),0x9e3779b1)&mask;
    while(recent[slot] && word(recent[slot]-1)!==k)slot=(slot+1)&mask;
    const prev=recent[slot]-1;
    recent[slot]=i+1;
    if(prev<0||i-prev>65535){i++;continue;}
    let n=4;
    while(n<131 && i+n<src.length && src[prev+n]===src[i+n])n++;
    literal(i);out.push(128+n-4,(i-prev)>>8,(i-prev)&255);
    i+=n;start=i;
  }
  literal(src.length);
  return out;
}
function inflate(src){
  const out=[],r=reader(src);
  while(r.more()){
    const token=r.byte();
    if(token<128)out.push(...r.block(token+1));
    else {
      const back=r.byte()*256+r.byte();
      if(back<1||back>out.length)throw Error('Bad reference');
      for(let i=0;i<token-124;i++)out.push(out[out.length-back]);
    }
    if(out.length>2000000)throw Error('Long save');
  }
  return Uint8Array.from(out);
}
export function encode(state){
  const out=[],strings=new Map(),buf=new DataView(new ArrayBuffer(8)),bytes=new Uint8Array(buf.buffer);
  function write(x){
    if(x==null || x===false || x===true)return out.push(x==null?0:x?2:1);
    if(typeof x==='number'){
      if(Number.isInteger(x)&&x>=0&&x<240)return out.push(x+16);
      if(Number.isSafeInteger(x)&&Math.abs(x)<2**48){out.push(3);return uint(out,x<0?-2*x-1:2*x);}
      if(!Number.isFinite(x))return out.push(0);
      out.push(4);buf.setFloat64(0,x);
      return out.push(...bytes);
    }
    if(typeof x==='string'){
      if(strings.has(x)){out.push(5);return uint(out,strings.get(x));}
      strings.set(x,strings.size);
      const data=encoder.encode(x);out.push(6);uint(out,data.length);out.push(...data);return;
    }
    if(x instanceof Uint8Array){out.push(7);uint(out,x.length);for(const b of x)out.push(b);return;}
    if(Array.isArray(x)){out.push(8);uint(out,x.length);for(const item of x)write(item);return;}
    out.push(9);
    for(const k of Object.keys(x)){
      if(x[k]===undefined)continue;
      const code=index.get(k);
      uint(out,code??keys.length+1);
      if(!code)write(k);
      write(x[k]);
    }
    out.push(0);
  }
  write(state);
  const packed=compress(out);
  let raw='';
  for(let i=0;i<packed.length;i+=8192)raw+=String.fromCharCode(...packed.slice(i,i+8192));
  return {format:2,data:btoa(raw),sum:checksum(packed)};
}
export function decode(file){
  if(file.format!==2 || typeof file.data!=='string'||file.data.length>2000000)throw Error('Unknown save');
  const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));
  if(file.sum!==checksum(bytes))throw Error('Damaged save');
  const r=reader(inflate(bytes)),strings=[];
  function read(depth=0){
    if(depth>50)throw Error('Bad depth');
    const t=r.byte();
    if(t>=16)return t-16;
    if(t<=2)return t===0?null:t===2;
    if(t===3){const n=r.number();return n%2?-(n+1)/2:n/2;}
    if(t===4){const view=r.block(8);return new DataView(view.buffer,view.byteOffset,8).getFloat64(0);}
    if(t===5)return strings[r.number()];
    if(t===6){const s=decoder.decode(r.block(r.number()));strings.push(s);return s;}
    if(t===7)return r.block(r.number());
    if(t===8){
      const n=r.number();if(n>bytes.length)throw Error('Bad array');
      return Array.from({length:n},()=>read(depth+1));
    }
    if(t!==9)throw Error('Bad type');
    const obj={};
    for(let i=r.number();i;i=r.number()){
      const k=i===keys.length+1?read(depth+1):keys[i-1];
      if(typeof k!=='string'||k==='__proto__')throw Error('Bad key');
      obj[k]=read(depth+1);
    }
    return obj;
  }
  const value=read();
  if(r.more())throw Error('Extra bytes');
  return value;
}

// Both game lists need the checkpoint, without loading any jobs or replaying a hand.
// Earlier inline and split saves keep the same fields in plain JSON.
export function saveSummary(file){
  try {
    const state=file?.format?decode(file):file;
    const completed=state?.run?.company?.completed;
    if(state?.run?.v!==1 || !Number.isFinite(state.at) ||
        !Number.isInteger(completed) || completed<0 || completed>9)return null;
    return {at:state.at,completed};
  } catch { return null; }
}

// Coordinates are already integers in the rules. Store differences between
// rows and runs of identical differences, including pauses and straight lines.
export function lines(rows){
  if(!rows.length)return new Uint8Array();
  const out=[rows[0].length],last=rows[0].map(()=>0);
  let prior,count=0;
  function flush(){
    if(!count)return;
    uint(out,count);
    for(const x of prior)uint(out,x<0?-2*x-1:2*x);
  }
  for(const row of rows){
    if(row.length!==last.length || !row.every(Number.isSafeInteger))throw Error('Bad trace');
    const diff=row.map((x,i)=>{const d=x-last[i];last[i]=x;return d;});
    if(!prior || diff.some((x,i)=>x!==prior[i])){flush();prior=diff;count=0;}
    count++;
  }
  flush();
  if(last.length===1 && out.length>rows.length){
    // A moving Moon rarely repeats an exact velocity. Pack the signed
    // velocity in blocks with one width byte for each 32 samples.
    const packed=[0];uint(packed,rows.length);
    let x=0;
    for(let i=0;i<rows.length;i+=32){
      const ds=rows.slice(i,i+32).map(([v])=>{const d=v-x;x=v;return d<0?-2*d-1:2*d;});
      const width=32-Math.clz32(Math.max(...ds));
      if(width>20)return Uint8Array.from(out);
      packed.push(width);
      let bits=0,count=0;
      for(const d of ds){
        bits|=d<<count;count+=width;
        while(count>=8){packed.push(bits&255);count-=8;bits>>>=8;}
      }
      if(count)packed.push(bits);
    }
    if(packed.length<out.length)return Uint8Array.from(packed);
  }
  return Uint8Array.from(out);
}
export function rows(bytes){
  if(!bytes.length)return [];
  const r=reader(bytes),width=r.byte(),result=[];
  if(!width){
    const length=r.number();let x=0;
    if(length>36001)throw Error('Long hand');
    while(result.length<length){
      const w=r.byte();let bits=0,count=0;
      if(w>20)throw Error('Bad velocity');
      for(let i=0;i<32 && result.length<length;i++){
        while(count<w){bits|=r.byte()<<count;count+=8;}
        const d=bits&((1<<w)-1);
        x+=d%2?-(d+1)/2:d/2;
        result.push([x]);count-=w;bits>>>=w;
      }
    }
    if(r.more())throw Error('Long hand');
    return result;
  }
  if(width>12)throw Error('Bad trace');
  let last=Array(width).fill(0);
  while(r.more()){
    const count=r.number();
    if(!count||result.length+count>36001)throw Error('Bad timing');
    const diff=last.map(()=>{const n=r.number();return n%2?-(n+1)/2:n/2;});
    for(let i=0;i<count;i++)result.push(last=last.map((x,j)=>x+diff[j]));
  }
  return result;
}
