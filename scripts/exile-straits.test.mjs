import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, seaWalkable } from '../experiments/exile/frontier/tidewater.js';
import { seaPeople, seaVisit, seaChoose, seaGoal, seaLife, validStraits } from '../experiments/exile/frontier/story/straits.js';

const ports = ['roads','light','green','salt','arch'];
const automatic = { roads: 'roll', light: 'order', green: 'marks', salt: 'weight', arch: 'crew' };
const quiet = { roads: 'roll', light: 'rope', green: 'voices', salt: 'gauge', arch: 'log' };
const belt = { roads:'wood', light:'iron', green:'wood', salt:'wool', arch:'rope' };
const station = { light:'Tower', green:'Priory', salt:'Pans' };
const chart = (seed=7, difficulty='hearth') => ({ seed, difficulty, signals:[], day:1 });
const traveller = (bag={}) => ({ story:{generation:1}, bag:{...bag}, straits:null, xp:0 });

function inspect(w,p,site) {
  const before=structuredClone({w,p});
  const view=seaVisit(w,p,site);
  assert.ok(view);
  assert.deepEqual(JSON.parse(JSON.stringify(view)),view);
  assert.ok(view.choices.length<=4);
  assert.equal(new Set(view.choices.map(c=>c.id)).size,view.choices.length);
  assert.deepEqual({w,p},before);
  return view;
}
function ask(w,p,site,key) {
  const view=inspect(w,p,site);
  const offer=view.choices.find(c=>c.key===key);
  assert.ok(offer,key+' is unavailable at '+site+' · '+view.title);
  return offer;
}
function take(w,p,site,key) {
  const offer=ask(w,p,site,key);
  assert.equal(offer.disabled,'',offer.label+' · '+offer.disabled);
  const before=structuredClone({w,p});
  const result=seaChoose(w,p,site,offer.id);
  assert.equal(result.ok,true,result.message);
  assert.deepEqual(w,before.w);
  assert.deepEqual({...p,straits:before.p.straits},before.p);
  for(const field of ['xp','cost','reward'])assert.deepEqual(result[field],offer[field]);
  for(const [id,n] of Object.entries(result.cost)){
    assert.ok(Number.isSafeInteger(n)&&n>0&&p.bag[id]>=n);
    p.bag[id]-=n;
  }
  for(const [id,n] of Object.entries(result.reward))p.bag[id]=(p.bag[id]||0)+n;
  if(result.signal){
    assert.equal(result.signal,site);
    assert.ok(!w.signals.includes(site));
    w.signals.push(result.signal);
  }
  p.xp+=result.xp;
  assert.ok(validStraits(w,p));
  assert.ok(Buffer.byteLength(JSON.stringify(p.straits))<1024);
  return result;
}
function refuse(w,p,site,id) {
  const before=structuredClone({w,p});
  assert.equal(seaChoose(w,p,site,id).ok,false);
  assert.deepEqual({w,p},before);
}
function read(w,p,route=automatic){
  for(const site of ports)take(w,p,site,route[site]);
}
function permutations(list) {
  return list.flatMap((key,i)=>list.length===1?[[key]]:
    permutations(list.filter((_,j)=>j!==i)).map(rest=>[key,...rest]));
}

test('A free route exists in all 120 island orders. No combat, relatives, level, building or signal is required.',()=>{
  const paths=permutations(ports);
  assert.equal(paths.length,120);
  for(const [i,path] of paths.entries()){
    const w=chart(i,['hearth','winter','iron','road'][i%4]),p=traveller();
    assert.equal(seaGoal(w,p).site,'roads');
    for(const site of path){
      const offer=ask(w,p,site,automatic[site]);
      take(w,p,site,offer.key);
      refuse(w,p,site,offer.id);
      const next=seaGoal(w,p);
      assert.equal(next.done,false);
      if(p.straits.marks.length<5)assert.ok(!p.straits.marks.some(m=>m.site===next.site));
      p.straits=JSON.parse(JSON.stringify(p.straits));
    }
    assert.ok(['roads','arch'].includes(seaGoal(w,p).site));
    take(w,p,i%2?'arch':'roads','guide');
    const settle=ask(w,p,'arch','pilot');
    const ending=take(w,p,'arch','pilot');
    assert.equal(ending.ending,'pilot');
    assert.equal(seaGoal(w,p).done,true);
    assert.deepEqual(p.bag,{});
    refuse(w,p,'arch',settle.id);
    assert.ok(!inspect(w,p,'roads').choices.some(o=>o.key==='renew'));
  }
});

