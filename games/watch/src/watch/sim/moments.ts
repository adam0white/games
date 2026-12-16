/**
 * Moments (spec §4) and the Keeper's reads (G3-2).
 *
 * Scope. A moment is a card on the lit stretch only, at most three a night, one at a time: a watcher wavering
 * (their true choice right now would take them off the wall), a watcher whose family is threatened (they have
 * taken on the duty of going home), or a watcher down in the open. The card stays open for `MOMENT_WINDOW` sim
 * minutes; doing nothing is legal and the person decides alone. Choices: let go, urge (a stronger one-shot
 * suggestion to hold), the bell (a command on that watcher), send someone else to the post, name a carrier.
 *
 * Every read the player sees goes through the Keeper's impression (HF `predictAs`, `previewCommandAs`), not the
 * truth: "likely", "won't", "you can't tell", with how sure he is. A hidden trait makes a read wrong; the dawn
 * page shows what actually happened.
 */

import {
  type Affordance,
  actorSigns,
  interruptActor,
  type Person,
  previewChoice,
  type Suggestion,
  type SuggestionResolution,
} from './actor.ts';
import { answerReason } from './actor-world.ts';
import { type PostId, postSection, type SectionId, theSection, type WatcherId } from './config.ts';
import { alert, fearAt, litSection, PRESS_STRENGTH, presentIds, ringBell } from './night.ts';
import { beginMomentRecord } from './night-records.ts';
import {
  familyWords,
  isPost,
  KEEPER_ID,
  nameOf,
  personOf,
  their,
  them,
  villager,
  WatchWorld,
} from './people.ts';
import { installActorViews, type Press, type WatchState } from './state.ts';

/** Sim minutes a card stays open. */
export const MOMENT_WINDOW = 3;
export const MOMENTS_PER_NIGHT = 3;
/** A one-shot ask (urge, send, carry) lasts this long. */
const ASK_MIN = 60;

export type MomentKind = 'waver' | 'family' | 'downed';

export interface MomentOption {
  id: string;
  label: string;
  /** The Keeper's read of how it would go, in words. */
  read?: string;
}

export interface Moment {
  id: number;
  kind: MomentKind;
  who: WatcherId;
  section: SectionId;
  opened: number;
  until: number;
  text: string;
  options: MomentOption[];
  /** The post a 'urge' answer asks them back to (set when the card catches them already leaving). */
  post?: PostId;
}

export interface Read {
  /** 'likely' | 'unsure' | 'won't' | 'can't tell'. */
  word: 'likely' | 'grudging' | 'unsure' | "won't" | "can't tell";
  /** How sure the Keeper is, 0..1. */
  confidence: number;
  /** A short why in the person's voice, when the read is not 'likely'. */
  why?: string;
}

function offersFor(s: WatchState, who: WatcherId, expect = false): Affordance[] {
  const p = personOf(s, who);
  return p ? new WatchWorld(s, expect).affordancesFor(p) : [];
}

function toRead(res: SuggestionResolution, confidence: number): Read {
  if (confidence < 0.2) return { word: "can't tell", confidence };
  if (res.verdict === 'assented') return { word: 'likely', confidence };
  // Complied: does it, but would rather not (and it costs them some autonomy).
  if (res.verdict === 'complied' || res.verdict === 'commanded') return { word: 'grudging', confidence };
  const why = answerReason(res);
  if (res.verdict === 'deferred' || res.verdict === 'modified')
    return { word: 'unsure', confidence, ...(why ? { why } : {}) };
  return { word: "won't", confidence, ...(why ? { why } : {}) };
}

