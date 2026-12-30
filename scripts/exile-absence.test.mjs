import assert from 'node:assert/strict';
import test from 'node:test';
import {openValley,snapshot,reopen,forSeat} from '../experiments/exile/hf/host.js';
import {addPlayer,command,tick} from '../experiments/exile/frontier/simulation.js';
import {exportRunCopy,step,restoreRunCopy} from '../experiments/exile/hf/engine.js';
import {endings} from '../experiments/exile/hf/people-care.js';
import {source,time} from '../experiments/exile/hf/people-cast.js';
import {entries,conversation} from '../experiments/exile/frontier/story/treaty.js';
import {CAST} from '../experiments/exile/frontier/story/people.js';
import {WORKERS,homeFor,PLACES} from '../experiments/exile/frontier/valley.js';
import {interactions,context,nearby,byRecord} from '../experiments/exile/frontier/life.js';
import {renderPanel} from '../experiments/exile/frontier/panels.js';
import {worldHistory} from '../experiments/exile/frontier/valley-news.js';
import {gone} from '../experiments/exile/frontier/absence.js';
import {schedule,marker,carrierSpot} from '../experiments/exile/frontier/wayfarers.js';
import {closeWagon,newCaravan,caravanAt,freightQuote,quote} from '../experiments/exile/frontier/economy.js';
import {openWork,closePost} from '../experiments/exile/frontier/contracts.js';
import {HZ} from '../experiments/exile/frontier/mechanics.js';
import {trialGoal} from '../experiments/exile/frontier/challenges.js';

function must(r){assert(r.ok,r.error?.message||r.message);return r.value??r;}
const desk=id=>WORKERS.find(c=>c.id===id);
const walk=(p,id)=>{const {x,z}=desk(id);Object.assign(p,{x,z});};

// Give the real engine an observed loss in its initial window. The host
// must keep the current speaker until the game clock reaches that instant.
function loss(w,ids){
  const image=snapshot(w),h=image.post.h,run=must(restoreRunCopy(image.post.copy));
  const at=time(w,6),through=time(w,125);
  const result=must(step(run,{until:through,inputs:ids.map(id=>({
    id:'loss-'+id,source,at,kind:'lifecycle.received',
    payload:{type:'death',person:{kind:'actor',id},basis:{worldRevision:0,evidence:{kind:'evidence',id:'case-'+id}}},
  }))}));
  assert.equal(result.at,through);
  endings(h,result.events);
  image.post.copy=exportRunCopy(run,{recent:true});h.at=h.until=through;h.heard=w.day;
  const live=reopen(image);
  while(live.tick<5)tick(live);
  assert(ids.every(id=>!gone(live,id)));
  tick(live);
  assert(ids.every(id=>gone(live,id)));
  return reopen(snapshot(live));
}