test('Two households cannot both pay for one signal. The other crew helps with the actual calls.',()=>{
  const w=chart(18,'winter');
  const stock={wood:4,rope:2,wool:2,iron:2};
  const a=traveller(stock), b=traveller(stock);
  read(w,b);
  assert.equal(ask(w,b,'roads','guide').xp,3);
  for(const site of ports){
    const claimed=ask(w,b,site,'raise');
    assert.deepEqual(claimed.cost,{[belt[site]]:2});
    const repair=take(w,a,site,'raise');
    assert.equal(repair.signal,site);
    refuse(w,b,site,claimed.id);
    assert.deepEqual(b.bag,stock);
    assert.match(inspect(w,b,site).text,/signal/i);
    assert.ok(!inspect(w,a,site).choices.some(o=>o.key==='raise'));
  }
  assert.equal(ask(w,b,'roads','guide').xp,9);
  assert.deepEqual(w.signals,ports);
  assert.deepEqual(a.bag,{wood:0,rope:0,wool:0,iron:0});
  assert.equal(a.xp,15);
  assert.equal(a.straits.marks.length,0);
  read(w,a);
  take(w,b,'roads','guide');
  take(w,b,'arch','commons');
  assert.equal(seaGoal(w,a).done,false);
  assert.equal(seaLife(w,a).stock,0);
  assert.equal(seaLife(w,b).stock,1);
});

test('A player can recover every call order from the printed strokes. A wrong call can be repaired once without losing anyone.',()=>{
  const calls=new Set();
  for(let seed=0;seed<30;seed++){
    const w=chart(seed),p=traveller();
    const lines=[];
    for(const site of ports){
      const result=take(w,p,site,automatic[site]);
      if(station[site]){
        const found=result.message.match(/(Tower|Priory|Pans) · ([123]) stroke/);
        assert.equal(found[1],station[site]);
        lines[Number(found[2])-1]=found[1];
      }
    }
    const answer=lines.join(' · ');
    calls.add(answer);
    const view=inspect(w,p,'roads');
    const good=view.choices.find(c=>c.label===answer);
    const bad=view.choices.find(c=>c.label!==answer&&c.key!=='guide');
    assert.ok(good&&bad);
    const clean=structuredClone(p);
    const direct=take(w,clean,'roads',good.key);
    const late=take(w,p,'roads',bad.key);
    assert.equal(late.xp,0);
    refuse(w,p,'roads',bad.id);
    refuse(w,p,'roads',good.id);
    const retry=take(w,p,'arch',good.key);
    assert.ok(retry.xp<direct.xp);
    assert.ok(p.straits.sound.mistake);
    take(w,p,'roads','pilot');
    assert.equal(seaLife(w,p).beacon,true);
  }
  assert.equal(calls.size,6);
});

test('All three signatures change life at the five stations. What the traveller recorded changes the terms.',()=>{
  const w=chart(9,'winter'),p=traveller(),other=traveller();
  read(w,p);
  read(w,other,quiet);
  take(w,p,'roads','guide');
  take(w,other,'arch','guide');
  const food=ask(w,other,'roads','commons');
  const fee=ask(w,other,'roads','charter');
  assert.deepEqual(food.cost,{grain:2});
  assert.deepEqual(fee.cost,{coin:4});
  for(const need of [food,fee])refuse(w,other,'roads',need.id);
  const notes=Object.fromEntries(ports.map(site=>[site,new Set()]));
  for(const [ending,expected] of Object.entries({
    pilot:{fare:0,stock:0,beacon:true},commons:{fare:0,stock:1,beacon:false},charter:{fare:1,stock:0,beacon:false},
  })){
    const fork=structuredClone(p);
    const answer=take(w,fork,'roads',ending);
    assert.deepEqual(answer.cost,{});
    assert.deepEqual(seaLife(w,fork),{ending,...expected});
    for(const site of ports)notes[site].add(inspect(w,fork,site).text);
  }
  for(const entries of Object.values(notes))assert.equal(entries.size,3);
  const repaired=traveller({wood:2,iron:2});
  take(w,repaired,'roads','raise');
  take(w,repaired,'light','raise');
  other.bag.grain=2;
  refuse(w,other,'roads',food.id);
  assert.deepEqual(take(w,other,'roads','commons').cost,{});
  assert.equal(other.bag.grain,2);
});

