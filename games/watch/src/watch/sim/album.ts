/** A view of the permanent records. No portraits, captions or preferences enter WatchState. */
import { MINUTES_PER_YEAR } from './actor-life.ts';
import { physicalLedger } from './actor-world.ts';
import { type AgeBand, ageBand } from './age-band.ts';
import {
  DAY,
  DUSK_START,
  FOUNDER_KIN,
  postSection,
  SECTION_IDS,
  type SectionId,
  WATCHERS,
} from './config.ts';
import { FIRST_DAY, seasonOfDay, toldYear, yearOrigin } from './life.ts';
import type { NightRecord } from './night-records.ts';
import type { Season, Villager, WatchState } from './state.ts';

export interface Face {
  name: string;
  skin: number;
  hair: number;
  eyes: number;
  freckles: boolean;
  style: number;
  coat: number;
  smile: number;
  female: boolean;
}
export type Sitting = SittingFact & {
  year: number;
  season: Season;
  who: string;
  subjects: { id: string; age: AgeBand }[];
};
type SittingFact =
  | { kind: 'arrival'; night: number }
  | { kind: 'birth' | 'left' }
  | { kind: 'farewell'; children: string[] }
  | { kind: 'thaw'; turns?: { section: Exclude<SectionId, 'gate'> | null } }
  | { kind: 'refusal'; night: number; request: NightRecord['kind']; section: SectionId; other: string }
  | { kind: 'return'; night: number; section: SectionId };
export interface Album {
  faces: Record<string, Face>;
  pictures: Sitting[];
}

