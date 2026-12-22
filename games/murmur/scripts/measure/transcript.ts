/** From games/murmur, with the frozen workspace installed: node scripts/measure/transcript.ts */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { load } from '../../src/campaign/halil/save.ts';
import { apply, begin } from '../../src/campaign/halil/view.ts';
import { isEdition } from '../../src/sim/edition.ts';
import type { CardView } from '../../src/sim/game.ts';
import { willingness } from '../../src/ui/presentation.ts';
import { actualChoices, mostlyQuiet, speak } from './halil.ts';
import { frame, get, Transcript } from './transcript-dom.ts';

const edition = process.argv[2] ?? '0.15.0';
assert(isEdition(edition));
const dir = new URL(
  edition === '0.16.0' ? '../../.transcripts/v16/' : '../../.transcripts/',
  import.meta.url,
);
mkdirSync(dir, { recursive: true });
function save(file: string, t: Transcript) {
  const text = `${t.pages.join('\n\n')}\n`;
  assert(!/\bundefined\b|\[object Object\]/u.test(text));
  writeFileSync(new URL(`${file}.txt`, dir), text);
  console.log(file, text.trim().split(/\s+/u).length, 'words');
}

async function open(file: string, suffix = '') {
  localStorage.clear();
  window.history.replaceState(null, '', `/murmur/${suffix}`);
  get('#app').replaceChildren();
  const url = new URL('../../src/ui/app.ts', import.meta.url);
  url.search = file;
  const app: typeof import('../../src/ui/app.ts') = await import(url.href);
  const ready = app.start();
  frame();
  await ready;
  await setImmediate();
  return app.tester;
}

function menu(t: Transcript, halil = false) {
  t.tap(halil ? '#hl-menu' : '#menu');
  t.read('.backpage');
  t.expand('.more-tools');
}
function info(t: Transcript) {
  t.tap('#info');
  t.read('.info-panel');
  t.tap('.info-panel [data-close]');
}

const front = new Transcript();
// The static title can be read while the game loads.
const index = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const template = document.createElement('template');
template.innerHTML = index;
const initial = template.content.querySelector('#app');
assert(initial);
get('#app').innerHTML = initial.innerHTML;
front.read();
await open('front');
front.read();
front.tap('#other-ways');
front.read('.other-ways');
front.tap('.other-ways [data-close]');
menu(front);
front.tap('#bp-new');
front.read('#bp-confirm');
front.tap('#bp-cancel-new');
front.tap('#bp-send');
front.read('.feedback');
front.expand('.feedback-name');
front.expand('.feedback-preview');
front.tap('#feedback-back');
front.tap('#bp-guide');
front.read('.info-panel');
front.tap('.info-panel [data-close]');
front.tap('#halil-go');
await setImmediate();
menu(front, true);
front.tap('#hl-feedback');
front.read('.feedback');
front.expand('.feedback-name');
front.expand('.feedback-preview');
front.tap('#feedback-back');
front.tap('#hl-guide');
front.read('.info-panel');
front.tap('.info-panel [data-close]');

async function month(file: string, policy: typeof speak) {
  await open(file);
  const t = new Transcript();
  t.tap('#halil-go');
  await setImmediate();
  let story = begin();
  while (true) {
    frame();
    assert.equal(get('.halil').dataset.step, story.step.kind);
    t.read();
    if (story.step.kind === 'last') break;
    if (document.querySelector('#hl-look')) {
      t.tap('#hl-look');
      t.read('#hl-looked');
    }
    const input = policy(story, actualChoices(story));
    t.tap(input === 'say' ? '[data-say="0"], #hl-word' : input === 'quiet' ? '#hl-quiet' : '#hl-go');
    story = apply(story, input);
  }
  t.expand('#hl-page details');
  const saved = load(localStorage);
  assert(saved.kind === 'ok');
  assert.deepEqual(saved.story, story);
  save(file, t);
}
await month('halil-speak', speak);
await month('halil-quiet', mostlyQuiet);

for (const variant of ['delivery', 'collection', 'combined']) {
  const file = `call-${variant}`;
  await open(file, `?with=call&call=${variant}`);
  const t = new Transcript();
  for (const other of [false, true]) {
    if (other) t.tap('#call-other');
    // The call starts with MIDDLING. "Hear it the other way" applies opposite().
    // Go on advances the response pages. Only say and quiet are legal on a choice.
    for (const id of [
      'hl-go',
      'call-say',
      'hl-go',
      'hl-quiet',
      'hl-go',
      'hl-quiet',
      'hl-go',
      'call-say',
      'hl-go',
    ]) {
      frame(5000);
      t.read();
      t.tap(`#${id}`);
    }
    frame();
    assert.equal(get('.halil').dataset.step, 'last');
    t.read();
  }
  save(file, t);
}

// Prefer helping Ece, making time for family and resting. On other cards take the first suggestion.
const kind: Record<string, string> = {
  'lunch-1': 'defend',
  'slump-1': 'walk',
  'bed-1': 'sleep',
  'route-3': 'no',
  'dinner-3': 'reveal-aylin',
  'shelf-4': 'aylin',
  'bed-4': 'sleep',
  'voice-6': 'call',
  'back-8': 'ask',
  'words-9': 'ask',
  'family-10': 'sit',
  'alarm-11': 'ask',
  'board-11': 'together',
  'evening-11': 'practice',
  'bed-11': 'sleep',
  'bed-15': 'sleep',
  'route-17': 'family',
  'bed-17': 'sleep',
  'close-19': 'ask',
  'bed-19': 'sleep',
};
const silent = new Set(['bed-2', 'gym-5', 'bed-9', 'bed-16', 'alarm-18']);

