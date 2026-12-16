/**
 * Talks by day (G3-3, spec §4): the Keeper's main way to learn a watcher's fears and hurts. At dawn he has
 * daylight for two talks; each costs the watcher sleep after a night on the wall. Each answer is the person's own
 * words (HF `selfReport`: what they are willing to say, so pride hides pain) and moves the Keeper's impression as
 * testimony (HF `hear`), weaker than seeing them lit.
 *
 * G3-4: four topics, ranked per person by what the Keeper reads of them (`topicsFor`), so the two offered differ:
 * - "Tell me about last night": fear and where (the night's testimony);
 * - the body ("How is the leg?"): pain and tiredness;
 * - "How are things at home?": their household in their words; the Keeper learns how close they are to their
 *   spouse (a `tie:` cue) and being asked warms their trust in him a little;
 * - "Would you keep the Gate one day?": for younger watchers while no heir is named; the answer shows how dutiful
 *   they are (a `trait:conscientiousness` cue) and a willing answer puts them forward at the next fair's heir offer.
 *
 * Not covered: the spec's topics that change behaviour directly (rest tonight, practise with, mend things); talks
 * with children; talks in the open seasons.
 */

import { lifeAdmission } from '@adam0white/lab-client';
import { personChapter, SITE_CAST } from '../../shared/cast-chapter.ts';
import { WATCH_DISCOVERIES } from '../../shared/cast-discoveries.ts';
import {
  actorEvidence,
  actorInput,
  actorSigns as outwardSigns,
  type WatchPerson as Person,
  reportActor,
  actorReport as selfReport,
} from './actor.ts';
import { decide } from './actor-life.ts';
import { SECTION_IDS, type SectionId, theSection } from './config.ts';
import { ageOf, childrenOf } from './life.ts';
import { ownWords, type Situation, type Slots } from './own-words.ts';
import { isHere, isWatcher, KEEPER_ID, nameOf, personOf } from './people.ts';
import { keeperImpressions } from './reads.ts';
import { listNames } from './remember.ts';
import type { NightNote, WatchState } from './state.ts';
import { homeNight, kidsOf } from './voices.ts';

export type Topic = 'night' | 'body' | 'home' | 'gate';
export const TOPICS: readonly Topic[] = ['night', 'body', 'home', 'gate'];
export const TALKS_PER_DAY = 2;
/** Talk consumes the daylight conversation budget. HF owns the body cost of elapsed time. */
/** Testimony weighs less than seeing (the dawn voices use 0.5). */
const TALK_WEIGHT = 0.6;

export function canTalk(s: WatchState, who: string): boolean {
  const p = personOf(s, who);
  return s.phase === 'dawn' && s.talks.left > 0 && !!p && isWatcher(s, p);
}

function spouseOf(s: WatchState, who: string) {
  const r = personOf(s, who)?.social.relationships.find((x) => x.roles.includes('spouse'));
  const q = r ? personOf(s, r.otherId) : undefined;
  return q && isHere(s, q) ? { q, affection: r?.affection ?? 0 } : null;
}

/** Whether the Gate question can be asked of them: younger watchers, while there is no heir and they are not keeper. */
function gateAsk(s: WatchState, who: string): boolean {
  const p = personOf(s, who);
  if (!p || s.heir || s.gateKeeper === who || s.gateWilling[who] !== undefined) return false;
  const a = ageOf(p, s.minute);
  return a >= 17 && a < 40;
}

/**
 * The topics worth raising with someone, most pressing first, by the Keeper's read of them (never their true
 * state): a hurt or a limp puts the body first, fear the night, a young family home, a likely heir the Gate.
 */
export function topicsFor(s: WatchState, who: string): Topic[] {
  const p = personOf(s, who);
  if (!p) return ['night', 'body'];
  const reads = keeperImpressions(s, who).map((r) => r.cue ?? r.text);
  const has = (t: string) => reads.some((r) => r.includes(t));
  const v = s.cast[who];
  const score: Record<Topic, number> = { night: 1, body: 0.8, home: 0, gate: -1 };
  if (has('hurt') || v?.limp || ageOf(p, s.minute) >= 55) score.body += 1.2;
  if (has('afraid') || has('frightened') || has('uneasy')) score.night += 1;
  if (s.notes.some((n) => n.who === who && (n.kind === 'bitten' || n.kind === 'downed'))) score.body += 0.8;
  const kids = childrenOf(s, p).filter((c) => ageOf(c, s.minute) < 6).length;
  const spouse = spouseOf(s, who);
  if (kids > 0 || spouse) score.home = 0.6 + 0.4 * kids;
  else if (WATCH_DISCOVERIES[who] && !s.talks.discovered?.includes(who)) score.home = 0.4;
  if (!s.talks.asked.includes(`${who}:home`) && score.home > 0) score.home += 0.5;
  if (gateAsk(s, who)) score.gate = 0.7 + (s.gateKeeper && s.gateKeeper !== who ? 0.3 : 0);
  return TOPICS.filter(
    (t) =>
      score[t] > 0 &&
      (t !== 'gate' || gateAsk(s, who)) &&
      !s.talks.said.some((x) => x.who === who && x.topic === t),
  ).sort((a, b) => score[b] - score[a] || TOPICS.indexOf(a) - TOPICS.indexOf(b));
}

