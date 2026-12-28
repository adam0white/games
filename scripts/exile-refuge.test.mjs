import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { activeStations, workStation } from '../experiments/exile/frontier/vaults.js';
import { portLedger, settlePort } from '../experiments/exile/frontier/coast.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { stationPoint } from '../experiments/exile/frontier/valley.js';
import { books, resolve } from '../experiments/exile/hf/ensemble-work.js';
import { at, HOUR, townsfolk } from '../experiments/exile/hf/ensemble-cast.js';

// Exercise handovers separately from whose proposal wins a given night.
// The full rescue study waits for actual choices in an idle six-seat valley.
function trial(id){
  const w=createWorld({seed:461,difficulty:'road',full:true});
  const p=addPlayer(w,'p1'),q=addPlayer(w,'p2');
  const actors=new Map(townsfolk(w).map(c=>[c.id,c]));
  const c=actors.get(id),site=c.site;
  const point=ISLANDS[site]?.dock??stationPoint(site,plan(w.seed,site).stations.find(k=>k.id==='worker'));
  for(const traveller of [p,q])Object.assign(traveller,point);
  const row={version:0,meals:1,active:null,eelLine:!ISLANDS[site]};
  const h={revision:0,rows:{[id]:row}};
  const offers=(tick=2000)=>{
    w.tick=w.dayTime=tick;
    return books(w,c,row,at(tick));
  };
  const action=(stage,recipe,disposition)=>{
    const receipt=resolve(w,actors,h,{id:stage,person:id,stage,activityId:'line',boundaryAt:at(w.tick),
      offerRevision:row.version,offerId:recipe.id});
    assert.equal(receipt.disposition,disposition);
    return receipt.outcome?.actual;
  };
  const start=()=>{
    offers();
    const recipe=row.recipes.find(r=>r.item==='eel');
    assert(recipe);
    action('start',recipe,'accepted');
    return recipe;
  };
  return {w,p,q,row,start,offers,action,site};
}

for(const id of ['ferrin','sedge']){
  test(id+' trades an hour of free time for a better supper. Neither the stall nor a player gains a fish',()=>{
    const {w,p,q,row,start,offers,action}=trial(id);
    const stock=()=>JSON.stringify([w.market,w.ports,p.bag,q.bag,w.halls]);
    const before=stock();
    const food=()=>row.recipes.filter(r=>r.action==='eat').map(r=>r.item);
    offers(1900);
    assert.deepEqual(food(),[]);
    row.eelLine=false;
    offers();
    assert.deepEqual(food(),['packed']);
    const ordinary=row.recipes.find(r=>r.item==='packed');
    row.eelLine=true;
    const recipe=start();
    assert.deepEqual(food(),['eel']);
    assert.equal(recipe.duration-ordinary.duration,HOUR);
    assert.equal(row.meals,1);
    assert.equal(stock(),before);
    w.tick+=375;
    const result=action('finish',recipe,'completed');
    assert(result.consumed.food>.34&&result.consumed.food<1);
    assert.equal(row.meals,2);
    assert.equal(stock(),before);
    offers(w.tick);
    assert.deepEqual(food(),[]);
    assert.throws(()=>action('finish',recipe,'completed'),/No matching activity/);
    assert.equal(stock(),before);
  });

  test(id+' can leave the line for a guide. A second guide cannot charge the same rescue.',()=>{
    const {w,p,q,row,start,offers,action,site}=trial(id);
    const recipe=start();
    w.ensemble={[id]:{action:'sit',task:'fish'}};
    assert.equal(activeStations(w,p,site).workerPose,'fish');
    const before=who=>[who.stamina,who.xp,who.stats.rescue,who.bag.coin];
    const [stamina,xp,rescues,coin]=before(p),other=before(q);
    assert(workStation(w,p,'worker','guide').ok);
    assert.deepEqual(before(p),[stamina-32,xp+12,rescues+1,coin]);
    assert(!workStation(w,q,'worker','guide').ok);
    assert.deepEqual(before(q),other);
    const cancel=offers(2125).find(e=>e.kind==='activity.interrupted');
    assert.equal(cancel.payload.activityId,row.active.activityId);
    assert.equal(cancel.payload.reason,'rescued');
    assert.equal(action('interrupt',recipe,'interrupted').consumed,undefined);
    assert.equal(row.meals,1);
    offers(2250);
    assert(!row.recipes.some(r=>r.item==='eel'||r.action==='ore'||r.action==='line'));
    assert(activeStations(w,p,site).worker);
    assert.equal(activeStations(w,p,site).workerPose,undefined);
  });
  test(id+' can still receive aid while resting, without answering aloud',()=>{
    const {w,p,site}=trial(id);
    w.ensemble={[id]:{site,unavailable:true,action:'sit',status:'Resting'}};
    const bread=p.bag.bread;
    const result=workStation(w,p,'worker','bread');
    assert(result.ok);
    assert.match(result.message,/You helped/);
    assert.doesNotMatch(result.message,/“/);
    assert.equal(p.bag.bread,bread-1);
    assert.equal(p.stats.rescue,1);
    assert(w.halls[site].rescued);
    assert(!workStation(w,p,'worker','bread').ok);
    assert.equal(p.bag.bread,bread-1);
  });
}

