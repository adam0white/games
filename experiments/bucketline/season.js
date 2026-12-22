// A season is an input log. Standing, ruins, works and the score are derived.
// The last entry may still be in play. A rest is [], the same as in v1.
import { fnv1a } from '../kit/seed.js';
import { campaign } from './campaign.js';
import { start, play, LIMIT } from './sim.js';
import { villageState, prepared, consume, report, returnHome, spend } from './community.js';

export const season=seed=>({v:2,seed,fires:[]});
export const stride=2;
export function dryBoard(seed,n,v,version=2) {
  const fireId=campaign[Math.min(campaign.length-1,n*stride)].id;
  const legacy=version===1;
  const boardSeed=legacy ? (seed+n)>>>0 : fnv1a('bucketline/dry/2/'+seed+'/'+n);
  const dryLevel=legacy ? 0 : Math.max(0,n-Math.ceil((campaign.length-1)/stride));
  return start({v:version,fireId,seed:boardSeed,dryLevel,prep:prepared(v,boardSeed,true,legacy)});
}
export function replaySeason(log) {
  const version=log?.v===undefined ? 1 : log.v;
  if (![1,2].includes(version) || !Number.isInteger(log?.seed) ||
      (log.seed>>>0)!==log.seed || !Array.isArray(log.fires)) throw Error('Bad season');
  const village=villageState();
  let current=null, survived=0, over=false;
  for (const entry of log.fires) {
    if (over || (current && !current.outcome) || !Array.isArray(entry?.moves) ||
        entry.moves.length>LIMIT || !Array.isArray(entry.choices)) throw Error('Bad round');
    const board=dryBoard(log.seed,survived,village,version);
    consume(village);
    current=entry.moves.reduce(play,board);
    if (current.outcome) {
      returnHome(village,report(current),version===1);
      if (current.outcome==='won') survived++;
      else over=true;
    }
    if (over && entry.choices.length) throw Error('Season over');
    for (const choice of entry.choices) {
      if (!Array.isArray(choice) || !spend(village,choice[0],choice[1],version===1)) throw Error('Bad evening');
    }
  }
  return {village,current,survived,over};
}
