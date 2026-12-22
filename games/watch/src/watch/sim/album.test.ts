import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { requireValue } from '../../shared/require-value.ts';
import { caption } from '../ui/Album.tsx';
import { Miniature } from '../ui/Portrait.tsx';
import { die } from './actor-life.ts';
import { villageAlbum } from './album.ts';
import { DAY } from './config.ts';
import { familyComes } from './fair.ts';
import { bear, chronicle, readDeaths } from './life.ts';
import { arrive } from './people.ts';
import { publicFixture, requirePerson } from './public-fixture.ts';
import { endState, WatchRun } from './run.ts';
import { endWinter, winterEnd } from './season.ts';
import { buildFrame } from './view.ts';

it('keeps the face through a change of home, an absent parent arriving and a death', () => {
  const s = new WatchRun(7).state;
  const opening = villageAlbum(s);
  expect(opening.faces.idris).toBeUndefined();
  expect(opening.pictures.find((p) => p.who === 'samira')?.subjects.map((s) => s.id)).toEqual([
    'samira',
    'lena',
    'pell',
  ]);
  const face = () =>
    renderToStaticMarkup(
      createElement(Miniature, { face: requireValue(villageAlbum(s).faces.lena), age: 10 }),
    );
  const before = face();
  s.winterNight = 2;
  s.minute += DAY;
  arrive(s);
  requireValue(s.cast.lena).home = 'west';
  expect(face()).toBe(before);
  const { lena, samira, idris, pell, ada, kian } = villageAlbum(s).faces;
  expect(lena).toMatchObject({
    skin: samira?.skin,
    freckles: samira?.freckles,
    hair: idris?.hair,
    eyes: idris?.eyes,
  });
  expect(lena?.coat).not.toBe(pell?.coat);
  expect(ada).toMatchObject({ skin: kian?.skin, eyes: kian?.eyes });
  die(requirePerson(s, 'idris'));
  s.actorEvents = [];
  readDeaths(s, []);
  const after = villageAlbum(s);
  expect(after.faces.idris).toEqual(idris);
  expect(face()).toBe(before);
  const farewell = requireValue(after.pictures.find((p) => p.kind === 'farewell'));
  expect(farewell.at).toBe(s.farewells[0]?.minute);
  expect(farewell.subjects.map((s) => s.id)).toContain('samira');
  expect(s.farewells[0]?.were[0]).toBe('Idris was 41 years old.');
  expect(s.farewells[0]?.kin?.children).toEqual(['lena', 'pell']);
  expect(caption(after, farewell, 'en')).toBe('Idris, father of Lena and Pell, died at 41.');
  expect(caption(after, farewell, 'tr')).toContain('çocukları Lena ve Pell');
  expect(after.pictures.find((p) => p.who === 'samira')).toEqual(
    opening.pictures.find((p) => p.who === 'samira'),
  );
});

it('distinguishes a birth from news of a pregnancy and a later gift, beyond the last 40 lines', () => {
  const s = publicFixture(7 * DAY);
  chronicle(s, 'birth', 'Expecting a child.', 'samira');
  const child = bear(s, requirePerson(s, 'samira'), requirePerson(s, 'idris'), s.minute);
  const born = s.chronicle.at(-1);
  chronicle(s, 'birth', 'You sent a sack.', child.id);
  for (let i = 0; i < 45; i++) chronicle(s, 'talk', 'Another conversation.');
  const album = villageAlbum(s);
  const births = album.pictures.filter((p) => p.kind === 'birth');
  expect(births).toHaveLength(1);
  const p = requireValue(births[0]);
  expect(p.who).toBe(born?.who);
  expect(p.at).toBe(born?.minute);
  expect(p.subjects.map((s) => s.id)).toEqual([child.id, 'samira', 'idris']);
  expect(caption(album, p, 'en')).toBe(`Samira and Idris had a baby, ${child.name}.`);
  expect(caption(album, p, 'tr')).toContain(child.name);
  expect(album.faces[child.id]).toMatchObject({
    skin: album.faces.samira?.skin,
    eyes: album.faces.idris?.eyes,
  });
});

