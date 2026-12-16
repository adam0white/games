/**
 * What the watchers say at dawn (G3-2), in their own words. Each line comes from the night's notes (what they did
 * or suffered) and the person's own state: their fear of a stretch of wall (a fear emotion aimed at it, or a learned
 * bad expectation of standing it), and their ties (who carried them, who they went home to, who they won't stand
 * with). Words go through `selfReport`, so a proud watcher says "a scratch" about a bite: the page shows what they
 * say, not what is true. Faith stays out of it.
 */
import { type WatchPerson as Person, actorReport as selfReport } from './actor.ts';
import {
  DAY,
  HOME_CHILD_AGE,
  postSection,
  SECTION_IDS,
  type SectionId,
  theSection,
  type WatcherId,
} from './config.ts';
import { childrenOf } from './life.ts';
import { ownWords, type Situation, type Slots } from './own-words.ts';
import { ageAt, familyWords, isHere, isPost, isWatcher, nameOf, villager } from './people.ts';
import type { NightNote, WatchState } from './state.ts';

/** The stretch of wall a person fears most, with how strongly (fear aimed at it, or a learned bad expectation). */
export function fearedSection(p: Person): { section: SectionId; level: number } | null {
  let best: { section: SectionId; level: number } | null = null;
  for (const sec of SECTION_IDS) {
    let level = 0;
    for (const e of p.affect.emotions) if (e.id === 'fear' && e.targetId === sec) level += e.intensity;
    for (const x of p.memory.expectations)
      if (x.key === `hold-post@${sec}` && x.valence < 0) level = Math.max(level, -x.valence);
    if (level > 0.08 && (!best || level > best.level)) best = { section: sec, level };
  }
  return best;
}

function noteOf(notes: NightNote[], who: WatcherId, kinds: NightNote['kind'][]): NightNote | undefined {
  return notes.find((n) => n.who === who && kinds.includes(n.kind));
}

/** What a watcher's own words tell the Keeper (an impression key and value), heard at dawn. */
export interface Tell {
  who: WatcherId;
  key: string;
  value: number;
}

/** The children at home someone looks after, for the words and for whether a raider reached them. */
export function kidsOf(s: WatchState, p: Person): { ids: Set<string>; words?: string; many: boolean } {
  const ids = childrenOf(s, p)
    .filter((c) => isHere(s, c) && ageAt(c, s.minute) < HOME_CHILD_AGE)
    .map((c) => c.id);
  const words = familyWords(s, p.id)
    ?.replace(/\b(his|her)\b/, 'my')
    .replace(/^(my [^,]+), /, '$1 ');
  return { ids: new Set(ids), many: ids.length > 1, ...(words ? { words } : {}) };
}

/** What was near the house when they ran home, and how it ended, as far as the night shows it. */
export function homeNight(
  s: WatchState,
  p: Person,
  note: NightNote,
): { situation: 'home' | 'home-kept' | 'home-crossed' | 'home-hurt'; slots: Slots } {
  const kids = kidsOf(s, p);
  const house = villager(s, p.id).home;
  const slots: Slots = {
    home: theSection(house),
    many: kids.many,
    ...(kids.words ? { kids: kids.words } : {}),
    ...(note.beast ? { beast: note.beast === 'wolf' ? 'a wolf' : 'a thief' } : {}),
  };
  if (s.tally.homes.some((h) => kids.ids.has(h.who))) return { situation: 'home-hurt', slots };
  if (!note.beast) return { situation: 'home', slots };
  // Only one that got over while they were at the house: an earlier one was not at their door.
  const over = s.tokens.some(
    (t) => t.kind === note.beast && t.state === 'in' && t.section === house && t.since >= note.minute,
  );
  return { situation: over ? 'home-crossed' : 'home-kept', slots };
}

/** The Keeper sent them to rest tonight, and they went. */
export function sentToBed(s: WatchState, id: WatcherId): boolean {
  return !!s.nightRecords?.some(
    (r) => r.nightStart === s.nightStart && r.by === id && r.kind === 'down' && r.answer === 'begun',
  );
}

/** Somebody got over this wall within the hour after they nodded off there. */
function crossedWhileDozing(s: WatchState, dozed: NightNote[]): SectionId | null {
  for (const n of dozed)
    if (
      n.section &&
      s.tokens.some(
        (t) => t.state === 'in' && t.section === n.section && t.since >= n.minute && t.since - n.minute <= 60,
      )
    )
      return n.section;
  return null;
}

