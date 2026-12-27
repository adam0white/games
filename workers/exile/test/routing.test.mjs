import test from 'node:test';
import assert from 'node:assert/strict';
import { newLabel, chooseSeat, valleyName } from '../../../experiments/exile/frontier/routing.js';
test('Upgrades use a different header on every connection and find a reordered seat',async()=>{
  const a={selector:'valley-GN6B2VZYH7NA'},b={selector:'valley-BCDEFGHJMN7V'};
  const first=await newLabel(a.selector),next=await newLabel(a.selector);
  assert.notEqual(first,next);
  assert.ok(!first.includes(a.selector));
  assert.equal(await chooseSeat(first,[a,b]),a);
  assert.equal(await chooseSeat(next,[b,a]),a);
  assert.equal(await chooseSeat(first,[b]),null);
  assert.equal(await chooseSeat(null,[a]),null);
  const name=await valleyName('ABCDEFGHJK');
  assert.equal(name,await valleyName('ABCDEFGHJK'));
  assert.notEqual(name,await valleyName('ABCDEFAHJK'));
  assert.ok(!name.includes('ABCDEFGHJK'));
});
