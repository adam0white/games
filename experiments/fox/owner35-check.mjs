// 0.35.0 phone play, 2026-12-14. Use actual signed takes and the host handlers.
// Collect independent failures so the old page demonstrates each regression.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {act,step,offline,view,rate,resetQuote,trickBand,buyProps,restore,invitations} from './sim.js';
import {rungState,items} from './frame.js';
import {page,through,tree,environment} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {paintHouse} from './house.js';
import {automationWalk} from './bots.mjs';
import {rehearsal} from './coach.js';
import {handFor} from './page-bot.mjs';
import * as street from './jobs/street/rules.js';
import * as call from './jobs/call/rules.js';
const cases=[];
const test=(name,run)=>cases.push({name,run});
const saves=await reviewSaves();
const save=(name='answer-unlocked')=>structuredClone(saves[name].save);
const company=name=>save(name).run.company;
async function load(raw,w=414,h=725){
  const p=await page(w,h,JSON.stringify({...raw,at:Date.now()}));
  through(p);p.frame();return p;
}
function auto(s){
  for(const item of items){s.auto[item]=true;s.paused[item]=false;}
  s.orders={};s.pulse=0;
}
const affordable=s=>Object.values(view(s).shop).reduce((n,o)=>n+o.max,0);
test('0.34 keeps earned invitations, medals and repeat permission',()=>{
  const s=company();
  assert.equal(s.apprentices,12);
  s.version='0.34.0';s.school.gross=1.55e9;
  s.bands[0]=3;s.auto.encore=true;
  assert.ok(act(s,{type:'order',target:'encore',when:'peak'}));
  const loaded=restore(s);
  assert.equal(invitations(loaded),8);
  assert.equal(loaded.bands[0],3);
  assert.equal(loaded.orders.encore.when,'peak');
});
test('A1 + A3 timed controls',automationWalk);
test('A1 every second, 30 min',()=>{
  const s=company('after-bow');auto(s);s.echoes=10000;
  const purchases=[];
  for(let i=1;i<=1800;i++){
    step(s,1,item=>purchases.push(item));
    assert.equal(affordable(s),0,'at second '+i);
  }
  assert.ok(purchases.length>10);
  s.tours=1;s.echoes=99999;offline(s,.1);
  assert.equal(affordable(s),0);
});
test('A1 reprices after each level, gross stays spendable',()=>{
  const s=company(),buyer=structuredClone(s);
  auto(buyer);s.echoes=buyer.echoes=500000;
  const path=[],bought=[];
  while(affordable(s)){
    const choices=items.filter(k=>view(s).shop[k].max).map(item=>{
      const next=structuredClone(s);
      assert.ok(act(next,{type:'buy',item}));
      return {item,cost:(s.echoes-next.echoes)/(rate(next)-rate(s))};
    }).sort((a,b)=>a.cost-b.cost);
    path.push(choices[0].item);
    assert.ok(act(s,{type:'buy',item:path.at(-1)}));
  }
  buyProps(buyer,k=>bought.push(k));
  assert.ok(path.length>3);
  assert.deepEqual(bought,path);
  assert.deepEqual(buyer.encore,s.encore);
});
test('A1 all tabs and both drawers',async()=>{
  for(const id of ['stage','parts','manager','school','stars','library','curtain','settings']){
    const raw=save('night-unlocked'),s=raw.run.company;
    auto(s);s.echoes=0;
    for(const k of items)s.gear[k]=0;
    s.echoes=view(s).shop.wicks.price-1;
    const p=await load(raw);
    if(['stars','library','curtain','settings'].includes(id))p.press(id);
    else p.goPage(id);
    const first=p.state().run.company;
    p.frames(60);
    const after=p.state().run.company;
    assert.ok(items.some(k=>after.gear[k]>first.gear[k]),
      JSON.stringify([id,first.pulse,after.pulse,first.gear,after.gear,first.echoes,after.echoes]));
    assert.equal(affordable(after),0,id);
  }
});
test('A2 Auto and Buy all coexist',async()=>{
  const raw=save();auto(raw.run.company);raw.run.company.echoes=1e7;
  const p=await load(raw);p.goPage('stage');
  assert.ok(!p.get('buyAll').hidden);
  p.frames(65);
  assert.ok(p.get('buyAll').disabled);
  assert.equal(p.get('buyAll').textContent,'Buy all');
  assert.ok(!p.get('autoReason').hidden);
  assert.equal(p.get('autoReason').textContent,'Auto is buying');
});
function armed(k){
  const raw=save(),s=raw.run.company;
  auto(s);s.auto[k]=true;s.applause=s.bookings=1;
  s[k].gross=view(s).forecasts[k].next.amount*1.01;
  assert.ok(act(s,{type:'order',target:k,when:'peak'}));
  return raw;
}
for(const k of ['encore','tour','school']){
  test('A3 '+k+' in Book, cancel, repeat',async()=>{
    const raw=armed(k),n=raw.run.company[k+'s'];
    const p=await load(raw);p.press('library');p.frames(119);
    assert.equal(p.get('cancelOrder')?.hidden,false);
    p.press('cancelOrder');p.frames(240);
    assert.equal(p.state().run.company[k+'s'],n);
    assert.ok(!p.state().run.company.orders[k]);
    const r=await load(raw);r.press('library');r.frames(120);
    assert.equal(r.state().run.company[k+'s'],n);
    r.frames(180);
    assert.equal(r.state().run.company[k+'s'],n+1);
    assert.ok(r.get('drawer').open);
  });
}
test('A3 during Show only the buyer runs, the Bow waits for the result',async()=>{
  const raw=armed('encore'),n=raw.run.company.encores;
  const p=await load(raw);p.click('street');through(p);p.click('perform');through(p);
  const hand=handFor(p.state(),414,725,p.event);
  for(let i=0;i<6000 && p.get('card').hidden;i++){
    hand();p.frame();
    if(i===121){
      const h=p.state().run;
      assert.equal(h.screen,'play');
      assert.equal(affordable(h.company),0);
      assert.ok(h.after.some(m=>m.kind==='encore'));
      assert.ok(p.get('cancelOrder').hidden);
    }
  }
  assert.ok(!p.get('card').hidden);
  assert.equal(p.state().run.company.encores,n);
  assert.equal(p.get('cancelOrder').hidden,false);
  p.frames(181);
  assert.equal(p.state().run.company.encores,n+1);
});
test('A4 Curtain lists permanent levels',async()=>{
  const raw=save();raw.run.company.lasting.seats=3;
  const p=await load(raw);p.click('encore');
  assert.match(p.get('keeps').textContent,/Keeps Seats 3/);
});
test('A4 lasting levels earn before School and survive all three resets',()=>{
  for(const item of items){
    const s=company('school-ready');s.stars=50;
    const before=rate(s);
    for(let i=1;i<=3;i++)assert.ok(act(s,{type:'lasting',item}));
    assert.ok(rate(s)>before,item);
    for(const type of ['encore','tour','school']){
      s[type].gross=view(s).forecasts[type].next.amount;
      assert.ok(act(s,{type,specialty:1}));
      assert.equal(s.lasting[item],3);
      assert.ok(rate(s)>rate({...s,lasting:{...s.lasting,[item]:0}}));
    }
  }
});
test('B small gain, young cycle, next step',()=>{
  const s=company();s.encores=30;s.applause=90;s.ovation=3;delete s.rebuild;
  s.encore.gross=view(s).forecasts.encore.next.amount;s.encore.age=900;
  const q=resetQuote(s,'encore',1,false);
  assert.ok(q.sameProps>q.before && q.sameProps<1.15*q.before);
  const r=rungState(s,view(s),'encore',1);
  assert.ok(r.q && !r.worth);
  assert.match(r.label,/Wait.*applause.*against.*echoes/);
  const young=company('bow-ready');young.encore.age=0;
  assert.equal(rungState(young,view(young),'encore',1).worth,false);
});
test('B available Bow remains takeable',async()=>{
  const raw=save('after-bow'),s=raw.run.company;
  delete s.rebuild;
  s.encore.gross=view(s).forecasts.encore.next.amount;s.applause=10;
  const p=await load(raw);p.click('encore');
  assert.ok(!p.get('reset').disabled && !p.get('reset').hidden);
  p.hold('reset');
  assert.equal(p.state().run.company.encores,s.encores+1);
});
test('B Tour holds remain enabled beside Bow advice',async()=>{
  const raw=save('bird-tour-ready'),s=raw.run.company;
  s.encore.age=1200;s.encore.gross=1e6;delete s.rebuild;
  const p=await load(raw);p.click('tour');
  assert.match(p.get('ruling').textContent,/Possible.*Bow first.*against/);
  for(const venue of ['loft','square'])assert.ok(!p.get(venue).hidden && !p.get(venue).disabled);
  p.click('square');
  assert.equal(p.state().run.company.tours,s.tours+1);
});
test('C NEXT destinations, including ready and unfunded rungs',async()=>{
  for(const [key,n,to,target,edit] of [
    ['after-bow',1,'buyer'],['after-bow',1,'trick',0,s=>s.stars=0],
    ['bow-ready',1,'encore'],['bird-tour-ready',2,'tour',0,s=>s.tour.gross=0],
    ['school-ready',3,'school'],['bird-tour-ready',2,'practice'],
    ['watchman',2,'part',3],['after-bow',2,'lesson'],
    ['opening-night-ready',2,'open',4],['opening-night-ready',4,'open',4],
    ['opening-night-ready',1,'open',1,s=>{auto(s);s.encore.gross=0;s.jobs[0].rehearsal.points=6;}],
    ['opening-night-ready',1,'helper',0,s=>{
      auto(s);s.encore.gross=0;
      for(const j of s.jobs){j.rehearsal.points=0;if(j.take)j.scores=[50,50,50];}
    }]
  ]){
    const raw=save(key);edit?.(raw.run.company);
    const p=await load(raw);
    if(n===1)p.goPage('stage');
    else{p.goPage('parts');p.press('partTitle');p.get('rigs').children[n-2].click();p.idle();}
    assert.equal(p.get('climb').dataset.to,to,key+' '+n+' '+p.get('climb').textContent);
    let focused=false;p.get('moonTale').focus=()=>focused=true;
    p.press('climb');
    const h=p.state().run;
    assert.ok(h.screen!=='play'||h.mode==='learn',to);
    if(to==='practice')assert.ok(focused);
    if(to==='lesson'){through(p);assert.equal(p.state().run.mode,'learn');}
    if(['trick','buyer'].includes(to))assert.ok(p.get('drawer').open && !p.get('starShop').hidden);
    if(['encore','tour','school'].includes(to))assert.equal(p.get('reset').dataset.target,to);
    if(to==='helper')assert.equal(p.get('house').dataset.page,'school');
    if(target>1)assert.equal(+p.get('partTitle').dataset.job,target);
    if(to==='open'){
      assert.ok(!p.get('drawer').open && !p.get('openingRow').hidden);
      assert.equal(p.get('openingRow').dataset.current,'yes');
      const before=h.company.jobs[target-1].rehearsal.record;
      p.press('open');
      assert.ok(p.state().run.company.jobs[target-1].rehearsal.record>before);
    }
  }
});
test('C Street NEXT before 6 sparks',async()=>{
  const raw=save(),s=raw.run.company;
  s.jobs[5].rehearsal.points=0;
  for(const key of ['encore','tour','school'])s[key].gross=0;
  const p=await load(raw,320,568);p.click('street');
  assert.match(p.get('climb').textContent,/Opening night/);
  p.press('climb');
  assert.equal(p.state().run.screen,'house');
  assert.equal(p.get('house').dataset.page,'parts');
  assert.equal(p.get('openingRow').dataset.current,'yes');
  assert.match(tree(p.get,'openingRow')[0].label,/show.*record.*×.*echoes.*props/i);
  p.press('library');
  assert.match(tree(p.get,'archive')[0].label,/Street.*sparks.*show.*record.*×/i);
});
test('D unguarded Street input reproduces a 2.45 second empty show',()=>{
  const sim=street.create({mode:'production',seed:22,set:street.sets(22,8,'loft')});
  sim.step({...street.primary(sim.view()),down:true});
  for(let i=0;i<180 && !sim.done();i++)sim.step({down:false});
  assert.ok(sim.done() && sim.result().seconds<2.5 && !sim.result().banked);
});
for(const job of ['street','lamp','bite','call'])test('D '+job+' stray pointer',async()=>{
  const p=await load(save());p.click(job);through(p);p.click('perform');through(p);
  const tap=el=>{p.event('down',207,el,673);p.frame();p.event('up',207,el,673);};
  tap(document.body);tap(p.get('stage'));p.frames(320);
  assert.equal(p.state().run.screen,'play');
  assert.ok(!p.state().result);
  assert.equal(p.get('stage').dataset.armed,'yes');
  if(job==='street'){
    const samples=p.state().run.company.jobs[5].scores;
    tap(p.get('stage'));p.frames(240);
    assert.equal(p.state().run.screen,'house');
    assert.equal(p.get('sale').textContent,'Show not started');
    assert.deepEqual(p.state().run.company.jobs[5].scores,samples);
    assert.ok(!p.state().result);
  }
});
test('E 60 / 75 / 90',()=>assert.deepEqual([55,59,60,74,75,89,90,100].map(trickBand),[0,0,1,1,2,2,3,3]));
test('E gold is replay only',async()=>{
  const raw=save(),s=raw.run.company;
  s.bands.fill(3,0,s.completed);
  const p=await load(raw);p.press('stars');
  assert.equal(p.get('stars').dataset.pays,'');
  for(const r of p.get('tricks').children)assert.match(r.children[1].textContent,/replay/i);
});
test('F ten purchases ease together',()=>{
  const frame={c:environment()('stage').getContext('2d'),w:320,h:200,hud:1};
  let width;
  const scene={job:2,heard:{},thumb:(_,b)=>width=b.w,reels:false,plan:{deck:160,top:25}};
  const s=company();s.gear.cloth=0;
  function draw(t,motion='full'){
    paintHouse(frame,s,{},t,{look:'a',motion},'',0,null,scene);
    return width;
  }
  const a=draw(0);
  for(let n=1;n<=10;n++){s.gear.cloth=n;assert.equal(draw(.01),a);}
  const b=draw(.21), c=draw(.41);
  assert.ok(a<b && b<c);assert.equal(draw(.8),c);
  s.gear.cloth=0;assert.equal(draw(.81,'reduced'),a);
});
test('F visible viewport and G inner reach',()=>{
  const css=readFileSync(new URL('style.css',import.meta.url),'utf8');
  assert.ok(/#theatre\s*\{[^}]*position:\s*fixed[^}]*100dvh/.test(css));
  assert.match(css,/#openingRow\s*\{[^}]*scroll-margin/);
});
test('G Call direction and correction',()=>{
  const guide=rehearsal(call,{seed:12,set:call.sets(12,1)});
  for(let i=0;i<150;i++)guide.step({down:false});
  assert.match(guide.message,/Your turn\. Flick (left|right|up|down)\./);
  const p={...guide.hand,down:true}, d=guide.message.match(/Flick (\w+)/)[1];
  guide.step(p);guide.step({down:false,x:p.x+({left:.2,right:-.2}[d]??0),y:p.y+({up:.2,down:-.2}[d]??0)});
  assert.match(guide.message,/wrong direction/i);
  assert.ok(guide.message.includes(d));
});
test('G +1 always has a before and after',async()=>{
  const raw=save();raw.run.company.places={wicks:0,cloth:0,seats:raw.run.company.apprentices};
  const p=await load(raw);p.goPage('school');
  for(const r of p.get('pupils').children)assert.match(r.children[0].children[1].textContent,/\+1.*→/);
});
for(const {name,run} of cases){
  try{await run();console.log('PASS',name);}
  catch(e){console.error('FAIL',name,e.message.slice(0,220),e.stack.split('\n').find(line=>line.includes('owner35-check')));process.exitCode=1;}
}
