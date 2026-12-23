// A held key repeats its keydown about 30 times a second. A game that pauses on one of them flickers between paused and
// playing, and stops in either. kit/pause.js isPauseKey refuses repeats, so a game asks it, or checks e.repeat itself.
// This reads the source of every page players open, so a new game with its own pause key is caught without a browser.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// A comparison with a key that games pause on: === 'p', case 'Escape', ['p', 'Escape'].includes(e.key), keyCode 27.
const KEY = /(?:[!=]==?\s*|\bcase\s+)(['"])(?:[pP]|KeyP|Pause|Escape|Esc| |Space)\1|\b(?:keyCode|which)\s*===?\s*(?:80|27|32)\b|\[[^\]]*(['"])(?:[pP]|KeyP|Pause|Escape|Space)\2[^\]]*\]\s*\.includes\(/g;
// What pausing or resuming looks like in the code that the key runs.
const PAUSE = /\b\w*(?:[pP]ause|[rR]esume)\w*(?:\?\.)?\s*\(|\b[pP]aused?\s*=(?!=)|\(\s*(['"])#?(?:pause\w*|resume\w*)\1\s*\)(?!\.(?:hidden|textContent))/;
// P means pause in every game here, whatever its action is called; Escape and Space also close cards and act.
const LETTER = /['"](?:[pP]|KeyP|Pause)['"]|\b80\b/;
const REPEAT = /\brepeat\b|\bisPauseKey\s*\(/;

const pairs = { '(': ')', '{': '}', '[': ']' };
// The index after the bracket that closes the one at `at`; strings are skipped, which is enough for this code.
function closing(src, at) {
  let depth = 0, quote = '';
  for (let i = at; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === '\\') i++; else if (c === quote || (c === '\n' && quote !== '`')) quote = ''; continue; }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if (pairs[c]) depth++;
    else if (c === ')' || c === '}' || c === ']') { if (--depth === 0) return i + 1; }
  }
  return src.length;
}
// From the comparison to the end of what it decides: the rest of its condition and the statement or block after it.
function decided(src, at) {
  let i = at;
  while (i < src.length) {
    const c = src[i];
    if (pairs[c]) { i = closing(src, i); if (c === '{' && !/^\s*else\b/.test(src.slice(i))) break; continue; }
    if (c === ';' && !/^;\s*else\b/.test(src.slice(i))) break;
    if (c === '}') break;
    i++;
  }
  return src.slice(at, i);
}
// Where the handler's body opens, or the start of the line for a handler without braces.
function opening(src, at) {
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (src[i] === '}') depth++;
    else if (src[i] === '{' && --depth < 0) {
      const head = src.slice(Math.max(0, i - 200), i);
      if (/(?:=>|\bfunction\b[^{}]*\))\s*$/.test(head)) return i;
      depth = 0;
    }
  }
  return src.lastIndexOf('\n', at) + 1;
}
export function heldPauseKeys(src) {
  if (!/keydown/i.test(src)) return [];
  const found = [];
  for (const match of src.matchAll(KEY)) {
    const start = opening(src, match.index), earlier = src.slice(start, match.index);
    // A letter can name something else (kind === 'p'), so the left side must read as a key.
    const left = /(?:(key|code|toLowerCase\(\))|\bk)\s*$/i.exec(earlier);
    const letter = LETTER.test(match[0]) && Boolean(left) && Boolean(left[1] || /\.(?:key|code)\b/.test(earlier));
    // "if it is not the pause key, return" decides the whole rest of the handler.
    const negated = /^!=/.test(match[0]) || /!\([^()]*$/.test(earlier);
    const own = negated && src[start] === '{' ? src.slice(match.index, closing(src, start)) : decided(src, match.index);
    // A guard may stand before the comparison: if (e.repeat) return;
    if ((letter || PAUSE.test(own)) && !REPEAT.test(own) && !REPEAT.test(earlier)) found.push(src.slice(0, match.index).split('\n').length);
  }
  return found;
}

const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'check', 'tests', 'test']);
async function* sources(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!SKIP.has(entry.name)) yield* sources(join(dir, entry.name)); }
    else if (/\.(?:js|html|ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) yield join(dir, entry.name);
  }
}

test('no game pauses or resumes on a repeated key', async () => {
  const bad = [], listening = new Set();
  for (const dir of ['experiments', 'games', 'workers', 'lab/apps/site/src']) for await (const file of sources(join(root, dir))) {
    const src = await readFile(file, 'utf8'), name = relative(root, file);
    if (/keydown/i.test(src)) listening.add(name);
    for (const line of heldPauseKeys(src)) bad.push(`${name}:${line}`);
  }
  // The walk reaches every kind of page: a hub game, a small game, a story game and a page a Worker serves.
  for (const name of ['experiments/lantern/index.html', 'experiments/small/ring/main.js', 'games/watch/src/watch/ui/App.tsx', 'workers/crumbwar/public/crumbwar/client.js', 'lab/apps/site/src/colony/ui/App.tsx']) assert.ok(listening.has(name), `${name} is read`);
  assert.deepEqual(bad, [], 'use isPauseKey from kit/pause.js, or return on e.repeat before the pause');
});

test('the check finds a pause key that toggles while held, in the forms a new game could write it', () => {
  const page = body => `addEventListener('keydown', e => { ${body} });`;
  for (const body of [
    "if (e.key === 'p' || e.key === 'Escape') paused ? resume() : pause();",
    "if (e.key.toLowerCase() === 'p') { e.preventDefault(); togglePause(); }",
    "if (e.code === 'KeyP') { paused = !paused; }",
    "if (['p', 'P', 'Escape'].includes(e.key)) show('pause');",
    "switch (e.key) { case 'Escape': pauseGame(); break; }",
    "if (e.keyCode === 27) actions.setPaused(!paused);",
    "if (e.code === 'Space') $('pause').click();",
    "if (e.key !== 'Escape') return; e.preventDefault(); pause();",
    "if (!(e.key === 'p' || e.key === 'P')) return; if (playing) pause(); else resume();",
    "if (e.key === 'p') sheet.open ? sheet.close() : options();",
    "const k = e.key.toLowerCase(); if (k === 'p') options();",
    "if (e.key === 'ArrowUp') jump(); else if (e.key === 'Escape') { pause(); }",
  ]) assert.equal(heldPauseKeys(page(body)).length > 0, true, body);
  for (const body of [
    'if (isPauseKey(e)) paused ? resume() : pause();',
    "if (e.repeat) return; if (e.key === 'p') pause();",
    "if (e.key === 'p' && !e.repeat) pause();",
    "if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) setPaused(!paused); }",
    "if (e.key !== 'Escape' || e.repeat) return; pause();",
    "if (e.key === 'Escape') { closeSheet(); return; } if (isPauseKey(e)) pause();",
  ]) assert.deepEqual(heldPauseKeys(page(body)), [], body);
});
