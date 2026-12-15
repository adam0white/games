// No pointer model. Integrate the public company clock once per second.
// A visit ends a show, a lesson or a management interval. The absent
// player still returns for classes and to sign one independent take.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import * as game from './sim.js';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
const {act,advice,create,enrol,step,terms,telling,view,awayLimit,trickBand}=game;
// A full School cycle now needs 60–120 minutes, including the one after Lamp.
const targets=[8,16,28,105,180,260,325,395];
const names=['Moon','Bird','Bite','Lamp','Call','Street','Answer','Towns','Night','Bow','Tour','School','Opening'];
const round=n=>Number.isFinite(n)?+n.toFixed(1):'—';

export function calculate(skill=75,activity=.5,policy=1,{hand=false,trace=false,limit=1200,previousRoute=false,cycles,stage,fixtures=saves,cover,review,noPurchases=false}={}){
  const s=stage?game.restore(unpack(fixtures[stage]).run.company):{...create(173),kitchen:true},q=skill/100;
  const parts=[0],first={},stars={},tried=new Set(),guided=new Set();
  const earned=[0],bought=[],opening=[];
  let t=0,nextShow=0,spent=0;
  const extra={cover:0,review:0,paid:0,improved:0};
  const compare=!cycles && !stage && skill===75 && activity===.5 && !hand;
  let linearDifference=0;
  const minute=()=>t/60;
  let cycle;
  function freshClass(){
    // Ready checkpoints are deliberately mid-cycle. Preserve the funded
    // action and measure the first complete cycle that follows it.
    if(!cycles || stage && !s.schools)return;
    // School clears all three accounts. Bird and Bite share the initial
    // Bow and Tour. A later class can take place between two unlocks.
    cycle={part:stage?'labStage='+stage:names[s.job-1],helpers:s.apprentices,
      start:s.schools?minute():0,idle:idleBow(s)};
    cycles.push(cycle);
  }
  // React to recommendations at the next management action. A protected
  // lesson or performance cannot accept a peak in the middle of a frame.
  const advance=n=>{
    if(cover && activity)game.playTicks(s,n*60);
    // Keep the order active so Auto honors the final minute. Accept
    // recommendations at the same visit boundaries as the player.
    for(let i=0;i<n;i++){
      if(compare && s.apprentices){
        // The returning-house formula still has 0.43.1's linear posts.
        // Restore the same late audience and keep every other input fixed.
        const linear={...s,kitchen:false,converted:(s.converted??0)+3.5*Math.max(0,Math.min(4,s.apprentices-11))};
        linearDifference+=game.rate(linear)-game.rate(s);
      }
      game.managedStep(s,1);t++;
    }
  };
  // Management actions here are by hand. As for full shows above,
  // charge foreground seconds and keep the opening quote.
  function optional(offer,policy){
    if(!offer)return;
    if(offer.kind==='cover')delete s.cover;
    extra[offer.kind]++;
    if(policy!=='accept')return;
    const start=terms(s,offer.job,'production');
    advance(Math.ceil(game.showSeconds[offer.job-1]/game.passageCount(offer.job)));
    const r=game.settleSection(s,offer,skill,start);
    extra.paid+=r.paid;
    extra.improved+=Number(r.improved);
  }
  function buy(){
    if(noPurchases || !s.echoes)return;
    // Same cheapest-first policy as Buy all.
    for(;;){
      const {shop}=view(s);
      const item=Object.keys(shop).filter(k=>shop[k].max).sort((a,b)=>shop[a].price-shop[b].price)[0];
      if(!item)break;
      assert.ok(act(s,{type:'buy',item}));
      if(hand)break;
    }
  }
  function sign(job){
    assert.ok(act(s,{job,parts:[q,q,q],style:[0]}));
    enrol(s.jobs[job-1],false,job>1);
    act(s,{type:'reveal',job});
  }
  // Measure buying power without prior savings, including successive
  // repricing. The actual wallet keeps change after every purchase.
  const cheapest=state=>Object.entries(view(state).shop).sort((a,b)=>a[1].price-b[1].price)[0];
  function receipt(pay){
    const copy=structuredClone(s);
    copy.echoes=pay;
    const prices=[];
    while(true){
      const [item,{price,max}]=cheapest(copy);
      if(!max)break;
      prices.push(price);
      assert.ok(act(copy,{type:'buy',item}));
    }
    opening.push({pay,prices,levels:prices.length});
  }
  function guide(job){
    const start=terms(s,job,'production');
    advance(Math.ceil(game.guidedSeconds[job-1]));
    guided.add(job);
    assert.ok(act(s,{type:'guided',job,terms:start}));
    if(job===1)receipt(game.guidedPay(s,job,start));
  }
  // First free practice, five paid hands. One manual level per receipt
  // from the second paid hand. The fifth manual purchase is on Stage.
  let ticket;
  if(stage){
    ticket=({'first-bow':'encore',tour:'tour',school:'school'})[stage];
    // A save deliberately poised at the Curtain must still accept that
    // action immediately. Time the next available Bow from that point.
    if(ticket)assert.ok(act(s,{type:ticket,specialty:s.completed,venue:'square'}),stage);
    freshClass();
  }
  else{
    advance(36);
    for(let i=1;i<=5;i++){
      advance(24);receipt(telling(s,q).bonus);
      if(i>=2)act(s,{type:'buy',item:previousRoute?'wicks':cheapest(s)[0]});
    }
    if(!previousRoute)act(s,{type:'buy',item:cheapest(s)[0]});
    sign(1);freshClass();
    nextShow=t+Math.ceil(60/(activity||.5));
    guide(1);
  }
  function shop(){
    if(noPurchases || !s.encores || hand)return;
    const purchase=(name,available,action)=>{
      if(!available)return;
      stars[name]??=s.stars;
      const balance=s.stars;
      if(act(s,action)){
        const cost=balance-s.stars;
        bought.push({name,cost,minute:round(minute()),part:s.completed,balance});
        spent+=cost;
      }
    };
    purchase('Auto',!s.auto.wicks,{type:'props'});
    const period=game.autoSeconds(s);
    if(s.auto.wicks && period>1)stars[period+'s']??=s.stars;
    purchase('Bow',!s.auto.encore,{type:'license',item:'encore'});
    purchase('Tour',s.tours && !s.auto.tour,{type:'license',item:'tour'});
    purchase('School',s.schools>=3 && !s.auto.school,{type:'license',item:'school'});
    if(s.auto.wicks && s.auto.encore && s.auto.tour){
      if(period>1)purchase(period+'s',true,{type:'faster'});
      else if(s.auto.school)for(const item of ['wicks','cloth','seats'])
        purchase(item,!s.lasting[item],{type:'lasting',item});
    }
  }
  let funded;
  while(minute()<limit){
    const v=view(s),job=s.completed;
    if(v.jobs[job]?.playable){
      if(cycles && !stage && !s.schools)cycles.push({part:names[job],helpers:0,start:0,idle:idleBow(s)});
      parts.push(minute());
      earned.push(spent+s.stars);
      if(!cycles && parts.length===9 && (activity!==.5||hand||bought.length===10))break;
      advance(job===2?420:300); // learn, guided practice, retries, sign and teach
      sign(job+1);
      act(s,{type:'performance',mode:'take',job:job+1,quality:q,seconds:30});
      buy();
      if(activity || !awayLimit(s)){
        nextShow=t+Math.ceil(60/(activity||.5));
        guide(job+1);
      }
      continue;
    }
    // Follow the newest part. Going back to Moon for a second trick
    // after Bird is optional and belongs to the comparison route.
    if(s.encores)for(let n=previousRoute?1:job;n<=job;n++){
      if(tried.has(n))continue;
      tried.add(n);advance(45);
      act(s,{type:'attempt',job:n});
      if(act(s,{trick:n,band:trickBand(skill)}))
        act(s,{type:'performance',mode:'trick',seconds:20,job:n,quality:q});
    }
    shop();buy();
    if(!cycles && job===9 && bought.length===10)break;
    if(stage && view(s).forecasts.encore.canReset)funded??=minute();
    // Like the visit bot, take a funded story milestone by hand even
    // when the reset costs income. Repeats only follow pay advice.
    const decision=advice(s,policy),best=decision.milestone??decision.best;
    // Like the page driver, try the full show after the guide before
    // promoting. The no-show profile still uses the first funded reset.
    const debut=activity && !s.schools && !s.jobs[job-1].showBest;
    if(best && (!debut || previousRoute)){
      if(trace)console.log(round(minute()),best,s.apprentices,Math.floor(s.school.gross),Math.round(game.rate(s)),s.stars);
      first[best]??=minute();
      if(cycle && best!=='school')cycle[best]??=minute()-cycle.start;
      if(best==='encore'&&s.encores===3)stars.fourth=!!s.auto.encore;
      assert.ok(act(s,{type:best,specialty:job,venue:'square'}));
      if(review && best==='encore')optional(game.bowReview(s),review);
      if(cycles && best==='tour' && noPurchases)break;
      if(best==='school'){
        if(cycle && cycle.helpers){
          cycle.school=minute()-cycle.start;
          if(stage || job===9)break;
        }
        const n=Math.floor(s.apprentices/3);
        act(s,{type:'place',places:{wicks:n,cloth:n,seats:s.apprentices-2*n}});
        freshClass();
      }
      continue;
    }
    if(s.schools)for(const j of view(s).jobs){
      if(j.rehearsal.forecast.recommended && act(s,{type:'open',job:j.job}))first.open??=minute();
    }
    if(cover)optional(game.understudy(s,true),cover);
    const frequency=activity||(!awayLimit(s)?.5:0);
    if(!frequency || t<nextShow){
      advance(frequency?Math.min(nextShow-t,30):60);continue;
    }
    nextShow=t+Math.ceil(60/frequency);
    const length=game.showSeconds[job-1],start=terms(s,job,'production');
    const work=game.showWork(job,skill);
    const offer={job,usual:skill,amount:Math.ceil(game.tellingQuote(s,work).bonus)};
    if(!guided.has(job)){guide(job);continue;}
    advance(Math.ceil(length));
    assert.ok(act(s,{type:'production',...work,passed:true,score:skill,offer,terms:start,openingRate:start.rate}));
  }
  if(cycles && !stage)for(const r of cycles.filter(r=>!r.helpers)){
    r.encore=first.encore;r.tour=first.tour;
  }
  const minutes=names.map((_,i)=>i<9?parts[i]:first[['encore','tour','school','open'][i-9]]);
  const ratios=parts.slice(2).map((n,i)=>n/parts[i+1]);
  return {skill,activity,policy,funded,parts,first,minutes,ratios,stars,earned,bought,opening,extra,
    income:s.lifetime,linearIncome:s.lifetime+linearDifference};
}
export function optionalRows(mid=calculate()){
  const rows=[];
  for(const [name,cover,review] of [['Skip both','decline','decline'],['Understudy','accept'],['Review',null,'accept'],['Both','accept','accept']]){
    const {minutes,extra}=calculate(75,.5,1,{cover,review});
    const drift=100*Math.max(...minutes.slice(1).map((n,i)=>Math.abs(n/mid.minutes[i+1]-1)));
    const ok=drift<=10 && (!cover||extra.cover>0) && (!review||extra.review>0) &&
      (cover!=='accept'||extra.paid>0) && (name!=='Skip both'||(!drift && !extra.paid && !extra.improved));
    rows.push({name,check:ok?'PASS':'FAIL',...extra,Night:round(minutes[8]),maxPercent:round(drift),minutes:minutes.map(round).join(' ')});
  }
  console.table(rows);
  assert.ok(rows.every(r=>r.check==='PASS'));
  return rows;
}
const baseline=[0,7.9,15.8,25.8,49.6,86,136,216,346.9,7.9,15.8,25.8,31.7];
// Same middle hand with the Auto pause disabled. See NOTES 0.43.1.
const beforePause=[0,7.9,15.8,25.8,49.6,82,130,212,333.9,7.9,15.8,25.8,31.7];
export function verify(rows){
  const mid=rows.find(r=>r.skill===75 && r.activity===.5);
  for(const [i,original] of baseline.entries())if(original && (i<4 || i>8))
    assert.ok(Math.abs(mid.minutes[i]/original-1)<=(original<=35?.10:.15),names[i]+' vs 0.41.0');
  assert.equal(new Set(rows.map(r=>[r.skill,r.activity].join('/'))).size,9);
  for(const r of rows)assert.ok(r.parts.length===9 && r.minutes.every(Number.isFinite),JSON.stringify(r));
  assert.ok(Math.abs(mid.income/mid.linearIncome-1)<=.1,'matched income with linear vs falling returns');
  assert.ok(Math.abs(mid.first.open/31.7-1)<=.15,'first Opening night');
  assert.equal(mid.opening.length,6);
  for(const receipt of mid.opening)assert.ok(receipt.levels>=1&&receipt.levels<=3,JSON.stringify(mid.opening));
  assert.ok(Math.abs(mid.first.encore/7.9-1)<=.10);
  for(const [k,t] of [['encore',8],['tour',16]])assert.ok(Math.abs(mid.first[k]/t-1)<=.1,k);
  for(const [i,n] of targets.entries())assert.ok(Math.abs(mid.parts[i+1]/n-1)<=.10,n+' min target '+mid.parts[i+1]);
  for(const r of mid.ratios.slice(0,2))assert.ok(r>=1.4&&r<=2,'ratio '+r);
  // Answer also needs invitations. That wait is outside the School
  // cycle. verifyResets checks elapsed time between the resets themselves.
  for(const [i,t] of mid.parts.entries())if(i>=4)
    assert.ok(t>mid.parts[i-1] && t-mid.parts[i-1]<=120,names[i]+' elapsed '+t);
  for(const r of rows)assert.ok(r.parts[8]>=mid.parts[8]/3 && r.parts[8]<=mid.parts[8]*3);
  for(const r of rows.filter(r=>r.activity===.5)){
    assert.equal(new Set(r.bought.map(b=>b.name)).size,10);
    for(const b of r.bought)assert.ok(b.balance>=b.cost);
  }
  assert.equal(mid.bought.at(-1).part,7);
  assert.equal(mid.stars.fourth,true);
  assert.ok(mid.stars.Bow>=view(create()).licenses.encore);
}
export const matrix=()=>[55,75,92].flatMap(q=>[0,.5,1.5].map(a=>calculate(q,a)));
// The independent visit driver checks this record in newestWalk(). It
// accumulates *active* minutes and leaves the theatre between visits.
export const reference=[0,7.5,13.5,20,36,43,50.5,69.5,88.5,7.5,13.5,20,22];
export const adjacent=[0,7.5,13.5,20,106,177,269,342.5,427.5,7.5,13.5,20,20.5];
export const elapsed=[0,7.5,483.5,490,1446,1923,2400.5,2889.5,3848.5];
const prior=[0,7.5,13.5,20,49,117,320,532.5,2755,7.5,13.5,20,22];
const actual=[0,24,null,59,73,80,null,null,null,15,34,48,null];
const table=(cols,body)=>[cols,cols.map(()=> '---'),...body].map(row=>'| '+row.join(' | ')+' |').join('\n');
const cells=r=>[...r.minutes.map(round),r.ratios.map(x=>x.toFixed(2)).join(' ')];
const delta=(n,c)=>!n?'—':Math.round((c/n-1)*100)+'%';
export function report(rows){
  const center=rows.filter(r=>r.activity===.5);
  const policies=[calculate(75,.5,.5),center[1],calculate(75,.5,2)];
  const {licenses:l}=view(create());
  const ref=calculate(65,.5),owner=calculate(80,1,1,{hand:true});
  const stages=[...names,'Ratios from Bite/Bird'];
  return [
    table(['Score','Shows/min',...stages],rows.map(r=>[r.skill,r.activity,...cells(r)])),
    table(['Score 75, 0.5 shows/min',...stages],[['Previous buying and reset policy',...cells(calculate(75,.5,1,{previousRoute:true}))]]),
    table(['Middle receipt','Echoes','Successive prices','Levels'],center[1].opening.map(({pay,prices,levels},i)=>[i+1,pay,prices.join(' + '),levels])),
    table(['Reset threshold',...stages],policies.map(r=>[r.policy+'×',...cells(r)])),
    'Cumulative stars at part unlock, before spending. One show every two minutes.',
    table(['Score',...names.slice(0,9),'Last purchase (part / min)'],center.map(r=>[r.skill,...r.earned,r.bought.at(-1).part+' / '+r.bought.at(-1).minute])),
    'Purchase minute, including one of each lasting prop. Further levels cost 4 × level.',
    table(['Score',...center[1].bought.map(b=>(b.name.endsWith('s')&&parseInt(b.name)?b.name+'→'+parseInt(b.name)/2+'s':b.name)+' '+b.cost)],center.map(r=>[r.skill,...center[1].bought.map(({name})=>r.bought.find(b=>b.name===name)?.minute??'—')])),
    'Stars available at first opportunity, after earlier purchases. A dash means the previous level was never bought.',
    table(['Score','Auto '+l.props,...game.speedCosts.map((n,i)=>game.intervals[i+1]+'s '+n),'Bow '+l.encore,'Tour '+l.tour,'School '+l.school,'Bow owned by fourth'],
      center.map(({skill,stars:s})=>[skill,s.Auto,s['8s'],s['4s'],s['2s'],s.Bow,s.Tour,s.School,s.fourth?'yes':'no'].map(x=>x??'—'))),
    table(['Minute','Visits 0.37.1','Visits 0.42','Elapsed','No gaps','Continuous 65','vs visits','vs no gaps','Owner 0.34','Hand 80','vs owner'],
      names.map((n,i)=>[n,prior[i],reference[i],elapsed[i]??'—',adjacent[i],round(ref.minutes[i]),delta(reference[i],ref.minutes[i]),delta(adjacent[i],ref.minutes[i]),actual[i]??'—',round(owner.minutes[i]),delta(actual[i],owner.minutes[i])])),
    'Visits count active minutes in three ten-minute visits a day. Night takes '+reference[8]+' active minutes spread over '+elapsed[8]+' elapsed minutes. Running the same visits back to back takes '+adjacent[8]+' minutes. The calculator measures continuous minutes. Use that clock for the pace target. The visit driver budgets lessons in slots, including a shorter Bite lesson before School and Lamp. It opens as soon as a record is available. From Call through Night it spends earnings and benefits from rehearsals between visits. Removing the gaps delays Call and Street past the calculator because the driver fits shows into ten-minute blocks and requires two free minutes to start one. The two policies also buy and reset at different opportunities. Late costs explain the much longer historical Night.',
    'The owner played 0.34 once. Bow and Tour include human decisions. Bird and Lamp are lesson starts, nine and eleven minutes after their resets. The model starts immediately, buys the cheapest prop on each visit and uses current prices. Earlier starts carry through School and Call. Street lags because this hand buys one level per visit with no Auto. Compare the full basket at the same score below. The actual purchases and pauses are unknown. These are scenarios only.',
    'Score 80, one show per minute, Auto and full baskets, Moon through Night (min) '+calculate(80,1).parts.map(round).join(' / ')+'.'
  ].join('\n\n');
}
// No taps, purchases, upgrades or automatic resets. The tab stays open.
// At the kitchen table a player must first teach Nell to earn income.
function idleBow(state){
  const idle=structuredClone(state);
  idle.auto={};idle.orders={};
  for(let seconds=0;seconds<=7200;seconds+=5){
    if(advice(idle).best==='encore')return seconds/60;
    step(idle,5);
  }
  return Infinity;
}
export function resetRows(fixtures=saves){
  const cycles=[];
  for(const stage of [undefined,...Object.keys(fixtures)]){
    const at=cycles.length;
    const {funded}=calculate(75,.5,1,{cycles,stage,fixtures,limit:stage?170:700});
    if(stage){
      const raw=game.restore(unpack(fixtures[stage]).run.company);
      let t=0;
      while(t<2700&&!view(raw).forecasts.encore.canReset){step(raw,5);t+=5;}
      assert.ok(view(raw).forecasts.encore.canReset,stage+' idle');
      cycles[at].fromSave=t/60;
      cycles[at].funded=funded;
      assert.ok(funded>=4 && funded<=12,stage+' next Bow ' +funded);
    }
  }
  calculate(75,.5,1,{cycles,stage:'night',fixtures,noPurchases:true,limit:90});
  cycles.at(-1).part+=' (no purchases)';
  return cycles;
}
export function verifyResets(cycles){
  for(const name of [...names.slice(0,9),...['first-bow','bird','tour','school','street','night'].map(k=>'labStage='+k),'labStage=night (no purchases)'])
    assert.ok(cycles.some(c=>c.part===name),name);
  for(const c of cycles){
    assert.ok(c.encore>=4 && c.encore<=12,JSON.stringify(c));
    assert.ok(c.tour>=15 && c.tour<=40,JSON.stringify(c));
    assert.ok(c.idle<=45,JSON.stringify(c));
    if(c.helpers && !c.part.endsWith('(no purchases)'))
      assert.ok(c.school>=60 && c.school<=120,JSON.stringify(c));
  }
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  const rows=matrix(),cycles=resetRows();
  console.log(report(rows));
  console.log('Same middle hand and equipment, total echoes using linear seats and falling returns',
    Math.round(rows[4].linearIncome),Math.round(rows[4].income));
  console.log(table(['Score 75',...names],[['0.41.0',...baseline],['Without Auto pause',...beforePause],['0.43.1',0,7.9,15.8,25.8,49.6,84,132,212,333.9,7.9,15.8,25.8,31.7],['0.44.0',...rows[4].minutes.map(round)]]));
  console.log('Minutes from the start or School. Moon, Bird and Bite share the first active cycle. Idle branches at each unlock before School.');
  console.log(table(['Part','Helpers','Start','Bow','Tour','School','Idle Bow','Idle from save','Next active Bow'],
    cycles.map(c=>[c.part,c.helpers,...[c.start,c.encore,c.tour,c.school,c.idle,c.fromSave,c.funded].map(round)])));
  verify(rows);
  verifyResets(cycles);
  optionalRows(rows.find(r=>r.skill===75 && r.activity===.5));
}
