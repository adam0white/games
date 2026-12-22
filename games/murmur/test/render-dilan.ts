/** Run in a fresh Node process. The transcript DOM owns the frame clock, storage and module hooks. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import { frame, get, Transcript } from '../scripts/measure/transcript-dom.ts';
import { newGame, runToCard } from '../src/sim/game.ts';

async function open(name: string) {
  get('#app').replaceChildren();
  const app: typeof import('../src/ui/app.ts') = await import(`../src/ui/app.ts?${name}`);
  const ready = app.start();
  frame();
  await ready;
  await setImmediate();
  return app.tester;
}

async function info() {
  const { WEEK_KEY, weekLog } = await import('../src/ui/week-save.ts');
  for (const version of ['0.15.0', '0.14.0', '0.16.0', undefined]) {
    localStorage.clear();
    if (version) {
      const s = newGame(17, version === '0.14.0' ? '0.15.0' : version);
      runToCard(s);
      localStorage.setItem(WEEK_KEY, JSON.stringify({ ...weekLog(s, 'saved', 0), version }));
    }
    await open(String(version));
    const t = new Transcript();
    t.tap('#menu');
    t.tap('#bp-guide');
    t.read('.info-panel');
    assert.equal(t.pages.at(-1)?.includes('six times in a row'), !version || version === '0.16.0', version);
    t.tap('.info-panel [data-close]');
  }
}

async function play(seed: number, policy: string, pinState: boolean) {
  localStorage.clear();
  // Every card gets an explicit input. Use the same journal recorder and visibility
  // rules as replay, with the live inputs in place of a second simulation.
  registerHooks({
    resolve(specifier, context, next) {
      if (
        context.parentURL?.includes('/src/ui/') &&
        ((context.parentURL.includes('/app.ts?') && specifier === '../sim/game.ts') ||
          specifier === './journal.ts')
      )
        return next(new URL('./transcript-input.ts', import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  const { resumeMonday, saturdayHash } = await import('./edition-checkpoints.ts');
  const hashes: string[] = [];
  const game = await open(`${seed}-${policy}`);
  const insist = policy === 'insist';
  const state = game.start(seed, insist ? '0.16.0' : '0.15.0');
  game.skipToCard();
  const t = new Transcript();
  let cards = 0,
    evenings = 0,
    endings = 0;
  const monday = ['up', 'reply', 'talk', 'outside', 'walk', 'call', 'write'];
  while (true) {
    assert(t.pages.length < 1000);
    if (document.querySelector('.notebook')) {
      t.read();
      if (state.phase === 'evening') {
        if (pinState && state.day === 1) await resumeMonday(state);
        evenings++;
        t.tap('#next');
      } else {
        assert.equal(state.phase, 'end');
        if (pinState) hashes.push(await saturdayHash(state, endings, policy));
        endings++;
        t.expand('.week-lookback');
        for (const detail of document.querySelectorAll<HTMLElement>('.recap-check')) t.expand(detail);
        t.expand('.final-tally');
        if (!document.querySelector('#another')) break;
        t.tap('#another');
      }
    } else if (document.querySelector('.gap')) {
      t.read();
      for (let i = 0; i < 1000 && document.querySelector('.gap'); i++) frame(250);
      assert(!document.querySelector('.gap'));
    } else if (document.querySelector('#hurry')) {
      frame();
      t.read();
      if (insist && state.answer?.moment === 'late-2') {
        assert.equal(state.answer.chosen, 'lie');
        assert.match(get('#journal').textContent, /The other voice insisted\. She went with it\./u);
        return;
      }
      t.tap('#hurry');
      if (state.phase !== 'day') {
        frame();
        if (!document.querySelector('.notebook')) frame(3100);
      }
    } else {
      frame(16);
      frame();
      const view = game.view();
      assert(view);
      t.read();
      t.tooltips();
      const id = insist
        ? monday[cards]
        : policy === 'against'
          ? (view.options.find((o) => !o.isPull) ?? view.options[0])?.id
          : undefined;
      t.tap(id ? `.opt[data-o="${id}"]` : '#hush', insist && (id === 'walk' || id === 'write'));
      assert.equal(state.answer?.moment, view.id);
      cards++;
    }
  }
  assert(!insist);
  await game.flushSave();
  assert.deepEqual([evenings, endings, state.day], [15, 3, 20]);
  const text = `${t.pages.join('\n\n')}\n`;
  console.log(seed, policy, createHash('sha256').update(text).digest('hex'), ...hashes);
}
const [mode, seed, policy] = process.argv.slice(2);
if (mode === 'info') await info();
else await play(Number(seed), policy ?? 'insist', mode === 'pins');
