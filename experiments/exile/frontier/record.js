// Household files describe player decisions. They never supply HF state.
// Rebuild every non-player clock on the receiving browser and cross-check
// the result before the first write to that browser's household slot.
import { fnv1a } from '../../kit/seed.js';
import { appearance, FULL_REVISION, restore } from './simulation.js';
import { customId } from './story/customs.js';
import { intent, DAY_LENGTH, DIFFICULTIES } from './mechanics.js';
import { MAX_FILE } from './checkpoint.js';

const format='alder-journey/1';
export const MAX_JOURNEY=16*1024*1024;
const within=(w,count)=>w.tick<=DAY_LENGTH*2000&&count<=600000;
export function checkLength(w,count){if(!within(w,count))tooLong();}
const tooLong=()=>{throw Error('This journey is too long for a file. If saving failed, keep this tab open and try Save now.');};
const stamp=(body,steps)=>fnv1a(body+'\n'+steps).toString(16);
const finite=Number.isFinite;
const invalid=()=>{throw Error('These household records do not agree.');};

export function journey(look){
  return {look:appearance(look),moves:[]};
}

export function controls(raw){
  const {x,z,yaw,sprint,block,aim}=intent(raw);
  return [Math.round(x*100000),Math.round(z*100000),Math.round(yaw*100000),+sprint|(+block<<1)|(+aim<<2)];
}

export function input([,x,z,yaw,flags]){
  return {p1:{x:x/100000,z:z/100000,yaw:yaw/100000,sprint:!!(flags&1),block:!!(flags&2),aim:!!(flags&4)}};
}

// Store the simulation's movement vector once per change of direction.
// Do not keep keystrokes, screen positions, real time or account data.
export function walking({moves},n,raw){
  const data=controls(raw),last=moves.at(-1);
  if(last?.[0]>0&&data.every((v,i)=>v===last[i+1])){
    last[0]+=n;
    return last;
  }
  const row=[n,...data];
  moves.push(row);
  return row;
}

// A negative row closes an earlier playthrough. Keep its controls, not
// an editable unlock flag or a second copy of its world. These rows are
// compressed in the same immutable sections as ordinary moves.
export function passages(w,record,over=invalid){
  const parts=[];
  let from=0,walk=0,total=w.tick;
  for(let i=0;i<record.moves.length;i++){
    const row=record.moves[i];
    if(row[0]!==-1){walk+=row[0];continue;}
    const [,seed,difficulty,tick,look,lived,custom]=row;
    if(row.length!==7||i===from||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||
        typeof difficulty!=='string'||!Object.hasOwn(DIFFICULTIES,difficulty)||
        !Number.isSafeInteger(tick)||tick<walk||!agrees(appearance(look),look)||
        (lived!==0&&lived!==1)||(!lived&&parts.length)||!customId(custom))invalid();
    parts.push({from,end:i,seed,difficulty,tick,look,lived,custom});
    total+=tick;walk=0;from=i+1;
  }
  if(walk>w.tick||parts.at(-1)?.custom!==w.custom||parts.length&&!w.lived)invalid();
  if(total>DAY_LENGTH*2000)over();
  parts.push({from,end:record.moves.length,seed:w.seed,difficulty:w.difficulty,tick:w.tick,look:record.look,lived:w.lived});
  return {parts,total};
}

export function exported(w,record){
  if(w.version!==FULL_REVISION)invalid();
  if(record.past?.length)invalid();
  checkLength(w,record.moves.length);
  if(w.custom)passages(w,record,tooLong);
  const body=JSON.stringify(w),steps=JSON.stringify(record);
  const raw=JSON.stringify({format,body,steps,sum:stamp(body,steps)});
  if(new TextEncoder().encode(raw).length>MAX_JOURNEY)tooLong();
  return raw;
}

// Only the solo file importer can ask for a provisional repair. A checksum
// detects accidental damage. It cannot substitute for replaying the decisions.
export function readJourney(raw,{recover=false}={}){
  if(typeof raw!=='string'||raw.length>MAX_JOURNEY)invalid();
  const file=JSON.parse(raw);
  if(file?.format!==format)return null;
  const {body,steps,sum}=file;
  if(typeof body!=='string'||body.length>MAX_FILE||typeof steps!=='string')invalid();
  const checksum=sum!==stamp(body,steps);
  if(checksum&&!recover)invalid();
  let w,notices=false,wording=false;
  try{w=restore(body);}
  catch(error){
    if(!recover)throw error;
    // Only display fields can be provisionally filled for validation. Never
    // supply a history row or its NPC, generation or day. The placeholder
    // stays in the claim and only the fresh replay may reach the cabinet.
    const source=JSON.parse(body);
    if(!source?.players?.p1)throw error;
    if(source.events==null){source.events=[];notices=true;}
    const rows=source.players.p1.story?.history;
    if(Array.isArray(rows)&&rows.length<=24)for(const row of rows){
      if(!row||typeof row!=='object'||Array.isArray(row))throw error;
      for(const key of ['title','speaker','text']){
        if(row[key]==null||row[key]===''){row[key]='?';wording=true;}
      }
    }
    if(!notices&&!wording)throw error;
    w=restore(JSON.stringify(source));
  }
  const record=JSON.parse(steps);
  if(w.version!==FULL_REVISION||Object.keys(w.players).length!==1||!w.players.p1?.online||
    !record?.look||!Array.isArray(record.moves)||!within(w,record.moves.length))invalid();
  for(const row of record.moves){
    if(!Array.isArray(row))invalid();
    if(row[0]===-1)continue;
    if(row[0]===0){
      const a=row[1];
      if(row.length!==3||typeof row[2]!=='boolean'||!a||Array.isArray(a)||typeof a.kind!=='string'||
        Object.keys(a).length>12||Object.values(a).some(v=>typeof v==='string'?v.length>256:typeof v!=='boolean'&&!finite(v)))invalid();
    }else{
      if(row.length!==5||!row.every(Number.isSafeInteger)||row[0]<1||Math.abs(row[1])>100000||
        Math.abs(row[2])>100000||Math.abs(row[3])>628319||row[4]<0||row[4]>7)invalid();
    }
  }
  passages(w,record);
  return {w,record:{look:appearance(record.look),moves:record.moves},
    ...(checksum||notices||wording?{damage:{checksum,notices,wording}}:{})};
}

// Browsers can differ at the last bits of sin/cos. Require the same keys,
// integer counts and text, and sub-millimetre agreement on coordinates.
export function agrees(a,b){
  if(a===b)return true;
  if(finite(a)&&finite(b))return !(Number.isInteger(a)&&Number.isInteger(b))&&Math.abs(a-b)<.000001;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&agrees(a[k],b[k]));
}
