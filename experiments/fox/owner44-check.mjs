import {test} from 'node:test';
import assert from 'node:assert/strict';
import {page,through,tree} from './harness.mjs';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import * as g from './sim.js';
import {list} from './test-roster.mjs';
import {rungState} from './frame.js';
import {words as W} from './text.js';
const sample=(name='night')=>{const d=unpack(structuredClone(saves[name]));d.run.company=g.restore(d.run.company);d.run.after=[];return d;};
const open=async (d=sample(),setup)=>{const p=await page(390,844,JSON.stringify({...d,at:Date.now()}),'',false,false,false,setup);through(p);return p;};
const rig={wicks:12,cloth:11,seats:10};
const mark=(p,id)=>p.get('marks').children.find(b=>b.dataset.action==='page-'+id);
const read=(p,id)=>tree(p.get,id)[0]?.label??'';
test('1 Hz timer alone pays the same as frames, no double credit on resume',async t=>{
 // Keep time spent loading the harness out of both 60-second intervals.
 t.mock.method(Date,'now',()=>1800000000000);
 const d=sample();d.run.company.auto={wicks:true,cloth:true,seats:true};
 const play=async slow=>{
   const timers=[];
   const p=await open(d,()=>{window.setInterval=fn=>timers.push(fn);});
   p.goPage('stage');p.frame();
   assert.ok(Math.abs(p.state().run.company.work-d.run.company.work)<.25);
   for(let second=0;second<60;second++)if(slow){p.elapse(1000);timers.forEach(fn=>fn());}else p.frames(60);
   const end=p.state().run.company;p.frame(0);
   assert.ok(Math.abs(p.state().run.company.work-end.work)<.26);
   return end;
 };
 const front=await play(false),back=await play(true);
 assert.ok(Math.abs((back.lifetime-d.run.company.lifetime)/(front.lifetime-d.run.company.lifetime)-1)<.02);
 assert.deepEqual(front.gear,back.gear);
});
test('diminishing returns on props and parts, spread within 15% of best',()=>{
 const s=sample().run.company;s.gear={...rig};
 const pay=places=>g.rate({...s,places});
 for(const key of [...Object.keys(rig),...list.slice(0,8)]){
   const at=n=>pay({wicks:0,cloth:0,seats:0,[key]:n});
   assert.ok(at(1)-at(0)>at(2)-at(1)+1e-6,key);
 }
 const spread=pay({wicks:5,cloth:5,seats:5});
 assert.ok(spread>pay({wicks:0,cloth:0,seats:15})*1.15);
 const plan=g.seatPlan(s);
 assert.ok(spread>=.85*pay(plan.places));
 for(const key of list.slice(0,8))assert.ok(g.sparkGain(1)>g.sparkGain(2));
});
test('spare count, goal, highlighted School row, Best next one seat',async()=>{
 const d=sample();d.run.company.gear=rig;d.run.company.jobs[8].showBest=85;
 const p=await open(d);p.goPage('stage');
 assert.equal(mark(p,'school').dataset.count,'15');
 assert.match(read(p,'climb'),/Place helpers for best.*a second/);
 p.press('climb');assert.equal(g.view(p.state().run.company).unplaced,0);
 p.press('undoBuy');assert.equal(mark(p,'school').dataset.count,'15');p.goPage('school');
 assert.ok(p.get('pupils').children.some(r=>r.dataset.best==='yes'));
 for(let n=0;n<4;n++){
   const s=p.state().run.company,k=g.seatPlan(s).best;
   p.press('bestMove');assert.equal(p.state().run.company.places[k],(s.places[k]??0)+1);
 }
});
test('11.5M stays put when every payback exceeds ten minutes',()=>{
 const s=sample().run.company;s.echoes=11500000;s.gear={...rig};
 s.auto={wicks:true,cloth:true,seats:true};
 for(const k of Object.keys(rig)){const q=g.purchaseQuote(s,k);assert.ok(q.cost/q.rows[0].delta>600);}
 g.step(s,30);assert.deepEqual(s.gear,rig);assert.ok(s.echoes>=11500000);
 assert.ok(g.act(s,{type:'buy',item:'wicks'}));
});
test('Opening price survives spending and Bow, both prices payable',()=>{
 const s=sample().run.company;s.echoes=7.5e6;s.encore.gross=1e8;
 const cost=g.partEchoes(s,1);
 assert.ok(cost>0);assert.ok(g.act(s,{type:'encore'}));
 assert.equal(g.partEchoes(s,1),cost);
 assert.equal(g.act(s,{type:'open',job:1}),false);
 s.echoes=cost;assert.ok(g.act(s,{type:'open',job:1}));assert.equal(s.echoes,0);
});
test('Parts counts ready nights, hold all matches costs and rate, Stars counts affordable',async()=>{
 const d=sample(),s=d.run.company;s.echoes=7.5e6;s.stars=24;
 const p=await open(d);p.goPage('parts');
 const n=+mark(p,'parts').dataset.count;
 assert.ok(n>=7);assert.ok(+p.get('stars').dataset.count>0);
 const before=p.state().run.company,all=g.openings(before);
 assert.equal(all.jobs.length,n);assert.match(read(p,'openAll'),/echoes.*sparks.*%/);
 p.hold('openAll');
 const after=p.state().run.company;
 assert.ok(Math.abs(after.echoes-before.echoes+all.cost-(after.lifetime-before.lifetime))<100);
 assert.ok(Math.abs(g.rate(after)/g.rate(before)-all.ratio)<.001);
});
test('School after Night is reachable',()=>{
 const s=sample().run.company;
 assert.ok(g.view(s).forecasts.school.requirement<1e9);
});
test('repeat visible on Stage for three seconds after load, never in sheet',async()=>{
 const d=sample(),s=d.run.company;d.run.page='stage';s.auto.encore=true;s.orders.encore={when:'peak',value:1};s.encore.age=500;s.encore.gross=1e8;
 const p=await open(d);p.frames(290);
 assert.equal(p.state().run.company.encores,s.encores);
 p.press('curtain');p.frames(360);
 assert.ok(p.get('cancelOrder').hidden);
 p.press('close');p.frames(60);assert.ok(!p.get('cancelOrder').hidden);
 p.frames(118);assert.equal(p.state().run.company.encores,s.encores);
 p.frames(80);assert.ok(p.state().run.company.encores>s.encores);
});
for(const k of ['encore','tour','school'])test(k+' repeat goes on at purchase and appears on Manager and Curtain',async()=>{
 const d=sample(),s=d.run.company;s.stars=60;d.run.manual.school=5;
 const p=await open(d);p.press('stars');
 const button=tree(p.get,'wares').find(r=>r.el.dataset.action==='license-'+k).el;
 assert.ok(!button.disabled);button.click();p.press('close');
 assert.equal(p.state().run.company.orders[k]?.when,'peak');
 p.goPage('manager');assert.ok(tree(p.get,'rules').some(r=>r.el.dataset.action===k));
 p.press('curtain');const sw=tree(p.get,'ladder').find(r=>r.el.dataset.action==='order-'+k);
 assert.ok(sw && sw.el.getAttribute('aria-checked')==='true');
});
test('old Tour off migrates exactly once',()=>{
 let s=sample().run.company;s.version='0.43.1';s.auto.tour=true;
 s=g.restore(s);assert.equal(s.orders.tour?.when,'peak');
 assert.ok(g.act(s,{type:'order',target:'tour',when:'off'}));
 assert.equal(g.restore(s).orders.tour,undefined);
});
test('a lasting Light keeps six of 28',()=>{
 const s=sample().run.company;s.encore.gross=1e8;s.gear.wicks=28;s.lasting.wicks=1;
 assert.ok(g.act(s,{type:'encore'}));assert.equal(s.gear.wicks,6);
});
test('Tour reset loss and venue visible to first-time traveller',async()=>{
 const p=await open(sample('tour'));p.press('curtain');
 assert.match(read(p,'tour'),/now .+ · after .+ · rebuilt .+ a second,/);
 assert.match(read(p,'tour'),/1\.20/);
 p.hold('square');assert.equal(p.get('cameBack').textContent,'Tour booked');assert.match(read(p,'summaryBody'),/1\.20/);
});
test('School first five never followed by a second +5 threshold',async()=>{
 const p=await open(sample('school'));p.press('curtain');
 assert.doesNotMatch(read(p,'thresholdschool'),/\+5 after/);
});
test('a held pointer and the first ten seconds block scenes',async()=>{
 const d=sample('tour');d.run.page='stage';d.run.after=[{kind:'story',id:'bird'}];d.run.company.version='0.43.1';
 const p=await open(d);assert.ok(p.state().run.chapters.includes('bird'));
 p.frames(590);assert.ok(!p.get('scene').open);
 p.event('down',15);p.frames(300);assert.ok(!p.get('scene').open);
});
test('one kit key line and hand cue',async()=>{
 const p=await page(390,844,null,'?labRunSource=agent&keys=1');p.click('begin');p.frame();p.event('down',160);p.frame();
 assert.equal(document.body.children.filter(e=>e.className?.includes('kit-keys')).length,1);
 assert.ok(Number.isFinite(window.__foxCue.hand?.x));assert.equal(window.__foxCue.latched,true);
 p.event('up',160);p.frame();assert.equal(window.__foxCue.hand,null);
});
test('agent stage direct shows, never a guided show',async()=>{
 for(const [i,id] of list.entries()){
   const p=await page(390,844,null,'?labRunSource=agent&labStage=night&labShow='+id);
   const h=p.state().run;
   assert.deepEqual([h.job,h.mode,h.screen],[i+1,'production','play']);
   assert.ok((i?h.roles[i+1]:h).guidedShow);
 }
});
test('each first medal, including unsigned Night, pays one fifth of that part’s show once',()=>{
 for(let job=1;job<=9;job++){
   const s=sample().run.company;
   s.bands[job-1]=0;
   const before=s.lifetime, fee=Math.ceil(g.showQuote(s,g.showWork(job)).bonus/5);
   assert.ok(fee>0);
   assert.ok(g.act(s,{trick:job,band:1}));
   assert.equal(s.lifetime-before,fee);
   assert.ok(!g.act(s,{trick:job,band:1}));
   assert.equal(s.lifetime-before,fee);
 }
});
test('hidden interval advances the economy before the next visible paint',async()=>{
 const d=sample(),timers=[];
 const p=await open(d,()=>{window.setInterval=fn=>timers.push(fn);});
 p.frame();document.hidden=true;document.fire('visibilitychange');
 const before=p.state().run.company.lifetime;
 for(let i=0;i<60;i++){p.elapse(1000);timers.forEach(fn=>fn());}
 const after=p.state().run.company.lifetime;
 assert.ok(after>before);
 document.hidden=false;document.fire('visibilitychange');
 assert.ok(p.state().run.company.lifetime-after<.02*(after-before));
});

