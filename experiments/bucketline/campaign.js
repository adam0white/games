// Stable ids also key saves. The village determines terrain, well and wind.
// Extra embers are [turn, shuffled roof, heat]. The opening uses the kit curve.
export const villages = ['spring', 'ridge', 'salt', 'kiln', 'cape'];
export const campaign = [
  // id, goals, chapter, lesson, active rules, extra embers
  ['buckets', 'heat:23 trust:0 spare:1', 'spring', 'line', []],
  ['pasture', 'rescue trust:1 heat:43', 'spring', 'goat', ['goat']],
  ['orchard', 'early trust:4 spare:1', 'spring', 'shed', ['goat','shed']],
  ['pass', 'early trust:3 heat:32', 'ridge', 'wind', ['goat','shed'], [[4,1,4]]],
  ['oath', 'kept trust:2 heat:43', 'ridge', 'promise', ['goat','promise'], [[4,1,4]]],
  ['crest', 'rescue reserve:4 trust:5', 'ridge', '', ['goat','promise','shed'], [[4,1,5],[8,3,4]]],
  ['crust', 'reserve:3 trust:0 fast:10', 'salt', 'well', ['goat','promise'], [[4,1,4]]],
  ['ford', 'trip reserve:3 trust:4', 'salt', 'river', ['goat','river'], [[2,4,4],[4,1,5],[8,3,4]]],
  ['marsh', 'kept fast:11 trust:1', 'salt', '', ['goat','promise','river'], [[2,4,5],[4,1,5],[8,3,5]]],
  ['clay', 'early reserve:3 trust:3', 'kiln', 'kiln', ['goat','shed','river'], [[2,4,5],[4,1,5]]],
  ['bricks', 'kept trust:4 fast:11', 'kiln', '', ['goat','promise','shed'], [[2,4,5],[4,1,6]]],
  ['furnace', 'trip reserve:3 trust:5', 'kiln', '', ['goat','promise','river','shed'], [[2,4,5],[4,1,6],[7,0,5],[9,3,5]]],
  ['jetty', 'rescue trust:1 fast:12', 'cape', 'cape', ['goat','river','shed'], [[2,4,5],[4,1,6],[7,0,5],[9,3,5]]],
  ['beacon', 'kept trust:2 reserve:2', 'cape', '', ['goat','promise','river'], [[2,4,6],[4,1,6],[7,0,6],[9,3,6],[5,3,3]]],
  ['squall', 'early trust:0 fast:12', 'cape', '', ['goat','promise','river','shed'], [[2,4,6],[4,1,6],[7,0,6],[9,3,6],[5,3,5]]],
].map(([id,goals,chapter,lesson,rules,extra=[]],index) => ({
  id, goals:goals.split(' '), index, level:villages.indexOf(chapter), chapter, lesson, rules, extra,
}));
// Revised ember schedules for new fires. The extra waves above remain
// part of the rules for old checkpoints and unversioned Dry season logs.
export const waves={
  ford:[[2,4,4],[4,1,5]],
  marsh:[[2,4,5],[4,1,5],[8,3,3]],
  clay:[[2,4,5],[4,1,6],[8,3,3]],
  bricks:[[2,4,5],[4,1,5]],
  furnace:[[2,4,5],[4,1,6],[7,0,5],[9,3,6],[5,3,4]],
  jetty:[[2,4,5],[4,1,5],[5,3,3],[7,0,5],[8,4,6],[9,3,5],[10,5,5]],
  beacon:[[2,4,6],[4,1,5],[7,0,5],[8,1,6],[9,3,5],[10,5,4]],
  squall:[[2,4,6],[4,1,6],[7,0,6],[8,4,7],[9,3,6],[10,5,7]],
};

export const mission = id => campaign.find(m => m.id === id);

// Evaluate these at the end of a win. Each goal has its own stable save id.
export function earned(s) {
  if (!s.fireId || s.outcome !== 'won') return [];
  return mission(s.fireId).goals.filter(goal => {
    const [kind,n] = goal.split(':');
    switch(kind) {
      case 'heat': return s.damage <= +n;
      case 'trust': return s.trust[n] === 3;
      case 'spare': return s.used >= +n;
      case 'early': return s.cleared > 0 && s.cleared <= 4;
      case 'rescue': return s.rescued;
      case 'kept': return s.kept > 0 && !s.broken;
      case 'reserve': return s.water >= +n;
      case 'fast': return s.turn <= +n;
      case 'trip': return s.trips > 0;
      default: throw Error('Unknown goal');
    }
  });
}
