import { expect, it } from 'vitest';
import { castMoment, castOptions, castScene } from '../src/sim/canonical-cast.ts';
import { CAST_MOMENTS } from '../src/sim/cast-moments.ts';
import { dayStart } from '../src/sim/dilan-content.ts';
import { ctxOf, newGame } from '../src/sim/game.ts';
import { MOMENTS } from '../src/sim/moments.ts';
import type { Ctx } from '../src/sim/types.ts';
import { choiceWords, sceneWords } from '../src/ui/presentation.ts';
import { pullWords } from '../src/ui/remembered.ts';

// Enumerate authored cards, including conditional cards a single play cannot reach.
// Try both routes, the shelf stages, and both regular and borrowed pencil lines.
function fields(version: string, rendered: boolean) {
  const s = newGame(17, version);
  const result: Record<'scene' | 'voice' | 'choice', { id: string; text: string }[]> = {
    scene: [],
    voice: [],
    choice: [],
  };
  for (const moment of [...MOMENTS, ...CAST_MOMENTS]) {
    if (moment.alone !== undefined) continue;
    const { day, id } = moment;
    s.day = day;
    for (const shelf of [0, 1, 2, 3]) {
      const helped = shelf % 2 === 1;
      s.facts = (
        helped
          ? [
              'ece-1:talk',
              'mistake-2:own',
              'dinner-3:truth',
              'shadow-4:stay',
              'word-9:thursday',
              'board-11:together',
              'floor-15:demonstrate',
              'route-17:family',
              'complaint-18:quiet',
            ]
          : [
              'ece-1:pin',
              'lunch-1:laugh',
              'mistake-2:system',
              'dinner-3:home',
              'shadow-4:go',
              'word-9:tomorrow',
              'board-11:restore',
              'floor-15:repeat',
              'route-17:route',
              'complaint-18:call',
            ]
      ).flatMap((key) => {
        const priorDay = Number(key.split(':')[0]?.split('-').at(-1));
        return priorDay < day
          ? [{ id: key, day: priorDay, minute: dayStart(priorDay) + 900, who: 'dilan' as const, how: '' }]
          : [];
      });
      s.flags = {
        late: shelf < 2,
        shelf,
        helpedEce: helped,
        route: helped,
        ownedMistake: helped,
        eceBlamed: !helped,
        sent: ['send', 'call', 'keep'][shelf],
        w2: {
          close: helped ? 'stay' : 'slip',
          call: shelf === 1 ? 'mouse' : 'leave',
          practised: helped,
          practice: helped ? 'thursday' : 'tomorrow',
        },
        w3: {
          route: helped ? 'family' : 'route',
          photos: helped ? 'photos' : 'shelf',
          floor: helped ? 'demonstrate' : 'repeat',
          complaint: helped ? 'call' : 'quiet',
          close: helped ? 'help' : 'leave',
        },
      };
      if (s.cast) {
        s.cast.extraWork.dilan = shelf !== 0;
        s.cast.encounters = [];
        if (id === 'voice-6' && shelf === 3) {
          // The longest voice note includes a call, dinner, the shared repair and the depot mistake.
          s.facts.push(
            { id: 'bus-1:call', day: 1, minute: dayStart(1) + 1090, who: 'dilan', how: 'call-mum' },
            {
              id: 'shelf-visit-6:repair-with-aylin',
              day: 6,
              minute: dayStart(6) + 555,
              who: 'dilan',
              how: 'shelf',
            },
          );
          s.cast.encounters.push({ person: 'aylin', at: dayStart(6) + 555, action: 'shelf' });
        }
      }
      const c = { ...ctxOf(s), tired: helped, completedMondayTruth: helped, missedMum: shelf };
      const read = (v: string | ((c: Ctx) => string)) => (typeof v === 'string' ? v : v(c));
      const m = castMoment(s, moment);
      const at = dayStart(day) + (typeof m.at === 'number' ? m.at : m.at(c));
      const scene = castScene(s, m, read(m.scene));
      s.log = [{ who: 'scene', at, text: scene }];
      if (day > 1) s.log.unshift({ who: 'scene', at: dayStart(1), text: 'Murat Ece Aylin ' });
      // A morning message can precede any card without an earlier compulsory scene.
      if (
        MOMENTS.some(
          (other) =>
            other.day === day &&
            !other.when &&
            other.alone === undefined &&
            (typeof other.at === 'number' ? other.at : other.at(c)) < at - dayStart(day),
        )
      )
        s.log.unshift({ who: 'scene', at: dayStart(day), text: '' });
      result.scene.push({ id, text: rendered ? sceneWords(s, scene, at) : scene });
      for (const line of [m.pull.line, m.pull.borrow])
        if (line) result.voice.push({ id, text: rendered ? pullWords(s, read(line), at) : read(line) });
      const options = castOptions(s, m, typeof m.options === 'function' ? m.options(c) : m.options);
      for (const o of options)
        result.choice.push({ id: `${id}:${o.id}`, text: rendered ? choiceWords(read(o.ink)) : read(o.ink) });
    }
  }
  return result;
}

it.each([true, false])(
  'limits every card field to 115% of the longest 0.15 field of its kind and keeps phone fixtures within their old lengths (rendered %s)',
  (rendered) => {
    const before = fields('0.15.0', rendered);
    const after = fields('0.16.0', rendered);
    for (const kind of ['scene', 'voice', 'choice'] as const) {
      const longest = (entries: typeof before.scene) =>
        entries.reduce((a, b) => (a.text.length >= b.text.length ? a : b));
      const old = longest(before[kind]);
      const current = longest(after[kind]);
      console.info(kind, old.id, old.text.length, current.id, current.text.length, current.text);
      const over = after[kind].filter(({ id, text }) => {
        const phone = /^(alarm-1|dinner-3)(:|$)/u.test(id);
        return phone
          ? text.length > longest(before[kind].filter((entry) => entry.id === id)).text.length
          : text.length * 100 > old.text.length * 115;
      });
      expect.soft([...new Set(over.map(({ id, text }) => `${id} ${text.length} ${text}`))], kind).toEqual([]);
    }
  },
);