/** The Keeper's read of how a watcher would take a posting (dusk card). Pure. */
export function readPosting(
  s: WatchState,
  who: WatcherId,
  post: PostId,
  press: Press = 'ask',
  vacating?: WatcherId,
): Read {
  const p = personOf(s, who);
  if (!p) return { word: "can't tell", confidence: 0 };
  const sug: Suggestion = {
    voiceId: KEEPER_ID,
    affordanceId: `post:${post}`,
    strength: PRESS_STRENGTH[press],
    appeal: 'duty',
  };
  if (press === 'insist') sug.insist = true;
  // At dusk the post is offered as it will be at nightfall (free of others), so read against a copy of the
  // places with the watcher already standing there.
  // At dusk the Keeper reads the night ahead: the scout's warned stretch as dangerous already, and a post as free
  // when whoever stands there now is posted elsewhere (they will move at nightfall).
  // At night, `vacating` is the watcher the Keeper is letting go from that post: read it as free.
  let view = s;
  if (s.phase === 'dusk' || vacating) {
    const place = { ...s.place };
    for (const [id, pl] of Object.entries(place))
      if (id !== who && pl === post && (id === vacating || (s.phase === 'dusk' && s.posts[id] !== post)))
        place[id] = 'village';
    view = installActorViews({ ...s, place });
  }
  const offers = offersFor(view, who, s.phase === 'dusk');
  if (!offers.some((a) => a.id === `post:${post}`))
    // Only a person who is there is named as the reason. For any other the Keeper has no reading.
    return Object.entries(view.place).some(([id, pl]) => id !== who && pl === post)
      ? { word: 'unsure', confidence: 1, why: 'someone else stands there now' }
      : { word: "can't tell", confidence: 1 };
  const { resolution, confidence } = previewChoice(view, p.id, offers, sug);
  return resolution ? toRead(resolution, confidence) : { word: "can't tell", confidence: 0 };
}

/** A guess from the Keeper's observed past requests, never a forecast from private state. */
export function readBell(
  s: WatchState,
  who: WatcherId,
): { name: string; evidence: 'held' | 'declined' | 'none' } {
  const last = (s.nightRecords ?? []).findLast(
    (r) => r.by === who && r.kind === 'hold' && (r.answer === 'begun' || r.answer === 'refused'),
  );
  return {
    name: nameOf(s, who),
    evidence: last?.answer === 'begun' ? 'held' : last?.answer === 'refused' ? 'declined' : 'none',
  };
}

const NEED_REASONS: Record<string, [told: string, guessed: string]> = {
  food: ['needed to eat first', 'needs to eat first'],
  water: ['needed to drink first', 'needs to drink first'],
  sleep: ['needed to sleep', 'needs to sleep'],
  rest: ['needed to rest', 'needs to rest'],
  safety: ['wanted to get to safety', 'wants to get to safety'],
  belonging: ['wanted to be near the others', 'wants to be near the others'],
  autonomy: ['wanted to decide alone', 'wants to decide alone'],
  esteem: ['wanted to be respected for the choice', 'wants to be respected for the choice'],
  competence: ['wanted to do what suits {their} skill', 'wants to do what suits {their} skill'],
  leisure: ['wanted some time without work', 'wants some time without work'],
  meaning: ['thought something else mattered more', 'thinks something else matters more'],
};
const CURIOSITY_REASONS: Record<string, [told: string, guessed: string]> = {
  unknown: [
    'wanted to try something {they} had done less often',
    'wants to try something {they} has done less often',
  ],
  progress: ['was learning something and wanted to go on', 'is learning something and wants to go on'],
  vary: [
    'had done the same thing for a long time and wanted a change',
    'has done the same thing for a long time and wants a change',
  ],
};
const PLAIN_REASONS: Record<string, [told: string, guessed: string]> = {
  asleep: ['was asleep', 'is asleep'],
  downed: ['could not get up', 'cannot get up'],
  break: ['was too upset to do anything', 'is too upset to do anything'],
  'not-sleepy': ['was not sleepy enough', 'is not sleepy enough'],
  capacity: ['was too badly hurt or tired for it', 'is too badly hurt or tired for it'],
  distrust: ['did not trust you enough', 'does not trust you enough'],
  busy: ['was busy with something else', 'is busy with something else'],
  norm: ['thought it would be wrong', 'thinks it would be wrong'],
  rule: ['thought it would be wrong', 'thinks it would be wrong'],
  duty: ['had another duty', 'has another duty'],
  commitment: ['had promised to do something else', 'has promised to do something else'],
  goal: ['had something else to finish', 'has something else to finish'],
  pursuit: ['had something else to finish', 'has something else to finish'],
  inertia: ['was in the middle of something else', 'is in the middle of something else'],
  effort: ['wanted to do something easier', 'wants to do something easier'],
  memory: ['had bad memories of it', 'has bad memories of it'],
  fear: ['thought it was too dangerous', 'thinks it is too dangerous'],
  risk: ['thought it was too dangerous', 'thinks it is too dangerous'],
  command: ['was following an order', 'is following an order'],
  commanded: ['was following an order', 'is following an order'],
  skill: ['did not know how to do it', 'does not know how to do it'],
  voice: ['was doing what someone else had asked', 'is doing what someone else asked'],
};

