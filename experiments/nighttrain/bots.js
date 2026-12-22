import { mulberry32, fnv1a } from '../kit/seed.js';
import { JOBS, SKILL, PRICE, BONUS, RAILS, site, open, danger, reply, trust } from './sim.js';

// Policies for the game gate. `careful` plays like a person who reads the
// answers: it asks, accepts a no, promises only what it can keep and never
// pushes until the last night. `driver` has the same eye for the works and
// ignores the people. The rest are cheap habits that should not be enough.
export const BOTS = ['careless', 'rota', 'driver', 'appease', 'breaker', 'careful'];

function project(s) {
  return { left: s.works.map(w => Math.max(0, w.need - w.done)), shored: s.works.map(w => w.shored), rails: s.rails };
}
// Sites are fixed at dusk, so a plan may not count on work finished tonight.
function target(s, p, job) {
  const w = site(s, job);
  if (w < 0) return w;
  if (job === 'shore') return p.shored[w] ? -1 : w;
  return p.left[w] > 0 ? w : -1;
}
function worth(s, p, i, job, heed) {
  if (job === 'camp') return .1;
  if (heed && danger(s, job)) return -5;
  const skill = SKILL[i] === job ? 1 : 0;
  if (job === 'haul') {
    const track = s.works.reduce((sum, w, j) => sum + (w.kind === 'plain' ? p.left[j] : 0), 0);
    const short = Math.min(track, 6) - p.rails;
    return short > 0 ? Math.min(RAILS - 1 + skill * 2, short + 2) * .8 : track > p.rails ? .6 + skill : -1;
  }
  const w = target(s, p, job);
  if (w < 0) return -5;
  if (job === 'shore') return 2.6;
  const out = Math.min(2 + skill, p.left[w], job === 'track' ? p.rails : 99);
  return out <= 0 ? -1 : out * (job === 'track' ? 1 : 1.15) + skill * .2;
}
function commit(s, p, i, job) {
  const skill = SKILL[i] === job ? 1 : 0, w = target(s, p, job);
  if (job === 'haul') p.rails += RAILS - 1 + skill * 2;
  else if (job === 'shore' && w >= 0) p.shored[w] = true;
  else if (w >= 0) {
    const out = Math.min(2 + skill, p.left[w], job === 'track' ? p.rails : 99);
    p.left[w] -= out; if (job === 'track') p.rails -= out;
  }
}
const ranked = (s, p, i, heed) => JOBS.map(job => [worth(s, p, i, job, heed), job]).sort((a, b) => b[0] - a[0]);

export function choose(s, bot = 'careful') {
  const last = s.night === s.nights - 1;
  const rand = mulberry32(fnv1a(`bot:${bot}:${s.setup.seed}:${s.night}`));
  const p = project(s), buy = [], settle = [];
  let coin = s.coin, view = s;
  const shadow = () => { if (view === s) view = structuredClone(s); return view; };
  if (bot === 'careless') {
    const jobs = JOBS.filter(job => job === 'camp' || open(s, job));
    return { orders: s.crews.map(() => ({ job: jobs[Math.floor(rand() * jobs.length)] })) };
  }
  const heed = bot === 'careful';
  if (heed) {
    s.crews.forEach((c, i) => { if (c.owed === 'pay' && coin >= PRICE.settle) { coin -= PRICE.settle; settle.push(i); shadow().crews[i].owed = ''; } });
    const wet = s.sky[s.night] === 'rain' || s.sky.slice(s.night, s.night + 3).filter(k => k === 'rain').length > 1;
    const span = s.works.reduce((sum, w) => sum + (w.kind === 'bridge' ? Math.max(0, w.need - w.done) : 0), 0);
    if (!s.lamps && wet && span >= 4 && coin >= PRICE.lamps + 2) { coin -= PRICE.lamps; buy.push('lamps'); shadow().lamps = true; }
  }
  let pledged = 0;
  const reserve = () => (view.crews.reduce((sum, c) => sum + c.pay, 0) + pledged) * BONUS;
  const orders = [];
  // The specialist with the most at stake picks first.
  const turn = [0, 1, 2, 3].sort((a, b) => ranked(view, p, b, heed)[0][0] - ranked(view, p, a, heed)[0][0]);
  for (const i of turn) {
    const c = view.crews[i], list = ranked(view, p, i, heed);
    let order = { job: list[0][1] };
    if (bot === 'rota') order = { job: open(view, SKILL[i]) ? SKILL[i] : open(view, 'track') ? 'track' : list[0][1] };
    else if (bot === 'driver') order = { job: list[0][1] === 'camp' ? 'camp' : list[0][1], insist: list[0][1] !== 'camp' };
    else if (bot === 'appease' || bot === 'breaker') {
      const r = reply(view, i, order);
      if (order.job !== 'camp' && r.verdict !== 'assented') {
        const sweet = bot === 'appease' ? ['pay', 'rest'] : ['rest', 'pay'];
        const kind = sweet.find(promise => reply(view, i, { ...order, promise }).verdict === 'assented');
        if (kind) order.promise = kind; else if (bot === 'breaker') order.insist = true;
      } else if (bot === 'breaker' && order.job !== 'camp') order.insist = true;
    } else {
      // Careful: a promised rest is given. Otherwise ask for the best work
      // that gets a yes; then a promise it can keep; then take their answer.
      if (c.rest && !last) order = { job: 'camp' };
      else {
        const wants = list.filter(([v, job]) => v > .3 && job !== 'camp');
        let pick = wants.find(([v, job]) => v >= wants[0][0] - 1.2 && reply(view, i, { job }).verdict === 'assented');
        if (pick) order = { job: pick[1] };
        else if (wants.length) {
          const job = wants[0][1], r = reply(view, i, { job });
          const can = promise => reply(view, i, { job, promise }).verdict === 'assented';
          if (r.action !== 'camp' && r.action !== job && worth(view, p, i, r.action, true) > 0) order = { job: r.action };
          else if (last && reply(view, i, { job, insist: true }).verdict === 'complied') order = { job, insist: true };
          else if (wants[0][0] >= 2 && coin - reserve() >= BONUS && can('pay')) { order = { job, promise: 'pay' }; pledged++; }
          else if (wants[0][0] >= 2 && !danger(view, job) && can('rest')) order = { job, promise: 'rest' };
          else order = { job: 'camp' };
        } else order = { job: 'camp' };
      }
    }
    orders[i] = order;
    commit(view, p, i, order.job);
  }
  // Rails: buy when tonight's platelayers would stand idle.
  const laying = orders.filter(o => o.job === 'track').length, hauling = orders.some(o => o.job === 'haul');
  if (bot !== 'rota' && laying && !hauling && s.rails < laying * 2 && coin - (heed ? reserve() : 0) >= PRICE.rails) buy.push('rails');
  // The careful engineer spends the evening with whoever trusts them least.
  const fire = heed ? [0, 1, 2, 3].sort((x, y) => trust(s, x) - trust(s, y))[0] : undefined;
  return { orders, ...(buy.length && { buy }), ...(settle.length && { settle }), ...(fire !== undefined && { fire }) };
}