for(const [id,key] of [['maud','rope'],['soren','salve']]){
  test(id+' pays the crew with one local item for supper. Ordinary food comes first.',()=>{
    const {w,row,offers,action,site}=trial(id);
    const {stock}=w.ports[site];
    const supper=()=>row.recipes.find(r=>r.action==='eat');
    row.ready=true;
    Object.assign(stock,{meal:1,bread:1,[key]:5});
    offers();
    assert(!supper(),'the port keeps its last portions');
    row.shortRations=true;
    stock.bread++;
    offers();
    assert.equal(supper().item,'bread');
    stock.bread--;
    offers();
    const catchUp=supper();
    assert.equal(catchUp.item,key);
    assert.equal(catchUp.duration,1.5*HOUR);
    action('start',catchUp,'accepted');
    assert.equal(stock[key],5);
    w.tick+=375;
    const paid=action('finish',catchUp,'completed');
    assert(paid.consumed.food>0);
    assert.equal(row.meals,2);
    assert.equal(row.ready,true,'a prepared berth remains open');
    assert.equal(stock[key],4);
    assert.equal(stock.meal,1);
    assert.equal(stock.bread,1);
    assert.throws(()=>action('finish',catchUp,'completed'),/No matching activity/);
    assert.equal(stock[key],4);
  });
  test('a purchase at '+id+'’s quay takes the last spare before the handover',()=>{
    const {w,p,row,offers,action,site}=trial(id);
    const {stock}=w.ports[site],before=p.bag[key];
    row.shortRations=true;
    Object.assign(stock,{meal:0,bread:0,[key]:5});
    offers();
    const job=row.recipes.find(r=>r.item===key);
    action('start',job,'accepted');
    const {price}=portLedger(w,p,site).items.find(i=>i.key===key);
    assert(settlePort(w,p,site,{method:'buy',key,price}).ok);
    w.tick+=375;
    assert.equal(action('finish',job,'failed').consumed,undefined);
    assert.equal(row.meals,1);
    assert.equal(stock[key],4);
    assert.equal(p.bag[key],before+1);
    offers(w.tick);
    assert(!row.recipes.some(r=>r.action==='eat'));
  });
}

test('both drains have a bobbing cork. The seated hand reaches the knot on sloped and level ground',async()=>{
  const {interior}=await import('../experiments/exile/frontier/art/interior.js');
  const {dispose}=await import('../experiments/exile/frontier/art/rig.js');
  const {Vector3}=await import('../experiments/kitchen/vendor/r187/three.module.js');
  for(const site of ['mine','ruins']){
    const p=plan(1,site),a=p.stations.find(q=>q.kind==='worker'),shell=interior(p);
    try{
      const actor=shell.getObjectByName('Exile · lost worker');
      const cork=shell.getObjectByName('Refuge · eel line');
      const knot=new Vector3(.395,.43,.148).applyAxisAngle(new Vector3(0,1,0),a.yaw).add(actor.position);
      const update=(time,active,reduced=false)=>{
        shell.userData.update({time,x:a.x,z:a.z,active,reduced});
        shell.updateMatrixWorld(true);
        return cork.position.y;
      };
      const fish={workerPose:'fish'},still=update(0,{});
      let lo=still,hi=still;
      for(const t of [.15,.48,.77,1.08]){
        const y=update(t,fish);
        lo=Math.min(lo,y);hi=Math.max(hi,y);
        const palm=actor.getObjectByName('palm1').getWorldPosition(new Vector3());
        assert(palm.distanceTo(knot)<.065);
      }
      assert(hi-lo>.03);
      assert.equal(update(2,fish,true),still);
      assert.equal(update(3,{workerPose:'sleep'}),still);
      update(4,{worker:true});
      assert(!actor.visible&&!cork.visible);
    }finally{dispose(shell);}
  }
});
