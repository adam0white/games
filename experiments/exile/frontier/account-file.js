// Only the portable solo file travels. Never collect a database, saved
// party, notebook, album, settings or play records for this operation.
import { MAX_BODY, encodeBody, decodeBody } from '../../kit/account-sync.js';
import { MAX_JOURNEY, checkLength, readJourney } from './record.js';

const damaged=()=>{throw Error('Could not read this account copy.');};
const large=()=>{throw RangeError('Too large for an account copy. Use Export in Households.');};
// A JSON string can at most double the size of already escaped JSON.
const envelope=2*MAX_JOURNEY+128;

// A smoothly turning rider can change all three integers on every tick.
// Store second differences only when the plain file will not fit. Reset
// at actions and chapter boundaries. No rounding or dropped inputs.
function differences(file,restore){
  const packet=JSON.parse(file);
  if(packet?.format!=='alder-journey/1'||typeof packet.steps!=='string')damaged();
  const steps=JSON.parse(packet.steps),rows=steps?.moves;
  if(!Array.isArray(rows))damaged();
  checkLength({tick:0},rows.length);
  for(const row of rows)if(!Array.isArray(row)||!Number.isSafeInteger(row[0])||
    row[0]>0&&(row.length!==5||!row.every(Number.isSafeInteger)))damaged();
  for(let pass=0;pass<2;pass++){
    for(let i=1;i<rows.length;i++){
      const n=restore?i:rows.length-i,a=rows[n-1],b=rows[n];
      if(a[0]<=0||b[0]<=0)continue;
      for(let j=1;j<=3;j++){
        b[j]+=restore?a[j]:-a[j];
        if(!Number.isSafeInteger(b[j]))damaged();
      }
    }
  }
  packet.steps=JSON.stringify(steps);
  return JSON.stringify(packet);
}

export async function packHousehold(file,limit=MAX_BODY){
  limit=Math.min(MAX_BODY,limit);
  if(!readJourney(file))damaged();
  let body=await encodeBody({localStorage:{journey:file}});
  if(body.length<=limit)return body;
  const compact=differences(file,false);
  if(compact.length>MAX_JOURNEY||differences(compact,true)!==file)large();
  body=await encodeBody({localStorage:{second:compact}});
  if(body.length>limit)large();
  return body;
}

export async function unpackHousehold(body){
  if(typeof body!=='string'||body.length>MAX_BODY)damaged();
  const {localStorage:copy,indexedDB}=await decodeBody(body,{maxBytes:envelope});
  if(Object.keys(indexedDB).length||Object.keys(copy).length!==1)damaged();
  const key=Object.keys(copy)[0],source=copy[key];
  if(!['journey','second'].includes(key)||typeof source!=='string'||source.length>MAX_JOURNEY)damaged();
  const file=key==='second'?differences(source,true):source;
  // A review can inspect a damaged display field. Only a worker replay
  // can approve the file or offer a repair before a separate commit.
  const journey=readJourney(file,{recover:true});
  if(!journey)damaged();
  return {file,w:journey.w,damaged:!!journey.damage};
}
