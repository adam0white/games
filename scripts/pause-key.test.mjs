// A held key repeats its keydown about 30 times a second. A game that pauses on one of them flickers between paused and
// playing, and stops in either. kit/pause.js isPauseKey refuses repeats, so a game asks it, or checks e.repeat itself.
// This reads the source of every page players open, so a new game with its own pause key is caught without a browser.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// It is a heuristic over text, not a parser. It does not see a list or map of keys that is named first and used later
// (const KEYS = ['p']; KEYS.includes(e.key)), a key map whose entries have bodies in braces, or Escape and Space running
// a function whose name says nothing of pausing, resuming or toggling. Such a handler still needs isPauseKey.

const NAMES = "(?:[pP]|KeyP|Pause|Escape|Esc| |Space)", ARG = '\\(\\s*\\w+\\.(?:key|code)\\b';
const KEY = new RegExp([
  `(?:[!=]==?\\s*|\\bcase\\s+)(['"\`])${NAMES}\\1`, // === 'p', case 'Escape'
  '\\b(?:keyCode|which)\\s*===?\\s*(?:80|27|32)\\b',
  `\\[[^\\]]*(['"\`])${NAMES}\\2[^\\]]*\\]\\s*(?:\\.includes|\\)\\s*\\.has)\\(`, // ['p'].includes(…), new Set(['p']).has(…)
  `(['"\`])(?:pP|Pp)\\3\\.includes${ARG}`, // 'pP'.includes(e.key)
  `/[^/\\n]*\\b(?:[pP]|KeyP|Pause|Escape|Space)\\b[^/\\n]*/[a-z]*\\.test${ARG}`, // /^(p|Escape)$/i.test(e.key)
  `\\{[^{}]*(?<![\\w.])(['"]?)${NAMES}\\4\\s*:[^{}]*\\}\\s*\\)?\\s*(?:\\?\\.)?\\[\\s*\\w+\\.(?:key|code)\\b`, // ({ p: toggle })[e.key]
].join('|'), 'g');
// What pausing or resuming looks like in the code that the key runs.
const PAUSE = /\b\w*(?:[pP]ause|[rR]esume)\w*(?:\?\.)?\s*\(|(?<!\.)\btoggle\w*(?:\?\.)?\s*\(|\b[pP]aused?\s*=(?!=)|\(\s*(['"])#?(?:pause\w*|resume\w*)\1\s*\)(?!\.(?:hidden|textContent))/;
// A key map names its functions without calling them.
const MAPPED = /:\s*[\w.]*(?:pause|resume|toggle)/i;
// P means pause in every game here, whatever its action is called; Escape and Space also close cards and act.
const LETTER = /['"`](?:[pP]|KeyP|Pause)['"`]|\b80\b/;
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
// Whether `if (cond)` holds for every repeat, so that its return keeps them all out: e.repeat or !isPauseKey(e) stands
// alone or beside ||, never beside &&.
function catchesRepeats(cond) {
  let flat = cond;
  while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, '');
  return flat.split('||').some(part => /^\s*(?:\w+\??\.repeat|!\s*isPauseKey)\s*$/.test(part));
}
// Whether the code before the key keeps repeats out of it: an earlier return, a block it stands in, or its own condition.
function guarded(earlier) {
  const open = [];
  let from = 0; // where the statement that holds the key starts
  for (let i = 0; i < earlier.length; i++) {
    const c = earlier[i];
    if (c === '{') { open.push({ head: earlier.slice(from, i), returns: false }); from = i + 1; }
    else if (c === '}') { open.pop(); from = i + 1; }
    else if (c === ';') from = i + 1;
    else if (c === 'i' && /^if\s*\(/.test(earlier.slice(i, i + 9)) && !/[\w$.]/.test(earlier[i - 1] ?? '')) {
      const start = earlier.indexOf('(', i), end = closing(earlier, start);
      if (!catchesRepeats(earlier.slice(start + 1, end - 1))) continue;
      const rest = earlier.slice(end), block = /^\s*\{/.exec(rest);
      const inside = block && rest.slice(0, closing(rest, block[0].length - 1));
      if (block ? /\breturn\b[^;{}]*;?\s*\}$/.test(inside) : /^\s*return\b/.test(rest)) (open.at(-1) ?? open).returns = true;
    }
  }
  return Boolean(open.returns) || open.some(o => o.returns || REPEAT.test(o.head)) || REPEAT.test(earlier.slice(from));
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
    // Space that only resumes cannot flicker: the game is paused by another key, or by a Space that is found on its own.
    const space = /(['"`])(?: |Space)\1|\b32\b/.test(match[0]) && !/Escape|Pause/.test(match[0]);
    const map = match[0][0] === '{', pauses = map ? /(?<![\w.])['"]?(?:[pP]|KeyP|Pause)['"]?\s*:/.test(match[0]) || MAPPED.test(match[0]) : letter || PAUSE.test(space ? own.replace(/\bresume\w*(?:\?\.)?\s*\(/g, '(') : own);
    if (pauses && !REPEAT.test(own) && !guarded(earlier)) found.push(src.slice(0, match.index).split('\n').length);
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
  const missed = [], page = body => `addEventListener('keydown', e => { ${body} });`;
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
    "if (e.key === 'Escape') toggle();",
    "if (e.key === ' ') paused ? resume() : pause();",
    "if (e.key === `p`) menu();",
    "({ p: toggle, Escape: toggle })[e.key]?.();",
    "({ Escape: togglePause, ArrowUp: jump })[e.key]?.();",
    "if (/^(p|Escape)$/i.test(e.key)) pause();",
    "if (new Set(['p', 'Escape']).has(e.key)) pause();",
    "if ('pP'.includes(e.key)) pause();",
    // A mention of repeat or isPauseKey guards only what it decides.
    "if (e.repeat && e.key === 'Tab') return; if (e.key === 'p') pause();",
    "if (open) { if (e.repeat) return; next(); } if (e.key === 'p') pause();",
    "if (sheet) { if (isPauseKey(e)) close(); return; } if (e.key === 'p' || e.key === 'Escape') { paused ? resume() : pause(); return; }",
  ]) if (!heldPauseKeys(page(body)).length) missed.push(body);
  assert.deepEqual(missed, []);
  for (const body of [
    'if (isPauseKey(e)) paused ? resume() : pause();',
    "if (e.repeat) return; if (e.key === 'p') pause();",
    "if (e.key === 'p' && !e.repeat) pause();",
    "if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) setPaused(!paused); }",
    "if (e.key !== 'Escape' || e.repeat) return; pause();",
    "if (e.key === 'Escape') { closeSheet(); return; } if (isPauseKey(e)) pause();",
    "if (e.repeat || e.ctrlKey) { e.preventDefault(); return; } if (e.key === 'p') pause();",
    "if (!isPauseKey(e)) return; if (e.key === 'Escape') pause(); else resume();",
    "if (paused) { if (e.key === ' ') resume(); return; } if (isPauseKey(e)) pause();",
    "if (!e.repeat) { if (e.key === 'p') pause(); }",
    "if (!e.repeat && /^(p|Escape)$/i.test(e.key)) pause();",
    "if (e.key === 'Escape') card.classList.toggle('open', false);",
  ]) assert.deepEqual(heldPauseKeys(page(body)), [], body);
});
