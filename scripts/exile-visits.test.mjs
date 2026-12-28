import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createWorld,addPlayer,restore,command,tick} from '../experiments/exile/frontier/simulation.js';
import {residentSpot,response} from '../experiments/exile/frontier/economy.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {context} from '../experiments/exile/frontier/life.js';
import {conversation,entries} from '../experiments/exile/frontier/story/treaty.js';
import {protectTime,hourTicks} from '../experiments/exile/frontier/workdays.js';

function meet(id,{occupied=false}={}){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const see=(who,topic)=>conversation(w,p,who,context(w,p),topic);
  const pick=(who,topic,at=0)=>{
    const choice=see(who,topic).choices[at];
    assert(choice&&!choice.disabled,'missing '+who+' '+topic+' choice '+at);
    const r=command(w,p.id,{kind:'choice',npc:who,choice:choice.id});
    assert(r.ok,r.message);
    return r;
  };
  pick('mara','opening');
  const moveTo=who=>{
    const {x,z}=residentSpot(w,who);Object.assign(p,{x,z});
  };
  moveTo(id);
  if(id==='sefa'){
    assert.notEqual(see(id,'personal').topic,'personal');
    // Fixture begins at the open door. Testimony itself has its own playable campaign tests.
    p.story.decisions.testimony='bond';
  }
  pick(id,'personal');
  const nextDay=()=>{const old=w.day;while(old===w.day)tick(w);moveTo(id);};
  nextDay();
  const from=w.day*w.dayLength;
  if(occupied)assert(protectTime(w,id,{from,until:from+hourTicks,priority:'care'}));
  const xp=p.xp;
  const intro=pick(id,'personal');
  assert.equal(p.xp,xp);
  const invitation=()=>see(id,'invitation');
  return {w,p,xp,intro,nextDay,invitation,go:()=>pick(id,'invitation',1)};
}

for(const [id,hours,faith] of [['sefa',2,/Muslim.*Eid/],['tam',1,/Christian/]]){
  test(id+' keeps a private morning and remembers a visit. A second traveller only sees the delay.',()=>{
    const {w,p,xp,intro,nextDay,invitation,go}=meet(id);
    const start=w.day*w.dayLength,until=start+hourTicks*hours;
    assert.match(intro.message,/eight tomorrow/);
    assert.equal(invitation().choices.length,0);
    assert.deepEqual(w.residents[id].holds,[[start,until,'commitment']]);
    assert(entries(w,p,context(w,p)).some(q=>q.npc===id&&q.topic==='invitation'));
    const saved=restore(JSON.stringify(w));
    assert.deepEqual(saved.players[p.id].story.invitations,p.story.invitations);
    const guest=addPlayer(w,'p2');
    nextDay();
    assert.equal(response(w,p,id).retryAt,until);
    assert.equal(w.residents[id].contribution,0);
    const peer=project(w,guest.id);
    assert.equal(peer.residents[id].holds,undefined);
    assert.equal(response(peer,peer.players[guest.id],id).retryAt,until);
    assert(!JSON.stringify(peer).includes('invitations'));
    assert.doesNotMatch(JSON.stringify(peer),faith);
    assert.match(invitation().text,faith);
    const choice=invitation().choices[1].id,bag={...p.bag};
    const answer=go();
    assert(answer.ok);
    assert.equal(p.xp,xp);
    assert.deepEqual(p.bag,bag);
    assert.equal(invitation().choices.length,0);
    assert(!entries(w,p,context(w,p)).some(q=>q.topic==='invitation'));
    const before=JSON.stringify(w);
    assert.equal(command(w,p.id,{kind:'choice',npc:id,choice}).ok,false);
    assert.equal(JSON.stringify(w),before);
    assert.equal(restore(before).players.p1.story.invitations[id].choice,1);
    const corrupt=JSON.parse(before);
    corrupt.players.p1.story.invitations[id].choice=2;
    assert.throws(()=>restore(JSON.stringify(corrupt)));
  });
}

test('a missed visit creates no obligation or reward. An earlier commitment takes priority.',()=>{
  const {w,p,nextDay,invitation}=meet('tam');
  nextDay();
  const choice=invitation().choices[0].id;
  const prior=structuredClone(p.story);
  nextDay();
  assert.deepEqual(p.story,prior);
  assert.equal(invitation().choices.length,0);
  assert(!command(w,p.id,{kind:'choice',npc:'tam',choice}).ok);
  const busy=meet('tam',{occupied:true});
  assert.equal(busy.p.story.invitations,undefined);
  assert.equal(busy.w.residents.tam.holds[0][2],'care');
});
