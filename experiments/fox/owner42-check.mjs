// Final blind batch. Exercise the real page, including the kit recorder with a local transport.
import {setTimeout as sleep} from 'node:timers/promises';
import {setMaxListeners} from 'node:events';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import {key,playtest} from './storage.js';
import {page,through,tree,Element,children} from './harness.mjs';
import {words as W} from './text.js';
import {list} from './test-roster.mjs';
import {generateSaves} from './agent-saves.mjs';
import {resetRows,verifyResets} from './pace-calc.mjs';
import {theatre,sceneLength} from './scenes.js';
import * as game from './sim.js';
import {itinerary} from './navigation.js';
import {header,rungState} from './frame.js';
const agent='?labRunSource=agent',assist=agent+'&labAssist=1';
const sample=name=>unpack(structuredClone(saves[name]));
const real='untouched';
async function open(data,query=assist,skip=true){
  const slot=playtest(query).slot;
  const store=new Map([[key,real]]);
  if(!data && slot!==key && !skip)store.set(slot,'{}');
  if(data)store.set(slot,JSON.stringify({...data,at:Date.now()}));
  const p=await page(390,844,store,query,false,skip);
  if(skip)through(p);
  return p;
}
function recorded(posts){
  return get=>{
    // Reproduce the kit's visible-ancestor check. No real HTTP or identity.
    setMaxListeners(16,window,document);
    globalThis.PORTAL='';
    location.hostname='example.invalid';
    globalThis.innerWidth=390;globalThis.innerHeight=844;
    const session=new Map();
    globalThis.sessionStorage={getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)};
    globalThis.fetch=async(_,request)=>{
      posts.push(JSON.parse(gunzipSync(request.body)));
      return {status:200};
    };
    const parent=[...children].find(([,ids])=>ids.includes('notice'))[0];
    const notice=get('notice'),append=notice.append.bind(notice);
    notice.append=el=>{
      el.isConnected=true;
      el.checkVisibility=()=>!notice.hidden && (get('theatre').children.includes(notice) || !get(parent).hidden);
      append(el);
    };
  };
}
// Compression finishes on the worker pool. Await the expected local post
// even on a busy machine. The exact counts below still catch duplicates.
async function drain(ready){
  for(let i=0;i<30;i++){
    await sleep(50);
    if(!ready || ready())return;
  }
}
test('actual kit emits assisted and stage runs at 60s and on hide with no real save access',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:1800000000000});
  const original=globalThis.fetch;
  void Response;
  try{
    for(const query of [assist+'&labStage=night',agent+'&labStage=street',assist]){
      const posts=[],store=new Map([[key,real]]);
      if(query===assist)store.set(playtest(query).slot,JSON.stringify({...sample('bird'),at:Date.now()}));
      const p=await page(390,844,store,query,false,true,false,recorded(posts));
      const runs=()=>[...new Map([...posts,...JSON.parse(p.store.get('hf-lab-kit-queue')??'[]').map(x=>x.r)]
        .filter(r=>r.kind==='run' && r.data.final).map(r=>[r.id,r])).values()];
      through(p);p.goPage('stage');p.frames(3606);await drain(()=>runs().length>=1);
      assert.equal(runs().length,1,query+' periodic');
      const first=runs()[0];
      assert.ok(first.data.events.some(e=>e.type==='navigate'));
      assert.equal(first.data.start.job,query.includes('night')?9:query.includes('street')?6:2);
      p.goPage('parts');
      document.hidden=true;document.visibilityState='hidden';document.fire('visibilitychange');p.leave();
      await drain(()=>runs().length>=2);
      assert.equal(runs().length,2,query+' hidden then pagehide');
      document.hidden=false;document.visibilityState='visible';document.fire('visibilitychange');window.fire('pageshow');
      p.goPage('stage');p.leave();await drain(()=>runs().length>=3);
      assert.equal(runs().length,3,query+' restored then pagehide alone');
      const queued=()=>JSON.parse(p.store.get('hf-lab-kit-queue')??'[]');
      for(let i=0;i<12 && queued().length;i++){
        const n=queued().length;
        t.mock.timers.tick(20000);
        await drain(()=>queued().length<n);
      }
      assert.equal(queued().length,0);
      assert.deepEqual(posts.filter(r=>r.kind==='run' && r.data.final).map(r=>r.id),runs().map(r=>r.id));
      for(const r of runs()){
        assert.equal(r.runSource,'agent');
        assert.equal(r.session,first.session);
        assert.equal(r.data.start.version,game.VERSION);
        assert.ok(!('activeLook' in r.data.start) && !('look' in r.data.start));
        assert.ok(r.data.start.assisted && r.data.summary.assisted);
        assert.ok(r.data.events.every(e=>e.data.assisted));
        assert.equal(r.data.events.at(-1).type,'end');
      }
      assert.ok(!p.reads.has(key));assert.equal(p.store.get(key),real);
    }
    const posts=[];
    const p=await page(390,844,new Map([['hf-lab-recording-off','1']]),assist+'&labStage=night',false,true,false,recorded(posts));
    p.goPage('stage');p.frames(3606);p.leave();await drain();
    assert.deepEqual(posts,[]);
  }finally{await drain();globalThis.fetch=original;}
});
function pick(p,n){
  p.goPage(n===1?'stage':'parts');
  if(n>1){
    p.press('partTitle');p.get('rigs').children[n-1].children[0].click();p.idle();
  }
}
function started(p,n,mode){
  const id=list[n-1],h=p.state().run;
  assert.deepEqual([h.job,h.mode,h.screen,p.get('stage').dataset.job],[n,mode,'play',id]);
  assert.equal(p.get('stage').getAttribute('aria-label'),n===1?W.stage:W.rig[id]);
  if(h.set?.job)assert.equal(h.set.job,id);
}
let career;
test('lesson, practice, show and trick use requested job in normal and each named slot',async()=>{
  const generated=await generateSaves();
  career=generated.career;
  verifyResets(resetRows(generated.data));
  for(const [name,save] of Object.entries(generated.data)){
    const {run}=unpack(structuredClone(save));
    const company=game.restore(run.company);
    for(const [i,j] of company.jobs.entries()){
      const role=i?run.roles[i+1]:run;
      if(j.showBest || role?.best?.take)assert.ok(role.guidedShow,name+' '+list[i]);
      if(j.take)assert.ok(run.chapters.includes(list[i]),name+' intro '+list[i]);
    }
    assert.equal(game.view(company).licenses.encore,6,name);
    for(const stars of [5,6]){
      const purchased=game.act({...structuredClone(company),stars},{type:'license',item:'encore'});
      assert.equal(purchased,!!company.encores && stars===6,name);
    }
  }
  // Carry the same milestones through every storage route. Lab slots can progress past their seed.
  for(const query of ['',...Object.keys(saves).map(k=>agent+'&labStage='+k)]){
    for(const [i,id] of list.entries()){
      const n=i+1;
      const lesson=await open(i?career[i===1?'after-bow':id+'-unlocked'].save:null,query,!!i);
      if(i){pick(lesson,n);lesson.press('climb');}else lesson.press('begin');
      through(lesson);started(lesson,n,'learn');
      const data=sample('night'),book=i?data.run.roles[n]:data.run;
      Object.assign(book,{trained:true,guidedPlay:true,guidedShow:true});
      for(const [button,mode] of [['moonTale','take'],['playNext','production'],['stars','trick']]){
        const p=await open(data,query);
        pick(p,n);
        if(query)p.frames(1);
        p.press(button);
        if(mode==='trick'){
          const rows=p.get('tricks').children;
          assert.equal(rows.length,9,query+' '+id);
          rows[i].children[1].click();
        }
        through(p);started(p,n,mode);
        if(query)assert.equal(p.store.get(key),real);
      }
    }
  }
});
test('Night preview and Stars agree before signing, even after visiting Moon',async()=>{
  const p=await open(null,assist+'&labStage=night');
  p.goPage('stage');pick(p,9);p.frames(2);
  assert.equal(window.__foxCue.part,'night');
  p.press('stars');
  const rows=p.get('tricks').children;
  assert.equal(rows.length,9);rows[8].children[1].click();
  started(p,9,'trick');
});
function perform(p){
  let peak=0,frames=0;
  for(;frames<9600 && p.get('card').hidden;frames+=5){
    assert.ok(!p.get('scene').open,'story over a telling');
    if(/^(press|tap|flick)/.test(window.__foxCue.want)||p.get('stage').dataset.wait){
      p.event('down',8);p.event('up',8);
    }
    p.frames(5);
    if(!p.get('playStatus').hidden){
      const match=p.get('earned').textContent.match(/^This show \+([\d,]+)/);
      if(match)peak=Math.max(peak,Number(match[1].replaceAll(',','')));
    }
  }
  assert.ok(!p.get('card').hidden);
  return {peak,frames};
}
test('a completed Night trick reaches the recorder with the right marks',async()=>{
  const original=globalThis.fetch,posts=[];
  try{
    const p=await page(390,844,new Map(),assist+'&labStage=night',false,true,false,recorded(posts));
    through(p);p.press('stars');p.get('tricks').children[8].children[1].click();through(p);
    started(p,9,'trick');perform(p);p.leave();await drain(()=>posts.some(r=>r.kind==='run' && r.data.final));
    const runs=posts.filter(r=>r.kind==='run' && r.data.final);
    const events=runs.flatMap(r=>r.data.events);
    const take=events.find(e=>e.type==='take')?.data;
    assert.equal(take?.job,9);assert.equal(take.mode,'trick');
    assert.equal(take.score,parseInt(p.get('verdict').textContent,10));
    assert.ok(take.assisted && Object.keys(take.parts).length>=2);
    assert.equal(events.at(-1).type,'end');
  }finally{await drain();globalThis.fetch=original;}
});
for(const [i,id] of list.entries())test(id+' personal Show totals, guidance, Stars rule and praise',async()=>{
  const data=sample('night'),h=data.run,n=i+1;
  const book=i?h.roles[n]:h;
  Object.assign(book,{trained:true,guidedPlay:true});
  delete book.guidedShow;
  const p=await open(data);
  pick(p,n);
  p.press('playNext');through(p);
  const guide=perform(p);
  assert.ok(guide.frames<=3600,id+' '+guide.frames);
  assert.equal(p.state().result.attempts,2);
  p.press('go');through(p);
  pick(p,n);
  const quote=p.get('playNext').dataset.detail;
  p.press('playNext');through(p);
  const before=p.state().run,contract=before.showOffer;
  assert.ok(quote.includes(W.number(contract.amount)),quote);
  const {peak}=perform(p);
  const {run,result}=p.state(),total=run.change.liveEchoes;
  assert.ok(peak>0 && peak<=total,id+' HUD '+peak+' paid '+total);
  assert.equal(run.company.jobs[i].showBest,Math.max(before.company.jobs[i].showBest||0,result.score),id);
  assert.ok((i?run.roles[n]:run).guidedShow,id);
  assert.equal(run.change.bill.shown,peak,id+' last visible total');
  assert.equal(run.change.bill.total,total,id+' receipt');
  assert.equal(p.get('earned').textContent,W.showEarned(W.exact(total)),'final HUD');
  assert.ok(Math.abs(run.company.personal-before.company.personal-total)<1);
  assert.ok(p.get('payout').textContent.startsWith(W.paid(W.exact(total))));
  const split=[...p.get('showSplit').textContent.matchAll(/\+([\d,]+)/g)].map(m=>Number(m[1].replaceAll(',','')));
  if(total-peak>1)assert.ok(split.length>=2,id+' missing explanation');
  if(split.length)assert.equal(split.reduce((a,b)=>a+b),total);
  if(result.score>=95)assert.equal(p.get('advice').textContent,W.highPraise);
  p.press('stars');
  const row=p.get('tricks').children[i];
  assert.ok(row && !row.children[1].disabled,id);
  const offer=tree(p.get,'tricks').find(r=>r.el===row).label;
  assert.match(offer,/60 to 90 · up to \+6 stars · \+.* echoes · First try \+1/);
  assert.deepEqual([59,60,74,75,89,90].map(game.trickBand),[0,1,1,2,2,3]);
  assert.deepEqual(game.prizes,[0,1,3,6]);
  const start=run.company.stars;
  row.children[1].click();through(p);started(p,n,'trick');perform(p);
  const score=parseInt(p.get('verdict').textContent,10);
  const prize=1+[0,1,3,6][p.state().result.passed?game.trickBand(score):0];
  assert.equal(p.state().run.company.stars-start,prize);
  assert.ok(score>=95,id+' '+score);
  assert.equal(p.get('advice').textContent,W.highPraise);
  p.press('retry');through(p);perform(p);
  assert.equal(p.state().run.earned,0);
});
test('three held panels, Continue, Skip and no automatic dismissal',()=>{
  for(const id of Object.keys(W.chapters)){
    const nodes={},get=k=>nodes[k]??=new Element();
    Object.assign(get('sceneArt'),{width:480,height:320});
    const show=theatre(get,{paper(){},note(){}},()=>true,()=>{});
    show.start(id);
    for(let i=1;i<=3;i++){
      for(let k=0;k<sceneLength*2;k++)show.step();
      assert.equal(get('sceneLine').textContent,W.chapters[id][i]);
      assert.equal(get('sceneSkip').textContent,W.skip);
      get('sceneContinue').click();
    }
    assert.ok(!get('scene').open);
    show.start(id,true);get('sceneSkip').click();assert.ok(!get('scene').open);
  }
});
test('story waits for dismissal, including Book replay on a result',async()=>{
  const data=sample('tour');
  data.run.after=[{kind:'story',id:'night'}];
  const p=await open(data,assist,false);
  p.press('playNext');perform(p);p.frames(1300);
  assert.ok(!p.get('scene').open && p.state().run.after.some(m=>m.id==='night'));
  p.press('library');
  const replay=p.get('archive').children.find(b=>b.dataset.action?.startsWith('story-'));
  replay.click();assert.ok(!p.get('scene').open);
  if(p.get('drawer').open)p.press('close');
  p.press('go');p.frames(1500);
  assert.ok(!p.get('scene').open);p.goPage('stage');p.frames(1500);
  assert.ok(p.get('scene').open);
  for(const k of ['sceneSkip','sceneContinue'])assert.equal(p.get(k).tag,'button');
});
function armed(){
  const data=sample('street'),s=data.run.company;
  data.run.after=[];s.orders={};s.auto.encore=true;
  s.encore.age=1e4;s.encore.gross=game.view(s).forecasts.encore.next.amount*1.02;
  s.applause=0;s.bookings=0;delete s.rebuild;
  assert.equal(game.advice(s).best,'encore');
  assert.ok(game.act(s,{type:'order',target:'encore',when:'peak'}));
  return data;
}
test('visible peak pauses in both a sheet and a scene and resumes with time left',async()=>{
  const data=armed();delete data.run.lastMoment;
  const p=await open(data,assist,false),before=data.run.company.encores;
  p.goPage('stage');p.frames(145);assert.ok(!p.get('cancelOrder').hidden);
  p.press('library');
  const replay=p.get('archive').children.find(b=>b.dataset.action?.startsWith('story-'));
  replay.click();p.frames(240);
  assert.ok(!p.get('scene').open);
  p.frames(240);
  assert.ok(p.get('scene').open && p.get('cancelOrder').hidden);
  assert.equal(p.state().run.company.encores,before);
  p.press('sceneSkip');p.frames(220);
  assert.equal(p.state().run.company.encores,before);
  p.press('close');p.frames(22);
  assert.equal(p.state().run.company.encores,before);
  p.frames(170);assert.equal(p.state().run.company.encores,before+1);
});
test('starting Show suspends a pending Bow and Cancel on the result disarms it',async()=>{
  const data=armed(),p=await open(data,assist,false),before=data.run.company.encores;
  p.goPage('stage');p.frames(145);assert.ok(!p.get('cancelOrder').hidden);
  p.press('playNext');through(p);p.frames(10);assert.ok(p.get('cancelOrder').hidden);
  perform(p);
  assert.equal(p.state().run.company.encores,before);
  assert.ok(p.get('cancelOrder').hidden);p.frames(240);assert.equal(p.state().run.company.encores,before);
  p.press('go');through(p);p.goPage('stage');p.frames(5);
  assert.match(p.get('cancelOrder').textContent,/Bow in 3 s/);
  p.press('cancelOrder');p.frames(300);
  assert.equal(p.state().run.company.orders.encore,undefined);
  assert.equal(p.state().run.company.encores,before);
});
test('one Bow purchase enables peak and Manager before Tour',async()=>{
  const d=sample('bird'),s=d.run.company;s.stars=6;d.run.after=[];
  const p=await open(d);
  assert.ok(!itinerary(s).includes('manager'));
  p.press('stars');
  const b=tree(p.get,'wares').find(r=>r.el.dataset.action==='license-encore').el;
  assert.ok(!b.disabled);b.click();p.press('close');
  const bought=p.state().run.company;
  assert.equal(bought.stars,0);assert.equal(bought.orders.encore.when,'peak');
  p.goPage('manager');
  assert.ok(!itinerary(sample('night').run.company).includes('manager'));
  assert.ok(game.restore(bought).orders.encore);
  const toggle=()=>p.get('rules').children.find(r=>r.children[1]?.dataset.action==='encore').children[1];
  toggle().click();assert.equal(p.state().run.company.orders.encore,undefined);
  toggle().click();assert.equal(p.state().run.company.orders.encore.when,'peak');
});
test('revealed counters have fixed visible homes and no early announcements',async()=>{
  const p=await open(sample('first-bow'));
  const wallet=p.get('wallet'),slots=[...wallet.children];
  const d=sample('night');d.run.company.jobs[0].rehearsal.record=4;
  assert.doesNotMatch(wallet.getAttribute('aria-label'),/sparks|helpers|records/i);
  header(p.get,game.view(d.run.company),d.run,()=>{});
  for(const k of ['helpers','records','sparks']){
    const slot=slots.find(el=>el.dataset.slot===k);
    assert.ok(wallet.children.includes(slot) && !slot.hidden && !slot.dataset.blank,k);
    assert.equal(slot.children[1].textContent,k);
  }
});
test('one Opening night price or one shortfall, same meter on Stage and Parts',async()=>{
  const data=sample('night');
  for(const j of data.run.company.jobs){j.rehearsal.openings=1;j.rehearsal.points=0;}
  const p=await open(data);
  for(const n of [1,6]){
    pick(p,n);
    assert.match(tree(p.get,'openingRow')[0].label,/Opening night: 12 more sparks · about \d+ shows?/);
    assert.equal(p.get('openingRow').style['--fill'],'0%');
  }
  data.run.company.echoes=1e8;data.run.company.jobs[5].rehearsal.points=12;
  const q=await open(data);pick(q,6);
  assert.match(tree(q.get,'openingRow')[0].label,/Opening night · \+[\d.]+% income Open · [\d.]+[KMBT]? echoes · 12 sparks/);
  assert.equal(q.get('openingRow').style['--fill'],'100%');
});
test('Stage offers the debut, Parts and Curtain show the same ready estimate',async()=>{
  const data=sample('tour'),h=data.run,s=h.company;
  s.tours=2;s.auto.wicks=true;s.applause=1;s.job=2;s.jobs[1].take.quality=1;s.encore.gross=s.tour.gross=s.school.gross=0;
  h.manual={encore:5,tour:5,school:5,open:5};
  for(const n of [1,2]){
    // A debut outranks pay goals on both tabs. Compare the old
    // Parts and Curtain estimates once the show has earned its star.
    if(n===2){s.jobs[1].showBest=85;s.echoes=0;}
    const p=await open(data);
    pick(p,n);
    const b=p.get('climb');
    assert.ok(b.classList.contains('meter') && b.style['--fill']?.endsWith('%'));
    if(n===1){
      assert.match(b.textContent,/Show Bird.*1 star.*min of idle/);
      continue;
    }
    assert.match(b.textContent,/ready in about/);
    const target=b.dataset.to;
    b.click();
    assert.ok(p.get('drawer').open);
    assert.ok(tree(p.get,target)[0].label.includes(b.textContent.split(' · ').at(-1).replace(/ ›$/,'')));
    p.press('close');
  }
  const later=sample('night'),company=later.run.company;
  Object.assign(company,{tours:3,applause:1,bookings:1});
  later.run.manual=h.manual;
  company.encore.gross=company.tour.gross=company.school.gross=0;
  const q=await open(later);q.press('curtain');
  for(const k of ['encore','tour','school']){
    const r=rungState(company,game.view(company),k,1,undefined,later.run);
    assert.match(r.target,/ready in about/);
    const label=q.get(k==='encore'?'threshold':'threshold'+k);
    assert.ok(!label.hidden);assert.equal(label.textContent,r.target);
  }
});
test('Night with no purchases has a recommended Bow within 45 idle minutes',()=>{
  const s=game.restore(sample('night').run.company);
  game.step(s,45*60);
  assert.equal(game.advice(s).best,'encore');
});

