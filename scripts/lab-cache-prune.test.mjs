// scripts/lab-cache-prune.mjs: deletes raw record copies older than 180 days by record date, dry run by default, and
// never follows a link out of its root.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prune } from './lab-cache-prune.mjs';

test('old raw copies go, recent ones and derived files stay, links are not followed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'prune-')), outside = mkdtempSync(join(tmpdir(), 'prune-out-'));
  try {
    const cache = join(dir, 'a', 'cache'); mkdirSync(cache, { recursive: true }); mkdirSync(join(dir, 'b', 'old-index'), { recursive: true });
    const rec = (n, at) => { const p = join(cache, `${n.toString(16).padStart(32, '0')}.json`); writeFileSync(p, JSON.stringify({ at })); return p; };
    const oldRec = rec(1, Date.parse('2026-05-01T12:00:00Z')), newRec = rec(2, Date.parse('2026-11-30T12:00:00Z'));
    const oldIdx = join(cache, 'index-2026-06-01.json'), newIdx = join(cache, 'index-2026-12-01.json'), oldOld = join(dir, 'b', 'old-index', '2026-05-30.json');
    for (const p of [oldIdx, newIdx, oldOld]) writeFileSync(p, '{}');
    writeFileSync(join(dir, 'a', 'data.json'), '{}');
    writeFileSync(join(outside, 'index-2020-01-01.json'), '{}');
    symlinkSync(outside, join(dir, 'a', 'link'));
    const today = '2026-12-08'; // cutoff 2026-06-11
    const dry = prune({ root: dir, today });
    assert.equal(dry.old, 3); assert.equal(dry.deleted, 0); assert.ok(existsSync(oldRec));
    const done = prune({ root: dir, today, apply: true });
    assert.equal(done.deleted, 3);
    for (const p of [oldRec, oldIdx, oldOld]) assert.equal(existsSync(p), false);
    for (const p of [newRec, newIdx, join(dir, 'a', 'data.json'), join(outside, 'index-2020-01-01.json')]) assert.equal(existsSync(p), true);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); }
});
