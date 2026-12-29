import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorld, addPlayer, command, sheltered } from '../experiments/exile/frontier/simulation.js';
import { currentGoal } from '../experiments/exile/frontier/wayfinding.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { stationPoint } from '../experiments/exile/frontier/valley.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

function party(t){
  const w=createWorld({difficulty:'hearth',seed:31}),p=addPlayer(w,'p1'),other=addPlayer(w,'p2');
  w.built.house=1;
  assert.ok(command(w,other.id,{kind:'rest'}).ok);
  const labels=[],ctx=new Proxy({fillText:text=>labels.push(text)},{get:(o,k)=>o[k]??(()=>{})});
  const canvas={getContext:()=>ctx};
  const node={dataset:{},querySelectorAll:()=>[],querySelector:q=>q==='canvas'?canvas:null};
  const prior=globalThis.document;
  globalThis.document={getElementById:()=>node};
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  function page(page){
    labels.length=0;
    renderPanel({w,p,room:{code:'2222222222'},panel:{page}});
    return node.innerHTML;
  }
  return {w,p,page,labels};
}

test('A shared rest vote guides a traveller from the longhouse chest to the bed',t=>{
  const {w,p,page,labels}=party(t);
  const at=id=>plan(w.seed,'inn').stations.find(q=>q.id===id);
  Object.assign(p,stationPoint('inn',at('storage')));
  const vote=page('party');
  assert.match(vote,/Stand by the bed/);
  const marker=vote.match(/data-do="roomMark" data-value="([^"]+)"[^>]*>.*?Find bed<\/button>/)?.[1];
  assert.equal(marker,'rest');
  const route=currentGoal(w,p,null,marker);
  assert.equal(route.text,'Bed');
  assert.deepEqual(stationPoint('inn',route.trail.at(-1)),stationPoint('inn',at('rest')));
  assert.match(page('map'),/data-value="rest"[^>]*>Bed<\/button>/);
  assert.ok(labels.includes('Bed')&&!labels.includes('Fire'));
  Object.assign(p,stationPoint('inn',at('craft')));
  assert.ok(!sheltered(w,p));
  assert.match(page('camp'),/Find bed/);
  Object.assign(p,stationPoint('inn',route.trail.at(-1)));
  assert.ok(interactions(w,p).some(a=>a.kind==='rest'));
  assert.match(page('party'),/Agree to rest/);
});

test('Underground fires warm travellers. Only the exit leads back to shelter.',t=>{
  const {w,p,page,labels}=party(t);
  for(const site of ['mine','ruins']){
    const layout=plan(w.seed,site);
    Object.assign(p,stationPoint(site,layout.stations.find(q=>q.kind==='rest')));
    assert.ok(!sheltered(w,p));
    assert.match(page('party'),/data-do="roomMark" data-value="exit"[^>]*>.*?Path outside<\/button>/);
    assert.equal(currentGoal(w,p,null,'rest').text,'Fire');
    assert.deepEqual(stationPoint(site,currentGoal(w,p,null,'exit').trail.at(-1)),stationPoint(site,layout.exit));
    page('map');
    assert.ok(labels.includes('Fire')&&!labels.includes('Bed'));
  }
  Object.assign(p,{x:0,z:0});
  assert.match(page('party'),/data-do="place" data-value="camp"[^>]*>.*?Show camp on map<\/button>/);
});
