import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createStory,dialogue,choose,journal,CAST,validHousehold} from '../experiments/exile/frontier/story/index.js';
import {ENDINGS} from '../experiments/exile/frontier/story/scenes.js';
import {assembly,validAssembly} from '../experiments/exile/frontier/story/assembly.js';
import {openValley,snapshot,reopen} from '../experiments/exile/hf/host.js';
import {command,addPlayer} from '../experiments/exile/frontier/simulation.js';
import {homeFor,WORKERS} from '../experiments/exile/frontier/valley.js';
import {conversation} from '../experiments/exile/frontier/story/coat-scenes.js';
import {context} from '../experiments/exile/frontier/life.js';
import {renderPanel} from '../experiments/exile/frontier/panels.js';
import {GOODS} from '../experiments/exile/frontier/progress.js';

const trial=(difficulty='road')=>{
  const s=createStory({seed:229,difficulty});
  const c={lived:1,site:'camp',difficulty,day:1,stats:{trade:5,passiveTrade:3},bag:{grain:4,wood:5},deceased:[]};
  const act=(npc,topic,key)=>{
    c.site=CAST.find(q=>q.id===npc)?.site||'camp';
    const current=dialogue(s,npc,c,topic),q=current.choices.find(k=>k.key===key);
    assert.ok(q,JSON.stringify([npc,topic,key,current]));
    const r=choose(s,npc,q.id,c);assert.ok(r.ok,r.message);
    for(const [k,n] of Object.entries(r.cost))c.bag[k]-=n;
    for(const [k,n] of Object.entries(r.reward))c.bag[k]=(c.bag[k]||0)+n;
    return r;
  };
  act('mara','opening','cart');
  for(const key of 'loan owed names wheels commons'.split(' ')){
    const {npc}=journal(s,c).find(q=>q.id==='bread');
    act(npc,'bread',key);
  }
  c.site='camp';assert.ok(validHousehold(s,c));
  return {s,c,act};
};

test('The pledge names a quantity, leaves the pack intact and uses real goods at handover',()=>{
  const {s,c,act}=trial();
  const before={...c.bag};
  const intro=dialogue(s,'home',c,'assembly');
  assert.match(intro.text,/exchange you accept.*one shift per item/);
  const plan=intro.choices[0];
  assert.deepEqual(plan.cost,{});
  assert.ok(plan.promise);
  const [key]=Object.keys(plan.promise);
  assert.equal(plan.promise[key],2);
  act('home','assembly','0');
  assert.deepEqual(c.bag,before);
  c.bag[key]=0;
  c.stats.trade+=2;
  assert.ok(validHousehold(s,c));
  c.site='mill';
  const q=()=>dialogue(s,'nell',c,'assembly').choices.find(a=>a.key==='fee');
  assert.ok(q().disabled);
  assert.deepEqual(q().cost,plan.promise);
  const offer=q().id;
  const beforeReport=structuredClone(s);
  assert.equal(choose(s,'nell',offer,c).ok,false);
  assert.deepEqual(s,beforeReport);
  c.bag[key]=2;
  assert.equal(q().disabled,'');
  c.bag[key]--;
  assert.equal(choose(s,'nell',offer,c).ok,false);
  c.bag[key]++;
  const r=act('nell','assembly','fee');
  assert.deepEqual(r.cost,plan.promise);
  assert.equal(c.bag[key],0);
  assert.equal(r.reward.coin,3);
  assert.equal(s.council.support,3);
  assert.equal(choose(s,'nell',offer,c).ok,false);
  assert.ok(validHousehold(s,c));
});

