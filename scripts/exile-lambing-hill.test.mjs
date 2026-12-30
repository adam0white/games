import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { fresh, learning, forSeat, openValley } from '../experiments/exile/hf/host.js';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { PLACES, activeBuildings, cartLane, clamp, distance, floorAt, siteAt } from '../experiments/exile/frontier/valley.js';
import { CART_PACE, HZ } from '../experiments/exile/frontier/mechanics.js';
import { board, cartOffer, cartStep } from '../experiments/exile/frontier/cart.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { context, interactions } from '../experiments/exile/frontier/life.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { footprint } from '../experiments/exile/frontier/atlas-sites.js';
import { animate, dispose, prop } from '../experiments/exile/frontier/art/index.js';

const editions=[['2.2',{lived:true}],['2.3',learning],['2.4',fresh]];
const start={seed:347,difficulty:'hearth'};
const pen=w=>activeBuildings(w).find(b=>b.site==='hill'&&b.kind==='fold');
const fence=(w,b)=>prop('fold',{plot:b,seed:b.id,site:b.site,terrainSeed:w.seed,rank:1});

function vertices(model){
  model.updateMatrixWorld(true);
  const points=[];
  model.traverseVisible(m=>{
    if(!m.isMesh)return;
    if(m.isSkinnedMesh)m.skeleton.update();
    for(let i=0;i<m.geometry.attributes.position.count;i++){
      points.push(m.getVertexPosition(i,new Vector3()).applyMatrix4(m.matrixWorld));
    }
  });
  return points;
}

for(const [version,rules] of editions){
  test(version+' shows the same pen in the Atlas and the valley',()=>{
    const w=createWorld({...start,...rules,full:true}),b=pen(w),model=fence(w,b);
    try{
      const expected=version==='2.4'?[-107.9,51.4,.2+Math.PI/2,4,1.4]:[-105,50,.2,7,5];
      assert.deepEqual([b.x,b.z,b.angle,b.width,b.depth],expected);
      // Record the drawing commands. Canvas and Three use opposite angle signs here.
      const drawn=[];
      footprint({save(){},restore(){},setLineDash(){},translate(x,z){drawn.push(x,z);},
        rotate(angle){drawn.push(angle);},strokeRect(...box){drawn.push(...box);}},w,b,0);
      assert.deepEqual(drawn,[b.x,b.z,-b.angle,-b.width/2,-b.depth/2,b.width,b.depth]);
      const points=vertices(model),bounds=new Box3().setFromPoints(points);
      for(const [axis,span] of [['x',b.width],['z',b.depth]]){
        assert(Math.abs(bounds.max[axis]-span/2)<.12);
        assert(Math.abs(bounds.min[axis]+span/2)<.12);
      }
      // Shorten rails without shrinking the timber or the three pennants.
      const extent=list=>new Box3().setFromPoints(list).getSize(new Vector3());
      const post=extent(points.filter(p=>p.y<0&&p.x>b.width/2-.4&&p.z>b.depth/2-.4));
      assert(post.x>.14&&post.z>.14);
      assert(bounds.max.y>2.7&&extent(points.filter(p=>p.y>1.75)).x>.85);
    }finally{dispose(model);}
  });

  test(version+' lets Oda’s named lamb leave the flock and come close enough to shear',()=>{
    const w=openValley({...start,...rules}),p=addPlayer(w,'p1');
    const current=version==='2.4';
    const ram=w.herds.find(a=>a.id==='a0'),lamb=w.herds.find(a=>a.id==='a1');
    function choose(npc,key,topic){
      const scene=conversation(w,p,npc,context(w,p),topic);
      const choice=scene.choices.find(q=>q.key===key).id;
      assert(command(w,p.id,{kind:'choice',npc,choice}).ok);
    }
    function step(input){
      const {x,z}=ram;
      tick(w,input);
      assert(distance({x,z},ram)<=.65/HZ+1e-8);
      if(current)assert(distance(ram,ram.home)<=1.25);
    }
    const mara=residentSpot(w,'mara');
    Object.assign(p,{x:mara.x,z:mara.z});
    choose('mara','grain');
    if(current){
      // Speak from the new stop, then walk to Oda so the lamb can hear us.
      const {x,z}=PLACES.mine;
      Object.assign(p,{x,z,visited:Object.keys(PLACES)});
      const {ticket}=cartOffer(w,p,'hill');
      assert(command(w,p.id,ticket).ok);
      for(let i=0;i<ticket.ticks;i++)step();
      assert(!p.cart&&siteAt(p)==='hill');
      choose('oda','0','personal');
      const oda=residentSpot(w,'oda');
      for(let i=0;i<3*HZ&&distance(p,oda)>.5;i++){
        const d=distance(p,oda);
        step({p1:{x:(oda.x-p.x)/d,z:(oda.z-p.z)/d}});
      }
      assert(distance(p,oda)<=.5);
    }else{
      const {x,z}=residentSpot(w,'oda');
      Object.assign(p,{x,z});
      choose('oda','0','personal');
    }
    assert.deepEqual(ram.home,{x:-103,z:current?46:48});
    assert.deepEqual(lamb.home,current?{x:-103.5,z:57.75}:{x:-97,z:53});
    // Seed 347 sends the ram toward the wheel track in the first grazing period.
    for(let i=0;i<4*HZ;i++)step();
    assert(distance(ram,ram.home)>(current?1:2));
    if(current)assert.equal(ram.speed,0);
    assert(distance(lamb,lamb.home)>2&&distance(lamb,p)<1.15);
    const view=forSeat(w,p.id);
    const option=interactions(view,view.players[p.id]).find(q=>q.kind==='shear'&&q.id===lamb.id);
    assert(option,'The visitor should be offered shearing');
    assert.match(option.label,/Magistrate/);
    const shear={kind:'shear',id:lamb.id},wool=p.bag.wool;
    assert(command(w,p.id,shear).ok);
    assert(!command(w,p.id,shear).ok);
    assert.equal(p.bag.wool,wool+2);
    assert.equal(lamb.sheared,w.day+3);
  });
}