// Use only the original profile. HF traits drift, people move house and names can be reused.
function likeness(v: Villager, parents: Face[]): Face {
  let h = v.look;
  for (const c of `${v.id}/${v.name}/${v.sex}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const profile = WATCHERS.find((w) => w.id === v.id);
  const [a, b = a] = parents;
  return {
    name: v.name,
    skin: a?.skin ?? (h >>> 0) % 6,
    hair: b?.hair ?? (h >>> 5) % 5,
    eyes: b?.eyes ?? (h >>> 10) % 5,
    freckles: a?.freckles ?? (h & 4) === 0,
    style: profile ? v.look : (h >>> 16) % 6,
    coat: v.look % 9,
    smile: (h >>> 20) % 5,
    female: v.sex === 'female',
  };
}

// A night produces prints only after it ends. Reuse the projection between worker ticks.
// The actor desk is replaced on rollback, restore and restart, even for the same seed.
const cache = new WeakMap<WatchState['actors'], { key: string; album: Album }>();
export function villageAlbum(s: WatchState): Album {
  const cutoff =
    s.phase === 'night' || s.phase === 'dusk' || s.phase === 'goal' ? s.nightStart : s.nightStart + 1;
  const people = s.order.flatMap((id) => s.cast[id] ?? []);
  const key = [cutoff, s.chronicle.length, s.farewells.length, ...people.map((v) => v.status)].join('/');
  const saved = cache.get(s.actors);
  if (saved?.key === key) return saved.album;

  const faces: Album['faces'] = {};
  const pictures: { at: number; picture: Sitting }[] = [];
  const parents = new Map<string, string[]>();
  const joined = new Map<string, number>();
  const arrivals = new Map<string, string[]>();
  const thaws = new Map<number, number>();
  for (const line of s.chronicle) {
    if (line.thaw && line.kind === 'winter') thaws.set(line.year, line.minute);
    if (
      line.who &&
      (line.kind === 'arrive' || (line.kind === 'birth' && s.cast[line.who]?.bornHere)) &&
      !joined.has(line.who)
    )
      joined.set(line.who, line.minute);
  }
  // Parents precede children in the cast. Include a still-to-come parent's features only.
  for (const v of people) {
    const ids =
      v.parents ??
      (v.newcomer && v.gen > 1
        ? s.order.filter((parent) => s.actors.kinFacts?.[`watch:known-kin:${v.id}:${parent}:parent`])
        : []);
    parents.set(v.id, ids);
    const guardian = FOUNDER_KIN.find((k) => k.id === v.id)?.guardian;
    faces[v.id] = likeness(
      v,
      (guardian ? [guardian] : ids).flatMap((id) => faces[id] ?? []),
    );
    if (v.status === 'coming') continue;
    if (v.comes.night) {
      joined.set(v.id, (v.comes.night - 1) * DAY + DUSK_START);
      if (v.gen === 1) arrivals.set(v.id, [v.id]);
    } else if (v.newcomer && ids.length) {
      // familyComes writes one arrival under the first parent. The child's ties name both.
      const head = ids.find((id) => joined.has(id));
      const at = head && joined.get(head);
      if (head && typeof at === 'number') {
        arrivals.set(head, [...ids, v.id]);
        for (const id of [...ids, v.id]) {
          joined.set(id, at);
          if (id !== head) arrivals.delete(id);
        }
      }
    } else if (v.newcomer) arrivals.set(v.id, [v.id]);
  }
  for (const v of people) if (v.status === 'coming') delete faces[v.id];

  const present = (id: string, at: number) =>
    (joined.get(id) ?? Infinity) <= at && (s.cast[id]?.until ?? Infinity) > at;
  const age = (id: string, at: number) =>
    ageBand((at - (s.actors.identities[id]?.birthAt ?? 0) / 60000) / MINUTES_PER_YEAR);
  // Reconstruct only ties attested at the time. Today's spouse or address is not a historical household.
  function family(who: string, at: number) {
    const kin = new Set([who, ...(parents.get(who) ?? [])]);
    for (const [child, ids] of parents) {
      if (!ids.includes(who) || !present(child, at)) continue;
      const band = age(child, at);
      if (band !== 'child' && band !== 'young') continue;
      for (const id of ids) kin.add(id);
      kin.add(child);
    }
    for (const k of FOUNDER_KIN) {
      if (k.guardian && (who === k.id || who === k.guardian)) {
        kin.add(k.guardian);
        kin.add(k.id);
      }
    }
    return [...kin].filter((id) => id === who || present(id, at));
  }
  function sit(who: string, at: number, year: number, ids: string[], fact: SittingFact) {
    if (!faces[who]) return;
    const subjects = [...new Set(ids)].filter((id) => faces[id]).map((id) => ({ id, age: age(id, at) }));
    const season = seasonOfDay((Math.floor(at / DAY) + FIRST_DAY) % 365);
    pictures.push({ at, picture: { who, year, season, subjects, ...fact } });
  }
  for (const [who, ids] of arrivals) {
    const at = joined.get(who);
    const v = s.cast[who];
    if (!v || at === undefined) continue;
    const line = s.chronicle.find((l) => l.kind === 'arrive' && l.who === who);
    const year = line && !line.thaw ? toldYear(line.year, line.season) : v.comes.year;
    sit(who, at, year, v.comes.night ? family(who, at) : ids, { kind: 'arrival', night: v.comes.night });
  }
  for (const l of s.chronicle) {
    if (!l.who) continue;
    const year = l.thaw ? l.year : toldYear(l.year, l.season);
    if (
      l.kind === 'birth' &&
      joined.get(l.who) === l.minute &&
      s.cast[l.who]?.bornHere &&
      !pictures.some(({ picture }) => picture.kind === 'birth' && picture.who === l.who)
    )
      sit(l.who, l.minute, year, family(l.who, l.minute), { kind: 'birth' });
    if (l.kind === 'leave') sit(l.who, l.minute, year, family(l.who, l.minute - 1), { kind: 'left' });
  }
  for (const f of s.farewells) {
    const kin = f.kin;
    const children = (kin?.children ?? []).filter((id) => present(id, f.minute - 1));
    sit(
      f.who,
      f.minute,
      f.year,
      [
        f.who,
        ...family(f.who, f.minute - 1),
        ...(kin ? [...kin.spouses, ...kin.parents, ...children, ...kin.wards] : []),
      ].filter((id) => id === f.who || present(id, f.minute - 1)),
      { kind: 'farewell', children },
    );
  }

  // A quiet watch is counted only when the action finished. The yearly ledger outlives yearGrain.
  const stints = thaws.size ? physicalLedger(s).stints : undefined;
  for (const [year, at] of thaws) {
    let lead: string | undefined;
    let most = 0;
    let turns: { section: Exclude<SectionId, 'gate'> | null } | undefined;
    for (const v of people) {
      if (!present(v.id, at) || joined.get(v.id) === at) continue;
      lead ??= v.id;
      for (const section of SECTION_IDS) {
        const count = stints?.[`${year}|${v.id}@${section}`] ?? 0;
        if (count > most) {
          lead = v.id;
          most = count;
          // actor-world also files completed watches without a post under Gate.
          turns = { section: section === 'gate' ? null : section };
        }
      }
    }
    if (lead) sit(lead, at, year, family(lead, at), { kind: 'thaw', turns });
  }
  const kept = new Set<string>();
  for (const r of s.nightRecords ?? []) {
    if (r.nightStart >= cutoff || !faces[r.by] || !faces[r.who]) continue;
    const day = Math.floor(r.nightStart / DAY);
    const year = Math.floor((day + FIRST_DAY) / 365) + 1;
    const night = day - Math.max(0, yearOrigin(s, year)) + 1;
    const at = r.answeredAt ?? r.sentAt;
    const key = `${year}/${r.by}/${r.kind}`;
    if (r.answer === 'refused' && !kept.has(key)) {
      kept.add(key);
      sit(r.by, at, year, r.by === r.who ? family(r.by, at) : [r.by, r.who], {
        kind: 'refusal',
        night,
        request: r.kind,
        section: r.section,
        other: r.who,
      });
    } else if (r.kind === 'down' && r.answer === 'begun' && r.returned) {
      sit(r.by, r.returned.at, year, family(r.by, r.returned.at), {
        kind: 'return',
        night,
        section: postSection(r.returned.post),
      });
    }
  }
  pictures.sort((a, b) => b.at - a.at || b.picture.subjects.length - a.picture.subjects.length);
  const album = { faces, pictures: pictures.map(({ picture }) => picture) };
  cache.set(s.actors, { key, album });
  return album;
}
