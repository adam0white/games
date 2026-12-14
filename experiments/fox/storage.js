// Write one complete book before retiring any legacy files.
import {compact,unpack} from './traces.js';
import { read, readJson, write, writeJson } from '../kit/save.js';
export const key = 'fox:run:v1';
// The title has no run to save yet. Remember the greeting separately and
// leave all workshop saves untouched, including versions we never read.
export function firstWorkshopVisit() {
  const seen = 'fox:welcome';
  if (read(key) !== null || read(seen) !== null) return false;
  try {
    let returning = false;
    for (let i=0; i<localStorage.length; i++) {
      if (localStorage.key(i)?.startsWith('intern:run:')) { returning = true; break; }
    }
    if (!returning) return false;
  } catch { return false; }
  write(seen, '1');
  return true;
}
const prefix = 'fox:take:v1:';
const valid = k => typeof k === 'string' && k.startsWith(prefix) && k.length < 120;
function discard(keys) {
  for (const k of keys) if (valid(k)) {
    try { localStorage.removeItem(k); } catch { /* A full device can still play. */ }
  }
}
function mapBooks(run, map) {
  function book(b) {
    const library = {};
    for (const [id, take] of Object.entries(b.library || {})) library[id] = map(take);
    return { ...b, library };
  }
  const roles = {};
  for (const [n, b] of Object.entries(run.roles ?? {})) roles[n] = book(b);
  return { ...book(run), roles, copy: map(run.copy), previousHand: map(run.previousHand), practiceTake: map(run.practiceTake) };
}
function transform(data, map) {
  const { scene, result } = data;
  return { ...data, run: mapBooks(data.run, map),
    scene: scene && { ...scene, top: map(scene.top) },
    result: result && { ...result, take: map(result.take) } };
}

export function playtest(search) {
  const url=new URLSearchParams(search);
  const agent=url.get('labRunSource')==='agent';
  const name=url.get('labStage');
  const stage=agent && ['first-bow','bird','tour','school','street','night'].includes(name) ? name : null;
  const assist=agent && url.get('labAssist')==='1';
  const slot=stage || assist ? key+':'+(stage??'start')+(assist?':assist':'')+':agent' : key;
  return {agent,stage,assist,slot};
}

export function library(slot=key) {
  let previous=[];
  function load(data = readJson(slot), read = readJson) {
    if(data?.format){try{return unpack(data);}catch{return null;}}
    if (!data?.files) return data; // Original v1 books are still readable.
    try {
      if (slot!==key) return null; // Agent saves never reference legacy real tapes.
      const files = data.files;
      if (!Array.isArray(files) || !files.every(valid)) return null;
      const cache = new Map();
      function get(k) {
        if (k == null) return k;
        if (!files.includes(k)) throw Error();
        if (!cache.has(k)) {
          const value = read(k);
          if (!value || typeof value !== 'object') throw Error();
          cache.set(k, value);

        }
        return cache.get(k);
      }
      const state = transform(data, get);
      if (state.scene?.samePath) {
        state.scene.path = state.scene.top.path;
        delete state.scene.samePath;
      }
      if (state.scene?.blocks) {
        const { blocks, path } = state.scene;
        state.scene.path = blocks.flatMap(get).concat(path);
        delete state.scene.blocks;

      }
      previous = files;
      delete state.files;
      return state;
    } catch { return null; }
  }
  function save(state){
    try {
      if(!writeJson(slot,compact(state)))return false;
      discard(previous);previous=[];
      return true;
    }catch{return false;}
  }
  return { load, save };
}
