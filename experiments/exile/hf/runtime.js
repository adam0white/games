// A synchronous clock belongs to its own engine even during a mixed replay.
// Old and new rooms can take turns on one isolate. No global active edition.
import * as current from './engine-5.2.js';
import { LEARNING_HF } from '../frontier/checkpoint.js';

export class EarlierEngineUnavailable extends Error {}
let earlier;
export async function prepareEarlier(){
  try{earlier??=await import('./engine.js');}
  catch(cause){
    throw new EarlierEngineUnavailable('Could not load the earlier rules. Reload Exile while online and try again. No save was changed.',{cause});
  }
}
// Node and the room authority open trusted clocks synchronously. The solo
// worker knows before opening a copy or replaying a file if it needs 5.1.3.
if(typeof DedicatedWorkerGlobalScope==='undefined')await prepareEarlier();

const owners=new WeakMap();
function owner(run){
  const engine=owners.get(run);
  if(!engine)throw Error('Unknown resident clock.');
  return engine;
}
function edition(w){
  if(w.hf===LEARNING_HF)return current;
  if(w.hf===undefined&&earlier)return earlier;
  throw Error('This household needs its original simulation.');
}
function bind(engine,result){
  if(result.ok)owners.set(result.value,engine);
  return result;
}
export function createRun(w,spec){
  const engine=edition(w);
  return bind(engine,engine.createRun(spec));
}
export function restart(run,spec){
  const engine=owner(run);
  return bind(engine,engine.createRun(spec));
}
export function restoreRunCopy(w,copy){
  const engine=edition(w);
  return bind(engine,engine.restoreRunCopy(copy));
}
export const createPerson=(run,entry)=>owner(run).createPerson(run,entry);
export const inspect=(run,query)=>owner(run).inspect(run,query);
export const step=(run,batch)=>owner(run).step(run,batch);
export const trimRun=run=>owner(run).trimRun(run);
export const exportRunCopy=(run,options)=>owner(run).exportRunCopy(run,options);