/**
 * The reason the simulation recorded for an answer, in words: `told` after it was given, else the Keeper's guess
 * before he asks. When the simulation recorded none, it says so and makes none up.
 */
export function requestReason(s: WatchState, who: WatcherId, code: string | undefined, told = true): string {
  const name = nameOf(s, who);
  const They = s.cast[who]?.sex === 'female' ? 'She' : 'He';
  const unknown = told ? `${They} gave no reason.` : `You cannot tell why.`;
  if (!code) return unknown;
  if (code === 'someone else stands there now') return 'Someone else stands there now.';
  const [kind = '', detail = ''] = code.split(/:(.*)/);
  if (kind === 'unavailable')
    return told ? 'There was no free place for that.' : `${name} cannot do that now.`;
  if (kind === 'commitment') {
    const label = personOf(s, who)?.agenda.commitments.find((c) => c.id === detail)?.label;
    if (label) return `${They} ${told ? 'had' : 'has'} to ${label}.`;
  }
  if (kind === 'emotion')
    return /^(fear|distress)/.test(detail)
      ? `${They} ${told ? 'was' : 'is'} too afraid.`
      : `${They} ${told ? 'was' : 'is'} too upset.`;
  if (kind === 'norm' && detail === 'keep-watch')
    return `${They} ${told ? 'wanted' : 'wants'} to keep the watch.`;
  if (kind === 'norm' && detail === 'help-neighbor')
    return `${They} ${told ? 'wanted' : 'wants'} to help someone who ${told ? 'was' : 'is'} hurt.`;
  if (kind === 'social') {
    const other = detail.replace(/^partner:/, '');
    if (s.cast[other]) return `${They} ${told ? 'wanted' : 'wants'} to be with ${nameOf(s, other)}.`;
    if (other === 'group') return `${They} ${told ? 'wanted' : 'wants'} company.`;
  }
  const said = (
    kind === 'need'
      ? (NEED_REASONS[detail] ?? ['needed something else first', 'needs something else first'])
      : kind === 'curiosity'
        ? (CURIOSITY_REASONS[detail] ?? CURIOSITY_REASONS.unknown)
        : PLAIN_REASONS[kind]
  )?.[told ? 0 : 1];
  if (!said) return unknown;
  return `${They} ${said
    .replace('{they}', They.toLowerCase())
    .replace('{them}', them(s, who))
    .replace('{their}', their(s, who))}.`;
}

/** What someone did in place of the thing asked, after their name: "went down to the hall". */
export function insteadWords(s: WatchState, who: WatcherId, chosen: string | undefined): string | null {
  const [act = '', at = ''] = (chosen ?? '').split(/:(.*)/);
  switch (act) {
    case 'post':
      return `went to ${theSection(postSection(at as PostId))}`;
    case 'flee':
      return 'went down to the hall';
    case 'sleep':
    case 'dusk-rest':
      return 'went home to sleep';
    case 'go-home':
      return `went home to ${familyWords(s, who) ?? `${their(s, who)} house`}`;
    case 'carry':
      return `went to carry ${nameOf(s, at)} to the hall`;
    default:
      return null;
  }
}

/** The Keeper's reading of how someone would answer, with what he takes to be their reason. */
export function readWords(s: WatchState, who: WatcherId, r: Read): string {
  if (r.why === 'someone else stands there now') return 'Someone else stands there now.';
  const name = nameOf(s, who);
  const sure = r.confidence > 0.6 ? 2 : r.confidence > 0.35 ? 1 : 0;
  const why = r.why ? ` ${requestReason(s, who, r.why, false)}` : '';
  switch (r.word) {
    case 'likely':
      return sure ? `${name} will probably agree.` : `${name} might agree.`;
    case 'grudging':
      return `${name} ${['may', 'will probably', 'will'][sure]} agree unwillingly.`;
    case 'unsure':
      return `${name} might agree.${why}`;
    case "won't":
      return `${name} ${['may', 'will probably', 'will'][sure]} not agree.${why}`;
    default:
      return 'You cannot tell.';
  }
}

