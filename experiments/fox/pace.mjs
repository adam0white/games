// node pace.mjs --check | --write | --csv [--policy=active,teacher
//   --seeds=173,121 --quality=.8 --visits=3x10 --controls=wicks,encore,tour
//   --tuning=candidate --days=250]. CSV goes to stdout, diagnostics to stderr.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {checkOpening,opening} from './opening-route.mjs';
import {run} from './bots.mjs';
import {VERSION,create,step,act,enrol,telling,rate,tellingQuote,purchaseQuote,view,offline} from './sim.js';
import {words as W} from './text.js';

const args=process.argv.slice(2);
const flags=Object.fromEntries(args.filter(s=>s.includes('=')).map(s=>s.slice(2).split('=')));
const fast=args.includes('--check'), write=args.includes('--write'), csv=args.includes('--csv')||!fast&&!write;
const revision=flags.tuning??VERSION;
const seats=['wicks','cloth','seats'], controls=flags.controls?.split(',')??[...seats,'tour','encore'];
const seeds=(flags.seeds??'173').split(',').map(Number);
const visits=(flags.visits??'3x10').split('x').map(Number);
assert.ok(visits.length===2 && visits.every(n=>Number.isInteger(n)&&n>=1) && visits[0]*visits[1]<=1440);
assert.ok(seeds.every(Number.isSafeInteger));
const quality={newcomer:.73,strong:.90,expert:.95,clumsy:.6};
// Archived observations, never re-simulate an old rule set using today's rules.
// 0.16.0 NOTES.md measured routes, seed 173. Retain the older .95 sweep separately.
const baseline={
  stock:[7,16,25,333.5,12],
  active:[7,16,25,363.5,13],
  teacher:[7,17.5,30,363.5,13],
  buyer:[7,16,25,370.5,13],
  early:[7,16,25,383.5,13],
  late:[8.5,20,30,363.5,13],
  grinder:[7,12,20.5,418.5,14],
  newcomer:[7,16,22.5,379.5,13],
  strong:[7,16,25,345.5,12],
  expert:[6.5,15.5,22.5,299,10],
  clumsy:[7.5,16.5,27.5,418,14],
  idle:['—','—','—','—','—']
};
const fastHands={stock:[5.5,12.5,25,181.5,7],strong:[5.5,12.5,25,204.5,7]};
const aliases={'active-performer':'active','early-bower':'early','late-bower':'late','trick-grinder':'grinder','idle-only':'idle'};
const policies=flags.policy?.split(',').map(id=>aliases[id]??id)??Object.keys(baseline);
const names=['moon','bird','bite','lamp','call','street','answer','towns','night'];
const print=(...cells)=>{if(csv)console.log(cells.map(c=>String(c??'').replaceAll('"','""')).map(c=>'"'+c+'"').join(','));};
print('tuning','policy','seed','quality','visits','controls','active_min','day','elapsed_s','event','job','rate','log10_rate','live_echoes','bought','price','pre_reset_rate','recovery_s','gap_s','payout_ratio','flag','unit_multiplier');
const logs=[], summary=[], levels=[], jobs=[], fails=[], tested=new Set();
const no=(reason)=>fails.push(reason);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8*Math.max(1,b),a+' vs '+b);
const actual=s=>[rate(s),tellingQuote(s).bonus];
// Branch through the public buy action. Check the player-visible, rounded
// percentage independently for one level and the entire available wallet.
function audit(s) {
  if (!s.jobs[0].student) return;
  for (const k of seats) auditLevel(s,k);
}
function auditLevel(s,k) {
    const key=[k,s.gear[k],s.schools>0,s.tours>0,s.classRig??0,s.places[k]??0].join('/');
    if(tested.has(key))return;
    // Max and auto can cross several rungs between observations.
    if(s.gear[k]>0) auditLevel({...s,gear:{...s.gear,[k]:s.gear[k]-1}},k);
    tested.add(key);
    for (const count of [1,'max']) {
      const copy=structuredClone(s);
      const first=view(copy).shop[k].price;
      const next=view({...copy,gear:{...copy.gear,[k]:copy.gear[k]+1}}).shop[k].price;
      copy.echoes=Math.max(copy.echoes,Math.ceil(first+(count==='max'?next:0)));
      const before=actual(copy);
      const quote=purchaseQuote(copy,k,count);
      const cash=copy.echoes;
      assert.equal(act(copy,{type:'buy',item:k,count}),!!quote);
      assert.ok(quote && quote.n>=(count==='max'?2:1));
      near(copy.echoes,Math.max(0,cash-quote.cost));
      assert.equal(copy.gear[k]-s.gear[k],quote.n);
      const lines=W.quoteRows(quote.rows).split('\n');
      const shared=lines[4]?.match(/^Both ([+-]\d+)%$/);
      assert.equal(!!shared,Math.round(100*quote.rows[0].gain)===Math.round(100*quote.rows[1].gain));
      assert.equal(lines.length,shared?5:4);
      actual(copy).forEach((x,i)=>{
        const change=x/before[i]-1;
        near(quote.rows[i].from,before[i]);near(quote.rows[i].to,x);
        near(quote.rows[i].delta,x-before[i]);near(quote.rows[i].gain,change);
        const own=lines[2*i+1].match(/([+-]\d+)%$/);
        assert.notEqual(!!shared,!!own);
        assert.equal(Number((shared??own)[1]),Math.round(100*change)||0);
      });
    }
}
const logR=s=>rate(s)?Math.log10(rate(s)).toFixed(3):'';
const mile=(m,d)=>m!=null?m+' / '+d:'—';
function measure(seed,route) {
  assert.ok(Object.hasOwn(baseline,route));
  const q=+(flags.quality??quality[route]??.8);
  assert.ok(q>0 && q<=1);
  const id=route+(seeds.length>1?' '+seed:'');
  const prefix=[revision,route,seed,q,visits.join('x'),controls.join('+')];
  let before=0,active=0,time=0,work=0,live=0,bought=0,gaps=0,losses=0,falls=0,flagCount=0,maxPair=1;
  const past=new Map(),pending=[],recovered=[],points={},samples=[5,10,20,30,60,120,180,240];
  let finished=false;
  const emit=(s,event,info={})=>{
    const t=info.time??time;
    print(...prefix,(info.a??active)/60,Math.floor(t/86400)+1,t,event,info.job??s.job,
      rate(s),logR(s),info.live,info.item,info.price,info.from,info.recovery,info.gap,info.ratio,info.flag,info.multiple);
  };
  if(route==='idle'){
    const s=create(seed);s.kitchen=true;
    for(let d=0;d<14;d++){offline(s,86400);time+=86400;emit(s,'absence',{gap:86400});}
    assert.equal(s.lifetime,0);assert.equal(s.completed,0);
    summary.push([id,...baseline.idle,...baseline.idle]);return;
  }
  function reset(s,kind,from,job,t,auto) {
    const drop=rate(s)<from;
    if(drop)pending.push({from,t,kind});
    if(!finished && drop){losses++;falls=Math.max(falls,1-rate(s)/from);}
    emit(s,(auto?'auto ':'')+kind,{from,time:t,job,recovery:drop?'':0});
    if(kind==='tour'){
      for(const k of seats) {
        const branch=structuredClone(s);branch.echoes=1e8;
        for(let i=0;i<3;i++){
          assert.ok(view(branch).shop[k].price<=90*rate(branch),'unaffordable after tour');
          assert.ok(act(branch,{type:'buy',item:k}));
        }
      }
    }
  }
  const observe=(s,a,t,away)=>{
    const elapsed=t-time;
    time=t;active=a;work=s.work;
    if(away && elapsed)emit(s,'absence',{gap:elapsed});
    if (!away) {
      for(const m of samples)if(a===60*m)points[m]=logR(s)||'—';
      if(!fast)emit(s,'sample');
    }
    for(let i=pending.length-1;i>=0;i--)if(rate(s)>=pending[i].from){
      const [p]=pending.splice(i,1);
      if(!finished)recovered.push(t-p.t);
      emit(s,'recovered '+p.kind,{from:p.from,recovery:t-p.t});
    }
    audit(s);
    if(!finished && s.completed>=7){finished=true;points.end=logR(s);}
  };
  const policy={scoredOpening:true,route:route==='expert'?'strong':route,schedule:[...visits,q],controls,stop:fast,
    gap(a,t,n){if(n>8){if(!finished)gaps++;print(...prefix,a/60,1+Math.floor(t/86400),t,'free slot','','','','','','','','',n);}},
    purchase(k,n,price,s){auditLevel(s,k);emit(s,'auto purchase',{time:time+s.work-work,item:k+' '+n,price});},
    reset(s,kind,from,job){reset(s,kind,from,job,time+s.work-work,true);},
    before(a,s){before=rate(s);if(a.type==='license'){
      assert.ok(controls.includes(a.item)&&s.stars>=view(s).licenses[a.item]);
      assert.ok(seats.includes(a.item)?s.bands.some(Boolean):s.tours && s.completed>=3);
    }},
    action(a,s,bonus,at,t){
      active=at;time=t;work=s.work;
      const kind=a.type??(a.trick?'medal':'learn');
      if(['encore','tour','school','open'].includes(kind))reset(s,kind,before,a.job,t,false);
      else if(kind==='production' && bonus>0){
        const duration=Math.min(a.creditedSeconds??a.seconds,300);
        const unit=bonus/(a.openingRate*duration);
        const key=[a.job,duration,a.streak,a.banked.toFixed(4)].join('/');
        const last=past.get(key);
        const ratio=last?Math.max(bonus/last.min,last.max/bonus):1;
        const flag=ratio>2?'raw >2x':'';
        if(!finished){maxPair=Math.max(maxPair,ratio);if(flag)flagCount++;}
        // A changed company can legitimately double the rate. Same work
        // must stay predictable once that quoted rate is factored out.
        if(last && Math.max(unit/last.minUnit,last.maxUnit/unit)>2)no(id+' unexplained payout '+key);
        past.set(key,{min:Math.min(bonus,last?.min??bonus),max:Math.max(bonus,last?.max??bonus),
          minUnit:Math.min(unit,last?.minUnit??unit),maxUnit:Math.max(unit,last?.maxUnit??unit)});
        emit(s,kind,{live:bonus,job:a.job,ratio,flag,multiple:unit});
      } else emit(s,kind,{live:bonus||'',job:a.job??a.trick,item:a.item,price:a.type==='buy'?policy.wallet-s.echoes:''});
      if(!finished)live+=bonus;
    }};
  const pre=policy.before;
  policy.before=(a,s)=>{policy.wallet=s.echoes;pre(a,s);};
  const r=run('c',+(flags.days??(fast?28:250)),0,false,seed,false,true,(s,a,t,away)=>{
    if(!finished)bought=Object.values(s.purchases??{}).reduce((sum,x)=>sum+x,0);
    observe(s,a,t,away);
  },policy);
  const {first:f,unlock:u,signed,ended}=r;
  const d=signed[7]?.day;
  const after=[f.bird,f.bite,f.school,ended??'—',d??'—'];
  const prior=q===.95 && fastHands[route] ? fastHands[route] : baseline[route];
  summary.push([id,...prior,...after]);
  logs.push([id,...samples.map(m=>points[m]??'—'),points.end??'—',Math.round(live),bought,losses,
    (100*falls).toFixed(2)+'%',recovered.sort((a,b)=>a-b)[Math.floor(recovered.length/2)]??'—',gaps,flagCount,maxPair.toFixed(1)]);
  jobs.push([id,...names.map((_,i)=>mile(u[i+1]?.minute,u[i+1]?.day)),mile(ended,d)]);
  for (const [i,n] of names.entries())if(u[i+1])print(...prefix,u[i+1].minute,u[i+1].day,'','unlock '+n,i+1);
  for(const [k,m] of Object.entries(f))print(...prefix,m,Math.max(1,Math.ceil(m/(visits[0]*visits[1]))),'','first '+k);
  if(ended)print(...prefix,ended,d,'','ending',7);
  if(!r.safe)no(id+' nonfinite');
  {
    if(!(ended>=240 && ended<=480 && d>=7 && d<=14))no(id+' ending '+ended+' day '+d);
    if(!(f.bird>=4.8 && f.bird<=11.2 && f.bite>=10.2 && f.bite<=23.8 && f.school>=16.2 && f.school<=30))no(id+' opening '+after);
    if(route==='stock'){
      const goals={knock:1,counter:2,wick:2,copy:3,forecast:7,bird:8,stars:12,auto:13,bite:17,order:24,school:27,lamp:28,opening:30};
      let prev=0;
      for(const [k,goal] of Object.entries(goals)){
        if(!(f[k]>=prev && f[k]<=30 && Math.abs(f[k]-goal)<=.4*goal)) no(id+' first 30 minutes '+k+' '+f[k]);
        prev=f[k];
      }
    }
    levels.push(ended);
  }
}
if(!csv)checkOpening();
for (const seed of seeds)for (const route of policies)measure(seed,route);
if(!Object.keys(flags).length){
  const bow=route=>summary.find(row=>row[0]===route)[6];
  assert.ok(bow('clumsy')-bow('strong')>baseline.clumsy[0]-baseline.strong[0],'first-bow gap must exceed 0.16.0');
}
// 0.22.0 observed with the same seed and stock 3 x 10 minute visits.
if(fast && !Object.keys(flags).length){
  const previous={
    active:[7,16,22.5,354,12], teacher:[7,17.5,30,354,12], buyer:[7,16,22.5,353,12],
    early:[7,16,22.5,379,13], late:[8.5,20,30,340.5,12], grinder:[7,20,24,407.5,14],
    newcomer:[7,16,22.5,364.5,13]
  };
  for(const [id,old] of Object.entries(previous)){
    const current=summary.find(row=>row[0]===id).slice(6);
    old.forEach((n,i)=>assert.ok(Math.abs(current[i]/n-1)<=.05,id+' moved over 5%: '+current));
  }
  const played={
    stock:[7,16,22.5,333.5,12],active:[7,16,22.5,354,12],teacher:[7,17.5,30,354,12],
    buyer:[7,16,22.5,353,12],early:[7,16,22.5,379,13],late:[8.5,20,30,348.5,12],
    grinder:[7,19.5,23.5,398.5,14],newcomer:[7,16,22.5,371.5,13],
    strong:[5.5,12.5,25,335.5,12],expert:[6.5,15.5,22.5,289.5,10],clumsy:[7.5,16.5,27.5,419,14]
  };
  console.table(Object.entries(played).map(([id,old])=>{
    const now=summary.find(row=>row[0]===id).slice(6);
    old.forEach((n,i)=>assert.ok(Math.abs(now[i]/n-1)<=.05,id+' moved over 5% from 0.24.0'));
    return {id,'0.24.0':old.join(' / '),[VERSION]:now.join(' / ')};
  }));
  const steady=[];
  for(const [score,noShop,shop] of [[45,120,270],[65,184,428],[90,230,535]]){
    const q=score/100, state={...create(173),kitchen:true};
    for(let i=0;i<5;i++)telling(state,q);
    const bought=opening(false,Array(5).fill(score)).rows.slice(0,5).reduce((t,r)=>t+r.earned,0);
    assert.ok(state.personal<=noShop && bought<=shop);
    const r=run('c',28,0,false,173,false,true,undefined,{scoredOpening:true,route:'stock',schedule:[3,10,q],stop:true});
    const bow=r.first.bird;
    assert.ok(Math.abs(bow/[9,7.5,5.5][steady.length]-1)<=.05);
    if(score===65)assert.ok(bow>=6 && bow<=9);
    if(score===90)assert.ok(bow>=5);
    steady.push({score,bow,firstFive:state.personal,withShopping:bought});
  }
  console.table(steady);
  console.log('PASS seven routes versus 0.22.0 and three steady hands');
}
if(levels.length && Math.max(...levels)>1.6*Math.min(...levels))no('route spread over 1.6');
const idle=create(173);idle.kitchen=true;
for(let i=0;i<5;i++)telling(idle,.73);
act(idle,{job:1,parts:[.73,.73,.73],style:[0]});enrol(idle.jobs[0]);
let wait=0;
while(!view(idle).forecasts.encore.canReset && wait<86400){step(idle,1);wait++;}
assert.ok(wait<86400);
const table=(headers,rows)=>[headers,headers.map(()=> '---'),...rows].map(r=>'| '+r.join(' | ')+' |').join('\n');
const routeTable=table(['Policy','Old bow','Tour','School','End','Day','Bow','Tour','School','End','Day'],summary);
if(!csv)console.log(routeTable);
console.error('Nell alone to bow '+wait+'s. Verified '+tested.size+' distinct prop levels and contexts.');
if(write){
  const doc=new URL('./NOTES.md',import.meta.url);
  const token='<!-- pace:start -->', end='<!-- pace:end -->';
  const old=readFileSync(doc,'utf8');
  const generated=[token,'## Measured routes · '+revision,
    'Seed '+seeds.join(', ')+'. '+visits.join(' × ')+' minutes daily. Minutes count active play. The default comparison uses 0.16.0 on the left and the current build on the right. Each job is shown as minute / day. The ending is signing Answer. An em dash means unreached.',
    routeTable, '### Prices for the next six purchases',priceTable(), '### Production · sim.js, econ.js and take.js',
    equation(),
    '### log₁₀(company echoes/s) by active minute',
    table(['Route',5,10,20,30,60,120,180,240,'End','Live','Levels','Drops','Largest','Median back (s)','Free slots','>2×','Max pair'],logs),
    'Totals through Answer. Live counts paid work. Levels count manual and automatic purchases. Recovery is elapsed time to the next observed rate at or above each pre-reset rate, including absences. Medians exclude unrecovered drops. Free slots are unallocated 30-second planning intervals over eight seconds, distinct from page input gaps. CSV marks absences separately. Each show is compared with all earlier shows with identical job, seconds, streak and banked work. Counts are flagged shows. Raw changes over 2× are flagged even when the advertised company rate changed. Changes over 2× per quoted live second fail.',
    '### First available job',table(['Route',...names,'End'],jobs),
    'Waiting after Nell takes over at .73, five complete tellings and no purchases qualifies for a bow in '+wait+' seconds. Without the first hand the rate stays zero.',end].join('\n\n');
  writeFileSync(doc,old.includes(token)?old.slice(0,old.indexOf(token))+generated+old.slice(old.indexOf(end)+end.length):generated+'\n\n'+old);
}
if(fails.length){console.error(fails);process.exitCode=1;}
else console.error('PASS pace, applied deltas, permitted purchases and live payouts');
function priceTable(){
  const rows=[];
  function record(name,s){
    rows.push([name,...seats.map(k=>{
      const c=structuredClone(s);
      return Array.from({length:6},(_,n)=>{
        c.gear[k]=n;
        return Math.ceil(view(c).shop[k].price);
      }).join(' · ');
    })]);
  }
  const s=structuredClone(idle);
  record('First show',s);
  for (const [index,type] of ['encore','tour','school','encore'].entries()){
    if(index===1 || index===2){
      const job=index+1;
      assert.ok(act(s,{job,parts:[.73,.73],style:[0]}));
      enrol(s.jobs[index]);
    }
    s[type].gross=Math.max(s[type].gross,view(s).forecasts[type].next.amount+1);
    assert.ok(act(s,{type}));
    record(['Bow','Tour','First school','Later bow'][index],s);
  }
  return table(['After','Light','Screen','Seats'],rows);
}
function equation(){
  return [
    'Let S(x,k) = x/(x+k). Company R = T × G × A × (1 + 4S(bookings,5)) × [1 + .64ΣS(recordᵢ,55)(1 + .20S(Screen,4))] × ∏Fᵢ × spread × familiarity × (1 + .1 guest) × venue. Windy square pays 1.20 while booked. Other venues pay 1. Bookings and records saturate. Spread grows toward 2.5 after Answer. Familiarity falls toward .16 after Towns, softened by fresh variations.',
    'T is zero until the first helper. On the new route, before a bow, T = clamp(1.30 × audienceRamp, .18, 1.46). Later T is 1.46 until school, then 1. Old saves without a scored opening keep the original ramp in tempo(). G starts as 1.11ʷ 1.10ᶜ 1.08ˢ. At school G = [1 + converted + Σ powerᵢ (effectiveᵢ + lastingᵢ)(1 + .28 pupilsᵢ)] × 1.006^Σmax(0,levelᵢ−4). Powers are .45/.70/1. Effective levels above four count 40%. A is the rebuilding or stored applause factor, otherwise 1 + 2S(applause,3). The first six bows convert equipment. After touring at most 3× carries per pre-school bow. Add followers to G after multiplication. The first Tour and School each set followers to max(0, 1.18 × prior rate / fresh rate − 1). A starts at .70 and reaches 1 after receipts equal 160 s of the starting rate.',
    'F = (1 + .03f)[2^q + I(Moon) .14(max(0,q−.60)/.30)²]. Credited q = h + f(.92b−h)/7. For best b, h starts at .30b, approaches .70b exponentially (183.52 s) and approaches .90b in lessons. f counts up to three kept flourishes.',
    'Live credits = U × difficulty × [min(seconds,300) × (4.45 + 2.65S(P,30)) + 48I(first streak)]. P = work × (1 + .15 level) × (1 + .1 specialty classes), with double Bird work and 4log₂(max(1,work)) for Bite. Hard pays 1.35×. U locks at curtain-up. During the first bow rebuild, divide by .72 to retain the original live audience. During a school rebuild use settled applause. Outside a rebuild, when a buyer is due within 78 seconds, use the higher of R and the simulated rate at 78 seconds. Never reprice at the end. Before school multiply R by carry × (1.08/1.11)^w (omit this ratio with followers) (1.13/1.10)^c (1.16/1.08)^s. On the new route before Tour replace T with 1.46 and apply the live audience in liveUnit(). Two listeners start at the window. From the third paid telling a score of 30 brings one guest at two listeners, otherwise two. At five or more listeners scores of 65 and 90 each add another. The cap is eight, nine at 90. Six more units of live work bring one more, up to twelve. The first bow guarantees .84 reach and uses live prop bases 1.08, 1.10 and 1.12 until the next bow or Tour. A second bow sets reach at .40 until Tour. Legacy saves without scored lessons keep their earlier first bow boost. After school multiply R by 1.02^c 1.05^s. A newly improved trick uses the closing unit without the first-bow boost × capped seconds × (2 + 2 quality). A completed telling pays grade × current listeners × (1 + total prop levels). Grades start at 1 and each multiple of ten through 90. Paid Practice earns at least the ceiling of concurrent helper earnings × (.5 + score/100). A zero score earns nothing.'
  ].join('\n\n');
}
