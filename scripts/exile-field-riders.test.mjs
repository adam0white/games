// The same physical plot must drive camp construction, a player's route,
// visible tracks and the authority. Crossing the road is not a field action.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Scene} from '../experiments/kitchen/vendor/r187/three.module.js';
import {openValley, fresh, snapshot, reopen, forSeat} from '../experiments/exile/hf/host.js';
import {prime} from '../experiments/exile/hf/kernel.js';
import {addPlayer, command, tick} from '../experiments/exile/frontier/simulation.js';
import {HZ, moveHero, intent} from '../experiments/exile/frontier/mechanics.js';
import {farmState, interactions} from '../experiments/exile/frontier/life.js';
import {activeBuildings, blocked, inFootprint, distance, roadDistance, bearing, geography, siteAt} from '../experiments/exile/frontier/valley.js';
import {boarSites, rootingSpot} from '../experiments/exile/frontier/boar-sites.js';
import {sounderStep, soundersAtRest, validSounders} from '../experiments/exile/frontier/sounder.js';
import {terrainMap} from '../experiments/exile/frontier/art/terrain-map.js';
import {prop} from '../experiments/exile/frontier/art/places.js';
import {dispose} from '../experiments/exile/frontier/art/rig.js';
import {habitats} from '../experiments/exile/frontier/art/habitats.js';
import {fieldRoute, nearbyReadings} from '../experiments/exile/frontier/field-list.js';
import {roadBearing} from '../experiments/exile/frontier/bearing.js';
import {dashboard} from '../experiments/exile/frontier/wayfinding.js';
import {renderPanel} from '../experiments/exile/frontier/panels.js';

const seeds=[20261229,586122443,23047];
const plotOf=w=>activeBuildings(w).find(b=>b.build==='field');
const siteOf=w=>boarSites(w.seed,w).find(s=>s.site==='camp');
const sow=w=>w.herds.find(q=>q.id==='sow0');
const place=(p,q)=>Object.assign(p,{x:q.x,z:q.z});
const turn={kind:'wild',action:'turn',id:'sow0'},lift={kind:'farm',id:'lift'};
function camp(seed,difficulty='hearth',current=true){
  const w=openValley({seed,difficulty,...current?fresh:{lived:true}});
  const p=addPlayer(w,'p1'),other=addPlayer(w,'p2');
  prime(w);
  w.built.field=1;
  w.crop={tended:true,ready:w.day+1};
  return {w,p,other,q:sow(w),site:siteOf(w),plot:plotOf(w)};
}
function panel(t,w,p){
  const prior=globalThis.document,nodes={};
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{},querySelectorAll:()=>[],
    querySelector:s=>s==='.scroll'?{scrollTop:0}:null}};
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  const app={w,p,choices:[],cycleIndex:0,control:{yaw:0},view:{project:()=>({visible:false})},
    settings:{get:()=>'0'},notify(){}};
  return {app,hud:dashboard(app),town:()=>{renderPanel({...app,panel:{page:'camp'}});return nodes.panel.innerHTML;}};
}
function approach(w,p,start){
  place(p,start);
  const guide=roadBearing(),read=()=>fieldRoute(w,p);
  guide.face(read().point,read);
  for(let i=0;i<10*HZ;i++){
    const next=guide.steer({x:0,z:-1},i*1000/HZ);
    if(next.stop)break;
    const yaw=bearing(p,next.point);
    moveHero(w,p,intent({x:Math.sin(yaw),z:-Math.cos(yaw),yaw}));
    assert(!blocked(w,p.x,p.z));
  }
  assert.equal(guide.active,false);
  assert(inFootprint(p.x,p.z,plotOf(w),0),'The route missed the field');
  assert(nearbyReadings(w,p).some(r=>r.id==='field'&&r.here));
}

