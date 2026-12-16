// @vitest-environment happy-dom
/** Nothing the Keeper was told in the night is lost before morning, and its colour says what it was. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { alert, toneOf } from '../sim/night.ts';
import { publicFixture } from '../sim/public-fixture.ts';
import { buildFrame } from '../sim/view.ts';
import { NightMessages } from './App.tsx';
import { clockWords, tickerLines } from './words.ts';

function night() {
  const s = publicFixture();
  s.phase = 'night';
  s.alerts = [];
  s.nightLog = [];
  return s;
}

it('keeps a loss from early in the night, with its hour and wall, under thirty later messages', () => {
  const s = night();
  s.minute = s.nightStart + 10;
  const at = clockWords(s.minute);
  alert(s, { kind: 'in', section: 'mill', slowed: true, text: 'A wolf is over the wall. 2 sacks gone.' });
  for (let i = 0; i < 30; i++) {
    s.minute += 5;
    alert(s, { kind: 'person', section: 'gate', slowed: false, text: `Someone coughs ${i}.` });
  }
  // The short list the ticker reads has dropped it.
  expect(s.alerts.some((a) => a.kind === 'in')).toBe(false);
  const frame = buildFrame(s, 0, false);
  expect(frame.nightLog).toHaveLength(31);
  const page = document.createElement('div');
  page.innerHTML = renderToStaticMarkup(createElement(NightMessages, { frame }));
  const rows = [...page.querySelectorAll('li')];
  expect(rows).toHaveLength(31);
  const loss = rows.at(-1);
  expect(loss?.className).toBe('is-loss');
  expect(loss?.querySelector('time')?.textContent).toBe(at);
  expect(loss?.textContent).toMatch(/mill/i);
  expect(page.querySelector('summary')?.textContent).toContain('1 got over');
});

it('keeps every pull of the bell, also when the words are the same', () => {
  const s = night();
  for (let i = 0; i < 2; i++) {
    s.minute += 5;
    alert(s, { kind: 'bell', section: 'gate', slowed: false, text: 'The bell is loud at the Gate.' });
  }
  expect(s.nightLog?.filter((a) => a.kind === 'bell')).toHaveLength(2);
  expect(s.alerts.filter((a) => a.kind === 'bell')).toHaveLength(1);
});

it('gives the strong colour to grain and blood, and not to someone going to bed', () => {
  expect(toneOf({ kind: 'in' })).toBe('loss');
  expect(toneOf({ kind: 'person', tone: 'loss' })).toBe('loss');
  expect(toneOf({ kind: 'person' })).toBe('plain');
  expect(toneOf({ kind: 'driven' })).toBe('good');
});

it('never lets a later word push a loss off the picture', () => {
  const loss = {
    minute: 1,
    kind: 'in' as const,
    section: 'mill' as const,
    text: 'loss',
    slowed: true,
    tone: 'loss' as const,
  };
  const bed = {
    minute: 4,
    kind: 'person' as const,
    section: 'mill' as const,
    text: 'bed',
    slowed: true,
    tone: 'plain' as const,
  };
  const word = { ...bed, minute: 5, text: 'word' };
  expect(tickerLines([loss, bed, word]).map((a) => a.text)).toEqual(['loss', 'word']);
  expect(tickerLines([loss]).map((a) => a.text)).toEqual(['loss']);
  expect(tickerLines([bed, word]).map((a) => a.text)).toEqual(['word']);
});
