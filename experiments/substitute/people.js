import { ask } from '../kit/people/hf.js';
import { fnv1a } from '../kit/seed.js';
import { table } from './answers.js';

// Five players. Each has a gift the plan wants to use and a reason to say no.
// Standing principles live here. The sim describes the moment (energy, hearts,
// who they are sore at, what is on offer) and Human Framework decides.
export const squad = [
  { name:'Efe',  sex:'male',   gift:'long',   want:'esteem',   principles:['spent','snub'], max:3 },
  { name:'Nil',  sex:'female', gift:'vision', want:'autonomy', principles:['spent','snub'], max:3 },
  { name:'Umut', sex:'male',   gift:'shield', want:'safety',   principles:['spent'],        max:3 },
  { name:'Kaan', sex:'male',   gift:'pace',   want:'leisure',  principles:['spent'],        max:3 },
  { name:'Ela',  sex:'female', gift:'engine', want:'',         principles:['spent','foul'], max:5 },
];
export const names = squad.map(p => p.name);
export const HEARTS = 3;
const voice = [.1,.3,.6,1];           // hearts 0..3 to trust in the coach's voice
export const cost = { run:1, drop:1, dribble:1, sprint:2, foul:1, pass0:0, pass1:0, pass2:0, shoot:0, hold:0, rest:0 };

// ctx: { id, hearts, en, wanting, sore (lane they will not pass to, or -1),
//        options:[ids], far:[ids that end past halfway, for a wary player] }
// A want only bites when the thing wanted is on offer, and energy only counts
// as far as the dearest order asks, so equal moments share one answer.
const WANTS = { esteem:'shoot', autonomy:'dribble', leisure:'hold' };
export function coarse(ctx) {
  const who = squad[ctx.id], dearest = Math.max(...ctx.options.map(o => cost[o]));
  const wanting = ctx.wanting && (who.want === 'safety' ? ctx.far.length > 0 : ctx.options.includes(WANTS[who.want]));
  return { id:ctx.id, hearts:ctx.hearts, en:Math.min(ctx.en, dearest), wanting,
    sore:ctx.options.includes('pass' + ctx.sore) ? ctx.sore : -1, options:ctx.options, far:wanting ? ctx.far : [] };
}
export function briefing(given, plan) {
  const ctx = coarse(given), who = squad[ctx.id];
  const needs = {};
  if (ctx.wanting) needs[who.want] = .2;
  const wary = who.want === 'safety' && ctx.wanting;
  const options = ctx.options.map(id => {
    const violates = [], pay = {};
    if (cost[id] > ctx.en) violates.push('spent');
    if (id === 'pass' + ctx.sore) violates.push('snub');
    if (id === 'foul' && who.principles.includes('foul')) violates.push('foul');
    if (id === 'shoot') pay.esteem = .5;
    if (id === 'dribble') pay.autonomy = .5;
    if (!cost[id]) pay.leisure = .5;
    if (wary && !ctx.far.includes(id)) pay.safety = .5;
    if (id.startsWith('pass')) pay.belonging = .6;
    if (id === 'drop' && ctx.options.includes('foul')) pay.meaning = .5;
    return { id, violates, effort:id === 'hold' || id === 'rest' ? 0 : id === 'sprint' ? .5 : cost[id] ? .3 : id === 'shoot' ? .2 : .1, needs:pay };
  });
  return {
    host:'substitute', seed:fnv1a(who.name), plan, options,
    actor:{ name:who.name, actorSex:who.sex, needs, principles:who.principles,
      trust:voice[ctx.hearts], exertion:.85 - .25 * ctx.en },
  };
}

// HF's answers, memoized by moment. answers.js holds the ones build.mjs met
// (asked live, written down as given); any other moment is asked on the spot.
// check.mjs asks a sample again and compares. Nothing else supplies a verdict.
const answers = new Map();
const live = globalThis.process?.env?.SUBSTITUTE_LIVE === '1';
let fresh = 0;
export const keyOf = (ctx, plan) => {
  const c = coarse(ctx);
  return [c.id, c.hearts, c.en, +c.wanting, c.sore, c.options.join(), c.far.join(), plan].join('/');
};
export const fromKey = key => {
  const [id, hearts, en, wanting, sore, options, far, plan] = key.split('/');
  return { ctx:{ id:+id, hearts:+hearts, en:+en, wanting:wanting === '1', sore:+sore, options:options.split(','), far:far ? far.split(',') : [] }, plan };
};
export const pack = r => [r.action, r.verdict, r.reason].join('|');
export function answer(ctx, plan) {
  const key = keyOf(ctx, plan);
  let reply = answers.get(key);
  if (!reply) {
    const kept = live ? '' : table[key];
    if (kept) { const [action, verdict, reason] = kept.split('|'); reply = { action, verdict, reason }; }
    else { fresh++; const { action, verdict, reason } = ask(briefing(ctx, plan)); reply = { action, verdict, reason }; }
    answers.set(key, Object.freeze(reply));
  }
  return reply;
}
export const asked = () => answers.size;
export const askedLive = () => fresh;
export const memo = answers;      // checks and build.mjs read it; nothing writes it but answer()
