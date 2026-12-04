// Lantern round twenty-one (2026-12-04): balance, and the knob-knobs visibly work (NOTES.md, "Round twenty-one"). Each test fails on
// origin/main 314aea27.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../experiments/lantern/mods/index.js?v=6';
import * as Sh from '../experiments/lantern/sheet.js?v=1';

// The Knob stretch steps the page offers (extras.js BEYOND stretch), and the top setMeta takes.
const REACH = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const pushed = m => m.push && M.codes(m.id).some(c => c !== m.def && !M.grantOf(m.id, c));
// A step's listed label in English, as index.html stepName draws it.
function listed(id, code) {
  const m = M.byId[id], l = m.label?.(code);
  if (l) return typeof l === 'string' ? l : l.en;
  if (code === 'off') return 'Off';
  return /^x[0-9.]+$/.test(code) ? `×${code.slice(1)}` : code;
}
const shown = (id, code) => { const { base, ratio } = M.stretchOf(id, code); return ratio === 1 ? `${listed(id, base)} ${code}` : Sh.realLabel(listed(id, base), ratio); };

test('A1: no two steps of a knob run the same value, or show the same label, at any Knob stretch step, Finer steps on or off', () => {
  try {
    for (const reach of REACH) for (const fine of [false, true]) {
      M.setMeta({ reach, fine });
      for (const m of M.MODS.filter(pushed)) {
        const list = M.ladder(m.id).filter(c => !M.grantOf(m.id, c));
        const vals = list.map(c => JSON.stringify(M.runValue(m.id, c)));
        assert.equal(new Set(vals).size, vals.length, `${m.id} at stretch ${reach}${fine ? ', finer' : ''}: ${list.map((c, i) => `${c}=${vals[i]}`).join(' ')}`);
        if (reach !== 1) {
          const labels = list.filter(c => c !== m.def).map(c => shown(m.id, c));
          assert.equal(new Set(labels).size, labels.length, `${m.id} at stretch ${reach}: rows read ${labels.join(' | ')}`);
        }
      }
    }
  } finally { M.setMeta({}); }
});

test('A1: stretch ×1 runs every listed value; under the knee a step runs its listed value to the power of the stretch, as before', () => {
  try {
    for (const m of M.MODS) for (const c of M.allCodes(m.id)) assert.deepEqual(M.runValue(m.id, c), M.valueOf(m.id, c), `${m.id} ${c} at ×1`);
    for (const reach of REACH.filter(r => r !== 1)) {
      M.setMeta({ reach });
      for (const m of M.MODS.filter(pushed)) for (const c of M.codes(m.id)) {
        if (c === m.def || M.grantOf(m.id, c)) continue;
        const s = M.satOf(m.id, c);
        if (reach < 1 || (s > 1 && reach <= 1 + M.KNEE * (s - 1))) assert.deepEqual(M.runValue(m.id, c), m.push(M.valueOf(m.id, c), reach), `${m.id} ${c} at ${reach}`);
      }
    }
  } finally { M.setMeta({}); }
});

test('A1: each stretch step moves every step that is not already at its bound, and none reaches the bound', () => {
  const still = [];
  try {
    for (const m of M.MODS.filter(pushed)) for (const c of M.allCodes(m.id)) {
      if (c === m.def || M.grantOf(m.id, c)) continue;
      let prev = null;
      for (const reach of REACH.filter(r => r >= 1)) {
        M.setMeta({ reach, fine: true });
        const v = JSON.stringify(M.runValue(m.id, c));
        if (prev === v) { still.push(`${m.id} ${c}`); break; }
        prev = v;
      }
      M.setMeta({ reach: 4 });
      if (M.satOf(m.id, c) > 1) assert.ok(M.reachOf(m.id, c) < M.satOf(m.id, c), `${m.id} ${c} stops short of its bound`);
    }
  } finally { M.setMeta({}); }
  // Gale Calm, Restless Still and Restless 100% are the module's bound at ×1 already (no wind, no drift, every rock drifting).
  assert.deepEqual([...new Set(still)].sort(), ['gale calm', 'restless 100', 'restless still']);
});
