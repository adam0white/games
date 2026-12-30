// Three independent solo households. Only a readable save can rotate into a
// backup. A tab compares its last write with the stored copy before saving.
import { read, write } from '../../kit/save.js';
import { fnv1a } from '../../kit/seed.js';
import { restore, REVISION } from './simulation.js';
import { level } from './progress.js';
import { MAX_FILE } from './checkpoint.js';

const key=n=>'exile:alder:slot-'+n;
export const SLOTS=[1,2,3];
const checksum=body=>fnv1a(body).toString(16).padStart(8,'0');
function solo(body,sum){
  if(typeof body!=='string'||body.length>MAX_FILE||checksum(body)!==sum)throw new Error('This save is incomplete or damaged.');
  const w=restore(body);
  if(w.version!==REVISION)throw new Error('Open a full household from the device that saved it.');
  if(Object.keys(w.players).length!==1||!w.players.p1?.online)throw new Error('Import a household from a solo game.');
  return w;
}
function pack(w){
  if(w.version!==REVISION)throw new Error('This household needs its complete resident records.');
  const body=JSON.stringify(w);
  return {format:'exile-alder',sum:checksum(body),body};
}
export const exportFile=w=>JSON.stringify(pack(w));
export function importFile(raw){
  if(typeof raw!=='string'||raw.length>MAX_FILE)throw new Error('This file is too large.');
  let data;
  try{data=JSON.parse(raw);}catch{}
  if(data?.format!=='exile-alder')throw new Error('Choose an Exile household file.');
  return solo(data.body,data.sum);
}
function load(n,suffix=''){
  try{
    const raw=read(key(n)+suffix);
    if(!raw)return null;
    const {when,body,sum}=JSON.parse(raw);
    if(!Number.isSafeInteger(when))return null;
    const w=solo(body,sum);
    return {w,p:w.players.p1,n,when,revision:when+'-'+sum,backup:!!suffix};
  }catch{return null;}
}
export const loadSlot=n=>SLOTS.includes(n)?load(n)||load(n,'-previous'):null;
// A manual account import must not hide an unreadable early copy either.
export const hasEarlySlot=n=>SLOTS.includes(n)&&(read(key(n))!==null||read(key(n)+'-previous')!==null);
export function savedGames(){
  return SLOTS.map(loadSlot).filter(Boolean).sort((a,b)=>b.when-a.when).map(({w,p,n,when,revision,backup})=>({
    slot:n,when,revision,backup,name:p.title,level:level(p),difficulty:w.difficulty,day:w.day,seed:w.seed,generation:p.story.generation
  }));
}
export function newSave(n,written){
  if(!SLOTS.includes(n))throw new Error('Choose a household.');
  const storage=key(n);
  let expected=read(storage);
  let backupAt=0;
  return function save(w){
    const current=read(storage);
    if(expected!==current)return 'Another tab saved this household. Return to the title to load the latest day.';
    const when=Date.now();
    if(current&&when-backupAt>60000&&load(n)){
      if(write(storage+'-previous',current))backupAt=when;
    }
    const file=pack(w),raw=JSON.stringify({when,...file});
    if(!write(storage,raw))return 'No space for a local save. Keep this tab open or export your world.';
    expected=raw;
    written?.(when+'-'+file.sum);
    return '';
  };
}
export function download(w){
  downloadBlob(new Blob([exportFile(w)],{type:'application/json'}),'exile-'+w.seed+'-day-'+w.day+'.json');
}
export function downloadBlob(body,name){
  const a=document.createElement('a'),url=URL.createObjectURL(body);
  a.download=name;a.href=url;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