test('A signature must refer to this hearing, even when two surveys quote the same cost.',()=>{
  const w=chart(),p=traveller(),other=traveller();
  read(w,p);
  read(w,other,{...automatic,green:'voices'});
  take(w,p,'roads','guide');
  take(w,other,'roads','guide');
  const terms=ask(w,p,'roads','pilot');
  assert.deepEqual(ask(w,other,'roads','pilot').cost,terms.cost);
  refuse(w,other,'roads',terms.id);
  refuse({...w,seed:w.seed+1},p,'roads',terms.id);
  const restored=JSON.parse(JSON.stringify({w,p}));
  assert.deepEqual(ask(restored.w,restored.p,'roads','pilot'),terms);
  assert.ok(seaChoose(restored.w,restored.p,'roads',terms.id).ok);
});

test('Maud returns a bond once when the household declines the charter. A signature cannot return the money twice.',()=>{
  for(const difficulty of ['hearth','road','winter','iron']){
    const w=chart(123,difficulty),p=traveller({coin:7});
    const price=['iron','winter'].includes(difficulty)?3:2;
    const offer=ask(w,p,'roads','bond');
    assert.match(offer.detail,/return/);
    read(w,p,{...automatic,roads:'bond',light:'rope'});
    assert.equal(p.bag.coin,7-price);
    if(difficulty==='winter'){
      p.story.generation++;
      assert.match(seaGoal(w,p).text,/still holds.*deposit/);
    }
    take(w,p,'arch','guide');
    for(const station of ['roads','arch']){
      for(const term of ['pilot','commons','charter']){
        const copy=structuredClone(p);
        const bid=ask(w,copy,station,term);
        assert.ok(bid.detail.includes(term==='charter'?'Customs keeps your deposit of '+price+' crowns.':
          'Customs returns '+price+' crowns.'));
        const accepted=take(w,copy,station,term);
        assert.deepEqual(accepted.cost,{});
        assert.deepEqual(accepted.reward,term==='charter'?{}:{coin:price});
        assert.equal(copy.bag.coin,term==='charter'?7-price:7);
        refuse(w,copy,station,bid.id);
      }
    }
  }
});

test('A case passes to an adult heir. A complete agreement continues until a later generation signs another one.',()=>{
  const w=chart(),p=traveller();
  take(w,p,'green','marks');
  const old=ask(w,p,'arch','crew');
  p.story.generation=2;
  assert.ok(validStraits(w,p));
  assert.match(seaGoal(w,p).text,/household left this inquiry open/);
  refuse(w,p,'arch',old.id);
  for(const site of ports.filter(k=>k!=='green'))take(w,p,site,automatic[site]);
  take(w,p,'roads','guide');
  take(w,p,'arch','charter');
  assert.equal(p.straits.ending.generation,2);
  assert.equal(seaLife(w,p).fare,1);
  p.story.generation++;
  take(w,p,'salt','renew');
  assert.equal(seaGoal(w,p).done,false);
  assert.equal(seaLife(w,p).fare,1);
  const renewed=inspect(w,p,'roads');
  assert.match(renewed.text,/renew/);
  assert.doesNotMatch(renewed.text,/missing|lost|return/);
  w.day++;
  refuse(w,p,'roads',renewed.choices[0].id);
  read(w,p);
  take(w,p,'arch','guide');
  take(w,p,'roads','pilot');
  assert.equal(seaLife(w,p).fare,0);
  assert.equal(seaLife(w,p).beacon,true);
  assert.ok(validStraits(w,JSON.parse(JSON.stringify(p))));
  for(let i=0;i<12;i++){
    p.story.generation++;
    take(w,p,'roads','renew');
    read(w,p);
    take(w,p,'roads','guide');
    take(w,p,'arch',i%2?'commons':'pilot');
  }
});

