// Node acceptance checks for Intern to CEO: node experiments/intern/check.mjs [--mutate=NAME]
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as rules from './sim.js';
import * as skins from './themes.js';
import { renderArt } from './art.js';
import { play } from './bots.mjs';

const HALF_HOUR = 1800;
const STAGES = ['bench', 'workshop', 'business', 'company', 'conglomerate', 'world', 'planets'];
const SCENES = ['title', ...STAGES, 'finish'];
const RESOURCES = ['cash', 'parts', 'reused', 'newParts', 'trust', 'crews', 'branches', 'stores',
  'freight', 'depots', 'kits', 'relays', 'worlds', 'ready'];
const LANGS = ['en', 'tr'];
const holes = text => [...String(text).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

// A line as main.js asks for it: the theme's table, then the shared one. Unlike the game, no fallback to English.
function say(themes, id, lang, key, vars = {}) {
  const raw = themes.THEMES[id][lang][key] ?? themes.COMMON[lang][key];
  assert.ok(typeof raw === 'string' && raw.trim(), `${id} ${lang} is missing ${key}`);
  const text = raw.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  assert.doesNotMatch(text, /\{\w+\}/, `${id} ${lang} ${key} left a placeholder`);
  return text;
}

function tap(sim, state, ...action) {
  return sim.act(sim.advance(state, 2), ...action);
}

function repair(sim, state, precise = true) {
  if (state.bench.phase === 'lit') state = tap(sim, state, 'next');
  state = tap(sim, state, 'open');
  const target = state.bench.target;
  const mark = precise ? target : target + (target < 10 ? 1 : -1);
  state = tap(sim, state, 'adjust', mark);
  return tap(sim, state, 'test');
}

function trained(sim, precise = true) {
  return repair(sim, repair(sim, sim.create(), precise), precise);
}

function reach(sim, stage) {
  const { state } = play('sensible', { sim, until: s => s.stage === stage });
  assert.equal(state.stage, stage, `scripted player did not reach ${STAGES[stage]}`);
  return state;
}

function dispatch(sim, state, choice) {
  const view = sim.view(state);
  const option = view.options[choice];
  assert.equal(choice === 'a' ? view.canA : view.canB, true, `${STAGES[state.stage]} ${choice} unavailable`);
  const started = sim.act(state, choice);
  assert.equal(started.order?.choice, choice, 'dispatch did not start the selected work');
  assert.ok(option.seconds > 0, 'work was quoted as instantaneous');
  assert.equal(sim.view(started).eta, option.seconds, 'dispatch changed its quoted time');
  return { started, seconds: option.seconds };
}

function foreground(sim, state, seconds) {
  const quarterSeconds = Math.floor(seconds * 4);
  for (let step = 0; step < quarterSeconds; step++) state = sim.advance(state, 0.25);
  return sim.advance(state, seconds - quarterSeconds / 4);
}

function replay(sim, state, seconds) {
  const loaded = sim.restore(JSON.parse(JSON.stringify(state)));
  assert.ok(loaded, 'a real in-progress save was refused');
  assert.deepEqual(loaded, state, 'loading lost the saved position');
  assert.deepEqual(sim.advance(loaded, seconds), foreground(sim, state, seconds),
    'one offline advance differs from the same time in foreground slices');
}

const checks = {
  'every theme has the same complete word tables in English and Turkish'(sim, themes) {
    const { THEME_IDS, THEMES, COMMON } = themes;
    assert.deepEqual(THEME_IDS, Object.keys(THEMES), 'the theme list and the tables differ');
    assert.equal(THEME_IDS[0], 'lamp', 'the lamp theme is no longer the first and default');
    const reference = THEMES.lamp.en;
    const keys = Object.keys(reference).sort();
    assert.deepEqual(Object.keys(COMMON.tr).sort(), Object.keys(COMMON.en).sort(), 'the shared tables differ');
    for (const id of THEME_IDS) {
      assert.ok(COMMON.en[id] && COMMON.tr[id], `theme ${id} has no name`);
      for (const lang of LANGS) {
        const table = THEMES[id][lang];
        for (const key of keys) assert.ok(typeof table[key] === 'string' && table[key].trim(), `${id} ${lang} is missing ${key}`);
        for (const key of Object.keys(table)) {
          assert.ok(Object.hasOwn(reference, key), `${id} ${lang} has the stray key ${key}`);
          assert.ok(!Object.hasOwn(COMMON.en, key), `${id} ${lang} hides the shared key ${key}`);
          assert.deepEqual(holes(table[key]), holes(reference[key]), `${id} ${lang} ${key}: placeholders differ`);
        }
        const units = THEMES[id].units[lang];
        for (const key of RESOURCES) {
          const unit = units[key];
          const ok = lang === 'tr' ? typeof unit === 'string' && unit.trim()
            : Array.isArray(unit) && unit.length >= 1 && unit.length <= 2 && unit.every(word => word.trim());
          assert.ok(ok, `${id} ${lang} is missing the unit for ${key}`);
        }
      }
    }
    console.log(`     ${THEME_IDS.length} themes × ${LANGS.length} languages × ${keys.length} keys, plus ${Object.keys(COMMON.en).length} shared`);
  },

  'every theme plays start to finish and can say every line it shows'(sim, themes) {
    const { state, inputs } = play('sensible', { seed: 3, sim });
    assert.ok(state.done, 'the scripted run did not finish');
    for (const id of themes.THEME_IDS) {
      for (const lang of LANGS) {
        const lines = [];
        const line = (key, vars) => lines.push(say(themes, id, lang, key, vars));
        // The cover, the bench in each phase, the solo and the ending.
        for (const key of ['title', 'titleKicker', 'titleStory', 'play', 'continue', 'imprint', 'gauge', 'plateTitle',
          'plateFinish', 'open', 'test', 'next', 'soloTitle', 'soloButton', 'fitTime', 'returnBench', 'returnRole', 'banked',
          'ledger', 'chain', 'finishTitle', 'finishStory', 'routeTitle', 'theme', 'pickTheme', ...themes.THEME_IDS]) line(key);
        for (const origin of ['closed', 'closedSecond', 'closedReturn']) { line(origin + 'Title'); line(origin + 'Story'); }
        for (const kind of [0, 1]) line('kind' + kind);
        for (const quality of ['precise', 'rough']) line('litStory', { quality: say(themes, id, lang, quality) });
        line('openStory', { target: 3 }); line('failedStory', { target: 7, gauge: 2 }); line('reading', { gauge: 2, target: 7 });
        line('learned', { n: 1 }); line('litTitle'); line('openTitle');
        for (let i = 0; i < 3; i++) line('solo' + i);
        line('soloCost', { seconds: 12, saving: 5 }); line('benchHelp', { n: 8 }); line('shelf', { n: 4 });
        // Every responsibility the scripted player held, with the numbers it saw.
        for (let i = 0; i < STAGES.length; i++) {
          line('plate' + i); line('stage' + i); line('chapter', { n: i + 1 });
          line('roleName' + i); line('delegate' + i);
          if (i === 0) continue;
          for (const key of ['stageTitle', 'stageStory', 'a', 'b', 'progress']) line(key + i);
          if (i < 6) line('handoff' + i);
          line('handoffReady', { who: say(themes, id, lang, 'delegate' + i) });
          line('workStory', { person: say(themes, id, lang, 'roleName' + i) });
        }
        for (const key of ['relayLeg', 'flightLeg', 'relayTrade', 'timeLeft', 'onArrival', 'handoffTerms', 'savedLight']) line(key);
        line('support', { n: 9 });
        for (const row of state.ledger) {
          line('legacy' + row.stage, row.stage === 0 ? state : row);
          if (row.stage < 6) line('carried', { n: state.carried[row.stage] });
        }
        for (const delivery of state.deliveries) {
          const name = say(themes, id, lang, 'world' + delivery.world);
          line('destination', { name });
          line('arrival', { name, seconds: Math.round(delivery.arrived - delivery.departed),
            method: say(themes, id, lang, delivery.choice === 'a' ? 'viaRelay' : 'direct') });
        }
        line('firstLamp', { method: say(themes, id, lang, 'kind' + state.first.kind), quality: say(themes, id, lang, 'precise') });
        assert.ok(lines.every(text => !/undefined|NaN/.test(text)), `${id} ${lang} printed a missing value`);
      }
      // Each picture the run passes through, in both looks, draws from this theme and not another's.
      for (const look of ['print', 'blueprint']) {
        for (const scene of SCENES) {
          const svg = renderArt({ scene, theme: id, look, lit: scene === 'planets' ? 2 : 0, flight: true });
          assert.match(svg, /^<svg[\s\S]*<\/svg>$/, `${id} ${scene} is not one picture`);
          assert.doesNotMatch(svg, /undefined|NaN|\[object/, `${id} ${look} ${scene} drew a missing value`);
        }
        for (const phase of ['closed', 'open', 'fitted', 'lit']) for (const method of ['kind0', 'kind1']) for (const dial of [0, 3, 7, 10]) {
          const svg = renderArt({ scene: 'bench', theme: id, look, phase, method, dial, target: 3, solo: phase === 'open' });
          assert.doesNotMatch(svg, /undefined|NaN/, `${id} bench ${phase} ${method} ${dial} drew a missing value`);
        }
      }
    }
    const benches = themes.THEME_IDS.map(id => renderArt({ scene: 'bench', theme: id, phase: 'open', dial: 3, target: 3 }));
    assert.equal(new Set(benches).size, benches.length, 'two themes share one bench picture');
    console.log(`     ${themes.THEME_IDS.join(', ')}: ${inputs.length} inputs to the finish, every line and picture resolved`);
  },

  'fit follows the visible gauge and the same lamp can be corrected'(sim) {
    const initial = sim.create();
    assert.equal(initial.stage, 0);
    assert.equal(initial.bench.phase, 'closed');
    assert.equal(sim.view(initial).canA, false);
    assert.equal(sim.view(initial).canB, false);
    assert.equal(sim.view(initial).canHandoff, false);

    const opened = sim.act(initial, 'open');
    assert.equal(opened.bench.phase, 'open', 'opening did not change the lamp immediately');
    assert.equal(initial.bench.phase, 'closed', 'opening changed the original state');
    const { kind, target } = opened.bench;
    const far = target < 5 ? 10 : 0;
    const off = tap(sim, opened, 'adjust', far);
    assert.equal(off.bench.gauge, far);
    const failed = tap(sim, off, 'test');
    assert.equal(failed.bench.phase, 'open', 'an off-mark contact lit');
    assert.equal(failed.bench.failed, true);
    assert.equal(failed.manual, 0);
    assert.deepEqual(failed.skill, [0, 0]);
    assert.deepEqual([failed.bench.kind, failed.bench.target, failed.bench.gauge], [kind, target, far]);
    assert.deepEqual(tap(sim, failed, 'test').bench, failed.bench, 're-testing changed the failed fit');

    const fixed = tap(sim, tap(sim, failed, 'adjust', target), 'test');
    assert.equal(fixed.bench.phase, 'lit');
    assert.equal(fixed.bench.quality, 2);
    assert.equal(fixed.bench.kind, kind);
    assert.equal(fixed.manual, 1);
    assert.deepEqual(sim.act(fixed, 'test'), fixed, 'one lamp was counted twice');
  },

  'waiting cannot teach and one demonstrated shape cannot start a handoff'(sim) {
    const fresh = sim.create();
    const afterWait = sim.advance(fresh, HALF_HOUR);
    assert.equal(afterWait.stage, 0);
    assert.equal(afterWait.manual, 0);
    assert.equal(afterWait.jobs, 0);
    assert.equal(afterWait.done, false);
    assert.deepEqual(afterWait.skill, [0, 0]);
    assert.deepEqual(sim.act(afterWait, 'handoff'), afterWait, 'an untrained apprentice got a handoff');

    const first = repair(sim, fresh);
    const other = tap(sim, first, 'next');
    assert.notEqual(other.bench.kind, first.bench.kind, 'both jobs used the same shape');
    assert.notEqual(other.bench.target, first.bench.target, 'both shapes used the same mark');
    const stillOne = sim.advance(other, HALF_HOUR);
    assert.equal(sim.view(stillOne).canHandoff, false);
    assert.deepEqual(sim.act(stillOne, 'handoff'), stillOne, 'a missing demonstration was waived');
    const both = repair(sim, other);
    assert.deepEqual(both.skill, [2, 2]);
    assert.equal(sim.view(both).canHandoff, true);
    const declined = sim.advance(both, HALF_HOUR);
    assert.equal(declined.stage, 0);
    assert.equal(declined.solo, null, 'waiting volunteered the apprentice');
    assert.equal(declined.jobs, 0);
  },

  'precise demonstrations make the complete witnessed solo faster'(sim) {
    const rough = trained(sim, false);
    const precise = trained(sim);
    assert.equal(rough.manual, precise.manual);
    assert.equal(rough.elapsed, precise.elapsed);
    assert.equal(rough.bench.quality, 1);
    assert.equal(precise.bench.quality, 2);
    assert.ok(precise.skill.every((skill, i) => skill > rough.skill[i] && rough.skill[i] > 0),
      'teaching ignored demonstration quality');

    let solo = sim.act(precise, 'handoff');
    const roughSolo = sim.act(rough, 'handoff');
    assert.ok(solo.solo && roughSolo.solo);
    const fast = sim.view(solo).soloEta;
    assert.ok(fast > 0 && fast < sim.view(roughSolo).soloEta, 'precise teaching did not reduce solo time');
    const phases = new Set();
    for (let i = 0; i < 3; i++) {
      assert.equal(solo.stage, 0, 'workshop opened before all three solo steps');
      assert.equal(solo.jobs, 0, 'a partial repair counted as complete');
      assert.equal(solo.manual, precise.manual);
      phases.add(solo.solo.phase);
      const seconds = sim.view(solo).phaseEta;
      assert.ok(seconds > 0);
      const almost = sim.advance(solo, seconds - 0.001);
      assert.equal(almost.solo?.phase, solo.solo.phase, 'solo advanced before its countdown');
      solo = sim.advance(almost, 0.001);
    }
    assert.equal(phases.size, 3, 'the solo did not visit three distinct phases');
    assert.equal(solo.stage, 1);
    assert.equal(solo.jobs, 1);
    assert.equal(solo.solo, null);
    assert.ok(Math.abs(solo.elapsed - precise.elapsed - fast) < 0.001, 'the solo missed its quoted finish time');
    assert.equal(sim.advance(roughSolo, fast).stage, 0, 'the rough solo finished as early as the precise solo');
    assert.equal(sim.advance(roughSolo, sim.view(roughSolo).soloEta).stage, 1);
    console.log(`     Precise solo ${fast} s, rough solo ${sim.view(roughSolo).soloEta} s`);
  },

  'an apprentice batch retains the fit demonstrated at the bench'(sim) {
    const shelf = precise => sim.advance(sim.act(trained(sim, precise), 'handoff'), 180);
    const rough = shelf(false), exact = shelf(true);
    assert.equal(rough.ready, 6);
    assert.equal(exact.ready, 6);
    const roughTime = dispatch(sim, rough, 'a').seconds;
    const exactTime = dispatch(sim, exact, 'a').seconds;
    assert.equal(roughTime, 69, 'three loosely fitted lamps should save three seconds');
    assert.equal(exactTime, 67, 'three precisely taught lamps should save five seconds');
  },

  'workshop reuse spends recovered stock and buying spends cash'(sim) {
    const state = reach(sim, 1);
    const reuse = dispatch(sim, state, 'a');
    const buy = dispatch(sim, state, 'b');
    assert.ok(reuse.started.parts < state.parts, 'reuse did not debit recovered contacts');
    assert.equal(buy.started.parts, state.parts, 'buying consumed recovered contacts');
    assert.ok(buy.started.cash < state.cash, 'new stock did not have a cash cost');
    assert.ok(buy.started.cash < reuse.started.cash, 'buying charged no more than reuse');

    const horizon = Math.max(reuse.seconds, buy.seconds);
    const neither = sim.advance(state, horizon);
    const reused = sim.advance(reuse.started, horizon);
    const bought = sim.advance(buy.started, horizon);
    assert.equal(reused.completed[1], state.completed[1] + 1);
    assert.equal(bought.completed[1], state.completed[1] + 1);
    assert.equal(neither.completed[1], state.completed[1], 'waiting selected a workshop option');
    assert.ok(reused.reused > bought.reused && reused.reused > neither.reused, 'reuse did not save material');
    assert.ok(bought.newParts > reused.newParts && bought.newParts > neither.newParts, 'buying did not use new stock');
    for (const result of [neither, reused, bought]) assert.ok(result.cash >= 0 && result.parts >= 0);
    console.log(`     Reuse spends ${state.parts - reuse.started.parts} recovered contact, buying costs ${state.cash - buy.started.cash} in cash`);
  },

  'a hand repair after promotion brings a real order forward'(sim) {
    const state = reach(sim, 1);
    const { started } = dispatch(sim, state, 'a');
    assert.deepEqual(sim.act(started, 'b'), started, 'a second order overwrote work in progress');
    const helped = repair(sim, started);
    const idle = sim.advance(started, helped.elapsed - started.elapsed);
    assert.equal(helped.manual, idle.manual + 1);
    const earlier = sim.view(helped).eta;
    const original = sim.view(idle).eta;
    assert.ok(earlier > 0 && earlier < original, 'manual repair did not shorten the queued order');
    assert.equal(sim.advance(helped, earlier).completed[1], 1);
    assert.equal(sim.advance(idle, earlier).completed[1], 0);
    console.log(`     One precise repair saved ${original - earlier} s of order time`);
  },

  'management choices spend time for different outcomes'(sim) {
    const outcomes = [
      [2, 'trust', 'cash'],
      [3, 'crews', 'branches'],
      [4, 'stores', 'freight'],
      [5, 'depots', 'kits'],
    ];
    for (const [stage, metricA, metricB] of outcomes) {
      const state = reach(sim, stage);
      assert.deepEqual(sim.act(state, 'handoff'), state, `${STAGES[stage]} skipped its first responsibility`);
      const a = dispatch(sim, state, 'a');
      const b = dispatch(sim, state, 'b');
      const horizon = Math.max(a.seconds, b.seconds);
      const neither = sim.advance(state, horizon);
      const first = sim.advance(a.started, horizon);
      const second = sim.advance(b.started, horizon);
      assert.equal(neither.completed[stage], 0, `${STAGES[stage]} assigned itself work`);
      assert.equal(first.completed[stage], 1);
      assert.equal(second.completed[stage], 1);
      assert.ok(first[metricA] > Math.max(neither[metricA], second[metricA]), `${STAGES[stage]} a did not lead on ${metricA}`);
      assert.ok(second[metricB] > Math.max(neither[metricB], first[metricB]), `${STAGES[stage]} b did not lead on ${metricB}`);
      const almost = sim.advance(a.started, a.seconds - 0.001);
      assert.equal(almost.completed[stage], 0, `${STAGES[stage]} paid out before its quote`);
      assert.equal(sim.advance(almost, 0.001).completed[stage], 1, `${STAGES[stage]} missed its quoted finish time`);
    }
  },

  'customer relationships still help when the earlier role is delegated'(sim) {
    const business = reach(sim, 2);
    const [local, bulk] = ['a', 'b'].map(choice => {
      let state = business;
      for (let booking = 0; booking < 3; booking++) {
        const { started, seconds } = dispatch(sim, state, choice);
        state = sim.advance(started, seconds);
      }
      assert.equal(sim.view(state).canHandoff, true);
      return sim.act(state, 'handoff');
    });
    assert.equal(local.stage, 3);
    assert.equal(bulk.stage, 3);
    assert.ok(local.trust > bulk.trust);
    assert.equal(local.crews, bulk.crews);
    const withCustomers = dispatch(sim, local, 'b');
    const withoutCustomers = dispatch(sim, bulk, 'b');
    const localHelp = withCustomers.started.order.support[2];
    const bulkHelp = withoutCustomers.started.order.support[2];
    assert.ok(localHelp > bulkHelp, 'customer history did not change delegated help');
    assert.equal(withoutCustomers.seconds - withCustomers.seconds, localHelp - bulkHelp,
      'the saved seconds were absent from the actual order');
    const earlier = sim.advance(withCustomers.started, withCustomers.seconds);
    const later = sim.advance(withoutCustomers.started, withCustomers.seconds);
    assert.equal(earlier.completed[3], 1);
    assert.equal(later.completed[3], 0);
    assert.equal(earlier.carried[2], local.carried[2] + 1, 'the former role received no completed-work credit');
    console.log(`     Customer help saves ${localHelp} s after local orders vs ${bulkHelp} s after bulk orders`);
  },

  'relay preparation shortens subsequent flights from the same starting network'(sim) {
    const state = reach(sim, 6);
    const relay = dispatch(sim, state, 'a');
    const direct = dispatch(sim, state, 'b');
    const relayed = sim.advance(relay.started, relay.seconds);
    const landed = sim.advance(direct.started, direct.seconds);
    assert.ok(relayed.relays > landed.relays, 'relay choice built no relay');
    assert.equal(relayed.worlds, 1);
    assert.equal(landed.worlds, 1);
    assert.ok(landed.elapsed < relayed.elapsed, 'direct dispatch did not get the first light there earlier');
    for (const factor of ['depots', 'kits', 'ready']) assert.equal(relayed[factor], landed[factor]);

    const fromRelay = dispatch(sim, relayed, 'b');
    const fromDirect = dispatch(sim, landed, 'b');
    const arrival = sim.advance(fromRelay.started, fromRelay.seconds);
    const plainArrival = sim.advance(fromDirect.started, fromDirect.seconds);
    const withRelay = arrival.deliveries.at(-1);
    const withoutRelay = plainArrival.deliveries.at(-1);
    assert.equal(withRelay.world, 2);
    assert.equal(withoutRelay.world, 2);
    const actual = withRelay.arrived - withRelay.departed;
    const plain = withoutRelay.arrived - withoutRelay.departed;
    assert.ok(actual < plain, 'building a relay did not shorten the next flight');
    assert.ok(Math.abs(actual - fromRelay.seconds) < 0.002 && Math.abs(plain - fromDirect.seconds) < 0.002,
      'the reported flight times disagree with the arrivals');
    const totals = [arrival, plainArrival].map(last => {
      const final = dispatch(sim, last, 'b');
      const almost = sim.advance(final.started, final.seconds - 0.001);
      assert.equal(almost.worlds, 2);
      assert.equal(almost.done, false);
      const complete = sim.advance(almost, 0.001);
      assert.equal(complete.worlds, 3);
      assert.equal(complete.done, true);
      return complete.elapsed - state.elapsed;
    });
    assert.ok(totals[0] < totals[1], 'early relay preparation did not shorten the whole route');
    console.log(`     World 2 flight ${actual.toFixed(1)} s with relay vs ${plain.toFixed(1)} s direct. Whole route ${totals[0]} vs ${totals[1]} s`);
  },

  'a closed clock matches the foreground during repair, solo and flight'(sim) {
    const opened = tap(sim, sim.create(), 'open');
    const bent = tap(sim, opened, 'adjust', opened.bench.target);
    replay(sim, bent, 31.375);
    const solo = sim.act(trained(sim), 'handoff');
    const middle = sim.advance(solo, sim.view(solo).phaseEta + 0.375);
    assert.equal(middle.stage, 0);
    assert.ok(middle.solo);
    replay(sim, middle, sim.view(middle).soloEta + 17.125);
    const planets = reach(sim, 6);
    const setup = dispatch(sim, planets, 'a');
    const building = sim.advance(setup.started, 5.125);
    assert.equal(sim.view(building).leg, 'relay');
    replay(sim, building, sim.view(building).eta + 11.375);
    const flight = dispatch(sim, planets, 'b');
    const underway = sim.advance(flight.started, 5.125);
    assert.equal(underway.worlds, 0);
    assert.equal(sim.view(underway).leg, 'flight');
    replay(sim, underway, sim.view(underway).eta + 25.375);
    const returned = sim.advance(underway, HALF_HOUR);
    assert.equal(returned.worlds, 1, 'offline time launched more flights');
    assert.equal(returned.order, null);
    assert.equal(returned.done, false);

    const ready = play('sensible', { sim, until: s => s.stage === 1 && sim.view(s).canHandoff }).state;
    assert.equal(ready.stage, 1);
    assert.equal(sim.view(ready).canHandoff, true);
    const offline = sim.advance(ready, HALF_HOUR);
    assert.equal(offline.stage, 1, 'offline time accepted a promotion');
    assert.equal(offline.order, null, 'offline time selected an order');
    assert.deepEqual(offline.ledger, ready.ledger, 'offline time logged an unchosen promotion');
  },

  'the standard script can finish once and all six handoffs are voluntary'(sim) {
    for (const seed of [1, 2, 7]) {
      const { state, inputs } = play('sensible', { seed, sim });
      assert.ok(state.done, `seed ${seed}: no finish at ${state.elapsed} s`);
      assert.ok(state.elapsed >= 1200 && state.elapsed <= HALF_HOUR, `seed ${seed}: finished in ${state.elapsed} s`);
      assert.equal(state.worlds, 3);
      const handoffs = inputs.filter(input => input.action[0] === 'handoff');
      assert.deepEqual(handoffs.map(input => input.stage), [0, 1, 2, 3, 4, 5]);
      assert.deepEqual(state.ledger.map(entry => entry.stage), [0, 1, 2, 3, 4, 5, 6]);
      assert.ok(state.ledger.every(entry => entry.kind === state.ledger[0].kind && entry.quality === 2),
        'a ledger entry lost the original lamp');
      assert.ok(state.ledger.every((entry, i) => i === 0 || entry.at > state.ledger[i - 1].at));
      assert.deepEqual(state.ledger.at(-1).carried, state.carried);
      assert.ok(state.carried.slice(0, 6).every(n => n > 0), 'an earlier role carried none of the later work');
      assert.deepEqual(state.deliveries.map(delivery => delivery.world), [1, 2, 3]);
      assert.ok(state.deliveries.every(delivery => delivery.arrived > delivery.departed));
      assert.equal(state.ledger.at(-1).at, state.deliveries.at(-1).arrived);
      const restored = sim.restore(JSON.parse(JSON.stringify(state)));
      assert.deepEqual(restored, state);
      assert.deepEqual(sim.advance(restored, HALF_HOUR), state, 'finished run kept moving');
      for (const action of ['handoff', 'a', 'b', 'open']) assert.deepEqual(sim.act(restored, action), state);
      console.log(`     Seed ${seed}: ${(state.elapsed / 60).toFixed(2)} min, ${inputs.length} inputs, arrivals ${state.deliveries.map(d => d.arrived).join(', ')} s`);
    }
  },

  'idle and tap-only stall while a bench specialist keeps repairing'(sim) {
    for (const name of ['idle', 'tap-only', 'never-prestige']) {
      const { state, inputs } = play(name, { maxSeconds: HALF_HOUR * 2, sim });
      assert.equal(state.stage, 0, `${name} reached management`);
      assert.equal(state.done, false);
      assert.equal(state.worlds, 0);
      assert.equal(state.jobs, 0);
      if (name === 'never-prestige') {
        assert.ok(state.manual > 50, 'continued manual work stopped being possible');
        assert.deepEqual(state.skill, [2, 2]);
        assert.equal(sim.view(state).canHandoff, true);
      } else {
        assert.equal(state.manual, 0);
        assert.deepEqual(state.skill, [0, 0]);
      }
      console.log(`     ${name}: ${inputs.length} inputs, ${state.manual} repairs, stage ${state.stage}`);
    }
  },
};

const mutations = {
  'missing-key': {
    file: './themes.js',
    check: 'every theme has the same complete word tables in English and Turkish',
    from: "    soloButton: 'Mina tek başına pişirsin',\n",
    to: '',
    diagnostic: 'kitchen tr is missing soloButton',
  },
  'lost-placeholder': {
    file: './themes.js',
    check: 'every theme has the same complete word tables in English and Turkish',
    from: "failedStory: '{gauge} derinlikte tohum",
    to: "failedStory: 'Bu derinlikte tohum",
    diagnostic: 'garden tr failedStory: placeholders differ',
  },
  'early-handoff': {
    check: 'waiting cannot teach and one demonstrated shape cannot start a handoff',
    from: 'return s.completed[s.stage] >= GOAL[s.stage];',
    to: 'return s.completed[s.stage] >= 0;',
    diagnostic: 'an untrained apprentice got a handoff',
  },
  'flat-learning': {
    check: 'precise demonstrations make the complete witnessed solo faster',
    from: 'Math.max(s.skill[b.kind], b.quality)',
    to: 'Math.max(s.skill[b.kind], 2)',
    diagnostic: 'teaching ignored demonstration quality',
  },
  'free-reuse': {
    check: 'workshop reuse spends recovered stock and buying spends cash',
    from: 'cost.parts = 1',
    to: 'cost.parts = 0',
    diagnostic: 'reuse did not debit recovered contacts',
  },
  'inert-relay': {
    check: 'relay preparation shortens subsequent flights from the same starting network',
    from: 's.relays + (a ? 1 : 0)',
    to: '0',
    diagnostic: 'building a relay did not shorten the next flight',
  },
  'lost-bend': {
    check: 'a closed clock matches the foreground during repair, solo and flight',
    from: 'return structuredClone(data);',
    to: 'const loaded = structuredClone(data); if (loaded.bench.phase === "open") loaded.bench.gauge = 0; return loaded;',
    diagnostic: 'loading lost the saved position',
  },
  'unfrozen-ending': {
    check: 'the standard script can finish once and all six handoffs are voluntary',
    from: 'if (state.done || !Number.isFinite(seconds)',
    to: 'if (!Number.isFinite(seconds)',
    diagnostic: 'finished run kept moving',
  },
};

async function changedRules(name) {
  const { from, to, file = './sim.js' } = mutations[name];
  const variant = new URL(`${file}?mutate=${name}`, import.meta.url).href;
  const hook = registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (url !== variant) return loaded;
      const source = String(loaded.source);
      assert.equal(source.split(from).length, 2, `${name} must edit one occurrence of its rule`);
      return { ...loaded, source: source.replace(from, to) };
    },
  });
  try {
    return await import(variant);
  } finally {
    hook.deregister();
  }
}

// A mutation replaces either the rules or the theme tables; the other module stays as shipped.
async function changed(name) {
  const variant = await changedRules(name);
  return mutations[name].file === './themes.js' ? [rules, variant] : [variant, skins];
}

let passed = 0;
let failed = 0;
async function report(label, run) {
  try {
    await run();
    passed++;
    console.log(`ok   ${label}`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${label}\n     ${error.message.split('\n')[0]}`);
  }
}

const requested = process.argv.find(arg => arg.startsWith('--mutate='))?.slice('--mutate='.length);
if (requested !== undefined) {
  if (!Object.hasOwn(mutations, requested)) throw new Error(`Mutation must be one of ${Object.keys(mutations).join(', ')}`);
  await report(mutations[requested].check, async () => checks[mutations[requested].check](...await changed(requested)));
} else {
  for (const [label, run] of Object.entries(checks)) await report(label, () => run(rules, skins));
  for (const [name, { check, diagnostic }] of Object.entries(mutations)) {
    await report(`rejects ${name} (${diagnostic})`, async () => {
      const variant = await changed(name);
      assert.throws(() => checks[check](...variant), error =>
        error.code === 'ERR_ASSERTION' && error.message.includes(diagnostic));
    });
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed > 0 ? 1 : 0;
