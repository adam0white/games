import { choices, forecast, parties, unlocked, species } from './sim.js';

// A small set of policies for the headless run and ?auto=1.
export function bot(s, policy = 'curator', first = 'otter', rand = () => .5) {
  const moves = choices(s);
  if (s.phase === 'found') return first;
  if (s.phase === 'report') return moves.includes('finish') && s.week >= s.weeks ? 'finish' : 'next';
  if (policy === 'scatter') return moves[Math.floor(rand() * moves.length)];
  const group = parties[forecast(s).party];
  const expand = species.slice(0, unlocked(s) + 2).find(id => moves.includes(id));
  const sites = Object.keys(s.sites).sort((a,b) => score(a) - score(b));
  function score(id) {
    const site = s.sites[id];
    return site.stress + Math.min(2, site.seen) * 2;
  }
  const focus = sites[0];
  switch (s.phase) {
    case 'grant': return s.album.length < 3 ? 'field' : 'tour';
    case 'invest':
      if (expand && s.week <= 11) return expand;
      return moves.find(m => m === 'fit-' + focus && s.sites[focus].gear.length < 2) || 'keep';
    case 'fit': return moves.includes(group.likes) ? group.likes : moves[0];
    case 'plan': return focus + '-' + (s.sites[focus].seen < 2 || s.sites[focus].stress > 1 ? 'hide' :
      group.likes === 'trail' ? 'lesson' : group.likes);
    case 'counter': return moves.includes('backing') ? 'backing' : 'simple';
    case 'tickets': return String(policy === 'crowds' ? 3 : policy === 'luxury' ? 5 : group.cap);
    case 'group': return policy === 'luxury' || (policy !== 'crowds' && s.reputation >= 7 && s.guest.action === 'visit') ? moves[1] : moves[0];
  }
}