export function bellWords(b: ReturnType<typeof readBell>): string {
  if (b.evidence === 'held') return `${b.name} held the wall when asked before, and may stay again.`;
  if (b.evidence === 'declined') return `${b.name} declined when asked to hold before, and may not stay.`;
  return `You cannot tell whether ${b.name} would stay.`;
}

/** The Keeper reads the watchers in the light for a waver this often, in minutes. */
const WAVER_LOOK = 5;

/** Whether a watcher's true choice right now would take them off the wall, and why (the waver trigger). Pure. */
function wavering(s: WatchState, who: WatcherId): 'fear' | 'tired' | null {
  const p = personOf(s, who);
  const pl = s.place[who];
  if (
    !p ||
    !isPost(pl) ||
    p.body.downed ||
    !['hold-post', 'sit', 'doze', 'eat'].includes(p.activity?.action ?? '')
  )
    return null;
  const sug: Suggestion = {
    voiceId: KEEPER_ID,
    affordanceId: `post:${pl}`,
    strength: PRESS_STRENGTH[s.press[who] ?? 'ask'],
  };
  const { record: res } = previewChoice(s, p.id, offersFor(s, who), sug, p.id);
  if (!res) return null;
  const away = res.suggestion?.insteadAffordanceId ?? res.chosenAffordanceId ?? '';
  if (away === 'sleep') return 'tired';
  if (fearAt(p, postSection(pl)) < 0.25) return null;
  return res.suggestion?.verdict === 'refused' || ['flee', 'run-off', 'go-home'].includes(away)
    ? 'fear'
    : null;
}

function carded(s: WatchState, kind: MomentKind, who: WatcherId): boolean {
  return s.momentLog.some((m) => m.kind === kind && m.who === who);
}

function open(s: WatchState, m: Omit<Moment, 'id' | 'opened' | 'until'>): void {
  const moment: Moment = { ...m, id: s.nextMomentId++, opened: s.minute, until: s.minute + MOMENT_WINDOW };
  s.moment = moment;
  s.momentLog.push({ kind: m.kind, who: m.who, minute: s.minute, choice: null });
  s.slowUntil = Math.max(s.slowUntil, moment.until);
}

/** Whether the Keeper was already asked tonight about this watcher leaving the wall. It is asked once. */
const askedToStay = (s: WatchState, who: WatcherId): boolean =>
  carded(s, 'waver', who) || carded(s, 'family', who);

