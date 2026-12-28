// A separate seed-258 morning. The opening walk follows the ordinary road
// and sells one item from the starter pack. No inventory or actor overrides.
// The worker waits for each choice and never opens a household database.
import { forSeat, openValley } from './host.js';
import { addPlayer, tick, command } from '../frontier/simulation.js';
import { itinerary } from '../frontier/roadbook.js';
import { distance, siteAt } from '../frontier/valley.js';
import { lotQuote } from '../frontier/economy.js';
import { onDuty } from '../frontier/attendance.js';
import { clockAt } from '../frontier/workdays.js';
import { shifts, withdrawal } from '../frontier/shifts.js';

export function barleyPractice(){
  const world=openValley({seed:258,difficulty:'hearth'}),p=addPlayer(world,'p1');
  let stage=0;
  const shop=(key,side,n=1)=>lotQuote(world,p,'hill',key,side,n);
  const deal=q=>{if(!q||!command(world,p.id,q).ok)throw Error('No longer for sale.');};
  function moment(prompt,actions,tip){
    const scene=forSeat(world,p.id);
    const {grain}=scene.market.hill;
    const stats=clockAt(world,world.tick)+' · '+grain+' barley left · '+p.bag.coin+' crowns';
    return {stats,scene,prompt,actions,tip,complete:!Object.keys(actions).length};
  }
  function advance(until){
    if(!Number.isSafeInteger(until)||until<=world.tick||until>950)throw Error('This shift has changed.');
    while(world.tick<until)tick(world);
  }
  return action=>{
    if(!stage&&!action){
      for(const q of itinerary(world,p,'hill').points.slice(1)){
        while(siteAt(p)!=='hill'&&distance(p,q)>1){
          if(world.tick>=250)throw Error('Missed the morning market.');
          const d=distance(p,q);
          tick(world,{p1:{x:(q.x-p.x)/d,z:(q.z-p.z)/d,sprint:d>3&&p.stamina>10}});
        }
      }
      deal(shop('salve','sell'));
      stage++;
      const buy=n=>'Buy '+n+' barley · '+shop('grain','buy',n).price+' crowns';
      return moment('At Lambing Hill, Dena needs straw for rope. Lev needs grain for bread. How much barley will you take?',
        {four:buy(4),five:buy(5)},'You sold your salve on arrival. The stall keeps six barley for the kitchen.');
    }
    if(stage===1&&['four','five'].includes(action)){
      deal(shop('grain','buy',action==='four'?4:5));
      advance(251);
      const w=forSeat(world,p.id),report=shifts(w,'hill','grain');
      const food=withdrawal(w,p,'hill','grain');
      if(!food||!report?.until)throw Error('The stall changed.');
      stage++;
      return moment(food+' '+(report.warning?report.line:'There’s enough left for both shifts.'),
        {keep:'Keep the barley',sell:'Sell 1 back · +'+shop('grain','sell').price+' crowns'},
        'Each worker needs two barley. Check the stall after their shift.');
    }
    if(stage===2&&['keep','sell'].includes(action)){
      if(action==='sell')deal(shop('grain','sell'));
      advance(onDuty(world,'lev').until);
      const w=forSeat(world,p.id),report=shifts(w,'hill','grain');
      if(!report?.receipt)throw Error('No delivery yet.');
      stage++;
      return moment(report.receipt,{},'Hearth · Valley 258. Find local shifts in Trade and their results in News.');
    }
    throw Error('Choose an available trade.');
  };
}