test('Each law has two delivery methods and a two-shift challenge that needs both loads',()=>{
  for(const difficulty of ['hearth','road','winter','iron']){
    const {s,c}=trial(difficulty);
    const results=new Set();
    for(const law of Object.keys(ENDINGS)){
      s.endings={bread:law};
      const q=assembly(s,c,'home');
      const [a,b,both]=q.choices;
      const [left]=Object.keys(a.promise),[right]=Object.keys(b.promise);
      assert.ok(left!==right&&GOODS[left]&&GOODS[right]);
      assert.ok(GOODS[left].verb||GOODS[right].verb);
      assert.deepEqual(both.promise,{[left]:2,[right]:2});
      for(const option of q.choices){
        const state=structuredClone(s);
        option.apply(state);
        assert.ok(validAssembly(state,c.stats,true));
        assert.ok(!validAssembly(state,c.stats,false));
        const job=state.pledge,stamp=structuredClone(state);
        job.goods[left]=90;
        assert.ok(!validAssembly(state,c.stats,true));
        const recipient=journal(stamp,c).find(q=>q.id==='assembly').npc;
        const scene=assembly(stamp,{...c,bag:option.promise},recipient);
        const finish=scene.choices.find(a=>a.key==='share');
        assert.deepEqual(finish.cost,option.promise);
        assert.ok(!finish.disabled);
        assert.ok(!results.has(finish.message),finish.message);
        results.add(finish.message);
      }
    }
    assert.equal(results.size,27);
  }
});

test('Travel and passive offers leave the budget intact. A lost witness cannot trap a household.',()=>{
  const {s,c,act}=trial();
  act('home','assembly','2');
  const before=structuredClone(s);
  c.day=5;
  c.stats.trade+=6;c.stats.passiveTrade+=6;c.stats.explore=8;
  assert.match(journal(s,c).find(q=>q.id==='assembly').text,/2 shifts left/);
  c.stats.craft=2;
  assert.match(journal(s,c).find(q=>q.id==='assembly').text,/0 shifts left/);
  c.stats.build=1;
  assert.match(journal(s,c).find(q=>q.id==='assembly').text,/moved on/);
  act('nell','assembly','withdraw');
  assert.equal(s.council.support,1);
  c.site='camp';c.deceased=['nell'];c.bag={};
  const q=dialogue(before,'home',c,'assembly');
  assert.equal(q.choices[0].key,'release');
  const res=choose(before,'home',q.choices[0].id,c);
  assert.ok(res.ok);assert.equal(before.pledge,null);
  assert.equal(before.council.support,2);
});

