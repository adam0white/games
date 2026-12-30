import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPanel, rememberHandoff } from '../experiments/exile/frontier/panels.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { context } from '../experiments/exile/frontier/life.js';
import { visitSpot } from '../experiments/exile/frontier/errands.js';
import { hourTicks, protectTime } from '../experiments/exile/frontier/workdays.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { HOUR, time } from '../experiments/exile/hf/people-cast.js';
import { protectedOffer, reservation } from '../experiments/exile/hf/people-time.js';
import { bookPlan, planned, recollection } from '../experiments/exile/hf/occasions.js';
import { attach, checkpoint } from '../experiments/exile/hf/kernel.js';
import { inspect, restoreRunCopy } from '../experiments/exile/hf/engine.js';

test('only the people who authored these plans have them on their HF agendas',()=>{
  const w=createWorld({seed:321,difficulty:'hearth',full:true});
  addPlayer(w,'p1'); attach(w);
  const {copy}=checkpoint(w);
  const run=restoreRunCopy(copy).value;
  const group=inspect(run,{perspective:{kind:'host'},people:['sefa','tam','mara'],select:['agenda']}).value;
  const plans=Object.fromEntries(group.people.map(({id,parts})=>[id,
    parts[0].value.commitments.filter(c=>c.kind!=='job').map(c=>[c.id,c.kind,c.status])]));
  assert.deepEqual(plans,{sefa:[['eid:3','worship','pending']],tam:[['chapel-bell','appointment','pending']],mara:[]});
});

test('a protected hour keeps the original duration and cannot take over another booking',()=>{
  const w=createWorld({seed:321,difficulty:'hearth',full:true});
  const h={posts:{tam:{},sefa:{}}};
  w.day=3;w.tick=2*w.dayLength;
  const first=3*w.dayLength+2*hourTicks;
  assert.equal(protectTime(w,'sefa',{from:first,until:first+hourTicks}),true);
  bookPlan(w,h,{id:'sefa'});
  assert.equal(planned(h.posts.sefa,'sefa',time(w,first)),undefined);
  assert.equal(w.residents.sefa.holds.length,1);
  bookPlan(w,h,{id:'tam'});
  const at=time(w,first+7.5*hourTicks);
  const hold=reservation(w,'tam',w.residents.tam,at);
  assert.equal(hold.left,HOUR/2);
  const asked=[];
  protectedOffer(hold,{action:'chapel',duration:HOUR},(a,d)=>asked.push([a,d]),planned(h.posts.tam,'tam',at));
  assert.deepEqual(asked,[['chapel',HOUR]]);
});

test('a friend hears the outcome after the hour, apart from stall news and a successor’s conversations',()=>{
  const w=createWorld({seed:321,difficulty:'hearth',full:true});
  const p=addPlayer(w,'p1');
  p.story.opening='grain';
  const {x,z}=visitSpot(w,'sefa');
  Object.assign(p,{x,z});
  const s=p.story;
  s.ties.sefa={state:'friend',first:0,answer:1,day:2};
  w.day=4;w.dayTime=3*hourTicks;
  const after=attended=>recollection(w,s,'sefa',{attended});
  assert.equal(after(true),undefined);
  w.dayTime+=hourTicks;
  const memory=after(true);
  assert.match(memory.text,/Eid prayers/);
  assert.match(after(false).text,/missed/);
  w.postTraffic={sefa:{memory,report:'I brought bread.'}};
  const talk=conversation(w,p,'sefa',context(w,p),'memory');
  assert.equal(talk.text,memory.text);
  assert(talk.topics.some(t=>t.id==='memory'));
  assert.equal(w.postTraffic.sefa.report,'I brought bread.');
  s.generation=2;
  assert.equal(after(true),undefined);
  s.generation=1;s.ties.sefa.state='known';
  assert.equal(after(true),undefined);
  s.ties.sefa.state='friend';w.day=6;
  assert.equal(after(true),undefined);
});

test('A handoff belongs to the supplier. Only later output earns the conversation.',t=>{
  const w=createWorld({difficulty:'hearth',seed:23047}),p=addPlayer(w,'p1'),peer=addPlayer(w,'p2');
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null},original=globalThis.document;
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const handoffs={};
  function show(id,npc,notes=handoffs){
    const v=project(w,id);
    renderPanel({w:v,p:v.players[id],handoffs:notes,panel:{page:'talk',npc,topic:'workday'}});
    return host.innerHTML;
  }
  function approach(p,npc){
    const {x,z}=visitSpot(w,npc);Object.assign(p,{x,z});
  }
  function act(p,a){
    const result=command(w,p.id,a);assert(result.ok,result.message);
    rememberHandoff({w,p,handoffs},a);
  }
  approach(p,'mara');
  const gift={kind:'help',npc:'mara',method:'help'};
  act(p,gift);
  assert.doesNotMatch(show(p.id,'mara'),/data-value="workday"/);
  approach(p,'nell');
  p.bag.herb=2;
  for(const action of ['read','sign','deliver'])act(p,{kind:'contract',npc:'nell',action,
    id:p.pact?.serial||0,price:p.pact?.wage||0,day:w.day});
  assert.doesNotMatch(show(p.id,'nell'),/data-value="workday"/);
  for(const seat of [p,peer])assert(command(w,seat.id,{kind:'rest'}).ok);
  assert.equal(w.day,2);
  approach(p,'nell');approach(peer,'nell');
  assert.match(show(p.id,'nell',{}),/two sacks of barley through the mill/);
  assert.doesNotMatch(show(peer.id,'nell'),/data-value="workday"/);
  approach(p,'mara');approach(peer,'mara');
  assert.match(show(p.id,'mara'),/two lengths of timber/);
  assert.doesNotMatch(show(p.id,'mara',{}),/data-value="workday"/);
  assert.doesNotMatch(show(peer.id,'mara'),/data-value="workday"/);
  act(peer,gift);
  assert.doesNotMatch(show(peer.id,'mara'),/data-value="workday"/);
  // A live room can advance overnight while Nell's story stays open.
  approach(p,'nell');
  const v=project(w,p.id),app={w:v,p:v.players[p.id],handoffs,panel:{page:'talk',npc:'nell',topic:'workday'}};
  renderPanel(app);
  assert.match(host.innerHTML,/through the mill today/);
  v.unavailable=['nell'];renderPanel(app,true);
  delete v.unavailable;renderPanel(app,true);
  assert.match(host.innerHTML,/Conversation ended/);
  app.panel={page:'talk',npc:'nell',topic:'workday'};
  renderPanel(app);
  assert.match(host.innerHTML,/through the mill today/);
  v.day++;
  renderPanel(app,true);
  assert.match(host.innerHTML,/Conversation ended/);
  assert.doesNotMatch(host.innerHTML,/data-do="act"|data-value="workday"/);
});
