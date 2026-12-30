import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ, restReading } from '../experiments/exile/frontier/mechanics.js';
import { useQuote } from '../experiments/exile/frontier/life.js';
import { applyMotion, motion } from '../experiments/exile/frontier/protocol.js';
import { receiver, downlink } from '../experiments/exile/frontier/stream.js';
import { forSeat, fresh, openValley } from '../experiments/exile/hf/host.js';

const wire=value=>JSON.parse(JSON.stringify(value));
test('A private movement update keeps the dawn estimate and the quoted meal valid between full states',()=>{
  const w=openValley({seed:258,difficulty:'road',dayLength:12000,...fresh});
  const p=addPlayer(w,'p1'),guest=addPlayer(w,'p2');
  // Two ticks leave just over 80. Four put the dawn estimate a point lower.
  // Only the 20th tick changes the meal. At this fire it also restores heat.
  Object.assign(p,{x:-34,z:23,hunger:80.0051,warmth:80.0001,health:67.0002});
  p.bag.meal=1;
  guest.hunger=63.123456;
  const link=downlink(p.id,forSeat),receive=receiver();
  const direct=wire(receive(wire(link.state(w))));
  let view;
  for(let t=1;t<=HZ;t++){
    tick(w);
    if(t%2)continue;
    const frame=wire(link.frame(w));
    assert.ok(!JSON.stringify(frame).includes(String(guest.hunger)));
    applyMotion(direct,wire(motion(w,p.id)));
    view=receive(frame);
    assert.deepEqual(view.players,direct.players);
    const me=view.players.p1;
    if(t===2)assert.ok(p.foodDue>0,'Sending a frame cannot forgive the charge');
    assert.deepEqual(restReading(view,me).food,t<4?[81,63]:t<HZ?[81,62]:[80,62]);
    assert.deepEqual(useQuote(view,me,'salve').action,useQuote(w,p,'salve').action);
    assert.deepEqual(useQuote(view,me,'bread').action,useQuote(w,p,'bread').action);
    assert.deepEqual(useQuote(view,me,'meal').action,useQuote(w,p,'meal').action);
    for(const key of ['hunger','warmth','foodDue','fireTicks'])assert.ok(!Object.hasOwn(view.players.p2,key));
  }
  const order=useQuote(view,view.players.p1,'meal').action;
  const result=command(w,p.id,order);
  assert.ok(result.ok,result.message);
  assert.equal(p.bag.meal,0);
  const next=receive(wire(link.state(w)));
  assert.deepEqual(restReading(next,next.players.p1),restReading(w,p));
});

test('Ten partial fire recoveries cannot invalidate the salve offer in the following frame',()=>{
  const w=openValley({seed:258,difficulty:'road',dayLength:12000,...fresh});
  const p=addPlayer(w,'p1'),link=downlink('p1',forSeat),receive=receiver();
  Object.assign(p,{x:-35.4,z:25,health:60});
  // Every second contains thirteen walking ticks and seven at the fire.
  for(let t=0;t<10*HZ;t++){
    if(t===10*HZ-2)receive(wire(link.state(w)));
    tick(w,t%HZ<13?{p1:{x:t%2?1:-1,z:0,yaw:0}}:undefined);
  }
  assert.deepEqual(restReading(w,p).health,[67,93]);
  const view=receive(wire(link.frame(w))),me=view.players.p1;
  assert.deepEqual(restReading(view,me).health,restReading(w,p).health);
  const order=useQuote(view,me,'salve').action;
  const result=command(w,p.id,order);
  assert.ok(result.ok,result.message);
  assert.equal(p.bag.salve,0);
});