test('The whole camp field clears the marsh lane in the survey and the terrain texture',()=>{
  for(const seed of seeds){
    const {w,p,site,plot}=camp(seed),terrain=terrainMap(seed),c=Math.cos(plot.angle),s=Math.sin(plot.angle);
    for(let i=-30;i<=30;i++)for(let j=-25;j<=25;j++){
      const x=plot.x+(i*c+j*s)/10,z=plot.z+(j*c-i*s)/10;
      assert(roadDistance(x,z)>2.75,'A road overlaps the crop');
      assert(terrain.lane(x,z)>2.75,'The rendered road overlaps the crop');
      assert(!blocked(w,x,z,.35));
      assert.equal(siteAt({x,z}),'camp');
    }
    terrain.texture.dispose();
    assert(!geography(seed).nodes.some(n=>inFootprint(n.x,n.z,plot,.5)));
    assert(inFootprint(site.field.x,site.field.z,plot,0));
    const u=rootingSpot(plot);
    assert(distance(site.field,{x:plot.x+u.x*c+u.z*s,z:plot.z+u.z*c-u.x*s})<1e-8);
    assert.equal(plotOf(forSeat(w,p.id)),plot);
    assert.equal(plotOf({...w,treaty:{outcome:'road'}}),plot);
    approach(w,p,p);
    approach(w,p,site.wallow);
  }
});

test('A fresh build points the worker and both seats at the plot shown in Town',()=>{
  const w=openValley({...fresh,seed:seeds[1],difficulty:'hearth'});
  const p=addPlayer(w,'p1'),other=addPlayer(w,'p2');
  prime(w);
  const plot=plotOf(w);
  for(const [material,amount] of [['wood',3],['grain',2]]){
    const a=command(w,p.id,{kind:'build',id:'field',rank:0,material,amount});
    assert(a.ok,a.message);
    assert.equal(p.yaw,bearing(p,plot));
    for(let n=0;n<8*HZ&&p.work;n++)tick(w);
    assert(!p.work);
  }
  assert.equal(w.built.field,1);
  for(const seat of [p,other]){
    const visible=forSeat(w,seat.id);
    const found=nearbyReadings(visible,visible.players[seat.id]).find(q=>q.id==='field');
    assert.equal(found.point,plot);
  }
  assert(w.events.some(q=>q.kind==='build'&&q.x===plot.x&&q.z===plot.z));
  assert.deepEqual(plotOf(reopen(snapshot(w))),plot);
});

// Vary only the wildlife clock in these small encounter tests. The host
// copy tests below use its real clocks, without editing a stored time.
function at(w,decimal,length=w.dayLength){
  w.dayLength=length;
  w.tick=w.dayTime=Math.ceil(length*((decimal+16)%24)/24);
}
function advance(w,n,party=[]){
  for(let i=0;i<n;i++){w.tick++;w.dayTime++;sounderStep(w,party);}
}
// Valley 81283 on day 129. The two hosts rounded atan2 one ULP apart.
// Rejoining a party cannot turn an animal that stayed asleep.
test('resting sows retain their saved heading across a host change',()=>{
  for(const current of [true,false]){
    const {w,q,site}=camp(81283,'road',current);
    const normal=bearing(site.home,site.wallow)+Math.PI/2;
    const stored=normal===2.45072751887208?2.4507275188720796:2.45072751887208;
    if(current)assert(Math.abs(stored-normal)<1e-15);
    q.yaw=stored;
    const resumed=reopen(snapshot(w)),resting=sow(resumed);
    advance(resumed,5,[]);
    assert.equal(resting.motion,'sleep');
    assert.equal(resting.yaw,current?stored:normal);
    soundersAtRest(resumed);
    assert.equal(resting.yaw,current?stored:normal);
    // Entering a new pose still turns the animal. Holding it cannot.
    place(resting,site.wallow);
    at(resumed,17,6000);advance(resumed,1,[]);
    const wallow=bearing(site.wallow,site.field);
    assert.equal(resting.motion,'wallow');assert.equal(resting.yaw,wallow);
    const adjacent=wallow+Number.EPSILON*2;
    assert.notEqual(wallow,adjacent);
    resting.yaw=adjacent;advance(resumed,1,[]);
    assert.equal(resting.yaw,current?adjacent:wallow);
    soundersAtRest(resumed);
    assert.equal(resting.motion,'sleep');assert.equal(resting.yaw,normal);
  }
});

