import { ask } from '../kit/people/hf.js';
import { fnv1a } from '../kit/seed.js';
import { TABLE } from './v3-answers.js';
// The five, and what Human Framework answers when one of them is asked for something.
// own: the one reason that is his or hers alone. All five also stop at no hearts (trust). Out of stamina is no question: since rules 6 the order is not on offer (cannot() in v3.js), and 'spent' only keeps a dearer order out of the answer.
export const squad = [
  { name:'Efe',  sex:'male',   gift:'long',   own:'greedy', max:2 },
  { name:'Nil',  sex:'female', gift:'vision', own:'snub',   max:2 },
  { name:'Umut', sex:'male',   gift:'shield', own:'safety', max:2 },
  { name:'Kaan', sex:'male',   gift:'pace',   own:'again',  max:2 },
  { name:'Ela',  sex:'female', gift:'engine', own:'alone',  max:4 },
];
export const HEARTS = 3;
export const cost = { move:1, dribble:1, tackle:1, sprint:2, shoot:0, hold:0, passA:0, passB:0 };
const voice = [.1,.3,.6,1];
// ctx: { id, hearts, en, wary (Umut, asked past halfway without the hearts for it), no:[the principle each option breaks, or ''], options:[kinds] }
// passA and passB are the passes on offer in slot order, so the table does not depend on who stands where.
const keyOf = (c, plan) => [c.id, c.hearts, Math.min(c.en, Math.max(...c.options.map(o => cost[o]))), +c.wary, c.no.join(), c.options.join(), plan].join('/');
export function live(ctx, plan) {
  const who = squad[ctx.id], en = Math.min(ctx.en, Math.max(...ctx.options.map(o => cost[o])));
  const options = ctx.options.map((id, n) => {
    const violates = [], needs = {};
    if (cost[id] > en) violates.push('spent');
    if (cost[id] && !ctx.hearts) violates.push('trust');
    if (ctx.no[n]) violates.push(ctx.no[n]);
    if (id === 'shoot') needs.esteem = .5;
    if (id === 'dribble') needs.autonomy = .5;
    if (!cost[id]) needs.leisure = .5;
    if (ctx.wary && id !== plan) needs.safety = .5;
    if (id.startsWith('pass')) needs.belonging = .6;
    return { id, violates, effort:id === 'hold' ? 0 : id === 'sprint' ? .5 : cost[id] ? .3 : id === 'shoot' ? .2 : .1, needs };
  });
  const { action, verdict, reason } = ask({ host:'substitute', seed:fnv1a(who.name), plan, options,
    actor:{ name:who.name, actorSex:who.sex, needs:ctx.wary ? { safety:.2 } : {}, principles:['spent', 'trust', who.own], trust:voice[ctx.hearts], exertion:.85 - .25 * en } });
  return { action, verdict, reason };
}
// Every question version 3 can ask, in the order of the table.
export function* questions() {
  const masks = (id, options) => {
    const pass = options.map(o => o.startsWith('pass')), run = options.map(o => cost[o] > 0), some = options.map(() => '');
    if (id === 0) return pass.includes(true) ? [some, pass.map(p => p ? 'greedy' : '')] : [some];
    if (id === 3) return options.length > 1 ? [some, options.map(o => o === 'hold' ? '' : 'again')] : [some];
    if (id !== 1 && id !== 4) return [some];
    let out = [[]];
    options.forEach((o, n) => { const no = id === 1 ? pass[n] && 'snub' : (pass[n] || run[n]) && 'alone'; out = out.flatMap(m => no ? [[...m, ''], [...m, no]] : [[...m, '']]); });
    return id === 1 ? out.filter(m => m.filter(Boolean).length < 2) : out;
  };
  const sets = id => {
    const out = [['hold'], ['move','hold'], ['tackle','hold']];
    if (id === 3) out.push(['sprint','hold']);
    for (const p of [[], ['passA'], ['passA','passB']]) for (const s of [[], ['shoot']]) for (const r of id === 3 ? [[], ['dribble'], ['sprint','dribble']] : [[], ['dribble']]) if (p.length + s.length + r.length) out.push([...p, ...s, ...r, 'hold']);
    return out;
  };
  for (let id = 0; id < 5; id++) for (const options of sets(id)) for (const no of masks(id, options)) for (const plan of options)
    for (let hearts = 0; hearts <= HEARTS; hearts++) for (let en = cost[plan]; en <= Math.max(...options.map(o => cost[o])); en++)
      for (const wary of id === 2 && hearts < 2 && cost[plan] ? [false, true] : [false]) yield { ctx:{ id, hearts, en, wary, no, options }, plan };
}
// The answers as one letter a question: a word of CODES, 'what he does' then the reason when it is not what was asked.
export const ACTS = ['hold','move','tackle','sprint','dribble','shoot','passA','passB'];
export const REASONS = ['', 'spent','trust','greedy','snub','safety','again','alone'];
export const letter = (action, plan, reason) => {
  const a = ACTS.indexOf(action), r = REASONS.indexOf(action === plan ? '' : reason.split(':')[1]);
  if (a < 0 || r < 0) throw Error('No word for ' + action + ' ' + reason);
  return String.fromCharCode(48 + a * 8 + r);
};
const known = new Map();
{ let n = 0; if (TABLE) for (const { ctx, plan } of questions()) known.set(keyOf(ctx, plan), TABLE.charCodeAt(n++) - 48); }
export const table = { size:known.size, misses:0 };
// { action, cause }: cause is '' when he does what was asked.
export function answer(ctx, plan) {
  const key = keyOf(ctx, plan);
  let c = known.get(key);
  if (c === undefined) { table.misses++; const r = live(ctx, plan); known.set(key, c = letter(r.action, plan, r.reason).charCodeAt(0) - 48); }
  return { action:ACTS[c >> 3], cause:REASONS[c & 7] };
}
