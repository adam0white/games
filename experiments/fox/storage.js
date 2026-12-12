// Commit the index last. Readers see the old complete show until every
// recording in the next one is durable. No path traversal inside rAF.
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
  let known = new WeakMap(), previous = [], sequence = 0;
  const session = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36);
  function load(data = readJson(key), read = readJson) {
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
          known.set(value, k);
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
        chunks = blocks.map(get);
        source = state.scene.path;
      }
      previous = files;
      delete state.files;
      return state;
    } catch { return null; }
  }
  let source, chunks = [];
  function save(state) {
    const files = new Set(), added = [], cache = new WeakMap();
    function store(value) {
      if (!value) return value;
      let id = cache.get(value) ?? known.get(value);
      if (!id) {
        id = prefix + session + '-' + ++sequence;
        if (!writeJson(id, value)) throw Error();
        added.push(id);
      }
      files.add(id);
      cache.set(value, id);
      return id;
    }
    try {
      const next = transform(state, store);
      // The Moon hand appends immutable samples. Keep at most 179 of
      // them in the changing tail. Other jobs supply their own checkpoints.
      if (next.scene?.path?.length) {
        const { path, top } = next.scene;
        if (path !== source) { source = path; chunks = []; }
        while (chunks.length && (chunks.length * 180 > path.length ||
            chunks.at(-1)[179] !== path[chunks.length * 180 - 1])) chunks.pop();
        if (top && state.scene.top.path === path) {
          next.scene.path = null;
          next.scene.samePath = true;
        } else {
          while (path.length >= 180 * (chunks.length + 1))
            chunks.push(path.slice(180 * chunks.length, 180 * (chunks.length + 1)));
          next.scene.blocks = chunks.map(store);
          next.scene.path = path.slice(180 * chunks.length);
        }
      } else { source = null; chunks = []; }
      next.files = [...files];
      if (!writeJson(key, next)) throw Error();
      known = cache;
      discard(previous.filter(id => !files.has(id)));
      previous = next.files;
      return true;
    } catch {
      discard(added);
      return false;
    }
  }
  return { load, save };
}