test('Each returning crew sees the work its last agreement paid for and a distinct handover for each new term.',()=>{
  const terms=['pilot','charter','commons'], desks=new Set(), signatures=new Set();
  for(const old of terms){
    const w=chart(),p=traveller();
    read(w,p);
    take(w,p,'roads','guide');
    take(w,p,'roads',old);
    p.story.generation++;
    take(w,p,'arch','renew');
    desks.add(inspect(w,p,'roads').text);
    read(w,p);
    take(w,p,'roads','guide');
    for(const next of terms){
      const fork=structuredClone(p);
      assert.equal(seaLife(w,fork).ending,old);
      const reply=take(w,fork,'roads',next);
      signatures.add(reply.message);
      assert.equal(seaLife(w,fork).ending,next);
    }
  }
  assert.equal(desks.size,3);
  assert.equal(signatures.size,9);
});

test('The household remembers its own repairs in a fresh survey. The watch keeps working for everyone.',()=>{
  const w=chart(),p=traveller({wood:2}),visitor=traveller();
  take(w,p,'green','raise');
  read(w,p);
  take(w,p,'roads','guide');
  take(w,p,'roads','charter');
  p.story.generation++;
  take(w,p,'roads','renew');
  assert.equal(seaGoal(w,p).site,'roads');
  assert.deepEqual(p.straits.raised,['green']);
  assert.match(inspect(w,p,'green').text,/Your household/);
  assert.match(inspect(w,visitor,'green').text,/Someone/);
  for(const actor of [p,visitor])assert.ok(!inspect(w,actor,'green').choices.some(o=>o.key==='raise'));
  assert.deepEqual(w.signals,['green']);
});

test('Restore rejects unknown lamps, inconsistent dates, duplicate accounts, absent work and an early signature.',()=>{
  const w=chart(),p=traveller({wood:4});
  const invalid=(...edits)=>{
    for(const edit of edits){
      const c=structuredClone({w,p});
      edit(c.w,c.p.straits);
      assert.equal(validStraits(c.w,c.p),false,String(edit));
      assert.equal(seaVisit(c.w,c.p,'roads'),null);
      refuse(c.w,c.p,'roads','anything');
    }
  };
  assert.equal(seaVisit(w,p,'unknown'),null);
  const bid=ask(w,p,'roads','raise');
  refuse(w,p,'light',bid.id);
  refuse(w,{...p,coasts:[]},'roads',bid.id);
  take(w,p,'roads','raise');
  assert.equal(validStraits(w,{...p,coasts:[]}),false);
  assert.equal(validStraits(w,{...p,coasts:['roads']}),true);
  take(w,p,'roads','roll');
  invalid(
    a=>{delete a.seed;},a=>{a.seed=2**32;},a=>{a.seed=-1;},
    a=>a.signals.push('unknown'),a=>a.signals.push('roads'),a=>{a.signals=[];},
    (_,s)=>{s.started=0;},(_,s)=>{s.updated=2;},(_,s)=>{s.generation=2;},
    (_,s)=>{s.extra=true;},(_,s)=>s.marks.push({...s.marks[0]}),(_,s)=>{s.marks[0].key='crew';},
    (_,s)=>{s.sound={mistake:false,result:'own'};},
    (_,s)=>{s.ending={ending:'charter',generation:1,day:1};}
  );
  for(const site of ports.slice(1))take(w,p,site,automatic[site]);
  assert.equal(validStraits(w,{...p,coasts:['roads']}),false);
  assert.ok(validStraits(w,{...p,coasts:ports}));
  take(w,p,'arch','guide');
  take(w,p,'roads','pilot');
  invalid(
    (_,s)=>{s.ending.ending='hidden';},(_,s)=>{s.ending.day=2;},(_,s)=>{s.sound=null;},
    (_,s)=>{s.prior={...s.ending};},(_,s)=>{s.raised.push('green');}
  );
  p.story.generation++;
  take(w,p,'roads','renew');
  assert.equal(validStraits(w,{...p,coasts:['roads']}),false);
  assert.ok(validStraits(w,{...p,coasts:ports}));
});

test('The five goals and both speakers have dry approaches on the actual chart',()=>{
  assert.deepEqual(Object.keys(ISLANDS).sort(),[...ports].sort());
  assert.deepEqual(seaPeople.map(q=>q.site),['roads','arch']);
  for(const seed of [1,11,100]){
    const w=chart(seed);
    for(const site of ports){
      const {goal}=ISLANDS[site];
      assert.equal(seaWalkable(w,goal.x,goal.z,.5),true,site);
    }
  }
});
