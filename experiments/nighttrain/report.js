import { start, play, SKILL } from './sim.js';
import { foremen } from './people.js';
import { shift } from './night.js';
import { t } from './words.js';

// What happened, in words. Everything here reads what play() already decided.
const name = i => foremen[i].name;
export const names = list => {
  const all = [...new Set(list)].map(name), last = all.pop();
  return all.length ? all.join(', ') + t('and') + last : last;
};
const acts = { track: 'actTrack', bridge: 'actBridge', tunnel: 'actTunnel' };

// One beat of the night (night.js) as a sentence.
export function caption(b) {
  const who = { name: name(b.crew) };
  if (b.kind === 'work') return t.count(acts[b.job], b.out, who) + '.';
  if (b.kind === 'haul') return t('didHaul', { ...who, n: b.out });
  if (b.kind === 'built') return t('didBuilt', { n: 2 });
  if (b.kind === 'kept') return t(b.what === 'pay' ? 'didKeptPay' : 'didKeptRest', who);
  if (b.kind === 'camp') return t({ rest: 'didRest', refused: 'didNo', hurt: 'didHeal' }[b.why], who);
  return t({ brace: 'didBrace', hurt: 'didHurt', idle: b.why ? 'didIdle' : 'didNothing', broke: 'didBroke' }[b.kind], who);
}

// The morning after: [tone, sentence] pairs. Tone is '', 'good' or 'bad'.
export function dawn(s) {
  if (!s.last) return [];
  const { said, events } = s.last, out = [], who = (kind, what) => events.filter(e => e[0] === kind && (!what || e[2] === what)).map(e => e[1]);
  const sum = jobs => said.reduce((n, r) => n + (jobs.includes(r.job) ? r.out : 0), 0), yards = sum(['track', 'bridge', 'tunnel']), rails = sum(['haul']);
  const add = (tone, key, list) => { if (list.length) out.push([tone, t(key, { name: names(list) })]); };
  out.push(['', yards ? t.count('dawnYards', yards, { k: s.night }) : t('dawnNone', { k: s.night })]);
  if (rails) out.push(['', t('dawnRails', { n: rails })]);
  if (who('built').length) out.push(['good', t('dawnBuilt', { n: who('built').length * 2 })]);
  add('bad', 'dawnBrokeRest', who('broke', 'rest')); add('bad', 'dawnBrokePay', who('broke', 'pay'));
  if (who('broke').length) out.push(['bad', t('dawnHeard')]);
  add('bad', 'dawnHurt', who('hurt'));
  add('bad', 'dawnForced', said.flatMap((r, i) => r.verdict === 'complied' && r.job !== 'camp' && !r.hurt ? [i] : []));
  add('good', 'didKeptRest', who('kept', 'rest')); add('good', 'didKeptPay', who('kept', 'pay'));
  // A strike that camp settled ends with a word from that crew.
  for (const i of who('settled')) if (said[i].job === 'camp' && !s.moves.at(-1).settle?.includes(i)) out.push(['good', `${name(i)}: “${t('square' + i)}”`]);
  return out;
}

// One true memory for each stretch of a finished line, for the ride. Each is read
// from the replayed night it happened on; a promise is told by how it ended.
export function moments(saved) {
  let s = start({ ...saved.setup, rules: saved.setup.rules ?? 1 });
  const nights = saved.moves.map(m => { const before = s; s = play(s, m); return { before, after: s, beats: shift(before, s).beats }; });
  const fate = (k, i, what) => {
    for (let j = what === 'rest' ? k + 1 : k; j < nights.length; j++) {
      const { after } = nights[j];
      if (what === 'pay' && after.crews[i].pay) continue;
      return after.last.events.findLast(e => (e[0] === 'kept' || e[0] === 'broke') && e[1] === i && e[2] === what)?.[0] || '';
    }
    // Promised on the finishing night and given before the train ran.
    return what === 'rest' && k === nights.length - 1 && nights[k].after.waited ? 'kept' : '';
  };
  const seen = { crew: [0, 0, 0, 0], tail: {} };
  return s.works.map((_, w) => {
    const list = nights.flatMap(({ after, beats }, k) => beats.filter(b => b.site === w && ['work', 'hurt', 'built'].includes(b.kind)).map(b => {
      const promised = after.last.events.find(e => e[0] === 'promised' && e[1] === b.crew)?.[2];
      const tail = b.kind !== 'work' ? b.kind : b.pushed ? 'forced' : promised ? fate(k, b.crew, promised) : '';
      return { night: k + 1, crew: b.crew, job: b.job, out: b.out, tail };
    }));
    const worth = m => ({ hurt: 5, broke: 4.5, kept: 4, forced: 3.5, built: 2 }[m.tail] || 1) - (seen.tail[m.tail] || 0) * 1.2 - seen.crew[m.crew] * .7 + (SKILL[m.crew] === m.job) * .1;
    const m = list.sort((a, b) => worth(b) - worth(a) || a.night - b.night)[0];
    if (!m) return null;
    seen.tail[m.tail] = (seen.tail[m.tail] || 0) + 1; seen.crew[m.crew]++;
    const who = { name: name(m.crew) };
    const what = m.tail === 'hurt' ? t('momentHurt', who) : m.tail === 'built' ? t('momentBuilt', who)
      : t.count(acts[m.job], m.out, who) + ({ kept: t('momentKept'), broke: t('momentBroke'), forced: t('momentForced') }[m.tail] || '.');
    return { ...m, text: t('moment', { k: m.night, what }) };
  });
}
