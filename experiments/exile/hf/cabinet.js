import { snapshot, reopen, recentCopies, savedEngine } from './host.js';
import { EarlierEngineUnavailable, prepareEarlier } from './runtime.js';
import { getHousehold, keepHousehold, householdCopy } from '../frontier/households.js';
import { customs } from '../frontier/story/coat.js';
import { level } from '../frontier/progress.js';
import { DamagedCopy, fold, unfold, packText, unpackText, rowCount } from './sections.js';

const generation=()=>crypto.randomUUID();
async function pack({body,...fields}){
  const {data,gzipSum}=await packText(body);
  return {...fields,body:data,gzipSum};
}

async function encode(session,compress){
  const parts=[];
  const header=JSON.stringify(snapshot(session.w,(run,n)=>parts.push(compress(run,n))-1));
  const [record,runs]=await Promise.all([fold(header,session.record),Promise.all(parts)]);
  return {header,...record,runs};
}

async function decode(body){
  const {header,runs}=body;
  const record=await unfold(header,body);
  const copies=await Promise.all(runs.map(async({body,gzipSum,...fields})=>({...fields,body:await unpackText(body,gzipSum)})));
  const saved=JSON.parse(header);
  await prepareEarlier(savedEngine(saved.format));
  const w=reopen(saved,slot=>copies[slot]);
  if(!w.players.p1?.online||Object.keys(w.players).length!==1)throw Error('This is not a solo household.');
  // A pre-2.3 local save has never passed through the file replayer.
  if(!w.hf)record.legacyRows??=rowCount(record);
  return {w,record};
}

// Opening a backup replaces the primary. Only a missing or demonstrably
// damaged copy permits that. Retry a failed read once against the same
// revision. If it still cannot be verified, preserve both copies.
async function readCopy(body){
  if(!body)return null;
  for(let attempt=0;attempt<2;attempt++){
    try{return await decode(body);}
    catch(error){
      if(error instanceof DamagedCopy)return null;
      if(attempt===1&&error instanceof EarlierEngineUnavailable)throw error;
    }
  }
  throw Error('Could not read the household. No save was changed. Try again.');
}

export async function cabinet(slot,revision,load){
  if(![1,2,3].includes(slot))throw Error('Choose a household.');
  const stored=await getHousehold(slot,revision);
  let current=null,session=null,backup=false;
  if(load){
    if(!stored.head)throw Error('This household is no longer here.');
    for(const candidate of [stored.body,stored.backup]){
      session=await readCopy(candidate);
      if(session){current=candidate;break;}
      backup=true;
    }
    if(!session)throw Error('Neither copy could be read. Import an exported household to recover it.');
  }
  const compress=recentCopies(pack);
  // This browser's notebook belongs to the household, across autosaves.
  // Imports and backup recoveries get a new copy. Keep it out of the world.
  let priceCopy=load&&!backup?householdCopy(stored.head):undefined;
  let lastBackup=0;
  async function save(state,source){
    const {w}=state,p=w.players.p1,when=Date.now();
    const body=await encode(state,compress);
    const head={slot,when,revision:generation(),full:true,name:p.title,level:level(p),
      difficulty:w.difficulty,day:w.day,seed:w.seed,generation:p.story.generation};
    if(w.lived===1)head.lived=1;
    // A title hint for offline caching only. The checked body decides the rules.
    if(w.hf)head.hf=w.hf;
    if(w.rules)head.rules=w.rules;
    const choices=customs(w,p);
    if(choices.length)head.customs=choices;
    if(w.custom)head.custom=w.custom;
    priceCopy??=householdCopy(head);
    head.priceCopy=priceCopy;
    const keep=current&&when-lastBackup>=60000?current:null;
    await keepHousehold(slot,revision,{head,body,keep,clear:!current,source});
    if(keep)lastBackup=when;
    current=body;
    revision=head.revision;
    return head;
  }
  return {session,backup,save};
}
