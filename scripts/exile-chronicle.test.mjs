import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPlayer,command,createWorld,restore,tick} from '../experiments/exile/frontier/simulation.js';
import {kitchenYear,recordDay,validYears} from '../experiments/exile/frontier/annals.js';
import {emptyPantry} from '../experiments/exile/frontier/road-kitchens.js';
import {fresh,openValley} from '../experiments/exile/hf/host.js';
import {TRADE_SITES} from '../experiments/exile/frontier/economy.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {outlook,happenings,fieldNote,newsPage,worldHistory} from '../experiments/exile/frontier/valley-news.js';
import {practise,closeLesson,practiceView} from '../experiments/exile/frontier/lessons.js';
import {heirName,cast} from '../experiments/exile/frontier/story/people.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';

function setup(seed=87201){
  const w=createWorld({seed,difficulty:'hearth'}),p=addPlayer(w,'p1');
  return {w,p};
}
test('The valley dates work after payment, keeps it across years and rejects forged entries',()=>{
  const {w,p}=setup();
  const order={kind:'build',id:'house',rank:0};
  assert.equal(command(w,p.id,order).ok,false);
  assert.equal(w.annals?.length||0,0);
  const old=JSON.stringify(w);
  assert.equal(JSON.stringify(restore(old)),old);
  Object.assign(p.bag,{wood:32,stone:20});
  const before=panelStateKey(w,p,'history');
  assert.ok(command(w,p.id,{kind:'research',id:'kiln'}).ok);
  assert.notEqual(panelStateKey(w,p,'history'),before);
  assert.ok(command(w,p.id,order).ok);
  for(let i=0;i<60;i++)tick(w);
  assert.equal(command(w,p.id,order).ok,false);
  for(let i=0;i<16;i++)assert.ok(command(w,p.id,{kind:'rest'}).ok);
  assert.ok(command(w,p.id,{...order,rank:1}).ok);
  const record=[[1,'kiln',0],[1,'house',1],[17,'house',2]];
  assert.deepEqual(w.annals,record);
  assert.deepEqual(restore(JSON.stringify(w)).annals,record);
  assert.deepEqual(project(w,p.id).annals,record);
  const text=worldHistory(w);
  assert.match(text,/Year 2.*Longhouse reached rank 2.*Year 1.*Longhouse built.*Charcoal kiln learned/);
  assert.doesNotMatch(text,/p1|Rowan/);
  for(const tail of [[17,'house',2],[18,'house',3],[2,'kiln',0],[17,'levee',1],[17,'steel',0],
    [17,'__proto__',0],[17,'house',3,'p1'],[0,'house',0],null]){
    assert.throws(()=>restore(JSON.stringify({...w,annals:[...record,tail]})));
  }
});
test('Yearly food balances count gifts separately, exclude the next dawn and survive the rolling window',()=>{
  const w=openValley({seed:461,difficulty:'hearth',...fresh});
  const p=addPlayer(w,'p1');
  w.kitchens={...emptyPantry(),stock:2,gifts:2};
  recordDay(w);
  for(w.day=2;w.day<=64;w.day++){
    w.kitchens.fromGranary+=2;w.kitchens.fromStalls++;w.kitchens.served+=3;
    recordDay(w);
    if(w.day===16){
      assert.deepEqual(kitchenYear(w.years[0]),{start:0,bins:30,stalls:15,gifts:2,served:45,left:2});
      w.kitchens.stock++;w.kitchens.gifts++;
    }
  }
  w.kitchens.fromGranary+=2;w.kitchens.stock+=2;
  assert(validYears(w,TRADE_SITES));
  assert.deepEqual(w.years.map(y=>y.year),[2,3,4]);
  assert.deepEqual(kitchenYear(w.years[0]),{start:2,bins:32,stalls:16,gifts:1,served:48,left:3});
  const text=worldHistory(project(w,p.id));
  assert.match(text,/Year 4.*48 meals served.*From the granary.*\+32.*Left after Day 64.*<dd>3/);
  assert.doesNotMatch(text,/Rowan|p1|Day 65<\/dt>/);
  for(const change of [[0,1,1],[0,0,-200],[1,2,100],[1,3,1]]){
    const copy=structuredClone(w.years),[end,col,n]=change;
    copy[1].pantry[end][col]+=n;
    assert(!validYears({...w,years:copy},TRADE_SITES));
  }
  assert(!validYears({...w,hf:undefined},TRADE_SITES));
});