it('uses the arriving child’s recorded parent links and keeps one picture for the family', () => {
  const s = new WatchRun(23).state;
  const first = s.nextBorn;
  familyComes(s, s.minute, 'fair');
  const a = villageAlbum(s);
  const ids = [0, 1, 2].map((i) => `n${first + i}`);
  const group = a.pictures.filter((p) => p.subjects.some((s) => ids.includes(s.id)));
  expect(group).toHaveLength(1);
  expect(group[0]?.subjects.map((s) => s.id)).toEqual(ids);
  const [father, mother, child] = ids.map((id) => a.faces[id]);
  expect(child).toMatchObject({ skin: father?.skin, hair: mother?.hair, eyes: mother?.eyes });
});

it('names the person who refused, never the beneficiary, and drops deferrals and expired asks', () => {
  const s = publicFixture();
  s.nightRecords = (['deferred', 'modified', 'expired', 'refused'] as const).map((answer, id) => ({
    id,
    answer,
    by: 'kian',
    who: 'samira',
    section: 'east',
    kind: 'help',
    nightStart: s.nightStart,
    sentAt: s.nightStart + id,
    answeredAt: s.nightStart + id + 1,
    until: s.minute,
    affordance: 'help:samira',
  }));
  const a = villageAlbum(s);
  const prints = a.pictures.filter((p) => p.kind === 'refusal');
  expect(prints).toHaveLength(1);
  const p = requireValue(prints[0]);
  expect(p.at).toBe(s.nightRecords[3]?.answeredAt);
  expect(p.season).toBe('winter');
  expect(caption(a, p, 'en')).toBe('Kian said no when you asked him to help Samira.');
  expect(caption(a, p, 'tr')).toMatch(/^Kian, Samira .*hayır dedi\.$/);
});

it('counts only completed quiet watches and keeps the caption after the annual count clears', () => {
  const s = publicFixture(27 * DAY);
  endWinter(s);
  const a = villageAlbum(s);
  const p = requireValue(a.pictures.find((p) => p.kind === 'thaw'));
  expect(s.yearGrain.stints['tamar@gate']).toBe(1);
  expect(p).toMatchObject({ who: 'tamar', turns: { section: 'gate', count: 1 } });
  expect(caption(a, p, 'en')).toContain('one turn on quiet watch at the Gate');
  expect(caption(a, p, 'tr')).toContain('kapıda 1 kez nöbet tuttu');
  s.yearGrain.stints = {};
  s.nightStart += DAY;
  expect(villageAlbum(s).pictures.find((p) => p.kind === 'thaw')).toEqual(p);
});

it('keeps the thaw after the next winter begins, without a tally invented for a quiet ledger', () => {
  const s = publicFixture(winterEnd(new WatchRun(7).state) - 1);
  endWinter(s);
  const thaw = requireValue(villageAlbum(s).pictures.find((p) => p.kind === 'thaw'));
  expect(thaw.at).toBe(s.chronicle.find((l) => l.thaw && l.kind === 'winter')?.minute);
  expect(thaw.turns).toBeUndefined();
  expect(thaw.season).toBe('spring');
  s.wintered = [];
  s.year++;
  s.phase = 'dusk';
  expect(villageAlbum(s).pictures.find((p) => p.kind === 'thaw')).toEqual(thaw);
});

it('reopens a scenario 31 dawn with the pre-portrait hashes and no change to the saved page', () => {
  // Recorded before the UI change at d514d5dd. Recreate the 886 KB snapshot from its inputs.
  const r = new WatchRun(7);
  r.input({ k: 'start' });
  r.input({ k: 'post', watcher: 'kian', post: 'west-2' });
  r.input({ k: 'begin' });
  while (r.state.phase === 'night') r.step();
  const text = r.snapshotText();
  const page = JSON.parse(text);
  expect(page.scenario).toBe(31);
  expect(page.state).not.toHaveProperty('album');
  const restored = WatchRun.resume(page);
  const frame = buildFrame(restored.state, 0, false);
  expect(frame.album.pictures).toHaveLength(3);
  expect(frame.album).toEqual(villageAlbum(r.state));
  expect(endState(restored.state)).toMatchObject({ ruleHash: 'b2c24a1c', fullHash: 'f4060044' });
  expect(restored.snapshotText()).toBe(text);
});