/** Opens a card if one is due (called each night minute after the people have lived it). */
export function checkMoments(s: WatchState): void {
  if (s.moment && s.minute >= s.moment.until) s.moment = null;
  if (s.moment || s.momentLog.length >= MOMENTS_PER_NIGHT) return;
  const lit = litSection(s);
  if (!lit) return;
  const here = presentIds(s).filter((id) => {
    const pl = s.place[id];
    return isPost(pl) && postSection(pl) === lit;
  });
  // Downed first, then family, then a waver.
  for (const who of here) {
    const p = personOf(s, who);
    if (!p?.body.downed || s.carried[who] || carded(s, 'downed', who)) continue;
    const name = nameOf(s, who);
    const options: MomentOption[] = [];
    const helpers = presentIds(s).filter((id) => {
      const q = personOf(s, id);
      const pl = s.place[id];
      return (
        id !== who && q && !q.body.downed && isPost(pl) && Math.abs(sectionGap(postSection(pl), lit)) <= 1
      );
    });
    for (const id of helpers.slice(0, 3)) {
      const q = personOf(s, id);
      if (!q) continue;
      const { resolution, confidence } = previewChoice(s, q.id, offersFor(s, id), {
        voiceId: KEEPER_ID,
        affordanceId: `carry:${who}`,
        strength: 0.85,
      });
      options.push({
        id: `carry:${id}`,
        label: `${nameOf(s, id)}, carry ${name}`,
        read: readWords(
          s,
          id,
          resolution ? toRead(resolution, confidence) : { word: "can't tell", confidence: 0 },
        ),
      });
    }
    options.push({ id: 'leave', label: `Leave ${name} for now` });
    open(s, { kind: 'downed', who, section: lit, text: `${name} is hurt and cannot stand.`, options });
    return;
  }
  for (const who of here) {
    const p = personOf(s, who);
    const family = familyWords(s, who);
    const name = nameOf(s, who);
    if (!p || family === null || askedToStay(s, who)) continue;
    const duty = p.agenda.commitments.some(
      (c) =>
        c.status === 'pending' && c.actions.includes('go-home') && c.until > Math.round(s.minute * 60_000),
    );
    if (!duty) continue;
    const pl = s.place[who];
    const options: MomentOption[] = [{ id: 'let', label: `Let ${name} go to ${family}` }];
    const sub =
      // Someone not posted tonight and still in the village, never one who has just left the wall.
      presentIds(s).find(
        (id) => id !== who && s.place[id] === 'village' && !s.posts[id] && !personOf(s, id)?.body.downed,
      ) ??
      presentIds(s).find((id) => {
        const q = s.place[id];
        return id !== who && isPost(q) && postSection(q) !== lit;
      });
    if (sub && isPost(pl)) {
      const q = personOf(s, sub);
      const r = q ? readPosting(s, sub, pl, 'urge', who) : { word: "can't tell" as const, confidence: 0 };
      options.push({
        id: `send:${sub}`,
        label: `Let ${them(s, who)} go; send ${nameOf(s, sub)}${s.place[sub] === 'village' ? ' from the village' : ''} to the post`,
        read: readWords(s, sub, r),
      });
    }
    if (!s.rope.snapped)
      options.push({ id: 'bell', label: `Ring and call ${name} by name`, read: bellWords(readBell(s, who)) });
    open(s, {
      kind: 'family',
      who,
      section: lit,
      text: `${name} hears them near ${family}.`,
      options,
    });
    return;
  }
  // Each reading asks what a person would do now, against their whole memory, and people decide about twice an hour.
  // Someone who leaves between two readings is still caught by `catchLeaving`.
  if ((s.minute - s.nightStart) % WAVER_LOOK !== 0) return;
  for (const who of here) {
    const why = askedToStay(s, who) ? null : wavering(s, who);
    if (!why) continue;
    const name = nameOf(s, who);
    // Urging is a word, not the bell: read it like a posting pressed harder, so it shows a read as the bell does
    // (2026-10-19 level-up: every option that asks something of a person says how it would likely go).
    const stand = s.place[who];
    const options: MomentOption[] = [
      { id: 'let', label: `Let ${name} go` },
      {
        id: 'urge',
        label: `Urge ${name} to hold`,
        ...(isPost(stand) ? { read: readWords(s, who, readPosting(s, who, stand, 'urge')) } : {}),
      },
    ];
    if (!s.rope.snapped)
      options.push({ id: 'bell', label: `Ring and call ${name} by name`, read: bellWords(readBell(s, who)) });
    open(s, {
      kind: 'waver',
      who,
      section: lit,
      text:
        why === 'tired'
          ? `${name} can barely keep ${villager(s, who).sex === 'female' ? 'her' : 'his'} eyes open.`
          : `You think ${name} may leave the post.`,
      options,
    });
    return;
  }
}

/** What the lantern shows of them as they go: the Keeper sees this much of why, and no more. */
export function looksAs(p: Person | undefined): string {
  if (!p) return '';
  const o = actorSigns(p);
  const seen = [
    o.pain > 0.3 ? 'hurt' : '',
    o.fear > 0.35 ? 'afraid' : '',
    o.fatigue > 0.5 ? 'tired' : '',
  ].filter(Boolean);
  const they = p.life.sex === 'female' ? 'She' : 'He';
  return seen.length > 0
    ? ` ${they} looks ${seen.join(' and ')}.`
    : ` Nothing in ${p.life.sex === 'female' ? 'her' : 'his'} face says why. You can ask at dawn.`;
}

/**
 * A watcher on the lit stretch has just started to leave it (flee, go home, sleep, run): the Keeper sees them go
 * and gets one card to call them back. Their next decision may not come in time to see it coming, so this catches
 * the act itself. Counts against the night's cards and the person's one card about leaving.
 */
