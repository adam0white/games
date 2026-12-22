// A season is an input log. Standing, ruins, works and the score are derived.
// The last entry may still be in play. A rest is [], the same as in v1.
import { campaign } from './campaign.js';
import { start, play, LIMIT } from './sim.js';
import { villageState, prepared, report, returnHome, spend } from './community.js';

export const season=seed=>({seed,fires:[]});
export const stride=2;
export function dryBoard(seed,n,v) {
  const fireId=campaign[Math.min(campaign.length-1,n*stride)].id;
  const boardSeed=(seed+n)>>>0;
  return start({fireId,seed:boardSeed,prep:prepared(v,boardSeed,true)});
}
export function replaySeason(log) {
  if ((log?.seed>>>0)!==log?.seed || !Array.isArray(log?.fires)) throw Error('Bad season');
  const village=villageState();
  let current=null, survived=0, over=false;
  for (const entry of log.fires) {
    if (over || (current && !current.outcome) || !Array.isArray(entry?.moves) ||
        entry.moves.length>LIMIT || !Array.isArray(entry.choices)) throw Error('Bad round');
    current=entry.moves.reduce(play,dryBoard(log.seed,survived,village));
    if (current.outcome) {
      returnHome(village,report(current));
      if (current.outcome==='won') survived++;
      else over=true;
    } else {
      village.evenings=0;
      village.drill=false;
      village.helpers=[];
    }
    if (over && entry.choices.length) throw Error('Season over');
    for (const choice of entry.choices) {
      if (!Array.isArray(choice) || !spend(village,...choice)) throw Error('Bad evening');
    }
  }
  return {village,current,survived,over};
}
