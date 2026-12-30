import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { paidComparison } from '../experiments/exile/frontier/paid-price.js';
import { marketPage, pricePage } from '../experiments/exile/frontier/stall.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

function start(good,selected){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  p.bag.coin=100;
  const panel={good,selected,layer:'trade'};
  const buy=n=>assert.ok(command(w,p.id,lotQuote(w,p,'camp',good,'buy',n)).ok);
  const go=()=>{const {x,z}=PLACES[selected];Object.assign(p,{x,z});};
  const stall=()=>marketPage({w,p,panel});
  const prices=()=>pricePage({w,p,panel});
  const map=()=>overland({w,p},mapReading(w,p,panel));
  return {w,p,panel,buy,go,stall,prices,map};
}

test('After paying 59 crowns for four flatbreads, a 7-crown quote is 7.75 below the average',()=>{
  const {w,p,buy,go,stall,prices,map}=start('bread','mill');
  assert.doesNotMatch(stall()+prices()+map(),/paidCue|paidGap/);
  buy(3);buy(1);go();
  const before=JSON.stringify(w);
  assert.match(stall(),/Buy 1 Flatbread for 7 crowns · 7\.75 below .*14\.75 crowns each/);
  assert.match(prices(),/You pay 7 .*\(7\.75 below\).*14\.75 crowns each/);
  assert.match(map(),/14\.75 crowns each.*Buy 7\.75 below paid average/);
  assert.equal(JSON.stringify(w),before);
  p.bag.coin=0;
  assert.doesNotMatch(stall(),/paidCue/);
  w.market.mill.bread=0;
  assert.doesNotMatch(map(),/paidGap/);
});

test('A higher barley bid requires stall funds and the local Sell button also requires goods',()=>{
  const {w,p,buy,go,stall,prices,map}=start('grain','fort');
  buy(1);go();
  assert.match(stall(),/Sell 1 Barley for 5 crowns · 2 above .*3 crowns each/);
  assert.match(prices(),/Stall pays 5 .*\(2 above\)/);
  assert.match(map(),/Sell 2 above paid average/);
  p.bag.grain=0;
  assert.doesNotMatch(stall(),/paidCue/);
  p.bag.grain=1;w.market.fort.coin=4;
  assert.doesNotMatch(stall()+map(),/paidCue|paidGap/);
  assert.match(prices(),/Toll Fort · Here.*?No buyer/);
});

test('A price matching the displayed average never shows a zero difference',()=>{
  const q={buy:4,sell:3,stock:1,coin:3};
  for(const crowns of [2996,3000,3500,4000,4004]){
    assert.equal(paidComparison({crowns,units:1000},q),null);
  }
  assert.equal(paidComparison({crowns:4005,units:1000},q).difference,'0.01');
  assert.equal(paidComparison({crowns:1,units:3},q).difference,'2.67');
});

test('A changed purchase record refreshes the affected prices even with the same bag and stock',()=>{
  const {w,p,panel}=start('grain','fort');
  const visible=()=>['market','prices','map','pack'].map(page=>panelStateKey(w,p,page,panel));
  const before=visible();
  p.purchases={grain:{units:2,crowns:7}};
  const after=visible();
  p.purchases.grain.crowns++;
  visible().forEach((key,i)=>{
    assert.notEqual(before[i],after[i]);
    assert.notEqual(after[i],key);
  });
});
