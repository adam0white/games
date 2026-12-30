// Both exercises own a new valley. They share the road and the real stall,
// but only the errand starts with a practice purse and no barley.
import { forSeat, fresh, openValley } from './host.js';
import { addPlayer, tick, command } from '../frontier/simulation.js';
import { nearby } from '../frontier/life.js';
import { debit, funds } from '../frontier/progress.js';
import { itinerary } from '../frontier/roadbook.js';
import { distance, siteAt } from '../frontier/valley.js';
import { lotQuote, residentSpot, restockQuote } from '../frontier/economy.js';
import { onDuty } from '../frontier/attendance.js';
import { clockAt } from '../frontier/workdays.js';
import { shifts, withdrawal } from '../frontier/shifts.js';

function morning(){
  // Residents use the current clock. The lesson keeps its scripted ride
  // and purse, without a traveller history or a household slot.
  const world=openValley({seed:258,difficulty:'hearth',hf:fresh.hf}),p=addPlayer(world,'p1');
  const view=()=>forSeat(world,p.id);
  const shop=(key,side,n=1)=>lotQuote(world,p,'hill',key,side,n);
  const deal=q=>{if(!q||!command(world,p.id,q).ok)throw Error('No longer for sale.');};
  function advance(until){
    if(!Number.isSafeInteger(until)||until<=world.tick||until>950)throw Error('This shift has changed.');
    while(world.tick<until)tick(world);
  }
  function arrive(site,person){
    const until=world.tick+250;
    function step(q){
      if(world.tick>=until)throw Error(site==='hill'?'Missed the morning market.':'Could not reach Greywood.');
      const d=distance(p,q);
      tick(world,{p1:{x:(q.x-p.x)/d,z:(q.z-p.z)/d,sprint:d>3&&p.stamina>10}});
    }
    for(const q of itinerary(world,p,site).points.slice(1)){
      while(siteAt(p)!==site&&distance(p,q)>1)step(q);
    }
    if(person){
      const spot=residentSpot(view(),person);
      while(distance(p,spot)>2.3)step(spot);
      if(!nearby(view(),p,person))throw Error('The post is empty.');
    }
  }
  function breakfast(action){
    deal(shop('grain','buy',action==='four'?4:5));
    advance(251);
    const scene=view(),report=shifts(scene,'hill','grain');
    const food=withdrawal(scene,p,'hill','grain');
    if(!food||!report?.until)throw Error('The stall changed.');
    return {scene,report,food};
  }
  function finish(){
    const {rope,bread}=world.market.hill;
    advance(onDuty(world,'lev').until);
    const scene=view(),report=shifts(scene,'hill','grain');
    if(!report?.receipt)throw Error('No delivery yet.');
    return {scene,receipt:report.receipt,rope:scene.market.hill.rope-rope,bread:scene.market.hill.bread-bread};
  }
  function feed(){
    // The fixed-clock traveller walked the stall route. Let the camp
    // horse cover its actual distance before offering the last sack.
    if(!command(world,p.id,{kind:'whistle'}).ok)throw Error('Horse could not hear the call.');
    const deadline=world.tick+60;
    while(p.horseDue&&world.tick<deadline)advance(world.tick+1);
    if(!command(world,p.id,{kind:'feed',grain:1}).ok)throw Error('Horse could not reach camp.');
  }
  return {p,view,shop,deal,arrive,breakfast,finish,feed};
}

export function barleyPractice(){
  const {view,shop,deal,arrive,breakfast,finish}=morning();
  let stage=0;
  function moment(scene,prompt,actions,tip){
    const {grain}=scene.market.hill;
    const stats=clockAt(scene,scene.tick)+' · '+grain+' barley left · '+scene.players.p1.bag.coin+' crowns';
    return {stats,scene,prompt,actions,tip,complete:!Object.keys(actions).length};
  }
  return action=>{
    if(!stage&&!action){
      arrive('hill');
      deal(shop('salve','sell'));
      stage++;
      const buy=n=>'Buy '+n+' barley · '+shop('grain','buy',n).price+' crowns';
      return moment(view(),'At Lambing Hill, Dena needs straw for rope. Lev needs grain for bread. How much barley will you take?',
        {four:buy(4),five:buy(5)},'You sold your medicine on arrival. The stall keeps six barley for the kitchen.');
    }
    if(stage===1&&['four','five'].includes(action)){
      const {scene,food,report}=breakfast(action);
      stage++;
      return moment(scene,food+' '+(report.warning?report.line:'There’s enough left for both shifts.'),
        {keep:'Keep the barley',sell:'Sell 1 back · +'+shop('grain','sell').price+' crowns'},
        'Each worker needs two barley. Check the stall after their shift.');
    }
    if(stage===2&&['keep','sell'].includes(action)){
      if(action==='sell')deal(shop('grain','sell'));
      const {scene,receipt}=finish();
      stage++;
      return moment(scene,receipt,{},'Hearth · Valley 258. Find local shifts in Trade and their results in News.');
    }
    throw Error('Choose an available trade.');
  };
}

export function errand(){
  const {p,view,shop,deal,arrive,breakfast,finish,feed}=morning();
  // One example each of food, medicine and a craft material. The fourth
  // inventory tile fills when Oda hands over the barley.
  for(const key of Object.keys(p.bag))if(!['bread','salve','wool'].includes(key))p.bag[key]=0;
  p.bag.coin=20;
  let stage,sale,sold=0;
  function moment(next,scene,extra){
    stage=next;
    return {stage,scene,coins:p.bag.coin,carried:p.bag.grain,stock:scene.market.hill.grain,...extra};
  }
  return action=>{
    if(!stage&&action===undefined)return moment('walk',view());
    if(stage==='walk'&&action==='arrive'){
      // Only replay the road once. No distance or elapsed time from the
      // renderer can make the traveller miss the morning shift.
      arrive('hill','oda');
      return moment('offer',view(),{price4:shop('grain','buy',4).price,price5:shop('grain','buy',5).price});
    }
    if(stage==='offer'&&['four','five'].includes(action)){
      const {scene,report,food}=breakfast(action);
      const short=report.sale?.amount??0;
      sale=restockQuote(scene,p,'hill',report);
      if(scene.postTraffic.oda.drew!=='grain'||(report.warning&&
        (short!==1||sale?.key!=='grain'||sale.amount!==short)))throw Error('The stall changed.');
      return moment('choice',scene,{short,sellPrice:shop('grain','sell').price,withdrawal:food});
    }
    if(stage==='choice'&&(action==='keep'||action==='sell'&&sale)){
      if(action==='sell'){
        deal(sale);
        sold=sale.amount;
      }
      const {scene,...output}=finish();
      return moment('result',scene,{...output,sold});
    }
    if(stage==='result'&&action==='deliver'){
      // This is the errand's own handoff. It changes neither the camp
      // market nor Mara's simulated needs.
      const order={grain:4};
      if(!funds(p.bag,order))throw Error('Bring four barley to Mara.');
      arrive('camp','mara');
      debit(p.bag,order);
      return moment('home',view(),{delivered:order.grain,sold});
    }
    if(stage==='home'&&action==='feed'&&p.bag.grain===1){
      feed();
      return moment('home',view(),{delivered:4,sold,fed:1});
    }
    throw Error('Choose an available trade.');
  };
}
