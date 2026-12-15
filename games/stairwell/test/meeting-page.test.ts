// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest';
import { RIDS, type Rid } from '../src/sim/building-cast.ts';
import type { Memory } from '../src/sim/building-types.ts';
import { actBuilding, buildingTransaction, openBuilding } from '../src/sim/hf-game.ts';
import { type GameState, type NewInput, nameOf, rOf } from '../src/sim/hf-view.ts';
import { openVote } from '../src/sim/hf-vote.ts';
import { standWords } from '../src/sim/vote-words.ts';

let page: typeof import('../src/ui/meeting.ts');
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  document.body.innerHTML = '<div id="app"></div>';
  page = await import('../src/ui/meeting.ts');
});

/** Sunday, with Hacer, Sevim and Derya for, and Burak and Tarık against. Derya is out. */
function sunday(promised: Rid[] = ['hacer', 'sevim', 'derya']): GameState {
  const s = openBuilding(7, 'stairwell@23');
  const bread = (who: string) => s.tasks.find((t) => t.for === who && t.kind === 'bread')?.id as number;
  s.situations = [{ kind: 'favour', people: ['hacer', 'sevim'], opensAt: 2040, variant: 0, result: 0 }];
  const memory = (who: string, kind: Memory['kind']): Memory => ({ at: s.minute, kind, of: bread(who) });
  for (const who of RIDS) rOf(s, who).memories = [1, 2, 3, 4].map(() => memory(who, 'on-time'));
  rOf(s, 'hacer').memories?.push({ at: s.minute, kind: 'helped', of: 2040 });
  rOf(s, 'burak').memories?.push(memory('burak', 'missed'));
  rOf(s, 'tarik').memories = [memory('tarik', 'missed')];
  for (const who of promised) Object.assign(rOf(s, who), { word: 'yes', answered: { at: s.minute } });
  buildingTransaction(s, (w) => {
    openVote(w, ['hacer', 'sevim', 'burak', 'tarik']);
    w.phase = 'sunday';
  });
  return s;
}
function show(s: GameState) {
  const app = document.querySelector<HTMLElement>('#app') as HTMLElement;
  const sent: NewInput[] = [];
  const draw = () => {
    if (!page.meetingPlaying(s)) {
      app.innerHTML = 'the result';
      return;
    }
    page.meetingPage(s, {
      app,
      topbar: '',
      mountMenu: () => {},
      finish: draw,
      send: async (input) => {
        sent.push(input);
        actBuilding(s, input);
        draw();
      },
    });
  };
  draw();
  const press = (text: string) => {
    const button = [...app.querySelectorAll('button')].find((b) => b.textContent?.startsWith(text));
    if (!button)
      throw Error(
        `No button “${text}” among ${[...app.querySelectorAll('button')].map((b) => b.textContent)}`,
      );
    button.click();
  };
  return { app, sent, press };
}

test('each resident speaks in turn with the recorded reason, then one thing can be said and the hands go up', () => {
  const s = sunday();
  const { app, sent, press } = show(s);
  for (const stand of s.meeting?.stands ?? []) {
    press(`Hear ${nameOf(stand.who)}`);
    expect(app.querySelector('.meeting-said')?.textContent).toContain(standWords(s, stand));
  }
  // Hands stay down, and nothing has been sent, until the player has had a turn.
  expect(app.querySelectorAll('.meeting-marks .for, .meeting-marks .against')).toHaveLength(0);
  expect(sent).toEqual([]);
  press('Your turn');
  expect(document.activeElement?.tagName).toBe('H2');
  expect(app.querySelector('.meeting-count')?.textContent).toContain('3 for, 2 against');
  expect(app.querySelector('.meeting-choice [data-who="hacer"]')).toBeNull();
  app
    .querySelector<HTMLButtonElement>(
      '[data-move="apologise"][data-who="burak"], [data-move="ask"][data-who="burak"]',
    )
    ?.click();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ kind: 'speak', who: 'burak' });
  expect(app.querySelector('.meeting-said')?.textContent).toContain('You');
  press('Raise the hands');
  // With reduced motion every hand is up at once.
  const marks = (kind: string) => app.querySelectorAll(`.meeting-marks .${kind}`).length;
  const here = s.meeting?.stands?.filter((x) => !x.absent) ?? [];
  expect(marks('for')).toBe(here.filter((x) => rOf(s, x.who).vote === 'yes').length);
  expect(marks('against')).toBe(here.filter((x) => rOf(s, x.who).vote === 'no').length);
  expect(app.textContent).toContain('Derya (by note)');
  press('See the result');
  expect(app.textContent).toBe('the result');
});

test('every step can be skipped, and a reload after the vote goes straight to the result', async () => {
  const s = sunday();
  const { app, sent, press } = show(s);
  press('Skip to your turn');
  press('Say nothing');
  expect(sent).toEqual([{ kind: 'next' }]);
  press('See the result');
  expect(app.textContent).toBe('the result');
  vi.resetModules();
  const reloaded = await import('../src/ui/meeting.ts');
  expect(reloaded.meetingPlaying(s)).toBe(false);
});

test('the page says when one vote cannot win, and gives two counts for each person against', () => {
  const close = show(sunday());
  close.press('Skip to your turn');
  expect(close.app.textContent).not.toContain('will not change the result');
  document.body.innerHTML = '<div id="app"></div>';
  // The same game, so the page is still at the player's turn.
  const lost = show(sunday(['derya']));
  expect(lost.app.querySelector('.meeting-count')?.textContent).toContain('2 for, 3 against');
  expect(lost.app.textContent).toContain('This will not change the result today.');
  expect(lost.app.querySelector('.meeting-choice [data-move]')).not.toBeNull();
  expect(lost.app.querySelector('section[aria-label="Burak"] .soft')?.textContent).toBe(
    '1 job missed, 4 jobs on time.',
  );
});
