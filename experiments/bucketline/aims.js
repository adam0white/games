// What the fire screen says about the goals and the next embers. Display only.
import { mission, earned } from './campaign.js';
import { burning, council, hasSpare, hottest, RUIN, SPREAD } from './sim.js';
import { shown } from './words.js';

// Falls still to come. The last lands on turn 10, the first turn that can win.
export const falls=s=>s.sparks.slice(s.turn).filter(wave=>wave.length).length;

// The first standing roof the embers will catch dry. A roof soaked now stays
// wet for this turn and two more (three with canvas), so look no further.
export function threatened(s) {
  const reach=s.tool==='canvas'?4:3;
  for (let k=0;k<reach;k++) for (const [i] of s.sparks[s.turn+k] ?? [])
    if (s.heat[i]!==RUIN && i!==s.gap && s.wet[i]<=k) return i;
  return -1;
}
// Whether anyone would keep the embers off that roof this turn.
export const canWet=(s,i)=>council(s,i).some((r,j)=>r.action==='screen' ||
  r.action==='line' && (s.water>0 || hasSpare(s,j)));
// The one piece of advice for this turn. The guide and the line above Send
// both read it, so they cannot disagree.
export function advice(s) {
  const ember=threatened(s);
  if (!s.heat.some(burning))
    return ember<0?{kind:'hold'}:{kind:canWet(s,ember)?'wet':'rest',roof:ember};
  const roof=hottest(s);
  if (s.water<2 && (s.heat[roof]<SPREAD || !canWet(s,roof))) {
    // One bucket is no pair, but it is enough to wet a cold roof in time.
    const now=s.sparks[s.turn].find(([i])=>!s.heat[i] && !s.wet[i] && i!==s.gap)?.[0];
    if (now!==undefined && canWet(s,now)) return {kind:'wet',roof:now};
    return {kind:'water'};
  }
  return {kind:'cool',roof};
}
// Fight the hottest fire. With none, wet the roof that needs it.
export function firstRoof(s,hottest) {
  if (s.heat.some(burning)) return hottest;
  const dry=threatened(s);
  if (dry>=0) return dry;
  return s.sparks.slice(s.turn).flat().find(([i])=>s.heat[i]!==RUIN)?.[0] ?? hottest;
}

// Three goals with where they stand now. A star is only filled when nothing
// later in the fire can take it back.
export function aims(t,s) {
  const goals=s.fireId?mission(s.fireId).goals:[];
  const met=s.fireId?earned({...s,outcome:'won'}):[];
  return goals.map(goal=>{
    const [kind,n]=goal.split(':'), hit=met.includes(goal), on=s.outcome!=='';
    const count=now=>now+'/'+n;
    let label=t('aim'+kind[0].toUpperCase()+kind.slice(1),{n,name:shown[n]});
    let value, done=hit, missed=false;
    switch (kind) {
      case 'heat': value=t('aimMax',{now:s.damage,max:n}); missed=!hit; done=hit && on; break;
      case 'trust': value='♥ '+s.trust[n]+'/3'; done=hit && on; break;
      case 'spare': value=count(s.used); break;
      case 'reserve': value=t('aimMin',{now:s.water,min:n}); done=hit && on; break;
      case 'fast': value=t('aimTurn',{now:s.turn+Number(!on)}); missed=on?!hit:s.turn>=+n; done=hit && on; break;
      case 'kept': missed=s.broken>0; done=hit && on; value=t(hit?'aimSoFar':'aimOpen'); break;
      case 'early': missed=!hit && s.turn>=4; value=t(hit?'aimDone':'aimOpen'); break;
      case 'rescue': missed=!hit && s.goat<0; value=t(hit?'aimDone':'aimOpen'); break;
      case 'trip': missed=!hit && !s.boat; value=t(hit?'aimDone':'aimOpen'); break;
    }
    if (missed && !['heat','fast'].includes(kind)) value=t('aimMissed');
    return {state:missed?'missed':done?'done':'open', text:(missed?'✕ ':done?'★ ':'☆ ')+label+': '+value};
  });
}