/** Which part of their night is worth asking about, weightiest first. Nodding off never hides a trip home. */
const ASKED: readonly [NightNote['kind'], Situation][] = [
  ['downed', 'ask-down'],
  ['bitten', 'ask-hurt'],
  ['carrier', 'ask-carrier'],
  ['fled', 'ask-left'],
  ['ran', 'ask-left'],
  ['froze', 'ask-froze'],
  ['shaken', 'ask-shaken'],
  ['slept', 'ask-slept'],
  ['home', 'ask-home'],
  ['dozed', 'ask-doze'],
];

/** The situation that answers "tell me about last night", and what fills its line. */
function nightAnswer(s: WatchState, p: Person, feared: SectionId | undefined): [Situation, Slots] {
  const mine = s.notes.filter((n) => n.who === p.id);
  const home = mine.find((n) => n.kind === 'home' && n.beast);
  if (home) {
    const night = homeNight(s, p, home);
    return [night.situation === 'home-hurt' ? 'ask-home-hurt' : 'ask-home', night.slots];
  }
  const repelled = SECTION_IDS.find((section) => s.tally.heroes[section].includes(p.id));
  for (const [kind, situation] of ASKED) {
    if (kind === 'slept' && repelled) return ['ask-drove', { at: theSection(repelled) }];
    const n = mine.find((x) => x.kind === kind);
    if (!n) continue;
    const other = n.other ? { x: nameOf(s, n.other), female: s.cast[n.other]?.sex === 'female' } : {};
    return [situation, { ...(n.section ? { at: theSection(n.section) } : {}), ...other }];
  }
  return feared ? ['ask-fear', { at: theSection(feared) }] : ['ask-quiet', {}];
}

