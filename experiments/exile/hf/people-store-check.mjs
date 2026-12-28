// Single-browser developer trial. A separate, loopback origin owns this
// database. Nothing here consumes public solo files, room data or uploads.
import { save, load } from './people-run-check.mjs';

const record = TRIAL_CREW ? 'exile-workshops-v1' : 'exile-posts-v1';
const table = 'copies';
const key = 'valley';
const codec = (body, transform) => new Response(new Response(body).body.pipeThrough(transform));
const clock = () => performance.now();
let db, expected, good;

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(record, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(table);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Close the other preview and reload.'));
  });
}
async function fingerprint(text) {
  const bytes = new TextEncoder().encode(text);
  const sum = await crypto.subtle.digest('SHA-256', bytes);
  const digest = Array.from(new Uint8Array(sum), n => n.toString(16).padStart(2, '0')).join('');
  return { raw: bytes.length, digest };
}

// A second tab cannot rotate a stale copy over a newer save. Write the
// current image and last known readable image in a single transaction.
function transact(next) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(table, next ? 'readwrite' : 'readonly');
    const store = tx.objectStore(table);
    const request = store.get(key);
    let value, stale;
    request.onsuccess = () => {
      value = request.result;
      if (!next) return;
      if (expected !== value?.stamp) {
        stale = true;
        tx.abort();
      } else {
        store.put(next, key);
      }
    };
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(stale ? Error('Another tab saved this valley. Reload to use that copy.') : tx.error);
  });
}

export async function recover() {
  const t = clock();
  db ??= await open();
  const entry = await transact();
  expected = entry?.stamp;
  if (!entry) return null;
  for (const image of [entry.current, entry.previous]) {
    if (!image) continue;
    try {
      const text = await codec(image.data, new DecompressionStream('gzip')).text();
      const { digest, raw } = await fingerprint(text);
      if (digest !== image.digest) continue;
      const s = load(text);
      if (save(s) !== text) continue;
      good = image;
      const backup = image !== entry.current;
      return { s, info: { backup, tick: s.w.tick, day: s.w.day, raw, digest, compressed: image.data.byteLength,
        previous: backup ? 0 : entry.previous?.data?.byteLength ?? 0, loadMs: clock() - t } };
    } catch {
      // A damaged latest image must not displace the last good one.
    }
  }
  throw Error('Both local checkpoints are unreadable. They are still on this browser.');
}

export async function checkpoint(s) {
  const t = clock(), text = save(s);
  const { digest, raw } = await fingerprint(text);
  const data = await codec(text, new CompressionStream('gzip')).arrayBuffer();
  const current = { digest, data };
  const stamp = crypto.randomUUID();
  const previous = good?.data.byteLength ?? 0;
  await transact({ stamp, current, previous: good });
  expected = stamp;
  good = current;
  return { tick: s.w.tick, day: s.w.day, raw, digest, compressed: data.byteLength, previous, saveMs: clock() - t };
}
