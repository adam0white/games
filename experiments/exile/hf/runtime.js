// A synchronous clock belongs to its own engine even during a mixed replay.
// Old and new rooms can take turns on one isolate. No global active edition.
import * as current from './engine-5.3.1.js';
import { CURRENT_HF, LEARNING_HF } from '../frontier/rules.js';

export class EarlierEngineUnavailable extends Error {}
let earlier,learning;
export async function prepareEarlier(hf){
  if(hf===CURRENT_HF)return;
  if(hf!==undefined&&hf!==LEARNING_HF)throw Error('Unknown resident clock.');
  try{
    if(hf===LEARNING_HF)learning??=await import('./engine-5.2.js');
    else earlier??=await import('./engine.js');
  }catch(cause){
    throw new EarlierEngineUnavailable('Could not load the earlier rules. Reload Exile while online and try again. No save was changed.',{cause});
  }
}
// Node and the room authority open trusted clocks synchronously. The solo
// worker reads each header or chapter before requesting earlier engines.
if(typeof DedicatedWorkerGlobalScope==='undefined')await Promise.all([prepareEarlier(),prepareEarlier(LEARNING_HF)]);

const owners=new WeakMap();
function owner(run){
  const engine=owners.get(run);
  if(!engine)throw Error('Unknown resident clock.');
  return engine;
}
function edition(w){
  if(w.hf===CURRENT_HF)return current;
  if(w.hf===LEARNING_HF&&learning)return learning;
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