export function catchLeaving(s: WatchState, who: WatcherId, action: string, section: SectionId): void {
  if (s.moment || s.momentLog.length >= MOMENTS_PER_NIGHT || askedToStay(s, who)) return;
  const name = nameOf(s, who);
  // Back to the wall they are leaving, if a place there is free: they may have stood somewhere else than you asked.
  const free = (p: PostId) => !presentIds(s).some((id) => id !== who && s.place[id] === p);
  const sent = s.posts[who];
  const post =
    sent && postSection(sent) === section && free(sent)
      ? sent
      : s.openPosts.find((p) => postSection(p) === section && free(p));
  // The act is under way when the card opens: say so, so the card does not read as a warning that came late.
  const from = section === 'gate' ? 'the Gate' : `the ${section} wall`;
  const where =
    action === 'sleep' || action === 'go-home'
      ? `is climbing down from ${from}, going home`
      : action === 'run-off'
        ? `has broken from ${from} and is running`
        : `is climbing down from ${from}, heading for the hall`;
  open(s, {
    kind: 'waver',
    who,
    section,
    text: `${name} ${where}.${looksAs(personOf(s, who))}`,
    options: [
      { id: 'let', label: `Let ${name} go` },
      {
        id: 'urge',
        label: `Call ${them(s, who)} back to the wall`,
        ...(post ? { read: readWords(s, who, readPosting(s, who, post, 'urge')) } : {}),
      },
    ],
    ...(post ? { post } : {}),
  });
}

function sectionGap(a: SectionId, b: SectionId): number {
  const order: SectionId[] = ['west', 'gate', 'mill', 'east'];
  return order.indexOf(a) - order.indexOf(b);
}

export function ask(
  s: WatchState,
  who: WatcherId,
  affordanceId: string,
  context?: Parameters<typeof beginMomentRecord>[3],
): void {
  s.asks[who] = {
    sug: { voiceId: KEEPER_ID, affordanceId, strength: 0.85, appeal: 'duty', since: s.minute },
    until: s.minute + ASK_MIN,
  };
  if (context) beginMomentRecord(s, who, affordanceId, context);
  const p = personOf(s, who);
  if (p) interruptActor(s, p.id, 'The Keeper makes a new request.');
}

/** The Keeper answers the open card. Returns false when there is no such card or choice. */
export function answerMoment(s: WatchState, id: number, choice: string): boolean {
  const m = s.moment;
  if (
    s.phase !== 'night' ||
    !m ||
    m.id !== id ||
    (choice !== 'silence' && !m.options.some((o) => o.id === choice))
  )
    return false;
  const who = m.who;
  const pl = s.place[who];
  if (choice === 'urge') {
    const post = isPost(pl) ? pl : m.post;
    const name = nameOf(s, who);
    if (post) {
      ask(s, who, `post:${post}`, {
        kind: isPost(pl) ? 'hold' : 'callback',
        who,
        section: postSection(post),
      });
      const at = theSection(postSection(post));
      const said = isPost(pl) ? `You urge ${name} to hold ${at}.` : `You call ${name} back to ${at}.`;
      const text = `${said} ${name} has not answered yet.`;
      alert(s, { section: m.section, kind: 'person', who, slowed: false, text });
    } else
      alert(s, {
        section: m.section,
        kind: 'person',
        who,
        slowed: false,
        text: `${name} has no post to go back to, so your words change nothing.`,
      });
  } else if (choice === 'silence') {
    alert(s, {
      section: m.section,
      kind: 'person',
      who,
      slowed: false,
      text: `You said nothing. ${nameOf(s, who)} continues without your advice.`,
    });
  } else if (choice === 'bell') {
    if (!ringBell(s, who)) return false;
  } else if (choice === 'let') {
    const post = s.posts[who];
    if (post) s.letGo[who] = post;
    s.posts[who] = null;
  } else if (choice.startsWith('send:') && isPost(pl)) {
    const sub = choice.slice(5);
    const post = s.posts[who];
    if (post) s.letGo[who] = post;
    s.posts[who] = null;
    ask(s, sub, `post:${pl}`, { kind: 'cover', who, section: postSection(pl) });
    alert(s, {
      section: postSection(pl),
      kind: 'person',
      who: sub,
      slowed: false,
      text: `You ask ${nameOf(s, sub)} to cover ${theSection(postSection(pl))}. No answer yet.`,
    });
  } else if (choice.startsWith('carry:')) {
    const by = choice.slice(6);
    ask(s, by, `carry:${who}`, { kind: 'carry', who, section: m.section });
    alert(s, {
      section: m.section,
      kind: 'person',
      who: by,
      slowed: false,
      text: `You ask ${nameOf(s, by)} to carry ${nameOf(s, who)} to the hall. No answer yet.`,
    });
  }
  const log = s.momentLog.at(-1);
  if (log) log.choice = choice;
  s.moment = null;
  return true;
}
