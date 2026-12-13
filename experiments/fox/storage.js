// Write one complete book before retiring any legacy files.
import {compact,unpack} from './traces.js';
import { readJson, writeJson } from '../kit/save.js';
export const key = 'fox:run:v1';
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

export function library() {
  let previous=[];
  function load(data = readJson(key), read = readJson) {
    if(data?.format){try{return unpack(data);}catch{return null;}}
    if (!data?.files) return data; // Original v1 books are still readable.
    try {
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
      if(!writeJson(key,compact(state)))return false;
      discard(previous);previous=[];
      return true;
    }catch{return false;}
  }
  return { load, save };
}