test('a blocked warning keeps the resting heading until a charge can start',()=>{
  const {w,p,q}=camp(81283,'road');
  const asleep=q.yaw;
  place(p,{x:q.x+.018,z:q.z});
  w.tick=w.dayTime=3;
  w.flood=100; // Force an obstructed run even at point-blank range.
  sounderStep(w,[p]);
  assert.equal(q.motion,'sleep');assert.equal(q.yaw,asleep);assert.equal(q.attack,null);
  w.flood=.16;
  advance(w,3,[p]);
  assert.equal(q.motion,'warn');
  assert.equal(q.yaw,bearing(q,p));assert.equal(q.yaw,q.attack.yaw);
});
function threat(ctx,length){
  const {w,p,q,site,plot}=ctx;
  place(q,site.wallow);q.motion='wallow';place(p,plot);
  at(w,19.5,length);
  for(let n=0;n<HZ*20&&q.motion!=='root';n++)advance(w,1,[p]);
  assert.equal(q.motion,'root');
  assert(distance(q,site.field)<.02);
  assert(!w.crop.rooted);
}

test('Clap from the rows in either mode, once for the whole party, on both day lengths',t=>{
  for(const [mode,length] of [['road',6000],['hearth',12000]]){
    const ctx=camp(seeds[0],mode),{w,p,other,q,plot}=ctx;
    const {hud,town,app}=panel(t,w,p);
    if(mode==='road')assert.match(town(),/hold Guard/);
    else assert.doesNotMatch(town(),/hold Guard/);
    threat(ctx,length);place(other,plot);
    advance(w,4*HZ-1,[p,other]);
    app.pin='sow0';
    hud.refresh();
    assert.equal(hud.selected()?.action,'turn');
    assert.match(town(),/Clap the sow away/);
    p.mounted=true;
    assert(!interactions(w,p).some(a=>a.action==='turn'));
    assert(!command(w,p.id,turn).ok);
    p.mounted=false;
    const before={...p.bag};
    assert(command(w,other.id,turn).ok);
    assert.equal(hud.selected(),null,'Stale clap cannot spend materials');
    assert(!command(w,p.id,turn).ok);
    assert.deepEqual(p.bag,before);
    assert.equal(q.turned,w.day);
    assert.equal(q.motion,'retreat');
    assert.doesNotMatch(town(),/Clap the sow away/);
    advance(w,3*HZ,[p,other]);
    assert(!w.crop.rooted);
    assert(distance(q,plot)>4);
  }
});

test('After four seconds, lift is free, sends the sow home and keeps all the barley',t=>{
  const ctx=camp(seeds[1]),{w,p,q,other,plot}=ctx;
  threat(ctx,12000);w.crop.ready=w.day;
  const {hud,town}=panel(t,w,p);
  hud.refresh();
  assert.equal(hud.selected().action,'turn');
  advance(w,4*HZ,[p]);
  assert.equal(q.visited,w.day);
  assert(w.crop.rooted);
  assert.equal(hud.selected(),null);
  assert.equal(hud.selected().id,'lift');
  assert.match(town(),/Lift barley · Shoo the sow/);
  assert.doesNotMatch(town(),/Clap the sow away/);
  assert(!command(w,p.id,turn).ok);
  const bag={...p.bag};
  place(other,plot);other.health=0;other.downUntil=w.tick+200;
  hud.refresh();assert.equal(hud.selected()?.kind,'tend');
  other.health=100;other.downUntil=0;
  assert(command(w,p.id,lift).ok);
  assert(!command(w,other.id,lift).ok);
  assert.deepEqual(p.bag,bag);
  assert(w.crop.warded&&!w.crop.rooted);
  assert.equal(q.turned,w.day);
  assert.equal(q.motion,'retreat');
  advance(w,3*HZ,[p]);
  assert(distance(q,plot)>4);
  assert(command(w,p.id,{kind:'farm',id:'reap'}).ok);
  assert.equal(p.bag.grain,bag.grain+6);
});

test('Blocking at the wallow protects this crop only. Sidestepping and ordinary guards stay unchanged',()=>{
  for(const [current,scene] of [[true,'barley'],[true,'home'],[true,'bare'],[true,'step'],[false,'barley']]){
    const {w,p,site,q}=camp(seeds[0],'road',current);
    at(w,scene==='home'?12:18);
    if(scene==='bare')w.crop=null;
    place(q,scene==='home'?site.home:site.wallow);
    q.motion=scene==='home'?'sleep':'wallow';
    // The earlier wallow lies inside camp. Meet that sow on the approach.
    if(site.field.x===-29.56&&scene!=='home'){q.x=(q.x+site.home.x)/2;q.z=(q.z+site.home.z)/2;q.motion='walk';}
    const yaw=bearing(q,scene==='home'?site.wallow:site.home);
    p.x=q.x+2.65*Math.sin(yaw);p.z=q.z-2.65*Math.cos(yaw);p.yaw=yaw+Math.PI;p.block=true;
    assert(!siteAt(p));assert(!blocked(w,p.x,p.z));
    advance(w,3,[p]);
    assert.equal(q.motion,'warn',scene);
    if(scene==='step')place(p,site.field);
    advance(w,47,[p]);
    assert.equal(p.health,100);
    assert.equal(p.stamina,scene==='step'?100:85);
    assert.equal(q.turned===w.day,current&&scene==='barley');
    if(q.turned){at(w,20);advance(w,5,[p]);assert(!w.crop.rooted&&q.motion!=='root');}
    assert(validSounders(w));
  }
});

