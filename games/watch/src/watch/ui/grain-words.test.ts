import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { WatchRun } from '../sim/run.ts';
import { stakesOf } from '../sim/stakes.ts';
import { buildFrame } from '../sim/view.ts';
import { Granary } from './parts.tsx';
import { dawnOutcome } from './words.ts';

const RAW = 14.899999999999999;
const long = /\d\.\d\d/;

it('shows stored grain to one decimal place in every text', () => {
  const run = new WatchRun(1);
  const s = run.state;
  s.grain = RAW;
  s.hardship = true;
  const texts = {
    header: renderToStaticMarkup(createElement(Granary, { have: RAW, need: 4 })),
    dusk: stakesOf(s, 4).tonight,
    dawn: dawnOutcome({ grainBefore: RAW, grainAfter: 12.899999999999999, crossed: true }),
  };
  expect(texts.header).toContain('Grain: 14.9 sacks');
  expect(texts.dusk).toContain('14.9');
  expect(texts.dawn).toBe('The attackers took 2 of 14.9 sacks of grain.');
  for (const text of Object.values(texts)) expect(text).not.toMatch(long);
  expect(buildFrame(s, 0, false).grain).toBe(14.9);
});

it('shows the warning at dawn to one decimal place', () => {
  const s = new WatchRun(1).state;
  s.phase = 'dawn';
  s.hardship = true;
  s.grain = 2.8999999999999995;
  const { grainWarning } = buildFrame(s, 0, false);
  expect(grainWarning).toBeTruthy();
  expect(grainWarning).not.toMatch(long);
});