test('each Repeat can be disabled independently in Manager, including with Bow off',async()=>{
 const d=sample(),s=d.run.company;
 s.orders={};
 for(const k of ['tour','school','encore'])s.auto[k]=true;
 s.orders.tour={when:'peak',value:1};
 const p=await open(d);p.goPage('manager');
 const button=k=>tree(p.get,'rules').find(r=>r.el.dataset.action===k).el;
 for(const k of ['tour','school','encore']){
   const on=()=>button(k).getAttribute('aria-checked')==='true';
   assert.equal(on(),k==='tour',k);
   if(!on())button(k).click();
   assert.ok(on() && p.state().run.company.orders[k],k);
   button(k).click();
   assert.ok(!on() && !p.state().run.company.orders[k],k);
 }
});
test('a delayed callback cannot invent a past three-second warning',async()=>{
 const d=sample(),s=d.run.company;
 d.run.page='stage';s.auto.encore=true;s.orders.encore={when:'peak',value:1};s.encore.age=500;s.encore.gross=1e8;
 const p=await open(d);p.frame();p.frame(5400);
 assert.equal(p.state().run.company.encores,s.encores);
 assert.match(p.get('cancelOrder').textContent,/Bow in 3 s/);
 p.frames(179);assert.equal(p.state().run.company.encores,s.encores);
 p.frames(2);assert.equal(p.state().run.company.encores,s.encores+1);
});
test('hidden but still loaded before Tour pays from the last tick',async()=>{
 const d=sample('bird'),p=await open(d);
 p.frame();const start=p.state().run.company.work;
 p.elapse(4500);document.hidden=true;document.fire('visibilitychange');
 p.elapse(55500);document.hidden=false;document.fire('visibilitychange');
 assert.ok(Math.abs(p.state().run.company.work-start-60)<.25);
});
test('two repeats at +7 and +3, even with an unarmed funded School',()=>{
 for(const bookings of [0,1])for(const bowFirst of [false,true]){
   const s=sample().run.company;
   Object.assign(s,{applause:2,bookings,bowFirst});
   for(const k of ['encore','tour']){
     s.auto[k]=true;s.orders[k]={when:'peak',value:1};s[k].age=540;
   }
   s.encore.gross=g.view(s).forecasts.encore.requirement*49;
   s.tour.gross=g.view(s).forecasts.tour.requirement*8;
   s.school.gross=6e8;
   const v=g.view(s);
   assert.deepEqual([v.forecasts.encore.now.gain,v.forecasts.tour.now.gain],[7,3]);
   if(!bookings && !bowFirst){
     assert.match(rungState(s,v,'encore',1).wait,/Tour first/);
     const onlyBow=structuredClone(s);
     delete onlyBow.orders.tour;
     assert.equal(g.peakTarget(onlyBow),'encore');
     assert.doesNotMatch(rungState(onlyBow,g.view(onlyBow),'encore',1).wait,/Tour first/);
   }
   const log=[];
   g.step(s,540,null,(_,k)=>log.push(k));
   assert.equal(log[0],!bookings&&!bowFirst?'tour':'encore',JSON.stringify({bookings,bowFirst,log}));
 }
});
test('school and tour estimates account for falling tuition and a slow rebuild',async()=>{
 const d=sample('street'),s=d.run.company;
 d.run.manual.school=5;
 Object.assign(s,{applause:12,gear:{wicks:8,cloth:9,seats:8}});
 for(const k of ['tour','school'])Object.assign(s[k],{age:1660,gross:4e6});
 Object.assign(s.encore,{age:500,gross:0});
 assert.notEqual(g.advice(s).best,'tour');
 const p=await open(d);p.press('curtain');
 assert.match(read(p,'tour'),/Wait/);
 assert.doesNotMatch(read(p,'tour'),/about 1 min to recover/);
 assert.match(read(p,'school'),/about \d+ min at this pace · about \d+ Tours? away/);
});
test('the next spark percentage compares against the current staffed row',()=>{
 assert.ok(Math.abs(g.sparkGain(2)-.28*.78/1.28)<1e-9);
});
test('a scored unsigned show earns lifetime receipts before the take is signed',()=>{
 const s=sample().run.company,work=g.showWork(9,94);
 assert.ok(g.act(s,{...work,type:'production',score:94,passed:true,debut:true}));
 assert.ok(g.partEchoes(s,9)>0);
});
test('41 minutes away pays 84.5M, protects Bow and only repeats on a viable recovery',()=>{
 const s=sample().run.company;
 Object.assign(s,{gear:{wicks:13,cloth:13,seats:13},applause:1,bookings:48,venue:'square',
   auto:{encore:true,wicks:true,cloth:true,seats:true},orders:{encore:{when:'peak',value:1}}});
 s.places=g.seatPlan(s).places;
 for(const j of s.jobs.slice(0,8))j.rehearsal.record=5;
 s.encore.minimum=84650000;
 const before=s.lifetime,log=[];
 const buy=(k,n,price,state)=>log.push([k,state.work]),reset=(state,k)=>log.push([k,state.work]);
 g.offline(s,41*60,buy,reset);
 assert.equal(((s.lifetime-before)/1e6).toFixed(1),'84.5');
 assert.ok(Object.keys(rig).reduce((a,k)=>a+g.purchaseQuote(s,k).cost,0)<s.echoes);
 assert.deepEqual(log,[]);
 const at=s.work;
 const viable=structuredClone(s);
 g.step(s,60,buy,reset);
 assert.deepEqual(log,[]);
 assert.equal(g.waitingForBow(s),false);
 const q=g.advice(s).quotes.encore;
 assert.equal(q.reason,'rebuild');
 assert.equal(q.rebuildSeconds,null);
 // Without extra shows even the full set of buyers cannot restore that rate within two hours.
 const check=structuredClone(s);
 check.orders={};
 assert.ok(g.act(check,{type:'encore'}));
 g.step(check,7200);assert.ok(g.rate(check)<=q.before);
 // With three permanent levels on each prop the same order can recover.
 viable.lasting={wicks:3,cloth:3,seats:3};
 g.step(viable,60,buy,reset);
 assert.equal(log[0][0],'encore');
 assert.ok(log[0][1]-at<6);
 assert.ok(log.length>1 && log.slice(1).every(([k])=>Object.hasOwn(rig,k)));
});
test('Auto protects exactly a tenth of a ready goal, manual purchases are free to spend it',()=>{
 for(const opening of [true,false]){
   const s=sample().run.company;
   s.gear={wicks:1,cloth:2,seats:2};s.auto={wicks:true};s.orders={};
   for(const j of s.jobs)j.rehearsal.points=0;
   if(opening)s.jobs[0].rehearsal.points=500;
   else s.propGoal='seats';
   const goal=opening?g.partEchoes(s,1):g.purchaseQuote(s,'seats').cost;
   const level=g.purchaseQuote(s,'wicks');
   assert.ok(goal>0 && level.cost/level.rows[0].delta<=600);
   s.echoes=level.cost+.1*goal-1;
   assert.ok(!g.buyProps(s));
   assert.ok(g.act(structuredClone(s),{type:'buy',item:'wicks'}));
   s.echoes++;
   assert.ok(g.buyProps(s));
   assert.ok(Math.abs(s.echoes-.1*goal)<1e-6);
 }
});
test('an unseen scene waits ten seconds and for the pointer to lift',async()=>{
 const d=sample('bird');
 d.run.page='stage';delete d.run.lastMoment;
 d.run.chapters=['moon','encore'];d.run.after=[{kind:'story',id:'bird'}];
 const p=await open(d);
 p.frames(590);assert.ok(!p.get('scene').open);
 p.event('down',15);p.frames(300);assert.ok(!p.get('scene').open);
 p.event('up',15);p.frames(100);
 assert.ok(p.get('scene').open);
});
test('a held venue shows its own net rate and recovery',async()=>{
 const p=await open(sample('tour'));
 p.press('curtain');
 const b=p.get('square'),rates=p.get('ratestour'),loft=rates.textContent;
 p.event('down',5,b);p.frames(22);
 assert.notEqual(rates.textContent,loft);
 assert.match(rates.textContent,/a second, old pay back (in about \d+ min|in over 2 hours|right away)$/);
 p.event('cancel',5,b);p.frames(16);
 assert.equal(rates.textContent,loft);
});
test('a finished show survives all nine part switches in every storage slot',async()=>{
 for(const stage of ['',...Object.keys(saves)]){
   const d=sample(),h=d.run;
   for(const [i,j] of h.company.jobs.entries()){
     const book=i?h.roles[i+1]:h;
     Object.assign(book,{trained:true,guidedPlay:true});
     delete book.guidedShow;delete book.best.show;
     j.showBest=86+i;
   }
   const q=stage?'?labRunSource=agent&labStage='+stage:'';
   const {playtest}=await import('./storage.js');
   const store=new Map([[playtest(q).slot,JSON.stringify({...d,at:Date.now()})]]);
   const p=await page(390,844,store,q);through(p);
   for(const [i,id] of list.entries()){
     p.goPage('parts');p.press('partTitle');
     const b=p.get('rigs').children[i].children[0];
     assert.ok(b.getAttribute('aria-label').includes(String(86+i)),stage+' '+id+' '+b.getAttribute('aria-label'));
     b.click();p.idle();
     assert.doesNotMatch(read(p,'climb'),/Visit |Try the whole part|Beat your best/);
     assert.notEqual(p.get('playNext').dataset.detail,W.guidedShow,stage+' '+id);
   }
 }
});
test('new helpers wait at School and the notice appears once',async()=>{
 const p=await open(sample('school'));
 p.press('curtain');p.hold('classReset');
 const receipt=read(p,'summaryBody');
 assert.equal(receipt.split(W.frame.waitingClass(5)).length,2,receipt);
 assert.equal(mark(p,'school').dataset.count,'5');
});
test('the Manager keeps only the five latest automatic gains',async()=>{
 const d=sample(),s=d.run.company;
 d.run.autoLog=Array.from({length:5},(_,i)=>({type:'tour',gain:8-i,at:1800000000000-i*60000}));
 d.run.page='stage';s.auto.encore=true;s.orders.encore={when:'peak',value:1};s.encore.age=500;s.encore.gross=1e8;
 const p=await open(d);p.frames(370);
 p.goPage('manager');
 const log=p.state().run.autoLog;
 assert.equal(log.length,5);
 assert.equal(log[0].type,'encore');
 assert.deepEqual(log.slice(1).map(x=>x.gain),[8,7,6,5]);
 assert.match(read(p,'autoLog'),/\d+:\d+.*Bow.*\+\d+ applause.*Tour/);
});
test('bulk Auto and one-second Auto agree through lessons, rebuild and payback boundaries',()=>{
 for(const gear of [rig,{wicks:0,cloth:0,seats:0}]){
   const s=sample().run.company;
   s.gear={...gear};s.auto={wicks:true,seats:true,cloth:true};s.autoTier=3;s.echoes=1e10;
   s.jobs[0].student.quality*=.8;
   const split=structuredClone(s),long=[],short=[];
   g.step(s,1200,k=>long.push(k));
   for(let i=0;i<1200;i++)g.step(split,1,k=>short.push(k));
   assert.deepEqual(long,short);
   assert.deepEqual(s.gear,split.gear);
   assert.ok(Math.abs(s.lifetime/split.lifetime-1)<1e-9);
 }
});
test('two peak orders with insufficient gain stay in phase across long gaps',()=>{
 const s=sample().run.company;
 Object.assign(s,{gear:rig,applause:5,bookings:6,ovation:2.9});
 s.orders={encore:{when:'peak'},tour:{when:'peak'}};
 s.encore.gross=g.view(s).forecasts.encore.requirement;
 s.tour.gross=g.view(s).forecasts.tour.requirement;
 s.tour.age=7199.5;
 const split=structuredClone(s),long=[],short=[];
 g.step(s,1200,null,(_,k)=>long.push(k));
 for(let i=0;i<1200;i++)g.step(split,1,null,(_,k)=>short.push(k));
 assert.deepEqual(long,short);
 for(const k of ['encore','tour','school']){
   assert.ok(Math.abs(s[k].gross-split[k].gross)<.01);
   assert.ok(Math.abs(s[k].peak-split[k].peak)<1e-6,k);
 }
});
