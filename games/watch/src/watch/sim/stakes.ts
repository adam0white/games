/**
 * What tonight could cost and what last night's watch was worth, in a line each for the dusk page. Both are counted
 * from the night's own raiders: the scout counts what is coming, and the Keeper counts what was stopped.
 */
import { SECTION_IDS, type SectionId, THREATS, type ThreatKind, theSection } from './config.ts';
import { homesBehind } from './home-raid.ts';
import { ageAt, nameOf, personOf } from './people.ts';
import type { NightResult, WatchState } from './state.ts';

const sum = (o: Partial<Record<ThreatKind, number>>): number => (o.wolf ?? 0) + (o.thief ?? 0);
const takes = (o: Partial<Record<ThreatKind, number>>): number =>
  (o.wolf ?? 0) * THREATS.wolf.takes + (o.thief ?? 0) * THREATS.thief.takes;

/** The finished night, counted from its tally while it still stands. */
export function nightResult(s: WatchState): NightResult {
  const t = s.tally;
  const crossed = SECTION_IDS.reduce((n, id) => n + sum(t.got[id]), 0);
  const worst = SECTION_IDS.reduce<SectionId>((a, b) => (sum(t.got[b]) > sum(t.got[a]) ? b : a), 'west');
  return {
    stopped: SECTION_IDS.reduce((n, id) => n + sum(t.driven[id]), 0),
    saved: Math.min(
      s.grain,
      SECTION_IDS.reduce((n, id) => n + takes(t.driven[id]), 0),
    ),
    crossed,
    lost: t.grainAtDusk - s.grain,
    hurtAtHome: t.homes.map((h) => h.who),
    ...(crossed > 0
      ? {
          worst: {
            section: worst,
            crossed: sum(t.got[worst]),
            why:
              t.unmet[worst] * 2 < sum(t.got[worst]) ? 'met' : t.sent.includes(worst) ? 'unmet' : 'unposted',
          },
        }
      : {}),
  };
}

const sacks = (n: number): string =>
  `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${n === 1 ? 'sack' : 'sacks'}`;
const raiders = (n: number): string => `${n} ${n === 1 ? 'raider' : 'raiders'}`;
const list = (xs: string[]): string =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

export interface Stakes {
  tonight: string;
  last: string | null;
}

/** The dusk lines. `need` is what the village eats from the thaw to the harvest. */
export function stakesOf(s: WatchState, need: number): Stakes {
  const lastNight = s.winterNight >= s.winter.nights;
  const coming: Partial<Record<ThreatKind, number>> = {};
  for (const x of s.spawns) coming[x.kind] = (coming[x.kind] ?? 0) + x.count;
  const count = sum(coming);
  const about = `${lastNight ? 'The last night. ' : ''}About ${raiders(count)} may come.`;
  let tonight: string;
  if (s.grain <= 0) {
    const behind = homesBehind(s);
    const homes = SECTION_IDS.filter((id) => behind[id].length > 0).map(
      (id) => `${list(behind[id].map((who) => nameOf(s, who)))} behind ${theSection(id)}`,
    );
    tonight = `${about} The granary is empty, so any who get over will go for the nearest home. At home tonight: ${list(homes)}.`;
  } else {
    const cost = Math.min(s.grain, takes(coming));
    const left = s.grain - cost;
    tonight =
      cost >= s.grain
        ? `${about} They could take ${s.grain === 1 ? 'the last sack' : `all ${sacks(s.grain)}`}, and then go for the homes.`
        : `${about} They could take ${sacks(cost)} of your ${s.grain}.`;
    if (left < need)
      tonight +=
        s.grain < need
          ? ` You already have less than the ${need} the village needs for spring.`
          : ` The village needs ${need} for spring.`;
  }
  return { tonight, last: lastWords(s) };
}

function lastWords(s: WatchState): string | null {
  const r = s.winterNight > 1 ? s.history.at(-1)?.result : undefined;
  if (!r) return null;
  if (r.stopped + r.crossed === 0) return 'Last night nobody came.';
  const held =
    r.stopped === 0
      ? ''
      : `Last night your watch stopped ${raiders(r.stopped)}${r.saved > 0 ? ` and saved ${sacks(r.saved)}` : ''}. `;
  if (r.crossed === 0 || !r.worst) return `${held}Nobody got over.`;
  const why = {
    unposted: ', where you had posted nobody',
    unmet: ', where nobody was awake on the wall',
    met: '',
  }[r.worst.why];
  const where =
    r.worst.crossed === r.crossed
      ? `${theSection(r.worst.section)}${why}`
      : `the walls, most at ${theSection(r.worst.section)}${why}`;
  const cost =
    r.lost > 0
      ? `: ${sacks(r.lost)} lost`
      : r.hurtAtHome.length > 0
        ? `: ${list(r.hurtAtHome.map((id) => nameOf(s, id)))} hurt at home`
        : '';
  return `${held}${held ? `${r.crossed}` : `Last night ${raiders(r.crossed)}`} got over ${where}${cost}.`;
}

/** Why some of the people counted at the top of the page do not stand watch; null when everyone does. */
export function offWatch(s: WatchState, watchers: readonly string[]): string | null {
  const young: string[] = [];
  const old: string[] = [];
  for (const id of s.order) {
    const p = personOf(s, id);
    if (!p?.body.alive || s.cast[id]?.status !== 'here' || watchers.includes(id)) continue;
    if (s.cast[id]?.limp) continue; // The roster has a line of its own for them.
    (ageAt(p, s.minute) < 18 ? young : old).push(nameOf(s, id));
  }
  const parts = [
    young.length ? `${list(young)} ${young.length === 1 ? 'is a child' : 'are children'}` : '',
    old.length ? `${list(old)} ${old.length === 1 ? 'is' : 'are'} too old` : '',
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return `${parts.join(', and ')}, so ${young.length + old.length === 1 ? 'this one does' : 'they do'} not stand watch.`;
}