test('Only the signer sees the returned pay and a price link for supplies still in the pack',t=>{
  const start=openValley({seed:23047,difficulty:'hearth'}),npc='nell';
  start.residents[npc].task='mill';
  for(const id of ['p1','p2']){
    const p=addPlayer(start,id);
    walk(p,npc);
    must(command(start,id,{kind:'contract',npc,action:'read',day:1}));
    if(id==='p1')must(command(start,id,{kind:'contract',npc,action:'sign',id:p.pact.serial,price:p.pact.wage}));
  }
  const {held,key,units}=start.players.p1.pact;
  start.players.p1.bag[key]=units+1;
  const original=globalThis.document,host={dataset:{},querySelectorAll:()=>[],querySelector:()=>null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  function page(w,id,name='journal'){
    const v=forSeat(w,id),p=v.players[id];
    renderPanel({w:v,p,panel:{page:name},room:{}});
    return host.innerHTML;
  }
  const returned=held+' crowns went back to the stall';
  assert.doesNotMatch(page(start,'p1'),/Nell died|went back to the stall/);
  const paid=reopen(snapshot(start));
  must(command(paid,'p1',{kind:'contract',npc,action:'deliver',id:paid.players.p1.pact.serial}));
  assert(page(paid,'p1','history').includes('You delivered '+units+' yarrow and earned '+held+' crowns'));
  const w=loss(start,[npc]),a=w.players.p1;
  const first=page(w,'p1');
  assert(first.includes(returned));
  assert(first.includes('In your pack now · '+(units+1)+' yarrow'));
  assert.match(first,/data-do="compare" data-value="herb"/);
  assert.doesNotMatch(first,/observed|evidence|lifecycle|footing/);
  assert(!worldHistory(w,a).includes(returned));
  assert(!page(w,'p2').includes(returned));
  assert.match(page(w,'p2','history'),/Unsigned offer closed/);
  a.tradeSlip={key,to:'camp',amount:units+1,sold:0};
  assert.doesNotMatch(page(w,'p1'),/data-do="compare" data-value="herb"/);
  delete a.tradeSlip;
  a.bag[key]=0;
  const empty=page(w,'p1');
  assert.match(empty,/In your pack now · 0 yarrow/);
  assert.doesNotMatch(empty,/data-do="compare" data-value="herb"/);
  w.day++;
  assert(page(w,'p1').includes(returned));
  w.day++;
  assert(!page(w,'p1').includes(returned));
  const history=page(w,'p1','history');
  assert(history.includes(returned));
  assert.doesNotMatch(history,/In your pack now/);
});

test('A public claim survives a lost witness. Personal conversations and terms do not.',()=>{
  const start=openValley({difficulty:'hearth'});
  const p=addPlayer(start,'p1');
  walk(p,'mara');
  const before=conversation(start,p,'mara',context(start,p),'opening');
  const stale={kind:'choice',npc:'mara',choice:before.choices[0].id};
  const w=loss(start,CAST.map(c=>c.id)),a=w.players.p1;
  assert(!command(w,a.id,stale).ok);
  assert(!command(w,a.id,{kind:'help',npc:'mara',method:'help'}).ok);
  assert.equal(a.story.opening,null);
  const record=worldHistory(w,a);
  assert.match(record,/In memory · 8/);
  assert.match(record,/Mara · Ivo · Nell/);
  assert.match(record,/0 posts/);
  const v=forSeat(w,a.id);
  assert.equal(worldHistory(v,v.players.p1),record);
  for(const [campaign,route] of Object.entries({
    opening:'cart',bread:'loan owed names wheels commons',river:'light wood three lease mix ferries',
    crown:'grain scrap ring petition hour assembly'
  })){
    for(const key of route.split(' ')){
      const q=entries(w,a,context(w,a)).find(x=>x.id===campaign&&!x.done);
      assert(q?.record,campaign+' · '+key);assert.match(q.text,/died.*record|died.*Read/);
      const npc=q.npc;
      walk(a,npc);
      const v=forSeat(w,a.id),b=v.players.p1;
      for(const [view,me] of [[w,a],[v,b]]){
        assert(!nearby(view,me,npc));
        assert(byRecord(view,me,npc));
        assert(interactions(view,me).some(o=>o.npc===npc&&o.label==='Read the record'));
        assert(!interactions(view,me).some(o=>o.label.startsWith('Talk to '+CAST.find(c=>c.id===npc).name)));
      }
      const current=conversation(v,b,npc,context(v,b),campaign);
      assert(current.topics.every(t=>['opening','bread','river','crown'].includes(t.id)));
      assert(!current.choices.some(o=>o.key==='compact'));
      const choice=current.choices.find(o=>o.key===key);
      assert(choice,campaign+' · '+key);
      const action={kind:'choice',npc,choice:choice.id};
      a.x+=18;assert(!command(w,a.id,action).ok);a.x-=18;
      assert.equal(must(command(w,a.id,action)).paper,true);
      assert(!command(w,a.id,action).ok);
    }
  }
  assert.deepEqual(a.story.endings,{bread:'commons',river:'ferries',crown:'assembly'});
  assert(a.story.history.every(q=>q.speaker==='Valley record'));
  assert.deepEqual(reopen(snapshot(w)).players.p1.story,a.story);

  // A transfer changes this household, never a closed office in the shared valley.
  Object.assign(a,homeFor('home'));
  for(const key of ['apprentice','plan','sign','letter','file']){
    const v=forSeat(w,a.id),b=v.players.p1;
    const q=conversation(v,b,'home',context(v,b),'home');
    const option=q.choices.find(o=>o.key===key);
    assert(option,key);
    must(command(w,a.id,{kind:'choice',npc:'home',choice:option.id}));
  }
  const later=reopen(snapshot(w)),heir=later.players.p1;
  assert.equal(heir.story.generation,2);
  assert.equal(heir.story.legacy.letter.answer,'file');
  assert.equal(worldHistory(later,heir),record);
  const filing=entries(later,heir,context(later,heir)).find(q=>q.id==='bread');
  assert(filing.record);
  walk(heir,filing.npc);
  const topic=conversation(later,heir,filing.npc,context(later,heir),'bread');
  assert.equal(topic.speaker,CAST.find(c=>c.id===filing.npc).name+' · Record');
  assert(topic.choices.some(c=>!c.disabled));
  const bad=snapshot(later);
  bad.post.h.posts.nell.deceased=false;
  assert.throws(()=>reopen(bad),/household and post records disagree/);
});

test('A signed contract is released once on loss. A workshop cannot sell or teach after its owner dies.',()=>{
  const start=openValley({difficulty:'hearth'});
  const p=addPlayer(start,'p1'),trade=start.carriers[0].trade;
  // The authority normally waits for the first accepted shift. Keep this
  // fixture at the opening clock to inject the loss on the sixth tick.
  const npc='mara';
  start.residents[npc].task='haul';
  walk(p,npc);assert(openWork(start,p,npc));
  const m=start.market[desk(npc).site],initial=m.coin;
  must(command(start,p.id,{kind:'contract',npc,action:'read',day:1}));
  must(command(start,p.id,{kind:'contract',npc,action:'sign',id:p.pact.serial,price:p.pact.wage}));
  assert(m.coin<initial);
  const w=loss(start,[npc,marker(trade)]),a=w.players.p1;
  assert.equal(w.market[desk(npc).site].coin,initial);
  assert.equal(a.pact,null);
  assert.equal(a.lastPact.kind,'closed');
  assert.equal(openWork(w,a,npc),null);
  closePost(w,npc);assert.equal(w.market[desk(npc).site].coin,initial);
  const c=w.carriers[0],{x,z}=carrierSpot(w,c);Object.assign(a,{x,z});
  const v=forSeat(w,p.id);
  assert(gone(v,marker(trade)));
  assert(!interactions(v,v.players.p1).some(q=>q.kind==='workshop'&&q.id===trade));
  const rule=schedule(v,c,v.players.p1);
  assert(!rule.canLearn&&!rule.price);
  for(const action of ['answer','buy','learn'])assert(!command(w,p.id,{kind:'road',action,day:w.day,id:trade}).ok);
});


// The two marks belong to the stalls. The people at the stalls own
// their words and decide whether a household can draw a fee.
test('An open timber count survives the loss of either witness and its clerk',()=>{
  const start=openValley({seed:30,difficulty:'hearth'});
  const p=addPlayer(start,'p1');
  addPlayer(start,'p2');
  const send=(w,p,npc,topic,key)=>{
    walk(p,npc);
    const v=forSeat(w,p.id),b=v.players[p.id];
    const scene=conversation(v,b,npc,context(v,b),topic);
    const offer=scene?.choices.find(o=>typeof key==='string'?o.key===key:key.test(o.label));
    assert(offer,JSON.stringify([npc,key,scene?.choices.map(o=>o.label)]));
    return must(command(w,p.id,{kind:'choice',npc,choice:offer.id}));
  };
  for(const [topic,route] of [['opening','cart'],['bread','loan owed names wheels commons']]){
    for(const key of route.split(' ')){
      const row=entries(start,p,context(start,p)).find(q=>q.id===topic&&!q.done);
      send(start,p,row.npc,topic,key);
    }
  }
  walk(p,'mara');
  must(command(start,p.id,{kind:'deal',side:'sell',key:'wood',price:quote(start,p,'camp','wood').sell}));
  send(start,p,'mara','inquest',/Timber/);
  walk(p,'tam');
  const old=conversation(start,p,'tam',context(start,p),'inquest').choices.find(o=>o.key==='copy');
  assert(old);
  let w=loss(start,['mara','tam','sefa']);
  assert(!command(w,'p1',{kind:'choice',npc:'tam',choice:old.id}).ok);
  for(const npc of ['tam','sefa','mara']){
    const a=w.players.p1;
    const row=entries(w,a,context(w,a)).find(q=>q.id==='inquest');
    assert.equal(row?.npc,npc);
    assert.equal(row.record,true);
    assert.match(row.text,/tally/);
    walk(a,npc);
    const v=forSeat(w,a.id),b=v.players.p1;
    assert(byRecord(w,a,npc)&&byRecord(v,b,npc));
    const scene=conversation(v,b,npc,context(v,b),'inquest');
    assert.match(scene.speaker,/Record/);
    assert(!scene.topics.some(t=>['personal','relationship','invitation','treaty'].includes(t.id)));
    const offer=scene.choices.find(o=>npc==='mara'?/Counter purchase · 1 in/.test(o.label):o.key==='copy');
    assert(offer);
    const action={kind:'choice',npc,choice:offer.id};
    a.x+=20;
    assert(!command(w,a.id,action).ok);
    a.x-=20;
    assert.equal(must(command(w,a.id,action)).paper,true);
    assert(!command(w,a.id,action).ok);
    w=reopen(snapshot(w));
  }
  const a=w.players.p1,crowns=a.bag.coin;
  const filed=conversation(w,a,'mara',context(w,a),'inquest');
  assert(!filed.choices.some(o=>o.key==='fee'&&!o.disabled));
  assert.equal(send(w,a,'mara','inquest','post').paper,true);
  assert.equal(a.bag.coin,crowns);
  assert.equal(a.story.history[0].speaker,'Valley record');
  assert.equal(reopen(snapshot(w)).players.p1.inquest.solved,1);
  assert.equal(w.players.p2.inquest,undefined);
});

test('The loss of a driver returns every parcel and reserved crown only once, including offline seats.',()=>{
  const w=openValley({difficulty:'hearth'}),c=w.caravan;
  const source=w.market[c.route[0]],dest=w.market[c.route.at(-1)];
  const crowns=dest.coin,stock=source[c.key]+c.count;
  for(const id of ['p1','p2']){
    const p=addPlayer(w,id),{x,z}=caravanAt(w);
    Object.assign(p,{x,z});p.bag[c.key]=1;
    const q=freightQuote(w,p);
    assert(q);must(command(w,id,{kind:'freight',...q}));
    assert.equal(p.bag[c.key],0);
  }
  w.players.p2.online=false;
  assert(dest.coin<crowns);
  closeWagon(w);closeWagon(w);
  assert.equal(dest.coin,crowns);
  assert.equal(source[c.key],stock);
  for(const p of Object.values(w.players)){
    assert.equal(p.bag[c.key],1);
    assert.deepEqual(p.wagonReceipt,{day:1,key:c.key,paid:0,closed:true});
  }
  const v=structuredClone(forSeat(reopen(snapshot(w)),'p2'));
  v.ensemble.drover={deceased:true,site:'caravan'};v.day++;
  const before=JSON.stringify(v.market);
  const next=newCaravan(v);
  assert(next.arrived&&!next.count);
  assert.equal(JSON.stringify(v.market),before);
});

test('a lost ferryman, miller or smith leaves the six marks and one set of tools within reach',()=>{
  const start=openValley({seed:461,difficulty:'hearth',lived:true});
  const p=addPlayer(start,'p1');
  walk(p,'mara');
  const opening=conversation(start,p,'mara',context(start,p),'opening');
  must(command(start,p.id,{kind:'choice',npc:'mara',choice:opening.choices[0].id}));
  for(const id of ['woods','falls','summit','ruins','hollow','harbour']){
    const {x,z}=PLACES[id];
    Object.assign(p,{x,z});
    must(command(start,p.id,{kind:'cache',id}));
  }
  const targets=['ivo','nell','tam'];
  const state=snapshot(loss(start,targets));
  for(const id of targets){
    let w=reopen(state),a=w.players.p1;
    function visit(npc){
      if(npc==='home')Object.assign(a,homeFor(npc));
      else walk(a,npc);
      const v=forSeat(w,a.id),b=v.players.p1;
      if(npc!=='home'){
        const goal=entries(v,b,context(v,b)).find(q=>q.id==='trail');
        assert(goal?.record&&goal.npc===npc);
        assert(byRecord(v,b,npc));
        assert(!nearby(v,b,npc));
      }
      const q=conversation(v,b,npc,context(v,b),'trail');
      assert.equal(q.topic,'trail');
      return q;
    }
    function take(npc,key){
      const offer=visit(npc).choices.find(o=>o.key===key);
      assert(offer&&!offer.disabled);
      const cmd={kind:'choice',npc,choice:offer.id};
      const r=must(command(w,a.id,cmd));
      if(npc!=='home')assert(r.paper);
      assert(!command(w,a.id,cmd).ok);
      return r;
    }
    assert.deepEqual(visit('home').choices.map(c=>c.detail),[
      'Check the ferry bell.', 'Check the anvils.', 'Check the mill wheel.',
    ]);
    assert.doesNotMatch(take('home',id).message,/can take a look/);
    assert.doesNotMatch(visit('home').text,/Meet/);
    if(id!=='tam'){
      assert.match(visit(id).text,id==='ivo'?/bell/:/wheel/);
      take(id,'smith');
    }
    const before=a.xp;
    assert.doesNotMatch(take('tam','new').message,/smith/);
    assert.match(visit('tam').text,/COLD/);
    take('tam','old');
    w=reopen(snapshot(w));a=w.players.p1;
    take('tam','craft');
    assert.equal(a.xp,before+36);
    assert(!a.story.trail);
    assert.equal(a.story.history[0].speaker,'Valley record');
    assert.deepEqual(reopen(snapshot(w)).players.p1.story.relic,a.story.relic);
  }
});

test('The second ferry cart keeps its time if the first driver dies during the rescue.',()=>{
  const start=openValley({difficulty:'hearth'}),p=addPlayer(start,'p1');
  must(command(start,p.id,{kind:'trial',id:'ferry'}));
  const crew=['mara','ivo'];
  start.trial.crew=crew;
  start.trial.carts=crew.map((who,i)=>({who,at:(20+7*i)*HZ}));
  assert.match(trialGoal(start,p).text,/2 on the road/);
  const w=loss(start,['mara']);
  assert.match(trialGoal(w,w.players.p1).text,/1 on the road/);
  while(w.tick<20*HZ)tick(w);
  assert.equal(w.trial.saved,0);
  const later=reopen(snapshot(w));
  assert.deepEqual(later.trial.carts,[{who:'ivo',at:27*HZ}]);
  while(later.tick+1<27*HZ)tick(later);
  assert.equal(later.trial.saved,0);
  tick(later);
  assert.equal(later.trial.saved,2);
  assert.deepEqual(reopen(snapshot(later)).trial.carts,[]);
});
