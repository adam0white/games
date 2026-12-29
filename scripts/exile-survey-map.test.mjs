import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { PLACES, SITES_LIST } from '../experiments/exile/frontier/valley.js';
import { NEEDLE_BELL, NEEDLE_ROUTE } from '../experiments/exile/frontier/needle.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { project } from '../experiments/exile/frontier/protocol.js';

const move=(p,{x,z})=>Object.assign(p,{x,z});
function start(){
  const w=createWorld({seed:41580450,difficulty:'road'}),p=addPlayer(w,'p1');
  const map=(selected='survey',layer='places')=>{
    const m=mapReading(w,p,{selected,layer});
    return {end:m.route?.points.at(-1),html:overland({w,p},m)};
  };
  return {w,p,map};
}

test('Needle Gate previews the first reading, while Greyspine still offers its own road',()=>{
  const {w,map}=start();
  const before=JSON.stringify(w);
  assert.match(map('camp').html,/<option value="survey">Needle Gate<\/option>/);
  const gate=map(),summit=map('summit');
  for(const {html} of [gate,summit,map('falls')]){
    assert.match(html,/data-do="pin" data-value="survey"[^]*King’s Ford → Greyspine → Needle Gate/);
  }
  assert.equal(gate.end,PLACES.falls);
  assert.match(gate.html,/two-day forecast/);
  assert.doesNotMatch(gate.html,/Cart now|Follow road|Set route|Direct ·|road-survey/);
  assert.equal(summit.end,PLACES.summit);
  assert.match(summit.html,/data-value="road-summit"/);
  assert.doesNotMatch(map('survey','trade').html,/Needle Gate|Follow survey/);
  assert.ok(!SITES_LIST.some(s=>s.id==='survey'));
  assert.equal(JSON.stringify(w),before);
});

test('A reading at the beacon can come first. A companion’s reading updates an open map',()=>{
  const {w,p,map}=start(),friend=addPlayer(w,'p2');
  move(p,PLACES.summit);
  assert.match(map().html,/Greyspine → King’s Ford → Needle Gate/);
  move(p,PLACES.camp);
  move(friend,PLACES.falls);
  const key=()=>{const seen=project(w,p.id);return panelStateKey(seen,seen.players[p.id],'map');};
  const before=key();
  assert.ok(command(w,friend.id,{kind:'survey',id:'falls'}).ok);
  assert.notEqual(key(),before);
  const gate=map();
  assert.equal(gate.end,PLACES.summit);
  assert.match(gate.html,/Sight the bell from the beacon/);
  assert.doesNotMatch(gate.html,/King’s Ford →/);
});

test('The stair leads up until the bell rings. The almanac stays available after descent',()=>{
  const {w,p,map}=start();
  w.marks.falls=w.marks.summit={by:p.id,at:w.tick};
  move(p,NEEDLE_ROUTE[4]);
  assert.equal(map().end,undefined,'no road pointing down during the ascent');
  assert.doesNotMatch(map().html,/data-value="camp"[^]*Two-day forecast/);
  move(p,NEEDLE_BELL);
  const receipt=command(w,p.id,{kind:'survey',id:'bell'});
  assert.ok(receipt.ok);
  assert.match(receipt.message,/Map → Town/);
  assert.match(w.events.find(e=>e.kind==='bell').text,/Map → Town/);
  assert.match(map().html,/Follow the stairs down/);
  move(p,PLACES.camp);
  assert.match(map().html,/data-do="panel" data-value="camp"[^]*Two-day forecast/);
  assert.doesNotMatch(map().html,/Follow survey/);
});
