// A first-time grower found the sow's wallow instead of the barley rows.
// Start at that traveller's spawn and wallow, with the first story open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { bearing, blocked, BUILDINGS, inFootprint } from '../experiments/exile/frontier/valley.js';
import { boarSites } from '../experiments/exile/frontier/boar-sites.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { fieldRoute, nearbyReadings } from '../experiments/exile/frontier/field-list.js';
import { roadBearing } from '../experiments/exile/frontier/bearing.js';
import { dashboard } from '../experiments/exile/frontier/wayfinding.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

const plot=BUILDINGS.find(b=>b.site==='camp'&&b.kind==='field');
const place=(p,{x,z})=>Object.assign(p,{x,z});
function grower(t){
  const w=createWorld({seed:586122443,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const wallow=boarSites(w.seed).find(q=>q.site==='camp').wallow;
  const nodes={},prior=globalThis.document;
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{},querySelectorAll:()=>[],
    querySelector:s=>s==='.scroll'?{scrollTop:0}:null}};
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  const app={w,p,choices:[],cycleIndex:0,control:{yaw:0},view:{project:()=>({visible:false})},
    settings:{get:()=>'0'},notify(){}};
  const hud=dashboard(app);
  function act(a){
    const result=command(w,p.id,a);
    assert.ok(result.ok,result.message);
    w.tick=Math.max(w.tick,p.until);
  }
  function town(){
    renderPanel({...app,panel:{page:'camp'}});
    return nodes.panel.innerHTML;
  }
  return {w,p,wallow,app,hud,act,town,nodes};
}

test('Find field guides only forward input around the tent to the built plot',t=>{
  const {w,p,wallow,hud,act,town,nodes,app}=grower(t);
  const listed=()=>nearbyReadings(w,p).find(q=>q.id==='field');
  assert.equal(listed(),undefined);
  assert.equal(fieldRoute(w,p),null);
  assert.doesNotMatch(town(),/Find field/);
  act({kind:'build',id:'field',rank:0});
  assert.equal(listed().place,'14 m southeast');
  assert.match(town(),/Find field/);
  hud.refresh();
  assert.equal(hud.selected().npc,'mara');
  app.pin='road-camp';app.control.following=true;
  app.fieldRoute=()=>fieldRoute(w,p);
  hud.draw(0,true);
  assert.match(nodes.objective.innerHTML,/data-value="camp".*Barley field/);
  assert.equal(hud.selected().npc,'mara');
  app.control.following=false;
  hud.draw(1,true);
  assert.equal(app.pin,'road-camp');
  assert.match(nodes.objective.innerHTML,/Seven sacks/);
  for(const start of [p,wallow]){
    place(p,start);
    const guide=roadBearing(),read=()=>fieldRoute(w,p);
    const before=structuredClone(p);
    guide.face(read().point,read);
    assert.equal(guide.steer({x:0,z:0},0),null);
    assert.deepEqual(p,before);
    for(let i=0;i<6*HZ;i++){
      const next=guide.steer({x:0,z:-1},i*1000/HZ);
      if(next.stop)break;
      const yaw=bearing(p,next.point);
      moveHero(w,p,intent({x:Math.sin(yaw),z:-Math.cos(yaw),yaw,sprint:start===wallow}));
      assert.equal(blocked(w,p.x,p.z),false);
    }
    assert.equal(guide.active,false);
    assert.ok(inFootprint(p.x,p.z,plot,0));
    assert.equal(listed().place,'here');
    assert.doesNotMatch(town(),/Find field/);
  }
});

test('Inspect opens Town safely through harvest, with priced work on Q and rescues first',t=>{
  const {w,p,wallow,app,hud,act,town}=grower(t);
  act({kind:'build',id:'field',rank:0});
  place(p,plot);hud.refresh();
  const inspect=()=>{
    hud.refresh();
    assert.equal(hud.selected().label,'Inspect barley field');
    assert.equal(hud.selected().page,'camp');
  };
  inspect();
  hud.cycle();
  assert.equal(hud.selected().label,'Sow 1 barley');
  place(p,wallow);
  assert.equal(hud.selected(),null,'the old keypress cannot spend barley here');
  assert.ok(!app.choices.some(a=>a.kind==='farm'||a.id==='field'));
  assert.match(town(),/Find field.*Sow 1/);
  assert.equal(p.bag.grain,1);
  act({kind:'farm',id:'sow'});
  place(p,plot);inspect();
  assert.match(town(),/Tend the field/);
  act({kind:'farm',id:'water'});
  place(p,boarSites(w.seed).find(q=>q.site==='camp').field);
  app.pin='sow0';inspect();
  assert.ok(app.choices.some(a=>a.action==='hang'));
  assert.equal(p.bag.wood,1);
  act({kind:'wild',id:'sow0',action:'hang'});
  inspect();
  assert.match(town(),/Harvest on day/);
  w.day=w.crop.ready;inspect();
  assert.match(town(),/Reap the field/);
  const friend=addPlayer(w,'p2');place(friend,p);friend.health=0;
  hud.refresh();assert.equal(hud.selected().kind,'tend');
});
