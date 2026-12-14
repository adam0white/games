// Black box checks against the 0.37.1 play record. No layout claims.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {page,tree,through} from './harness.mjs';
import {reviewSaves,beforeGuidance} from './fixtures.mjs';
import {act,view,rate,restore,step,offline,liveUnit,resetQuote,partEchoes,autoSeconds,VERSION} from './sim.js';
import {number,starAvailable,syncStars} from './frame.js';
import {words as W} from './text.js';

const saves=await reviewSaves();
const fresh=(name='night-unlocked')=>structuredClone(saves[name].save);
const late=()=>fresh().run.company;
const run=(s,a)=>assert.ok(act(s,a),JSON.stringify(a));
const load=async(raw,w=414,h=774)=>{
  const p=await page(w,h,JSON.stringify({...raw,at:Date.now()}));
  through(p);p.frame();return p;
};
const F=W.frame;
{
  const old=beforeGuidance(saves['answer-unlocked'].save);
  const stars=old.run.company.stars;
  for(const version of ['0.34.0','0.23.0','0.39.0']){
    old.run.company.version=version;
    const p=await load(old);
    const h=p.state().run;
    assert.equal(h.company.completed,6);
    assert.equal(h.shows,0);
    if(version!=='0.23.0')assert.equal(h.company.stars,stars);
    assert.ok(!h.roles[7]?.guidedPlay && !h.roles[7]?.guidedShow);
    p.goPage('stage');
    for(const n of [1,6]){
      if(n===6)p.click('street');
      assert.equal(p.get('playNext').dataset.job,String(n));
      assert.match(p.get('playNext').dataset.detail,/^about [\d.]+[KMBTQ]? · score \d+$/);
      assert.equal(p.get('moonTale').dataset.detail,'');
      assert.equal(h.company.jobs[n-1].showBest,undefined);
    }
    const rows=p.get('oldTellings').children;
    assert.equal(rows.length,h.company.jobs[5].takes.length);
    assert.ok(rows.every(r=>/^Practice \d+/.test(r.textContent)));
    assert.ok(!p.get('comparison')&&!p.get('legend'));
    const reloaded=await page(414,774,p.leave());
    through(reloaded);reloaded.click('playNext');through(reloaded);
    assert.equal(reloaded.state().run.showOffer?.job,6,'paid Street after reload');
    const practice=await load(old);
    practice.click('street');practice.click('moonTale');through(practice);
    assert.equal(practice.state().run.assisted,false);
  }
  const modern=fresh();
  modern.run.company.version='0.39.0';
  modern.run.shows=17;
  const books=modern.run.roles;
  books[2].n=2;books[3].readings.production=1;books[4].best.production=8;
  modern.run.company.jobs[4].showBest=76;
  modern.run.company.jobs[5].takes[0].source='production';
  // A known practice alone must not consume the first show on reload.
  delete books[7].guidedPlay;delete books[7].lastPractice;
  delete books[8].guidedPlay;delete books[8].readings;books[8].guidedShow=true;
  modern.run.moonShows=2;
  const p=await load(modern),h=p.state().run;
  assert.ok(h.guidedShow);
  for(let n=2;n<=6;n++)assert.ok(h.roles[n].guidedShow,n);
  assert.ok(h.roles[7].guidedPlay && h.roles[8].guidedPlay);
  p.click('answer');
  assert.equal(p.get('playNext').dataset.detail,W.guided,'practice alone is not a modern show');
  assert.equal(p.get('moonTale').dataset.detail,'');
  console.log('PASS 0.34, mid23 and carried histories, paid reload, independent first shows and practices');
}
{
  const p=await load(fresh('bow-ready'));
  p.press('curtain');
  assert.equal(p.get('drawerNotice').textContent,F.firstHold);
  p.frames(211);assert.ok(p.get('drawerNotice').hidden);
  p.press('close');p.press('curtain');assert.ok(p.get('drawerNotice').hidden);
  const resumed=await page(414,774,p.leave());through(resumed);resumed.press('curtain');
  assert.ok(resumed.get('drawerNotice').hidden);
  console.log('PASS one hold notice, expiry, reopen and reload');
}
{
  const s=late();
  s.orders={};s.stars=0;
  for(const j of s.jobs){delete j.showBest;delete j.lastEncore;}
  const show=(job,score,passed=true,banked=15)=>run(s,{type:'production',job,seconds:60,streak:2,banked,score,passed});
  show(1,92,false);show(1,92,true,0);assert.equal(s.stars,0);
  show(1,86);show(2,100);assert.equal(s.stars,2);
  show(1,89);show(2,100);assert.equal(s.stars,2);
  for(let i=1;i<=3;i++){
    s.applause=20;s.tour.gross=1e10;
    run(s,{type:'tour'});
    show(1,88);show(1,99,false);assert.equal(s.stars,2*i);
    show(1,89);show(1,89);show(2,100);assert.equal(s.stars,2*i+2);
    assert.equal(restore(s).jobs[0].lastEncore,s.tours);
  }
  s.recordRemainder=4;
  let records=4;
  for(let job=1;job<=3;job++){
    const r=s.jobs[job-1].rehearsal;r.points=150000;
    const before=r.record;
    run(s,{type:'open',job});
    records+=r.record-before;
    assert.equal(s.stars,8+Math.floor(records/5));assert.equal(s.recordRemainder,records%5);
  }
  const stars=s.stars;
  offline(s,86400);step(s,900);assert.equal(s.stars,stars);
  const auto=late();
  auto.orders={};auto.stars=0;auto.recordRemainder=4;
  const rehearsal=auto.jobs[0].rehearsal,prior=rehearsal.record;
  rehearsal.points=150000;
  run(auto,{type:'order',target:'open',job:1,when:'gain',value:1});
  offline(auto,600,undefined,undefined,undefined,600);
  assert.ok(rehearsal.record>=prior+5);assert.equal(auto.stars,0);assert.equal(auto.recordRemainder,4);
  const old={...s,version:'0.38.0',autoTier:2};
  const resumed=restore(old);
  assert.equal(resumed.version,VERSION);assert.equal(resumed.stars,stars);
  assert.equal(autoSeconds(resumed),2);
  console.log('PASS first completed show, Tour ties at 89 and 100, fifth records, idle, migration');
}
{
  for(const type of ['encore','tour','school','open']){
    const s=type==='school'?fresh('school-ready').run.company:late();s.orders={};s.applause=30;s.bookings=20;
    for(const k of ['wicks','cloth','seats']){s.auto[k]=true;s.paused[k]=false;}
    if(type==='open')s.jobs[0].rehearsal.points=999;else s[type].gross=1e11;
    run(s,{type,job:1});assert.equal(s.burstLeft,60);
    s.echoes=1e10;s.autoTier=0;
    const count=()=>Object.values(s.gear).reduce((a,b)=>a+b,0);
    const before=count();
    step(s,.999);assert.equal(count(),before);
    step(s,.001);assert.ok(count()>before+1);
    assert.ok(Object.values(view(s).shop).every(o=>o.max===0));
    step(s,58);s.echoes=1e14;step(s,1);
    assert.ok(!s.burstLeft);assert.equal(s.autoElapsed,0);
    s.echoes=1e15;const levels=count();
    step(s,7.999);assert.equal(count(),levels);step(s,.001);assert.equal(count(),levels+1);
  }
  const chained=late();
  chained.orders={};chained.auto={wicks:true,cloth:true,seats:true};chained.paused={};
  for(const job of [1,2]){
    chained.jobs[job-1].rehearsal.points=150;
    run(chained,{type:'open',job});chained.echoes=1e10;
    if(job===1)step(chained,.9);
  }
  step(chained,.1);assert.ok(Object.values(view(chained).shop).every(o=>!o.max));
  assert.equal(chained.burstLeft,59.9);
  const s=late();s.auto={};s.encore.gross=1e11;run(s,{type:'encore'});assert.ok(!s.burstLeft);
  console.log('PASS four reset bursts, first and last second, normal timer, manual owner');
}
{
  const s=late();
  s.pulse=299;s.orders={};
  for(const k of ['wicks','cloth','seats']){s.auto[k]=true;s.paused[k]=false;}
  for(const j of s.jobs)j.rehearsal.idle=299;
  const before=structuredClone(s);
  assert.deepEqual(view(s,false),view(s));
  liveUnit(s);
  for(const k of ['encore','tour','school'])resetQuote(s,k,1,false);
  assert.deepEqual(s,before,'a quote may never spend, practice or teach');
}
const classes=['sheet','sheetHead','sheetBody','heading','row','pair','meter','delta','notice'];
const checked=new Set();
function verify(el){
  for(const k of classes)if(el.classList.contains(k)){
    assert.ok(el.dataset.component?.split(' ').includes(k),'unshared '+k+' '+el.id);
    checked.add(k);
  }
}
function inspect(p,...roots){
  for(const root of roots)for(const {el} of tree(p.get,root))verify(el);
}
{
  for(const f of ['index.html','main.js']){
    const src=readFileSync(new URL(f,import.meta.url),'utf8');
    for(const m of src.matchAll(/(?:class(?:Name)?\s*=\s*|classList\.(?:add|toggle)\()['"]([^'"]+)['"]/g))
      for(const k of m[1].split(/\s+/))assert.ok(!classes.includes(k),'unshared '+k+' in '+f);
  }
  const {Element}=await import('./harness.mjs');const fake=new Element();fake.className='row';
  assert.throws(()=>verify(fake),/unshared row/);
  const raw=fresh(),h=raw.run,s=h.company;
  h.moves=5;h.manual.open=5;h.after=[];s.orders={};s.echoes=1e9;
  s.gear.seats=60;s.places={wicks:0,cloth:0,seats:0};
  for(const j of s.jobs)j.rehearsal.points=750;
  const p=await load(raw);
  p.goPage('stage');inspect(p,'house','wallet','travel');
  p.goPage('school');inspect(p,'house');
  const [,minus,plus,none,all]=p.get('pupils').children[2].children;
  assert.ok(!p.get('bestMove').hidden);
  assert.ok(!all.disabled);all.click();assert.equal(p.state().run.company.places.seats,s.apprentices);
  none.click();assert.equal(p.state().run.company.places.seats,0);
  p.event('down',100,plus);p.frames(67);p.event('up',100,plus);
  const n=p.state().run.company.places.seats;assert.ok(n>1);
  p.event('down',100,minus);p.frames(40);p.event('cancel',100,minus);
  const m=p.state().run.company.places.seats;assert.ok(m<n);p.frames(30);assert.equal(p.state().run.company.places.seats,m);
  console.log('PASS all, none, hold +1 and −1, cancel, best next move');
  p.goPage('parts');p.press('partTitle');inspect(p,'house');
  const rows=p.get('rigs').children.filter(r=>!r.children[1].hidden);
  assert.ok(rows.length>=6);
  for(let i=0;i<3;i++){
    const prior=rows.map(r=>r.children[1].getAttribute('aria-label'));
    rows[i].children[1].click();
    // No frame, timer or idle callback between the tap and the reads.
    assert.ok(rows[i].children[1].disabled);
    const now=rows.map(r=>[r.children[1].getAttribute('aria-label'),r.children[0].children[2].children[1].textContent]);
    const company=p.state().run.company;
    for(let k=i+1;k<rows.length;k++){
      const job=k+2,q=resetQuote(company,'open',job,false);
      assert.notEqual(now[k][0],prior[k],W.stageNames[job-1]+' still quotes the old wallet');
      assert.ok(now[k][0].endsWith(F.openCost(number(partEchoes(company,job)),number(company.jobs[job-1].rehearsal.points))));
      assert.equal(now[k][1],F.gainAt(number(q.after-rate(company))));
    }
  }
  console.log('PASS three consecutive Opening nights, every remaining price and gain before next frame');
  p.press('partTitle');p.goPage('stage');
  for(const id of ['curtain','library','stars','settings']){
    p.press(id);inspect(p,id==='settings'?'sheet':'drawer');p.press(id==='settings'?'back':'close');
  }
  verify(p.get('drawerNotice'));
  assert.deepEqual([...checked].sort(),[...classes].sort());
  console.log('PASS shared furniture and rejected hand-built row');
}
{
  const raw=fresh(),h=raw.run,s=h.company;
  s.bands.fill(3);s.stars=0;s.orders={};s.recordRemainder=0;
  for(const j of s.jobs){j.showBest=86;j.lastEncore=s.tours;j.rehearsal.points=0;}
  assert.equal(starAvailable(view(s),h),false);
  const p=await load(raw);p.press('stars');
  assert.equal(p.get('stars').dataset.pays,'');assert.equal(p.get('drawerNotice').textContent,F.nextStar(5));
  s.stars=100;assert.ok(starAvailable(view(s),h));s.stars=0;s.tours++;
  assert.ok(starAvailable(view(s),h));
  const q=await load(raw);q.press('stars');
  const detail=(p,i)=>p.get('tricks').children[i].children[0].children[1].children[0];
  assert.equal(detail(q,0).textContent,' · Beat 86 for a star');
  const old=fresh();old.run.company.version='0.38.0';old.run.company.autoTier=2;old.run.company.orders={};
  old.run.best.show=100;old.run.roles[2].best.show=86;
  for(const j of old.run.company.jobs){delete j.showBest;delete j.lastEncore;}
  const legacy=await load(old);legacy.press('stars');
  const loaded=legacy.state().run;
  assert.equal(autoSeconds(loaded.company),2);
  assert.equal(detail(legacy,0).textContent,' · Match 100 for a star');
  assert.equal(detail(legacy,1).textContent,' · Beat 86 for a star');
  assert.equal(detail(legacy,2).textContent,' · first try pays 1 star');
  assert.equal(detail(legacy,2).tag,'span');
  assert.ok(legacy.get('tricks').children.every(r=>r.children.length===2 && r.children[1].textContent==='Play'));
  const levels=legacy.get('wares').children.at(-1);
  assert.equal(levels.children[0].children[1].textContent,'');
  assert.deepEqual(levels.children.slice(1).map(b=>b.textContent),['Light','Screen','Seats'].map(n=>n+'\nlevel 1 · 4 stars'));
  const offer=detail(legacy,0);
  loaded.company.jobs[0].lastEncore=loaded.company.tours;
  syncStars(legacy.get,view(loaded.company),loaded,true);assert.ok(offer.hidden);
  loaded.company.tours++;syncStars(legacy.get,view(loaded.company),loaded);
  assert.ok(!offer.hidden);assert.equal(offer,detail(legacy,0));
  console.log('PASS exhausted Stars hint, legacy migration, perfect score, live Tour refresh');
}
