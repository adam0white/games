// Rebuild expressions and the last dispatch from the same short log on
// play, resume and replay. No previews, timers or extra replay fields.
import { sites, start, save, play, burning, council, dispatch, hasSpare, RUIN, SPREAD, creditor } from './sim.js';
import { shown as names } from './words.js';

export function moments(final,t) {
  let s=start(save(final));
  const hurt=new Set(), saved=new Set(), beats=[], fallen=[], worn=new Set();
  const say=(i,key)=>beats.push({i,key,text:t(key,{name:names[i]})});
  for (const move of final.moves) {
    const next=play(s,move);
    beats.length=0;
    if (move.length===6) say(move[5],'called');
    if (next.due>=0) say(next.due,'pledged');
    if (next.kept>s.kept) {
      hurt.delete(s.due);
      say(s.due,'kept');
    }
    if (next.broken>s.broken) {
      // If the promised roof fell immediately there is no outstanding due.
      const i=s.due>=0?s.due:creditor(s,move[0]);
      if (s.due<0) say(i,'pledged');
      hurt.add(i);
      say(i,'broken');
    }
    // A badly burning roof nobody cooled. Promises, favours and sheds move
    // trust for reasons of their own and say so elsewhere.
    const left=sites.filter(i=>burning(s.heat[i]) && s.heat[i]>=SPREAD && next.heat[i]!==RUIN &&
      next.trust[i]<s.trust[i] && i!==s.due && i!==move[5] && !(move[3]==='shed' && i===move[0]));
    if (left.length) beats.push({i:left[0],key:'ignored',text:t('ignored',{name:left.map(i=>names[i]).join(', ')})});
    // A spare nobody carried in time is gone. So is a repaired neighbour’s after turn 8.
    const gone=sites.filter(i=>hasSpare(s,i) && !hasSpare(next,i) && next.heat[i]!==RUIN && (s.spare[i] || s.turn===7));
    const used=gone.length && move.length ? dispatch(s,move,council(s,move[0],move[3],move[5])).brought ?? [] : [];
    const lapsed=gone.filter(i=>!used.includes(i));
    if (next.rescued && !s.rescued) say(s.goat,'freed');
    for (const i of sites) {
      if (s.energy[i] && !next.energy[i]) worn.add(i);
      if (burning(s.heat[i]) && !next.heat[i]) saved.add(i);
      if (s.heat[i]!==RUIN && next.heat[i]===RUIN) {
        fallen.push(i);
        say(i,'lostHome');
        if (s.goat===i && !next.rescued) say(i,'gone');
      }
    }
    // Last, because a lost home matters more.
    if (lapsed.length) beats.push({i:lapsed[0],key:'spareGone',text:t('spareGone',{name:lapsed.map(i=>names[i]).join(', ')})});
    s=next;
  }
  const moods=sites.map(i=>hurt.has(i) || s.heat[i]===RUIN ? 'hurt'
    : s.energy[i]<2 ? 'strained' : saved.has(i) && !s.heat[i] ? 'relieved' : 'calm');
  return {moods,beats,fallen,worn};
}

export function memoryMood({last}) {
  if (['broken','home','goat'].includes(last)) return 'hurt';
  if (['collapse','scorch'].includes(last)) return 'strained';
  if (['safe','rebuild','kept','rescue','thanks'].includes(last)) return 'relieved';
  return 'calm';
}