test('Earlier host retains east field and prior behavior. Fresh positions and repairs survive a shared save',()=>{
  for(const current of [false,true]){
    const {w,p,other,q,site,plot}=camp(seeds[1],'road',current);
    assert.equal(plot.x,current?-34.75:-28);
    assert.equal(site.field.x,current?-36.31:-29.56);
    place(q,site.field);q.motion='root';q.visited=1;
    w.crop.rooted=true;
    place(p,plot);place(other,plot);
    const loaded=reopen(JSON.parse(JSON.stringify(snapshot(w))));
    assert.deepEqual(sow(loaded),q);assert.equal(farmState(loaded).action,'lift');
    assert(command(loaded,p.id,lift).ok);
    assert(!command(loaded,other.id,lift).ok);
    const restored=reopen(JSON.parse(JSON.stringify(snapshot(loaded))));
    assert.deepEqual(sow(restored),sow(loaded));
    assert.equal(sow(restored).motion,current?'retreat':'root');
    assert.equal(sow(restored).turned,current?1:0);
    assert.equal(forSeat(restored,other.id).crop.warded,true);
    assert.equal(plotOf(restored),plot);
  }
});

test('The sow and both young are rendered where the world places them',()=>{
  const {w,p,site,q,plot}=camp(seeds[2]);
  place(q,site.field);q.motion='root';place(p,plot);
  const scene=new Scene(),hab=habitats(scene,w.seed);
  const before=structuredClone(q);
  hab.update(w,p,null,0,.05,'full');
  const mesh=scene.getObjectByName('sow0');
  assert(distance(mesh.position,q)<.05);
  for(const i of [1,2])assert(distance(mesh.position,scene.getObjectByName('sow0 · piglet '+i).position)<5);
  assert.deepEqual(q,before);
  hab.dispose();
});

test('Hanging bells still costs one timber and wool, closes a pending clap and keeps the crop safe',()=>{
  const ctx=camp(seeds[2]),{w,p,q,other}=ctx;
  threat(ctx,w.dayLength);
  const before=structuredClone(other.bag);
  assert(command(w,other.id,{...turn,action:'hang'}).ok);
  assert(!command(w,p.id,turn).ok);
  assert(!command(w,p.id,{...turn,action:'hang'}).ok);
  assert.deepEqual(other.bag,{...before,wood:before.wood-1,wool:before.wool-1});
  advance(w,4*HZ,[p,other]);
  assert(w.crop.warded&&!w.crop.rooted);
  assert.equal(q.turned,w.day);
});

test('Ripe barley, the sign and bells clear the lane. The trampled strip matches the sow',()=>{
  const {w,plot}=camp(seeds[0]),chart=terrainMap(w.seed);
  const c=Math.cos(plot.angle),s=Math.sin(plot.angle),root=rootingSpot(plot);
  function standing(rooted){
    const field=prop('field',{plot,seed:plot.id,terrainSeed:w.seed,site:'camp',stage:'ripe',rank:3,rooted,warded:!rooted});
    let heads=0;
    field.traverse(m=>{
      if(!m.isMesh)return;
      const p=m.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i),v=p.getZ(i),x=plot.x+u*c+v*s,z=plot.z-u*s+v*c;
        assert(roadDistance(x,z)>2.75&&chart.lane(x,z)>2.75);
        if(p.getY(i)>.63&&Math.abs(u-root.x)<.55&&Math.abs(v-root.z)<.5)heads++;
      }
    });
    dispose(field);
    return heads;
  }
  const full=standing(false);
  assert(full>30&&standing(true)<.1*full);
  chart.texture.dispose();
});