function choice(v: CardView, newcomer: boolean, whispers: number, holds: number) {
  const options = [...v.options].sort((a, b) => Number(b.id === kind[v.id]) - Number(a.id === kind[v.id]));
  const first = options[0];
  assert(first);
  const pick = (id: string, hold = false) => ({ button: `.opt[data-o="${id}"]`, hold });
  if (newcomer) {
    if (v.id === 'alarm-1') return { button: '.tutorial-target', hold: false };
    if (silent.has(v.id)) return { button: '#hush', hold: false };
    if (!holds && v.hint) return pick(first.id, true);
    if (whispers < 2 && v.whisper) return { button: '#whisper', hold: false };
    return pick(first.id);
  }
  // Use only the same three classes as the displayed labels, never the underlying probabilities.
  const label = (o: typeof first) => willingness(o.lean, o.pushed, !v.holdsLeft);
  const alternative = options.find((o) => !o.isPull && label(o) === 'tap');
  if (alternative) return pick(alternative.id);
  if (v.whisper && willingness(v.whisper.lean, v.whisper.lean) === 'tap')
    return { button: '#whisper', hold: false };
  const push = options.find((o) => !o.isPull && label(o) === 'hold');
  return push ? pick(push.id, true) : { button: '#hush', hold: false };
}

async function dilan(seed: number) {
  const newcomer = seed === 1003;
  const file = newcomer ? 'dilan-newcomer' : 'dilan-careful';
  const game = await open(file);
  const t = new Transcript();
  // Set up the seed in the menu before the reader starts. Use the real Start path (including Monday).
  const setup = new Transcript();
  menu(setup);
  const field = get('#debug-seed') as HTMLInputElement;
  field.value = String(seed);
  field.dispatchEvent(new Event('input'));
  setup.tap('#bp-close');
  t.tap('#new');
  t.read('#opening-week');
  frame();
  const deadline = Date.now() + 30_000;
  while (document.querySelector('#opening-week')) {
    assert(Date.now() < deadline, 'Opening a new week timed out');
    await setImmediate();
  }
  // Start always chooses the current default. When it changes, select the requested
  // edition through Murmur's own playtest entry point before the first visible frame.
  assert.equal(game.state?.seed, seed);
  if (game.state?.version !== edition) {
    game.start(seed, edition);
    game.skipToCard();
  }
  const state = game.state;
  assert(state && state.seed === seed && state.version === edition);
  let whispers = 0,
    holds = 0,
    quiet = 0,
    cards = 0,
    evenings = 0,
    endings = 0;
  if (newcomer) {
    menu(front);
    front.tap('#bp-guide');
    front.read('.info-panel');
    front.tap('.info-panel [data-close]');
    frame(16);
    t.read();
    t.tap('#menu');
    t.read('.backpage');
    t.tap('#bp-tutorial');
  }
  while (true) {
    assert(t.pages.length < 1000, 'Page did not advance');
    assert(!document.querySelector('#admission-error, #save-warning'));
    if (document.querySelector('.notebook')) {
      t.read();
      if (state.phase === 'evening') {
        if (newcomer && !evenings) info(front);
        evenings++;
        t.tap('#next');
      } else {
        assert.equal(state.phase, 'end');
        if (newcomer && !endings) info(front);
        endings++;
        console.log(seed, 'week', endings, cards, 'choices so far');
        t.expand('.week-lookback');
        for (const detail of document.querySelectorAll<HTMLElement>('.recap-check')) {
          t.expand(detail);
        }
        t.expand('.final-tally');
        if (!document.querySelector('#another')) break;
        t.tap('#another');
      }
      continue;
    }
    if (document.querySelector('.gap')) {
      t.read();
      for (let i = 0; i < 1000 && document.querySelector('.gap'); i++) frame(250);
      assert(!document.querySelector('.gap'));
      continue;
    }
    if (document.querySelector('#hurry')) {
      frame();
      t.read();
      t.tap('#hurry');
      if (state.phase !== 'day') {
        frame();
        if (!document.querySelector('.notebook')) frame(3100);
      }
      continue;
    }
    frame(16);
    frame();
    const view = game.view();
    assert(view);
    t.read();
    t.tooltips();
    const { button, hold } = choice(view, newcomer, whispers, holds);
    t.tap(button, hold);
    assert.equal(state.answer?.moment, view.id);
    assert.equal(!!state.answer?.insisted, hold);
    assert.equal(!!state.answer?.whispered, button === '#whisper');
    if (hold) holds++;
    if (button === '#whisper') whispers++;
    if (button === '#hush') quiet++;
    cards++;
  }
  await game.flushSave();
  assert.deepEqual([evenings, endings, state.day], [15, 3, 20]);
  if (newcomer) assert.deepEqual([whispers, holds, quiet], [2, 1, silent.size]);
  console.log({ seed, cards, whispers, holds, quiet, evenings, endings });
  save(file, t);
}

await dilan(1003);
save('front', front);
await dilan(1007);
