// Headless journeys use the same fare, road and clock as a player.
// Advancing one passenger advances the settlement and every other seat.
import assert from 'node:assert/strict';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { CROSSING_TICKS } from '../experiments/exile/frontier/navigation.js';
import { crossing } from '../experiments/exile/frontier/mechanics.js';
import { command, tick } from '../experiments/exile/frontier/simulation.js';
import { siteAt } from '../experiments/exile/frontier/valley.js';

export function ride(w,p,id){
  const ticket=cartTicket(w,p,id);
  assert(ticket,'No cart from '+siteAt(p)+' to '+id+' on day '+w.day);
  const {ticks,fare,from}=ticket,start=w.tick,coins=p.bag.coin;
  const reply=command(w,p.id,JSON.parse(JSON.stringify(ticket)));
  assert.ok(reply.ok,id+' · '+reply.message);
  assert.equal(p.bag.coin,coins-fare);
  assert.equal(siteAt(p),from);
  assert.equal(p.until,start+ticks);
  for(let i=0;i<ticks;i++){
    assert.equal(p.cart?.id,id,'Ride ended before reaching '+id+' on day '+w.day+' at tick '+w.tick);
    tick(w);
  }
  assert.equal(w.tick,start+ticks);
  assert.equal(p.cart,undefined);
  assert.equal(siteAt(p),id);
  return reply;
}

export function crossingTrip(w,p,action){
  const start=w.tick;
  const reply=command(w,p.id,JSON.parse(JSON.stringify({...action,ticks:CROSSING_TICKS})));
  assert.ok(reply.ok,action.kind+' · '+reply.message);
  assert.equal(p.until,start+CROSSING_TICKS);
  for(let i=0;i<CROSSING_TICKS;i++){
    assert(crossing(p),'Crossing ended early');
    tick(w);
  }
  assert.equal(w.tick,start+CROSSING_TICKS);
  assert(!crossing(p));
  return reply;
}
