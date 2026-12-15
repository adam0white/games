// Replay the two December 15 UTC batches against the page and its public saves.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {page,through,tree,children} from './harness.mjs';
import {key} from './access-bots.mjs';
import {itinerary} from './navigation.js';
import {rungState} from './frame.js';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import {playtest} from './storage.js';
import * as game from './sim.js';
import {words as W,plural} from './text.js';
const agent='?labRunSource=agent',assist=agent+'&labAssist=1';
function sample(name){
  const data=unpack(structuredClone(saves[name]));
  data.run.company=game.restore(data.run.company);
  data.run.after=[];
  return data;
}
async function open(data,query=agent,seconds=0,setup){
  const text=JSON.stringify(data);
  const store=new Map([[playtest(query).slot,JSON.stringify({...JSON.parse(text),at:Date.now()-seconds*1000})]]);
  return page(390,844,store,query,false,false,false,setup);
}
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
test('English counts, including the last move, section, echo and star',()=>{
  const nouns='beats bookings bows bursts calls echoes gusts helpers knocks lessons levels lights listeners minutes moves nights openings pages pecks points purchases pushes records rehearsals rings Schools Seats seconds sections settings shows sparks stars tellings times towns Tours voices widths'.split(' ');
  // Independent list from the label inventory. A new template needs a test case.
  const forms=[...read('labels.json').matchAll(/#(?:[KMBT])? (?:more |new |prop |automatic )?([a-z]+s)\b/gi),
    ...read('text.js').matchAll(/counted\((?:\w+\([^)]*\)|[^,()\n]+),'(?:\w+ )?(\w+)'\)/g)];
  for(const [,unit] of forms)if(!['costs','applause','ms'].includes(unit))
    assert.ok(nouns.some(n=>n.toLowerCase()===unit.toLowerCase()),unit);
  const singular={echoes:'echo',pushes:'push',applause:'applause'};
  for(const n of [0,1,2]){
    for(const unit of [...nouns,'applause']){
      const expected=n===1?singular[unit]??unit.slice(0,-1):unit;
      assert.equal(plural(n,unit),expected);
      assert.equal(plural(String(n),'more '+unit),'more '+expected);
    }
    for(const [job,prod,unit] of [[1,true,'ring'],[1,false,'knock'],[2,true,'section'],[2,false,'move'],[8,false,'town']])
      assert.equal(W.leftCount(n,job,prod),n+' '+unit+(n===1?'':'s')+' left');
    assert.equal(W.frame.cost(n),n+(n===1?' star':' stars'));
    assert.equal(W.showEarned(String(n)),'This show +'+n+(n===1?' echo':' echoes'));
    assert.match(W.frame.gain(n,'bookings',2),n===1?/^\+1 booking /:/^\+[02] bookings /);
  }
  assert.equal(W.awayRepeats({encore:{count:2,gain:5},tour:{count:1,gain:1}}),'Bowed 2 times: +5 applause · Toured 1 time: +1 booking');
});
const controls=[
  ['first-bow','reset',s=>s.encores],['tour','loft',s=>s.tours],
  ['tour','square',s=>s.tours],['school','classReset',s=>s.schools],['bird','restart',s=>-s.encores],
  ['night','open',s=>s.jobs[0].rehearsal.record],['night','picker',s=>s.jobs[0].rehearsal.record]
];
for(const [name,id,value] of controls)test(id+' tap, latch and Escape',async()=>{
  for(const query of [agent,assist]){
    const data=sample(name),s=data.run.company;
    s.orders={};
    if(name==='night'){s.jobs[0].rehearsal.points=100;s.echoes+=game.partEchoes(s,1)*2+1000;}
    const p=await open(data,query);through(p);
    if(id==='restart')p.press('settings');
    else if(id==='open')p.goPage('stage');
    else if(id==='picker'){p.goPage('parts');p.press('partTitle');}
    else p.press('curtain');
    const button=id==='picker'?p.get('rigs').children[0].children[1]:p.get(id);
    assert.ok(!button.hidden&&!button.disabled,id);
    const now=()=>value(p.state().run.company),before=now();
    p.event('down',18,button);p.event('up',18,button);p.idle();
    if(query===agent){
      p.frames(45);assert.equal(now(),before,'short unassisted tap');
      const space=()=>{
        button.focus();button.fire('keydown',{key:' '});button.fire('keyup',{key:' '});
        p.frames(15);
        assert.ok(parseFloat(button.style['--held'])>0);
        assert.equal(now(),before);
      };
      space();key(p,'Escape');p.frames(35);assert.equal(now(),before,'cancelled');
      space();p.frames(24);
    }
    assert.ok(now()>before,query+' '+id);
    if(id==='reset'){
      const paints=[];
      // Read the actual write, with neither pagehide nor the five-second autosave.
      const reload=await page(390,844,p.store,query,false,false,false,get=>{
        get('stage').dataset=new Proxy({},{set(d,k,v){if(k==='scene')paints.push(v);d[k]=v;return true;}});
      });
      assert.equal(paints[0],'house');
      assert.equal(reload.state().run.company.encores,1);
      assert.deepEqual(reload.state().run.company.gear,{wicks:0,cloth:0,seats:0});
    }
  }
});
function accessible(p){
  const content=el=>el.hidden?'':[el.textContent,...(el.id?children.get(el.id)??[]:[]).map(k=>content(p.get(k))),...el.children.map(content)].join('');
  let n=0;
  for(const {el,control} of tree(p.get,'theatre')){
    if(!control&&el.getAttribute('role')!=='button')continue;
    const label=el.getAttribute('aria-label')||content(el);
    assert.ok(label.trim(),el.id||el.dataset.action);
    assert.doesNotMatch(label,/[a-z][A-Z]/,(el.id||el.dataset.action)+' '+label);
    n++;
  }
  return n;
}
test('all stage saves, composite button names, price and Bow explanation',async()=>{
  let checked=0;
  for(const name of Object.keys(saves)){
    const p=await page(320,568,null,agent+'&labStage='+name);through(p);
    const s=p.state().run.company;
    assert.equal(game.view(s).licenses.encore,6,name);
    const buy=n=>game.act({...structuredClone(s),stars:n},{type:'license',item:'encore'});
    assert.equal(buy(5),false);assert.equal(buy(6),!!s.encores);
    for(const dest of itinerary(s)){
      p.goPage(dest);checked+=accessible(p);
      if(dest==='parts'){p.press('partTitle');checked+=accessible(p);p.press('partTitle');}
    }
    p.goPage('stage');
    p.press('stars');checked+=accessible(p);
    const offer=tree(p.get,'wares').find(({el})=>el.dataset.action==='license-encore').el;
    assert.match(offer.textContent,/6 stars/);assert.equal(offer.disabled,!s.encores||s.stars<6);
    p.press('close');p.press('curtain');checked+=accessible(p);
    if(!game.view(s).forecasts.tour.canReset)assert.match(p.get('thresholdtour').textContent,/Tour: 1 applause and .+ echoes earned/);
    assert.match(p.get('bowCountHint').textContent,/earned this run/);
    p.press('close');p.press('curtain');assert.ok(p.get('bowCountHint').hidden);
    p.press('close');p.press('library');checked+=accessible(p);
    assert.match(tree(p.get,'archive')[0].label,/earned this run/);
    p.press('close');p.press('settings');checked+=accessible(p);p.press('back');
    p.get('climb').setAttribute('aria-label','GoalTry the whole part');
    assert.throws(()=>accessible(p),/GoalTry/);
  }
  assert.ok(checked>150);console.log('checked',checked,'button names');
});
function managed(name){
  const data=sample(name),s=data.run.company;
  s.auto={wicks:true,seats:true,cloth:true,encore:true,tour:true};
  for(const target of ['encore','tour'])assert.ok(game.act(s,{type:'order',target,when:'peak'}));
  data.run.chapters=Object.keys(W.chapters);
  s.watchLights=0;
  return data;
}
for(const [stage,funded] of [['street',true],['night',true],['night',false]])
test(stage+' 30 minutes open and away, repeats, cap and report, Tour funded '+funded,async t=>{
  t.mock.method(Date,'now',()=>1800000000000);
  const data=managed(stage),s=data.run.company;
  // Save a Tour that needs the next Bow. Test real settled payments after each reset.
  if(funded){
    s.tour.gross=game.view(s).forecasts.tour.requirement;
    s.tour.age=10000;
  }
  const displayed=await open(data);
  through(displayed);displayed.goPage('stage');displayed.frames(1800*60);
  const online=displayed.state().run.company;
  const p=await open(data,agent,1800),away=p.state().run.company;
  const summary=p.get('earlyReturn').textContent;
  for(const [name,word] of [['encores','Bowed'],['tours','Toured']]){
    const count=away[name]-s[name];
    if(funded||name==='encores')assert.ok(count>0);
    assert.equal(online[name],away[name],name);
    if(count)assert.ok(summary.includes(word+' '+count+' time'),summary);
    else assert.ok(!summary.includes(word));
  }
  for(const k of ['lifetime','echoes']){
    const start=k==='lifetime'?s.lifetime:0;
    assert.ok(Math.abs((away[k]-start)/(online[k]-start)-1)<.1,[k,away[k]-start,online[k]-start]);
  }
  console.log(stage,funded,'30 min earned, open and away',Math.round(online.lifetime-s.lifetime),Math.round(away.lifetime-s.lifetime),summary);
  const capped=structuredClone(s);
  game.offline(capped,86400);
  for(const k of ['encores','tours','lifetime'])assert.equal(capped[k],away[k]);
  const again=await page(390,844,p.store,agent);
  assert.equal(again.state().run.company.encores,away.encores);
  const noWatch=managed(stage).run.company;
  noWatch.tours=0;noWatch.encore.gross=1e7;
  const before=structuredClone(noWatch);game.offline(noWatch,1800);
  assert.equal(noWatch.encores,before.encores);assert.equal(noWatch.lifetime,before.lifetime);
});
test('Auto holds only for a Bow that would fire within a minute',()=>{
  const s=managed('night').run.company;
  s.applause=0;s.echoes=1e9;s.encore.age=10000;
  const threshold=game.view(s).forecasts.encore.requirement,speed=game.rate(s);
  s.encore.gross=threshold-61*speed;
  assert.equal(game.waitingForBow(s),false);
  s.encore.gross=threshold-60*speed;
  assert.ok(game.waitingForBow(s));
  assert.equal(game.buyProps(structuredClone(s)),false);
  s.encore.gross=threshold;
  assert.equal(game.peakTarget(s),'encore');
  assert.ok(game.waitingForBow(s));
  // The two-minute change of reset type still has more than a minute to run.
  s.bookings=1;s.encore.age=30;
  assert.equal(game.waitingForBow(s),false);
  s.encore.age=61;
  assert.ok(game.waitingForBow(s));
});
for(const page of ['stage','parts','school','manager'])test('an automatic Bow fires on '+page,async()=>{
  const data=managed('night'),s=data.run.company;
  s.applause=0;s.encore.age=10000;s.encore.gross=1e12;s.orders.tour=undefined;delete s.orders.tour;
  const p=await open(data);through(p);p.goPage(page);
  assert.equal(p.state().run.page,page);
  const before=p.state().run.company.encores;
  p.frames(145); // two quiet seconds after load
  assert.ok(!p.get('cancelOrder').hidden);
  assert.equal(p.state().run.company.encores,before);
  p.frames(200);
  assert.equal(p.state().run.company.encores,before+1);
  assert.equal(p.state().run.page,page);
});
test('a funded Bow that the pay test refuses does not stop Auto',async()=>{
  const data=managed('night'),s=data.run.company;
  s.applause=2;s.echoes=100000;s.encore.age=10000;
  const threshold=game.view(s).forecasts.encore.requirement;
  const speed=game.rate(s);
  s.encore.gross=threshold;
  assert.equal(game.advice(s).quotes.encore.reason,'small');
  assert.equal(game.waitingForBow(s),false);
  const richer=structuredClone(s);richer.echoes=1e9;
  assert.ok(game.buyProps(richer));
  const p=await open(data);through(p);p.goPage('stage');p.frames(30);
  assert.notEqual(p.get('autoLabel').textContent,'waiting for the Bow');
  assert.ok(!p.get('autoRing').hidden);
  p.press('curtain');
  const {wait:message,fill}=rungState(s,game.view(s),'encore',1);
  assert.match(message,/Repeat waits for \+15% pay · now \+11%/);
  assert.ok(fill>.70 && fill<.80);
  assert.ok(p.get('repeatWait').hidden);
  assert.equal(p.get('ruling').textContent,'Wait');
  assert.doesNotMatch(tree(p.get,'encore')[0].label,/Repeat waits/);
  p.press('close');p.goPage('manager');
  assert.ok(tree(p.get,'rules')[0].label.includes(message));
  p.press('curtain');p.press('planOrder');p.press('close');p.goPage('stage');p.frames(10*60);
  assert.ok(!p.get('autoRing').hidden);
  assert.notDeepEqual(p.state().run.company.gear,s.gear);
});
function play(p){
  p.press('playNext');through(p);
  const contract=p.state().run.showOffer;
  let flash=false;
  for(let t=0;t<9600 && p.get('card').hidden;t+=5){
    assert.ok(!p.get('scene').open);
    if(/^(press|tap|flick)/.test(window.__foxCue.want)||p.get('stage').dataset.wait){
      p.event('down',8);p.event('up',8);
    }
    p.frames(5);
    if(!p.get('catchFlash').hidden)flash=true;
  }
  assert.ok(!p.get('card').hidden);accessible(p);
  return {contract,flash};
}
test('Bite guided fee, fair quote, best quote, catch, star and repeat',async()=>{
  const data=sample('night'),h=data.run;
  Object.assign(h,{page:'parts',partsJob:3,job:3});
  const book=h.roles[3],j=h.company.jobs[2];
  Object.assign(book,{trained:true,guidedPlay:true});
  delete book.guidedShow;delete j.showBest;delete book.best.show;
  const p=await open(data,assist);through(p);
  assert.equal(p.get('playNext').dataset.job,'3');
  play(p);
  assert.ok(p.state().run.change.guided && p.state().run.change.liveEchoes>0);
  assert.match(p.get('showStar').textContent,/No star.*guidance/);
  p.press('go');through(p);
  assert.match(p.get('playNext').dataset.detail,/at a fair telling$/);
  const {contract,flash}=play(p);
  assert.equal(contract.usual,62);
  assert.ok(flash && !p.get('catchLine').hidden);
  assert.match(p.get('catchLine').textContent,/The catch: ×2/);
  assert.equal(p.state().result.banked,2**p.state().result.hits);
  assert.match(p.get('showStar').textContent,/^\+1 star.*first/);
  const best=p.state().run.company.jobs[2].showBest;
  p.press('go');through(p);
  assert.ok(p.get('playNext').dataset.detail.endsWith('best '+best));
  assert.equal(play(p).contract.usual,best);
  assert.match(p.get('showStar').textContent,/^No star: Tour, then match/);
  assert.match(W.starReason({prior:80,score:90,won:true}),/beat your best after Tour/);
  assert.match(W.starReason({prior:100,score:100,won:true}),/matched your best after Tour/);
});
test('queued stories and unlock moments wait for empty Stage and leave 20 s between starts',async()=>{
  const data=sample('tour'),h=data.run;
  h.after=[{kind:'story',id:'night'},{kind:'story',id:'towns'},{kind:'moment',id:'stars'}];
  h.chapters=['moon'];delete h.lastMoment;
  const p=await open(data,assist);
  play(p);p.frames(1440);
  assert.ok(!p.get('scene').open && !p.get('card').hidden);
  p.press('go');through(p);p.frames(1300);
  assert.equal(p.get('house').dataset.page,'parts');assert.ok(!p.get('scene').open);
  p.goPage('stage');p.press('curtain');p.frames(1300);
  assert.ok(!p.get('scene').open);
  p.press('close');
  const starts=[];
  for(const id of ['scene_night','scene_towns','stars']){
    for(let t=0;t<2000 && p.get('stage').dataset.moment!==id;t+=6)p.frames(6);
    const d=p.get('stage').dataset;
    assert.equal(d.moment,id);
    assert.ok(!p.get('drawer').open && p.get('card').hidden && p.get('house').dataset.page==='stage');
    starts.push(Number(d.momentAt));
    if(id!=='stars'){assert.ok(p.get('scene').open);p.press('sceneSkip');}
  }
  for(let i=1;i<starts.length;i++)assert.ok(starts[i]-starts[i-1]>=1200,starts);
});
test('a funded Tour without applause keeps its first price, and School priority matches public advice',()=>{
  const s=managed('night').run.company;
  const initial=game.view(s).forecasts.tour.requirement;
  assert.equal(s.applause,0);
  s.tour.gross=initial*10;
  assert.equal(game.view(s).forecasts.tour.requirement,initial);
  s.bookings=1;s.applause=1;s.encore.gross=1e7;s.school.gross=game.view(s).forecasts.school.requirement;
  assert.ok(game.advice(s).quotes.school.sameProps<game.rate(s));
  assert.notEqual(game.advice(s).best,'school');
  s.ovation=.4;
  assert.ok(game.advice(s).quotes.school.sameProps>game.rate(s));
  for(const first of [false,true])for(const armed of [false,true]){
    s.bowFirst=first;
    if(armed)s.orders.school={when:'peak'};
    else delete s.orders.school;
    const best=game.advice(s).best;
    assert.equal(best,'school');
    assert.equal(game.peakTarget(s),armed?'school':undefined);
  }
});

test('away eight minutes with the Bow four minutes off',()=>{
  const s=managed('night').run.company;
  const before=s.encores,threshold=game.view(s).forecasts.encore.requirement;
  s.auto.wicks=s.auto.cloth=s.auto.seats=false;
  s.encore.gross=threshold-240*game.rate(s);
  const now=s.work,at=[];
  game.offline(s,480,undefined,(c,k)=>{if(k==='encore')at.push(c.work-now);});
  assert.equal(s.encores,before+1);
  assert.ok(at[0]>=240 && at[0]<250,at);
});
