// Node diagnostic only. Exercise the room's actual compression, block and
// restore code in a new process. No room keys or private records go to disk.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readSync, writeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deserialize, serialize } from 'node:v8';
import { store } from '../workers/exile/src/store.mjs';
import { snapshot } from '../experiments/exile/hf/host.js';

const ms = value => Math.round(value * 10) / 10;
const digest = w => createHash('sha256').update(JSON.stringify(snapshot(w))).digest('hex');
const emit = text => writeSync(1, '\n' + text + '\n');

// Model synchronous reads as fresh deserializations. A native SQLite owner
// may cache pages and allocate memory differently.
function memory(rows) {
  return {
    kv: {
      get: key => rows.has(key) ? deserialize(rows.get(key)) : undefined,
      put: (key, value) => rows.set(key, serialize(value)),
      delete: key => rows.delete(key),
    },
    transactionSync: operation => operation(),
  };
}

// One snapshot per process. EOF can arrive late while the parent waits
// for this process to finish. A short read must never count as a restore.
function readSnapshot(size) {
  assert(Number.isSafeInteger(size) && size > 0, 'Expected snapshot length');
  const bytes = Buffer.alloc(size);
  for (let at = 0; at < size;) {
    const read = readSync(0, bytes, at, size - at, null);
    assert(read > 0, 'Incomplete room snapshot');
    at += read;
  }
  return deserialize(bytes);
}

function wake() {
  const rows = readSnapshot(Number(process.argv[3]));
  const db = memory(rows);
  global.gc();
  const before = process.memoryUsage();
  const priorKiB = process.resourceUsage().maxRSS;
  emit('WAKE');
  const start = performance.now(), usage = process.threadCpuUsage();
  const resumed = store(db).load();
  const { user, system } = process.threadCpuUsage(usage);
  const elapsed = performance.now() - start;
  const after = process.memoryUsage();
  const peakKiB = process.resourceUsage().maxRSS;
  emit('AWAKE');
  global.gc();
  const retained = process.memoryUsage();
  emit(JSON.stringify({
    digest: digest(resumed), records: rows.size,
    elapsedMs: ms(elapsed), threadMs: ms((user + system) / 1000),
    heapBefore: before.heapUsed, heapAfter: after.heapUsed, heapRetained: retained.heapUsed,
    heapTotalBefore: before.heapTotal, heapTotalAfter: after.heapTotal,
    externalBefore: before.external, externalAfter: after.external, externalRetained: retained.external,
    rssBefore: before.rss, rssAfter: after.rss, rssPriorPeak: 1024 * priorKiB, rssPeak: 1024 * peakKiB,
  }));
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] === self && process.argv[2] === '--wake') wake();

export function roomWake(w, expectedDigest) {
  const rows = new Map(), db = memory(rows);
  const keys = Object.fromEntries(Object.keys(w.players).map(id => [id, id.padEnd(32, 'x')]));
  const start = performance.now(), usage = process.threadCpuUsage();
  store(db).save(w, keys, 1000);
  const { user, system } = process.threadCpuUsage(usage);
  const saveMs = performance.now() - start;
  const parts = db.kv.get('parts');
  const bodyBytes = parts.map((n, slot) => {
    let size = 0;
    for (let i = 0; i < n; i++) size += db.kv.get('people/' + slot + '/' + i).byteLength;
    return size;
  });
  const input = serialize(rows);
  const child = spawnSync(process.execPath, ['--trace-gc-nvp', '--expose-gc', self, '--wake', String(input.length)], {
    input, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, timeout: 30_000,
  });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, child.stderr.slice(-1400));
  const [before, rest] = child.stdout.split('\nWAKE\n');
  const [period, tail] = rest.split('\nAWAKE\n');
  const row = JSON.parse(tail.split('\n').find(line => line.startsWith('{"digest":')));
  assert.equal(row.digest, expectedDigest, 'room storage changed the world or an actor');
  delete row.digest;
  // V8 emits one JSON line per collection in Node 26, and key-value pairs
  // in older releases. Also sample at the two endpoints for brief loads.
  const trace = /(?:"start_object_size":|total_size_before=)(\d+)/g;
  assert(trace.test(before), 'unsupported V8 heap trace');
  trace.lastIndex = 0;
  const samples = [...period.matchAll(trace)].map(match => Number(match[1]));
  return {
    parts, bodyBytes, headerBytes: rows.get('valley').byteLength,
    rowBytes: [...rows.values()].reduce((sum, bytes) => sum + bytes.byteLength, 0),
    saveMs: ms(saveMs), saveThreadMs: ms((user + system) / 1000),
    ...row, collections: samples.length, observedHeapPeak: Math.max(row.heapBefore, row.heapAfter, ...samples),
  };
}