test('Nell alone recommends Bow by 45 minutes with no shop or show',()=>{
  for(const skill of [.55,.73,.75,.92]){
    const s={...game.create(173),kitchen:true};
    for(let i=0;i<5;i++)game.telling(s,skill);
    assert.ok(game.act(s,{job:1,parts:[skill,skill,skill],style:[0]}));
    game.enrol(s.jobs[0]);
    const ticks=structuredClone(s);
    game.step(s,2700);
    for(let i=0;i<2700;i++)game.step(ticks,1);
    assert.equal(game.advice(s).best,'encore',String(skill));
    assert.ok(Math.abs(s.echoes-ticks.echoes)<1e-6);
  }
});

test('Stage enters a scored debut in one press, Parts still teaches it',async()=>{
  const data=sample('night'),h=data.run,s=h.company;
  h.shows=6;s.auto.wicks=true;s.places={wicks:5,cloth:5,seats:5};
  s.encore.gross=s.tour.gross=s.school.gross=0;
  s.jobs[0].rehearsal.points=0;
  const p=await open(data);
  p.goPage('stage');
  assert.match(p.get('climb').textContent,/Show Night.*1 star/);
  p.press('climb');through(p);started(p,9,'production');
  const lesson=await open(data);pick(lesson,9);
  assert.match(lesson.get('climb').textContent,/Learn Night/);
  lesson.press('climb');through(lesson);started(lesson,9,'learn');
});
