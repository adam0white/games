import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPlayer,restore,command,tick} from '../experiments/exile/frontier/simulation.js';
import {suffer, HZ} from '../experiments/exile/frontier/mechanics.js';
import {publicPlayer} from '../experiments/exile/frontier/protocol.js';
import {context,nearby} from '../experiments/exile/frontier/life.js';
import {conversation} from '../experiments/exile/frontier/story/treaty.js';
import {homeFor} from '../experiments/exile/frontier/valley.js';

for(const difficulty of ['winter','road','iron']){
  test('an absent traveller pays for one return, even through a reload in '+difficulty,()=>{
    const w=createWorld({seed:87201,difficulty}),p=addPlayer(w,'p1');
    p.bag.coin=100;p.hunger=0;p.health=1;
    for(let i=0;i<=10*HZ;i++)tick(w);
    assert.equal(p.stats.falls,1);
    assert(p.recovering&&p.health>0&&p.bag.coin<100);
    assert.equal(publicPlayer(p,'p2').recovering,undefined);
    const after=restore(JSON.stringify(w)),q=after.players.p1;
    assert.equal(command(after,q.id,{kind:'use',key:'not-a-food'}).ok,false);
    assert(q.recovering,'invalid input must leave a returning traveller sheltered');
    for(let i=0;i<4*after.dayLength;i++)tick(after);
    assert.equal(q.stats.falls,1);assert.equal(q.bag.coin,p.bag.coin);
    assert.equal(after.day,5,'the rest of the valley moved on');
    assert(q.recovering);
    tick(after,{p1:{x:1}});
    assert(!q.recovering);
    for(let i=0;i<HZ;i++)tick(after);
    assert(q.hunger<p.hunger);
    const hp=q.health;
    suffer(after,q,10,'cold');assert.equal(q.health,hp-10);
  });
}
test('ordering food in camp leaves shelter. An injured fighter can still be hurt',()=>{
  const w=createWorld({seed:87201,difficulty:'iron'}),p=addPlayer(w,'p1');
  suffer(w,p,200,'cold');
  assert(command(w,p.id,{kind:'rise'}).ok&&p.recovering);
  p.bag.grain=1;
  assert(command(w,p.id,{kind:'use',key:'grain'}).ok);
  assert(!p.recovering);
  for(let i=0;i<6*HZ;i++)tick(w);
  suffer(w,p,200,'cold');
  assert(command(w,p.id,{kind:'rise'}).ok&&p.recovering);
  for(let i=0;i<6*HZ;i++)tick(w);
  suffer(w,p,10,'fire');
  assert(!p.recovering);
});
test('the chest explains who you play before nominations unlock',()=>{
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const talk=npc=>conversation(w,p,npc,context(w,p),'home');
  const offer=talk('mara').choices[0];
  assert(command(w,p.id,{kind:'choice',npc:'mara',choice:offer.id}).ok);
  Object.assign(p,homeFor('home'));assert(nearby(w,p,'home'));
  assert.equal(talk('home').choices.length,0);
  w.built.house=1;
  const next=talk('home');
  assert(next.text.includes(p.title));
  const offerId=next.choices.find(q=>q.key==='apprentice').id;
  w.built.house=0;
  const before=JSON.stringify(w);
  assert(!command(w,p.id,{kind:'choice',npc:'home',choice:offerId}).ok);
  assert.equal(JSON.stringify(w),before);
});