test('The works list keeps early dates and actual granary transfers after three reports',()=>{
  const w=openValley({seed:81283,difficulty:'hearth',lived:true});
  const p=addPlayer(w,'p1'),peer=addPlayer(w,'p2');
  w.built.granary=2;w.tech=['kiln'];
  w.annals=[[1,'granary',1],[19,'kiln',0],[98,'granary',2]];
  for(w.day=81;w.day<=128;w.day++)recordDay(w);
  w.kitchens={...emptyPantry(),fromGranary:187,fromStalls:159,served:340,stock:6,
    short:128,last:{id:'varric',day:128,site:'keep'}};
  const page=id=>{const v=project(w,id);return worldHistory(v,v.players[id]);};
  const before=JSON.stringify(w),html=page(p.id);
  assert.match(html,/data-section="works".*Granary \(Year 1\).*The granary has sent 187 portions to the road kitchens\..*Charcoal kiln \(Year 2\)/);
  assert.match(html,/Year 8.*Year 7.*Granary reached rank 2.*Year 6/);
  assert.equal(html.match(/<li>/g).length,3);
  assert.doesNotMatch(html,/Varric|p1|p2|Rowan|340|159|reserve-/);
  assert.equal(page(peer.id),html);
  assert.equal(JSON.stringify(w),before);
  w.annals=[[98,'granary',2]];
  w.kitchens={...emptyPantry(),fromGranary:1,stock:1};
  assert.doesNotMatch(page(p.id),/Granary \(|Charcoal kiln \(/);
  assert.match(page(p.id),/sent 1 portion to the road kitchens/);
  w.kitchens={...emptyPantry(),gifts:1,fromStalls:3,stock:4};
  assert.doesNotMatch(page(p.id),/has sent/);
  delete w.kitchens;delete w.annals;
  assert.doesNotMatch(page(p.id),/has sent|Granary \(/);
});

test('History shows public hardship in a year without a single building or invention',()=>{
  const {w,p}=setup();
  // Morning one starts with the cart. No kitchens have opened yet.
  recordDay(w);
  assert.doesNotMatch(worldHistory(w),/breakfast/);
  for(let day=2;day<=16;day++){
    w.day=day;
    w.consumption=Object.fromEntries(TRADE_SITES.map(site=>[site,
      {food:site==='marsh'&&day<=5||site==='fort'&&day===5?null:'grain'}]));
    w.weather=day>=5&&day<=7?'storm':'fair';
    Object.assign(w.caravan,{arrived:true,recalled:day===5});
    recordDay(w);
  }
  w.day=17;
  const history=worldHistory(w);
  assert.match(history,/Year 1.*Reed Marsh missed 4 of 15 breakfasts.*1 wagon turned back.*3 storm days/);
  assert.match(history,/<section data-section="meals-1"><h4>Reed Marsh missed 4 of 15 breakfasts\. 1 other stall<\/h4><dl aria-label="Missed breakfasts"><dt>Toll Fort<\/dt><dd>1 of 15<\/dd><\/dl><\/section>/);
  assert.doesNotMatch(history,/p1|Rowan|[Tt]omorrow/);
  const afterStorm={...w,years:[{year:1,mornings:1,turns:0,storms:0,missed:{fort:1}}]};
  assert.match(worldHistory(afterStorm),/Toll Fort missed breakfast\./);
  assert.doesNotMatch(worldHistory(afterStorm),/data-section="meals-/);
  afterStorm.years[0].missed={fort:1,marsh:1,mill:1};
  assert.match(worldHistory(afterStorm),/Toll Fort missed breakfast\. 2 other stalls<\/h4>.*<dt>Reed Marsh<\/dt><dd>1 of 1<\/dd><dt>Barley Mill<\/dt><dd>1 of 1<\/dd>/);
  assert.equal(worldHistory(project(w,p.id)),history);
  assert.ok(validYears(w,TRADE_SITES));
  const year=w.years[0];
  for(const edit of [{year:2},{year:'1'},{turns:17},{storms:-1},{mornings:16},{owner:'p1'},
    {missed:{p1:1}},{missed:{mine:16}},{missed:{mine:-1}},{missed:null}]){
    assert.equal(validYears({...w,years:[{...year,...edit}]},TRADE_SITES),false);
  }
  assert.equal(validYears({...w,years:[year,year]},TRADE_SITES),false);
  // Ninety-nine years of good harvests leave no stale shortage or unbounded log.
  w.caravan.recalled=false;
  for(const meal of Object.values(w.consumption))meal.food='bread';
  for(;w.day<=1600;w.day++)recordDay(w);
  assert.ok(validYears(w,TRADE_SITES));
  assert.deepEqual(w.years.map(q=>q.year),[98,99,100]);
  assert.match(worldHistory(w),/Year 100.*16 mornings/);
  assert.match(worldHistory(w),/Every stall served breakfast/);
  assert.doesNotMatch(worldHistory(w),/missed|turned back/);
});
test('Unobserved weather stays unknown. News is read-only, consistent across a room and useful when cold.',()=>{
  const {w,p}=setup();
  p.warmth=12;
  const old=JSON.stringify(w);
  const first=outlook(w,p);
  assert.equal(first[0].target.id,'pack');
  assert.match(first[0].title,/cold/);
  assert.doesNotMatch(newsPage({w,p}),/reports|Tomorrow/);
  const view=project(w,p.id);
  assert.deepEqual(outlook(view,view.players[p.id]),first);
  assert.equal(JSON.stringify(w),old);
  const note=fieldNote(w);
  w.bellAt=0;
  assert.match(newsPage({w,p}),/Needle Gate reports/);
  assert.ok(command(w,p.id,{kind:'rest'}).ok);
  assert.notEqual(fieldNote(w),note);
});
test('Ren’s trip moves from a forecast to a result even when nobody travels there',()=>{
  const {w,p}=setup();
  for(let i=0;i<21;i++)assert.ok(command(w,p.id,{kind:'rest'}).ok);
  const before=outlook(w,p).find(s=>s.title.includes('Ren'));
  assert.equal(before.target.id,'marsh');
  assert.match(before.when,/Leaves/);
  const paused={...project(w,p.id),unavailable:['ren']};
  assert(!outlook(paused,paused.players[p.id]).some(s=>s.title.includes('Ren missed')));
  const field=w.residents.ren.field;
  for(let i=0;i<6000&&w.tick<field.depart;i++)tick(w);
  assert.match(outlook(w,p).find(s=>s.title.includes('Ren')).when,/Due back/);
  for(let i=0;i<6000&&w.tick<=field.end;i++)tick(w);
  assert(!outlook(w,p).some(s=>s.title.includes('Ren missed')));
  assert.match(happenings(w,p).find(s=>s.title.includes('Ren')).text,/2 delivered/);
});
test('Only earlier nominations can use River, and new names remain distinct across all six households',()=>{
  const {p}=setup();
  const roster=cast(p.story);
  assert.equal(roster.find(q=>q.id==='sefa').name,'Safiye');
  const pool=old=>Array.from({length:6},(_,household)=>Array.from({length:10},(_,i)=>
    heirName({...p.story,household,name:'Test',lineage:[]},i,old))).flat();
  const names=pool(false),earlier=pool(true);
  assert.equal(new Set(names).size,60);
  assert.equal(names[earlier.indexOf('River')],'Deniz');
  assert(!names.includes('River')&&!names.includes('Keir'));
});
for(const [route,expectation] of [
  ['bread eat',/Food \+12/],['bread bake bread',/Food \+40/],
  ['sale buy fort',/earned 4 crowns/],['sale buy crossing',/lost 2 crowns/],
  ['ren gather',/took 3 barley/],['ren leave',/delivered 2/],
]){
  test('Practice never edits a household or emits practice decisions · '+route,async()=>{
    const app=setup(13),live=JSON.stringify(app.w),events=[];
    const signals={screen:k=>events.push(k),mark:k=>events.push(k)};
    for(const id of route.split(' ')){
      const l=app.lesson,input=l?[l.id,l.step,id].join('|'):id;
      const tap=v=>practise(app,v,()=>{},signals,null);
      await tap(input);
      assert.notEqual(app.lesson.w,app.w);
      assert.notEqual(app.lesson.p,app.p);
      assert(!app.lesson.error);
      if(l){
        const before=JSON.stringify(app.lesson.w);
        await tap(input);
        await tap([l.id,l.step,'constructor'].join('|'));
        assert.equal(JSON.stringify(app.lesson.w),before);
      }
    }
    assert(app.lesson.complete);
    assert.match(practiceView(app.lesson),expectation);
    assert.deepEqual(events,['claimLesson','lesson','finishLesson']);
    assert.equal(JSON.stringify(app.w),live);
    await practise(app,app.lesson.id,()=>{},signals,null);
    assert(events.includes('replayLesson')&&!app.lesson.complete);
    closeLesson(app,signals);
    assert.equal(app.lesson,null);
    assert.equal(JSON.stringify(app.w),live);
  });
}
test('Leaving a loading exercise cancels work and cannot draw over the game',async()=>{
  const app=setup(13),live=JSON.stringify(app.w),events=[];
  const signals={screen:k=>events.push(k),mark:k=>events.push(k)};
  let paints=0;
  await practise(app,'ren',()=>paints++,signals,()=>closeLesson(app,signals));
  assert.equal(paints,1);
  assert.equal(app.lesson,null);
  assert.deepEqual(events,['claimLesson','lesson','leaveLesson']);
  assert.equal(JSON.stringify(app.w),live);
});
