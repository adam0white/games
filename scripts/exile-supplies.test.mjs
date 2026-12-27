import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CAST} from '../experiments/exile/frontier/story/index.js';
import {TRADE_SITES,collectSupplies,response} from '../experiments/exile/frontier/economy.js';
import {createWorld,addPlayer,restore} from '../experiments/exile/frontier/simulation.js';
import {project} from '../experiments/exile/frontier/protocol.js';

function empty(){
 const w=createWorld({seed:996,difficulty:'hearth'});addPlayer(w,'p1');
 for(const id of ['sefa','mara'])w.residents[id].task='seek';
 for(const site of TRADE_SITES)w.market[site].grain=0;
 w.weather='clear';
 return w;
}
test('Two houses compete for one collection. A second donor lets both restock without duplicating grain.',()=>{
 const w=empty();
 w.market.mill.grain=24;
 const result=collectSupplies(w);
 assert.equal(result.length,1);
 const [{host,proposer}]=result;
 assert.equal(host,'mill');
 const winner=CAST.find(c=>c.site===proposer).id;
 assert.equal(w.market[proposer].grain,1);
 assert.equal(w.market.mill.grain,23);
 assert.equal(w.residents[winner].pickup,'mill');
 assert.match(response(w,w.players.p1,winner).word,/brought/);
 assert(w.residents[winner].life.encounters.some(q=>q.other==='nell'&&q.goodwill>0));
 assert(!project(w,'p1').residents[winner].life.encounters.some(q=>q.other==='nell'));
 assert.deepEqual(restore(JSON.stringify(w)),w);
 const z=empty();
 z.market.mill.grain=24;z.market.crossing.grain=18;
 assert.equal(collectSupplies(z).length,2);
 assert.equal(z.market.camp.grain,1);
 assert.equal(z.market.fort.grain,1);
 assert.equal(TRADE_SITES.reduce((n,id)=>n+z.market[id].grain,0),42);
 assert.deepEqual(restore(JSON.stringify(z)),z);
});
test('A flooded crossing, closed shift or protected reserve stops a delivery',()=>{
 const w=empty();w.residents.sefa.task='rest';w.market.mill.grain=20;
 w.weather='storm';w.built.bridge=0;
 assert.deepEqual(collectSupplies(w),[]);
 w.built.bridge=1;w.residents.nell.task='rest';
 assert.deepEqual(collectSupplies(w),[]);
 w.residents.nell.task='mill';w.market.mill.grain=5;
 assert.deepEqual(collectSupplies(w),[]);
 w.market.mill.grain=6;
 assert.equal(collectSupplies(w).length,1);
 assert.equal(w.market.mill.grain,5);
 assert.deepEqual(collectSupplies(w),[]);
});