test('An accepted bill survives a real private checkpoint and cannot consume the marked trade load',()=>{
  const w=openValley({seed:229,lived:true,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const walk=(id)=>{
    const {x,z}=id==='home'?homeFor(id):WORKERS.find(q=>q.id===id);
    Object.assign(p,{x,z});
  };
  const scene=(npc,topic)=>conversation(w,p,npc,context(w,p),topic);
  function act(npc,topic,key){
    walk(npc);
    const choice=scene(npc,topic).choices.find(q=>q.key===key)?.id;
    assert.ok(choice,key);
    const r=command(w,p.id,{kind:'choice',npc,choice});
    assert.ok(r.ok,r.message);
  }
  act('mara','opening','cart');
  for(const key of 'loan owed names wheels commons'.split(' ')){
    const {npc}=journal(p.story,context(w,p)).find(q=>q.id==='bread');
    act(npc,'bread',key);
  }
  act('home','assembly','0');
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.pledge,p.story.pledge);
  const [[key,n]]=Object.entries(p.story.pledge.goods);
  p.bag[key]=n;
  walk('nell');
  const sale=()=>scene('nell','assembly').choices.find(q=>q.key==='fee');
  const signed=sale().id;assert.ok(!sale().disabled);
  p.tradeSlip={from:'camp',to:'mill',key,day:1,amount:n,price:4,estimate:6,sold:0,earned:0};
  assert.match(sale().disabled,/work or trade/);
  const before=structuredClone(p);
  assert.equal(command(w,p.id,{kind:'choice',npc:'nell',choice:signed}).ok,false);
  assert.deepEqual(p,before);
  delete p.tradeSlip;
  act('nell','assembly','fee');
  assert.equal(p.bag[key],0);
  assert.equal(p.story.pledge,null);
});

test('The four later cases have distinct outcomes. The challenge still takes both loads.',()=>{
  const results=new Set(),needed=new Set(['winter','wash','fair','roofs']);
  for(let n=0;n<64&&needed.size;n++){
    const {s,c}=trial();
    s.seed=n;
    s.council={support:2,day:1,round:1,post:'',last:'commons',result:'A hearing.'};
    s.day=c.day=2;c.season=n%2?'winter':'summer';
    const q=assembly(s,c,'home'),key=q.stage.slice(5);
    if(!needed.delete(key))continue;
    for(const choice of q.choices){
      const copy=structuredClone(s);
      choice.apply(copy);
      assert.ok(validAssembly(copy,c.stats,true));
      const a=copy.pledge;
      if(a.strict){
        assert.equal(Object.keys(a.goods).length,2);
        assert.equal(a.budget,2);
      }
      const {npc}=journal(copy,c).find(e=>e.id==='assembly');
      const report=assembly(copy,{...c,bag:choice.promise},npc);
      const fee=report.choices.find(o=>o.key==='fee');
      assert.deepEqual(fee.cost,choice.promise);
      assert.equal(fee.reward.coin,a.strict?6:3);
      results.add(fee.message);
    }
  }
  assert.deepEqual([...needed],[]);
  assert.equal(results.size,12);
});

test('Help covers one unit on an ordinary case. Earning it later cannot reprice a promise.',()=>{
  for(const difficulty of ['hearth','road','winter','iron']){
    const {s,c}=trial(difficulty);
    const full=assembly(s,c,'home').choices;
    s.day=c.day=2;
    s.ties.nell={state:'friend',day:2,first:0,answer:0,help:true};
    const reduced=assembly(s,c,'home').choices;
    for(const [i,q] of reduced.entries()){
      if(i===2)assert.deepEqual(q.promise,full[i].promise);
      else assert.equal(Object.values(q.promise)[0]+1,Object.values(full[i].promise)[0]);
      const state=structuredClone(s);
      q.apply(state);
      assert.ok(validAssembly(state,c.stats,true));
      delete state.ties.nell.help;
      assert.equal(validAssembly(state,c.stats,true),i===2);
      const original=structuredClone(s);
      full[i].apply(original);
      assert.ok(validAssembly(original,c.stats,true));
    }
  }
});

test('One supply bill and one rope shortcut cover both payees. The shortcut disappears before it could forfeit the case.',t=>{
  const w=openValley({seed:229,lived:true,difficulty:'road'}),p=addPlayer(w,'p1');
  const old=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  w.tech.push('weaving');
  w.day=2;
  p.story=trial().s;
  Object.assign(p.story,{day:2,council:{support:2,day:1,round:1,post:'',last:'commons',result:'A hearing.'},
    pledge:{key:'wash',goods:{rope:2},strict:false,work:0,budget:4}});
  Object.assign(p.bag,{grain:6,wool:5,rope:0});
  const show=()=>{
    const {x,z}=WORKERS.find(q=>q.id==='ivo');
    Object.assign(p,{x,z});
    renderPanel({w,p,panel:{page:'talk',npc:'ivo',topic:'assembly'}},true);
    return host.innerHTML;
  };
  const text=()=>show().replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  assert.equal((show().match(/data-do="makeHere"/g)||[]).length,1);
  assert.match(text(),/3 crowns for you/i);
  assert.match(text(),/3 crowns for the crew/i);
  assert.match(text(),/2 rope.*have 0/i);
  p.stats.craft=4;
  assert.match(text(),/0 shifts left/);
  assert.doesNotMatch(show(),/data-do="makeHere"/);
  assert.equal(journal(p.story,{...context(w,p),lived:1}).find(q=>q.id==='assembly').needs,undefined);
  p.bag.rope=2;
  const before=p.bag.coin,q=conversation(w,p,'ivo',context(w,p),'assembly').choices.find(q=>q.key==='share');
  assert.ok(!q.disabled);
  const result=command(w,p.id,{kind:'choice',npc:'ivo',choice:q.id});
  assert.ok(result.ok,result.message);
  assert.equal(p.bag.rope,0);
  assert.equal(p.bag.coin,before);
  assert.equal(p.story.council.support,4);
});