/** Holds a talk. Returns false when it cannot be held. */
export function talk(s: WatchState, who: string, topic: Topic): boolean {
  if (!canTalk(s, who) || !TOPICS.includes(topic)) return false;
  if (s.talks.said.some((x) => x.who === who && x.topic === topic)) return false;
  if (topic === 'gate' && !gateAsk(s, who)) return false;
  const p = personOf(s, who);
  if (!p) return false;
  const said = selfReport(p);
  const at = s.minute;
  let text: string;
  if (topic === 'night') {
    const fears = Object.entries(said.fearOf ?? {})
      .filter(([k, v]) => SECTION_IDS.includes(k as SectionId) && v > 0.25)
      .sort((a, b) => b[1] - a[1]);
    for (const [k, v] of fears) reportActor(s, KEEPER_ID, who, `fear@${k}`, v, TALK_WEIGHT);
    reportActor(s, KEEPER_ID, who, 'fear', said.fear, TALK_WEIGHT);
    text = quoted(ownWords(s, who, ...nightAnswer(s, p, fears[0]?.[0] as SectionId | undefined)));
  } else if (topic === 'body') {
    reportActor(s, KEEPER_ID, who, 'pain', said.pain, TALK_WEIGHT);
    reportActor(s, KEEPER_ID, who, 'fatigue', said.fatigue, TALK_WEIGHT);
    // Pain they won't own to still shows in how they stand: the one "fine" worth noticing.
    const hides = said.pain <= 0.15 && said.fatigue <= 0.5 && outwardSigns(p).pain > 0.15;
    const state: Situation =
      said.pain > 0.45
        ? 'pain'
        : said.pain > 0.15
          ? 'ache'
          : said.fatigue > 0.5
            ? 'tired'
            : hides
              ? 'hides'
              : 'fit';
    text = quoted(ownWords(s, who, state));
    if (hides) text += ` (${nameOf(s, who)} avoids putting weight on one leg.)`;
  } else if (topic === 'home') {
    text = homeWords(s, p);
    const spouse = spouseOf(s, who);
    if (spouse) reportActor(s, KEEPER_ID, who, `tie:${spouse.q.id}`, spouse.affection, TALK_WEIGHT);
    const homeEvidence = actorEvidence(s, who, 'home-talk');
    actorInput(s, 'voice.evidence-received', {
      ...homeEvidence,
      voiceId: KEEPER_ID,
      evidence: {
        kind: 'support',
        effect: 'acknowledged',
        id: homeEvidence.evidenceId,
        occurredAt: Math.round(at * 60_000),
        action: 'talk',
      },
    });
  } else {
    const c = p.traits.conscientiousness;
    reportActor(s, KEEPER_ID, who, 'trait:conscientiousness', c, TALK_WEIGHT);
    // These are authored alternatives, not a personality threshold or a forecast.
    // A recorded choice settles willingness; another choice leaves the question open.
    const answer = decide(p, [
      {
        id: `accept-gate-role:${who}`,
        action: 'accept-gate-role',
        label: 'offer to keep the Gate one day',
        duration: 1,
        effort: 0,
        advertises: { meaning: 0.2, belonging: 0.1 },
      },
      {
        id: `decline-gate-role:${who}`,
        action: 'decline-gate-role',
        label: 'decline the future Gate role',
        duration: 1,
        effort: 0,
        advertises: { autonomy: 0.2 },
      },
    ]);
    const willing = answer.chosenAction === 'accept-gate-role';
    const declined = answer.chosenAction === 'decline-gate-role';
    if (willing || declined) s.gateWilling[who] = willing;
    text = quoted(ownWords(s, who, willing ? 'gate-yes' : declined ? 'gate-no' : 'gate-wait'));
    // F-1597: say what the answer settled, outside the quotes.
    const name = s.cast[who]?.name ?? who;
    const others = Object.entries(s.gateWilling)
      .filter(([id, yes]) => yes && id !== who && s.cast[id]?.status === 'here')
      .map(([id]) => nameOf(s, id));
    text += willing
      ? others.length > 0
        ? ` ${name} said yes, and so did ${listNames(others)}. You choose one of them at an autumn fair.`
        : ` ${name} said yes. You choose who keeps the Gate next at an autumn fair.`
      : declined
        ? ` ${name} said no. You can still choose someone else at an autumn fair.`
        : ` ${name} has not answered yet.`;
  }
  if (topic === 'home' && !s.talks.discovered?.includes(who) && WATCH_DISCOVERIES[who]) {
    text += `\n${WATCH_DISCOVERIES[who]}`;
    s.talks.discovered ??= [];
    s.talks.discovered.push(who);
  }
  const chapter = personChapter(s.castChapter, SITE_CAST.watch?.[who]);
  if (topic === 'night' && chapter) text += ` ${lifeAdmission(chapter.input, 'watch').line}`;
  s.talks.left -= 1;
  s.talks.said.push({ who, topic, text });
  if (!s.talks.asked.includes(`${who}:${topic}`)) s.talks.asked.push(`${who}:${topic}`);
  return true;
}

/** Someone with no line left that is their own says nothing, and the page says so. */
const quoted = (line: string | null): string => (line ? `“${line}”` : 'No answer comes, only a shrug.');

/** Their household, in their words. */
function homeWords(s: WatchState, p: Person): string {
  const who = p.id;
  const spouse = spouseOf(s, who);
  const kids = childrenOf(s, p).filter((c) => isHere(s, c) && c.body.alive);
  const baby = kids.find((c) => ageOf(c, s.minute) < 1);
  const x = spouse ? { x: nameOf(s, spouse.q.id) } : {};
  const words = kidsOf(s, p).words;
  const own = kids.some((c) =>
    c.social.relationships.some((r) => r.otherId === who && r.roles.includes('parent')),
  );
  const situation: Situation = baby
    ? 'baby'
    : spouse && spouse.affection < 0
      ? 'cross'
      : words && !own
        ? 'ward'
        : words && s.talks.asked.length % 2 === 0
          ? 'small'
          : spouse
            ? spouse.affection > 0.5
              ? 'spouse'
              : 'cool'
            : words
              ? 'small'
              : kids.length > 0
                ? 'grown'
                : 'alone';
  return quoted(
    ownWords(
      s,
      who,
      situation,
      baby ? { x: nameOf(s, baby.id) } : { ...x, ...(words ? { kids: words } : {}) },
    ),
  );
}
