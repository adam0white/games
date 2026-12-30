import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { serialize, deserialize } from 'node:v8';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { store } from '../workers/exile/src/store.mjs';
import { fresh, snapshot } from '../experiments/exile/hf/host.js';
import { settle } from '../experiments/exile/hf/playback.js';

const script = join(import.meta.dirname, 'exile-kernel-memory.mjs');

test('the room benchmark rejects a short snapshot even if its contents deserialize', () => {
  const input = serialize(new Map());
  const child = spawnSync(process.execPath, [script, '--wake', String(input.length + 1)], {
    input, timeout: 5000, encoding: 'utf8',
  });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /Incomplete room snapshot/);
  assert.doesNotMatch(child.stdout, /AWAKE/);
});

test('the room benchmark reads a complete snapshot without waiting for the writer to close', async () => {
  const { w } = settle({ seed: 81283, ...fresh });
  const rows = new Map(), db = {
    kv: {
      get: k => rows.has(k) ? deserialize(rows.get(k)) : undefined,
      put: (k, v) => rows.set(k, serialize(v)),
      delete: k => rows.delete(k),
    },
    transactionSync: fn => fn(),
  };
  store(db).save(w, { p1: 'x'.repeat(32) }, 1000);
  const bytes = serialize(rows);
  const child = spawn(process.execPath, ['--expose-gc', script, '--wake', String(bytes.length)], { timeout: 5000 });
  const closed = once(child, 'close');
  let output = '', error = '';
  child.stdout.setEncoding('utf8').on('data', s => output += s);
  child.stderr.setEncoding('utf8').on('data', s => error += s);
  child.stdin.write(bytes);
  const [status, signal] = await closed;
  assert.equal(signal, null, 'Still waiting for EOF after receiving all bytes');
  assert.equal(status, 0, error);
  const row = JSON.parse(output.split('\nAWAKE\n')[1]);
  assert.equal(row.records, rows.size);
  assert.equal(row.digest, createHash('sha256').update(JSON.stringify(snapshot(w))).digest('hex'));
});
