// Console hooks that hand out a game's live state (window.fixitSim and the like) let a player win from the console and
// send a normal-looking record. Each page sets them only in an agent run (kit/lab.js agentRun), the same test that marks
// the record runSource 'agent', so a run with the hooks open is never taken for a person's (lab-ny6, 2026-12-01).
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { agentRun } from '../experiments/kit/lab.js';

const HOOKS = {
  'experiments/fixit/main.js': 'window.fixitSim',
  'experiments/harvest/main.js': 'window.harvestSim',
  'experiments/borrowed/index.html': 'window.borrowedSim',
  'experiments/grapevine/index.html': 'window.grapevineLevel',
  'experiments/small/night-splitlight/main.js': 'window.splitlightAnswer',
  'experiments/small/thankful/main.js': 'window.__thankful',
  'experiments/lantern/index.html': 'window.lanternSim',
  'experiments/ant-promotion/index.html': 'window.__ant',
  'experiments/pair/main.js': 'window.pairCheck',
};

test('every live-state console hook is set only in an agent run', () => {
  for (const [file, hook] of Object.entries(HOOKS)) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const sets = text.split('\n').filter(line => new RegExp(`${hook.replace(/[.$]/g, '\\$&')}\\s*=[^=]`).test(line));
    assert.equal(sets.length, 1, `${file}: one place sets ${hook}`);
    assert.match(sets[0], /^\s*if\s*\(\s*agentRun\(\)\s*\)\s*window\./, `${file}: ${hook} is set behind agentRun()`);
  }
});

test('agentRun: the query or a driven browser, and nothing else', () => {
  const was = { location: Object.getOwnPropertyDescriptor(globalThis, 'location'), navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
  const as = (search, webdriver) => {
    globalThis.location = { search };
    Object.defineProperty(globalThis, 'navigator', { value: { webdriver }, configurable: true, writable: true });
    return agentRun();
  };
  try {
    assert.equal(as('', false), false, 'a person');
    assert.equal(as('?test=1', false), false, 'another flag does not open the hooks');
    assert.equal(as('?labRunSource=human', false), false);
    assert.equal(as('?labRunSource=agent', false), true, 'the query');
    assert.equal(as('?level=3&labRunSource=agent', undefined), true);
    assert.equal(as('', true), true, 'a driven browser');
  } finally {
    if (was.location) Object.defineProperty(globalThis, 'location', was.location); else delete globalThis.location;
    if (was.navigator) Object.defineProperty(globalThis, 'navigator', was.navigator); else delete globalThis.navigator;
  }
});