/** How much a thing said at dawn matters, for the one voice the page opens with. */
const WEIGHT: Partial<Record<Situation, number>> = {
  door: 10,
  'home-hurt': 10,
  down: 9,
  bitten: 8,
  carried: 8,
  'home-crossed': 7,
  'home-kept': 7,
  carrier: 6,
  scratch: 5,
  'doze-lost': 5,
  drove: 5,
  sent: 5,
  home: 4,
  froze: 4,
  'left-afraid': 4,
  lost: 4,
  with: 3,
  shaken: 3,
};

/**
 * What each watcher says about the night, in lines of their own (`own-words.ts`), and what those words tell the
 * Keeper (`tells`: a spoken fear of a stretch, a spoken bond). Someone with nothing of their own to say is silent.
 * `lead` is the voice that matters most this dawn.
 */
export function dawnVoices(s: WatchState): {
  voices: { who: WatcherId; text: string }[];
  tells: Tell[];
  lead: WatcherId | null;
} {
  const out: { who: WatcherId; text: string }[] = [];
  const tells: Tell[] = [];
  let lead: WatcherId | null = null;
  let heaviest = -1;
  let dozeTold = false;
  let cryTold = false;
  for (const p of s.community.people) {
    if (!isWatcher(s, p)) continue;
    const id = p.id;
    const said: string[] = [];
    let weight = 0;
    const say = (situation: Situation, slots: Slots = {}) => {
      const line = ownWords(s, id, situation, slots);
      if (!line) return;
      said.push(`“${line}”`);
      weight = Math.max(weight, WEIGHT[situation] ?? 1);
    };
    const person = (other: WatcherId): Slots => ({
      x: nameOf(s, other),
      female: villager(s, other).sex === 'female',
    });
    const post = s.posts[id];
    const atDawn = s.place[id];
    const stood = isPost(atDawn) ? postSection(atDawn) : null;
    const told = selfReport(p);
    const bitten = noteOf(s.notes, id, ['bitten']);
    const down = noteOf(s.notes, id, ['downed']);
    const carried = noteOf(s.notes, id, ['carried']);
    const carrier = noteOf(s.notes, id, ['carrier']);
    const left = noteOf(s.notes, id, ['fled', 'ran', 'froze']);
    const home = noteOf(s.notes, id, ['home']);
    const refused = noteOf(s.notes, id, ['refused', 'modified']);
    const shaken = noteOf(s.notes, id, ['shaken']);
    const dozed = s.notes.filter((n) => n.who === id && n.kind === 'dozed');
    const together = s.notes.filter((n) => n.who === id && n.kind === 'together' && n.other);
    const commanded = noteOf(s.notes, id, ['commanded']);
    const tell = (key: string, value: number) => tells.push({ who: id, key, value });
    const fear = fearedSection(p);
    const drove = SECTION_IDS.find((sec) => s.tally.heroes[sec].includes(id)) ?? null;
    const slept = noteOf(s.notes, id, ['slept']);
    const woken = noteOf(s.notes, id, ['woken']);
    const sent = sentToBed(s, id);

    if (s.tally.homes.some((h) => h.who === id)) say('door');
    if (bitten?.section) {
      say(told.pain < 0.2 ? 'scratch' : 'bitten', { at: theSection(bitten.section) });
      if (told.pain >= 0.2) tell(`fear@${bitten.section}`, 0.6);
    } else if (down?.section) {
      say('down', { at: theSection(down.section) });
      tell(`fear@${down.section}`, 0.5);
    } else if (left?.section) {
      // The cause in their words: what they will own to (selfReport), so pride may still call it the cold.
      const why =
        told.fear >= told.fatigue && told.fear > 0.3
          ? 'left-afraid'
          : told.fatigue > 0.4
            ? 'left-tired'
            : told.pain > 0.3
              ? 'left-pain'
              : 'left-cold';
      say(left.kind === 'froze' ? 'froze' : why, { at: theSection(left.section) });
      tell(`fear@${left.section}`, 0.75);
    } else if (sent) {
      say('sent');
    } else if (slept?.section) {
      say('slept', { at: theSection(slept.section) });
    } else if (shaken?.section) {
      say('shaken', { at: theSection(shaken.section) });
      tell(`fear@${shaken.section}`, 0.55);
    } else if (drove) {
      say('drove', { at: theSection(drove) });
    } else if (fear && fear.level > 0.15) {
      // Said from where they stood: a fear of another stretch is told as looking over at it.
      say('fear', { at: theSection(fear.section) });
      tell(`fear@${fear.section}`, Math.min(0.8, 0.3 + fear.level));
    }

    if (carried?.other) {
      say('carried', person(carried.other));
      tell(`tie:${carried.other}`, 0.7);
    } else if (carrier?.other) {
      say('carrier', person(carrier.other));
    } else if (home) {
      const night = homeNight(s, p, home);
      say(night.situation, night.slots);
    } else if (together.length > 0 && !left && !slept && !refused) {
      const t = together.map((n) => ({ n, tie: p.social.relationships.find((r) => r.otherId === n.other) }));
      t.sort((a, b) => Math.abs(b.tie?.affection ?? 0) - Math.abs(a.tie?.affection ?? 0));
      const best = t[0];
      if (best?.n.other) {
        tell(`tie:${best.n.other}`, (best.tie?.affection ?? 0) > 0 ? 0.6 : -0.5);
        say((best.tie?.affection ?? 0) > 0 ? 'with' : 'against', person(best.n.other));
      }
    } else if (refused?.section && said.length === 0) {
      if (refused.other) say('taken', { ...person(refused.other), at: theSection(refused.section) });
      else if (!refused.noPlace) say('refused', { at: theSection(refused.section) });
    }

    if (commanded && (left || home || slept || stood !== (post ? postSection(post) : null))) {
      if (said.length < 2) say('bell-away');
    } else if (commanded) {
      // The bell's cost, in their words: bitter when they value their own say.
      say((p.needs.autonomy ?? 0.5) < 0.6 ? 'bell-bitter' : 'bell');
    }

    const lostAt = crossedWhileDozing(s, dozed);
    if (said.length === 0 && lostAt) say('doze-lost', { at: theSection(lostAt) });
    // Nodding off: told by one watcher a night at most, only when it happened more than once, not by someone who
    // has already spoken of a fear or a bond, and a reserved person keeps it to themselves.
    const sec = dozed[0]?.section;
    if (!dozeTold && dozed.length >= 2 && sec && said.length === 0 && told.fatigue > 0.35) {
      say('doze', { at: theSection(sec) });
      dozeTold = true;
    }
    // Pulls with nothing out there: one voice a dawn says so.
    if (said.length === 0 && !cryTold && s.bell.cry >= 1 && s.tally.bellRung > 0) {
      say('cry');
      cryTold = true;
    }
    // Broken sleep: the bell pulled them out of a doze or out of bed.
    if (said.length === 0 && woken) say('woken');
    if (said.length === 0 && stood) {
      const at = { at: theSection(stood) };
      const got = s.tally.got[stood];
      const driven = s.tally.driven[stood];
      if ((got.wolf ?? 0) + (got.thief ?? 0) > 0) say('lost', at);
      else if ((driven.wolf ?? 0) + (driven.thief ?? 0) > 0) say('held', at);
      else if (told.fatigue > 0.5) say('long');
      else say('quiet', at);
    }
    if (said.length === 0) say(told.fatigue > 0.5 ? 'long' : 'off');
    // A posting pressed for tonight (urge or insist) is answered at dawn: whether they held it (2026-10-19
    // level-up, delayed feedback on pressing). Said after every other line, so it changes none of them.
    const press = s.press[id];
    const set = s.postedAt[id];
    const hurt = bitten || down || carried;
    if (
      post &&
      !hurt &&
      (press === 'urge' || press === 'insist') &&
      set !== undefined &&
      s.minute - set < DAY &&
      (left || home || refused || slept || atDawn === post)
    ) {
      if (left || home || refused || slept) say('pressed-left');
      else say(press === 'urge' ? 'urged' : 'insisted', { at: theSection(postSection(post)) });
    }
    let text = said.join(' ');
    // The picture shows them where they stood at dawn. Words about another wall end with that place.
    const named = SECTION_IDS.map((x) => ({
      x,
      at: text.toLowerCase().lastIndexOf(theSection(x).toLowerCase()),
    }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => b.at - a.at)[0]?.x;
    if (stood && named && named !== stood) {
      say('at-dawn', { at: theSection(stood) });
      text = said.join(' ');
    }
    if (!text) continue;
    out.push({ who: id, text });
    if (weight > heaviest) {
      heaviest = weight;
      lead = id;
    }
  }
  return { voices: out, tells, lead };
}