// Separate the projected convex hulls of the actual meshes. A clear axle
// can still put the trailing wheels or the horse through a rail at a turn.
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
function hull(model){
  const points=vertices(model).sort((a,b)=>a.x-b.x||a.z-b.z);
  function side(){
    const out=[];
    for(const p of points){
      while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();
      out.push(p);
    }
    return out.slice(0,-1);
  }
  const lower=side();
  points.reverse();
  return lower.concat(side());
}
const outside=(a,b)=>a.some((p,i)=>b.every(q=>cross(p,a[(i+1)%a.length],q)<0));
const clear=(a,b)=>outside(a,b)||outside(b,a);
function fenceHull(w){
  const b=pen(w),model=fence(w,b);
  try{
    model.position.set(b.x,0,b.z);
    model.rotation.y=b.angle;
    return hull(model);
  }finally{dispose(model);}
}

test('The mine and summit carts clear the fold in both directions',()=>{
  const previous=fenceHull(createWorld({...start,...learning,full:true}));
  const cart=prop('cart',{seed:'p1',freight:true,cargo:false,passenger:true});
  try{
    for(const id of ['mine','summit']){
      const w=createWorld({...start,...fresh,full:true}),p=addPlayer(w,'p1');
      const b=pen(w),rails=fenceHull(w);
      Object.assign(p,{x:PLACES[id].x,z:PLACES[id].z,visited:Object.keys(PLACES)});
      for(const to of ['hill',id]){
        const {ticket}=cartOffer(w,p,to);
        assert(board(w,p,ticket).ok);
        let controlHits=0;
        for(let i=0;i<ticket.ticks;i++){
          assert(p.cart);
          if(distance(b,p)<8){
            const a=Math.PI-p.yaw;
            cart.rotation.y=a;
            cart.position.set(p.x,0,p.z);
            cartLane(w,cart.position,a);
            const {x,z}=cart.position;
            cart.position.y=floorAt(w,x,z);
            const rise=floorAt(w,x+2.85*Math.sin(a),z+2.85*Math.cos(a))-cart.position.y;
            const grade=clamp(Math.atan2(rise,2.85),-.48,.48);
            animate(cart,{time:w.tick/HZ,dt:1/HZ,grade,speed:CART_PACE,travel:i*CART_PACE/HZ});
            const rig=hull(cart);
            if(!clear(previous,rig))controlHits++;
            assert(clear(rails,rig),ticket.from+' to '+to+' at tick '+w.tick);
          }
          w.dayTime=++w.tick;
          cartStep(w,p);
        }
        assert(controlHits>0,'The old pen must intersect the new path');
        assert(!p.cart&&siteAt(p)===to);
      }
    }
  }finally{dispose(cart);}
});
