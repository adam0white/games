import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Ray, Raycaster, Triangle, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { person, animal, animate, dispose } from '../experiments/exile/frontier/art/index.js';
import { motion } from '../experiments/exile/frontier/art/rig.js';
import { cast } from '../experiments/exile/frontier/story/people.js';

const villagers=cast({seed:87201,generation:1,endings:{},decisions:{}});

// Project the hair triangles in profile at one millimetre per pixel.
// A pin can visually conceal a detached knot, so ignore metal and cloth.
function silhouette({attributes,index,drawRange}){
  const {position:p,portrait}=attributes,occupied=new Set();
  const at=i=>[p.getZ(i)*1000,p.getY(i)*1000];
  for(let k=drawRange.start;k<drawRange.start+drawRange.count;k+=3){
    const a=index.getX(k);
    if(portrait.getX(a)!==3)continue;
    const [x,y]=at(a),[u,v]=at(index.getX(k+1)),[s,t]=at(index.getX(k+2));
    const det=(u-x)*(t-y)-(s-x)*(v-y);
    if(!det)continue;
    for(let i=Math.ceil(Math.min(x,u,s));i<=Math.max(x,u,s);i++){
      for(let j=Math.ceil(Math.min(y,v,t));j<=Math.max(y,v,t);j++){
        const m=((i-x)*(t-y)-(j-y)*(s-x))/det;
        const n=((u-x)*(j-y)-(v-y)*(i-x))/det;
        if(m>=0&&n>=0&&m+n<=1)occupied.add(1024*j+i);
      }
    }
  }
  return occupied;
}

test('The high knot touches the gathered hair in profile',()=>{
  for(const id of ['nell','oda']){
    const actor=person(villagers.find(n=>n.id===id));
    try{
      const hair=silhouette(actor.children[0].geometry);
      const count=hair.size,queue=[Math.min(...hair)];
      assert.ok(count>18000,id);
      while(queue.length){
        const p=queue.pop();
        if(hair.delete(p))queue.push(p+1,p-1,p+1024,p-1024);
      }
      assert.ok(hair.size<count*.015,id+' has a detached knot');
    }finally{dispose(actor);}
  }
});

test('The hanging braid stays behind the collar when the head turns and tilts',()=>{
  const actor=person(villagers.find(n=>n.id==='sefa'));
  const mesh=actor.children[0],chest=actor.getObjectByName('chest');
  const {position:p,portrait}=mesh.geometry.attributes;
  const tip=[];
  for(let i=0;i<p.count;i++)if(portrait.getX(i)===3&&p.getY(i)<1.38&&p.getZ(i)<-.14)tip.push(i);
  try{
    assert.ok(tip.length>20);
    for(const look of [-.79,0,.79])for(const pitch of [-.44,.41]){
      animate(actor,{action:'idle',time:.9,look,pitch});
      actor.updateMatrixWorld(true);
      for(const i of tip){
        const point=chest.worldToLocal(mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
        assert.ok(point.z<-.128&&Math.abs(point.x)<.085,'braid swung into the shoulder');
      }
    }
  }finally{dispose(actor);}
});

// Check the rendered surface in head coordinates, independent of which
// vertices, edges or facial joints produce the lip and nose.
function profile(actor,x=0){
  actor.updateMatrixWorld(true);
  const head=actor.getObjectByName('head');
  return y=>{
    const ray=new Raycaster(new Vector3(x,y,.425).applyMatrix4(head.matrixWorld),
      new Vector3(0,0,-1).transformDirection(head.matrixWorld));
    const [surface]=ray.intersectObject(actor.children[0],false);
    assert.ok(surface);
    return head.worldToLocal(surface.point).z;
  };
}

test('Mara keeps the selected lip and nose profile on both detail settings',()=>{
  for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id==='mara'),quality});
    try{
      animate(actor,{action:'idle',time:.67,reduced:true});
      const front=profile(actor);
      const lip=Math.max(...[.034,.035,.036,.037,.038,.039,.04,.041].map(front));
      const setback=front(.069)-lip;
      assert.ok(setback>.007&&setback<.014,quality+' upper lip setback '+setback);
    }finally{dispose(actor);}
  }
});

test('Mara closes her lips for M, opens for A and exposes just the incisors above her lower lip for F',()=>{
  for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id==='mara'),quality});
    try{
      // Use the delivery clock only to locate the syllable. Check the
      // actual silhouette at two heights, 3 mm to the side of the centre.
      const sample=(line,shape)=>{
        for(let i=0;i<=30;i++){
          const time=i/30;
          animate(actor,{action:'talk',dialogue:true,mood:'attentive',time:135+time,utterance:{line,time}});
          if(!(motion(actor).voice[shape]>=.74))continue;
          const front=profile(actor,.003);
          return [front(.026),front(.034)];
        }
        assert.fail('No '+shape+' in '+line);
      };
      const m=sample('Ma','seal'),a=sample('Ma','open'),f=sample('Five','bite');
      assert.ok(m[0]-a[0]>.012&&m[1]-a[1]>.005,'mouth did not open');
      assert.ok(f[0]>a[0]+.008&&Math.abs(f[1]-a[1])<.002,'lower lip did not reach the incisors');
    }finally{dispose(actor);}
  }
});

// Cast rays through the posed head at 0.5 mm intervals, 2 mm off centre by default.
// A beard, a lip or an incisor can hide the next surface. Inspect the
// nearest triangle, including its interpolated pigment in linear colour.
function mouthSection(actor,hideHair=false){
  const {mesh,b}=motion(actor);
  const {index,drawRange,attributes:{position:p,skinIndex:joint,color}}=mesh.geometry;
  const bones=mesh.skeleton.bones;
  const vertices=new Map(),faces=[];
  const vertex=i=>{
    if(!vertices.has(i))vertices.set(i,new Vector3());
    return vertices.get(i);
  };
  for(let i=drawRange.start;i<drawRange.start+drawRange.count;i+=3){
    const a=index.getX(i);
    if(Math.abs(p.getX(a))>.02||p.getY(a)<1.54||p.getY(a)>1.638||p.getZ(a)<.07)continue;
    if(hideHair&&mesh.geometry.attributes.portrait.getX(a)===3)continue;
    const ids=[a,index.getX(i+1),index.getX(i+2)];
    faces.push({ids,pts:ids.map(vertex)});
  }
  const ray=new Ray(new Vector3(),new Vector3(0,0,-1)),hit=new Vector3(),w=new Vector3();
  return (x=2)=>{
    actor.updateMatrixWorld(true);
    const inv=new Matrix4().copy(b.head.matrixWorld).invert().multiply(mesh.matrixWorld);
    for(const [i,v] of vertices)mesh.getVertexPosition(i,v).applyMatrix4(inv).multiplyScalar(1000);
    const row=[];
    for(let y=4;y<=51;y+=.5){
      let face,z=-Infinity;
      ray.origin.set(x,y,350);
      for(const f of faces){
        if(!ray.intersectTriangle(...f.pts,false,hit)||hit.z<=z)continue;
        z=hit.z;face=f;
      }
      if(!face)continue;
      ray.origin.z=z;
      Triangle.getBarycoord(ray.origin,...face.pts,w);
      const [a,d,c]=face.ids;
      const sample=fn=>w.x*fn(a)+w.y*fn(d)+w.z*fn(c);
      const i=w.x>w.y&&w.x>w.z?a:w.y>w.z?d:c;
      const part=bones[joint.getY(i)].name==='tongue'?'tongue':bones[joint.getX(i)].name;
      row.push({part,y,z,hue:sample(i=>color.getY(i))/sample(i=>color.getZ(i))});
    }
    return row;
  };
}

test('Both lip margins remain visible at rest and while smiling in a close view',()=>{
  for(const id of ['mara','oda','tam'])for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id===id),quality});
    try{
      const section=mouthSection(actor);
      for(const mood of ['attentive','welcome']){
        animate(actor,{action:'talk',dialogue:true,mood,time:0,utterance:{line:'',time:0}});
        // The vermilion has less green per unit blue than adjacent skin.
        // Use each person's own skin as the reference, including stubble.
        const row=section().filter(p=>p.part==='lip'||p.part==='lower');
        const skin=Math.max(...row.map(p=>p.hue));
        const height=part=>row.filter(p=>p.part===part&&p.hue<.8*skin).length*.5;
        const top=height('lip'),bottom=height('lower'),h=top+bottom;
        assert.ok(top>=5&&bottom>=7&&h>=(id==='tam'?12:14)&&h<=23,
          [id,quality,mood,top,bottom].join(' '));
      }
    }finally{dispose(actor);}
  }
});

test('Ivo and Varric keep the upper lip visible under the moustache when they say five',()=>{
  for(const id of ['ivo','varric'])for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id===id),quality});
    try{
      const time=.192;
      animate(actor,{action:'talk',dialogue:true,mood:'concern',time,utterance:{line:'Five',time}});
      const visible=mouthSection(actor),bare=mouthSection(actor,true);
      for(const x of [-8,8]){
        const lip=bare(x).filter(p=>p.part==='lip');
        const skin=Math.max(...lip.map(p=>p.hue));
        const painted=rows=>rows.filter(p=>p.part==='lip'&&p.hue<.8*skin).map(p=>p.y);
        const edge=painted(lip);
        assert.ok(edge.length>6,id+' missing upper lip');
        assert.deepEqual(painted(visible(x)),edge,[id,quality,x].join(' '));
      }
    }finally{dispose(actor);}
  }
});

test('The lip opening narrows at the sides on Ooh while the centre stays open',()=>{
  for(const id of ['mara','oda','tam'])for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id===id),quality});
    try{
      const time=.218;
      animate(actor,{action:'talk',dialogue:true,mood:'welcome',time,utterance:{line:'Ooh',time}});
      const section=mouthSection(actor);
      // Sample the visible cavity at the centre and 8 mm to each side.
      // In these three heads, 85 mm lies behind the lips and in front
      // of the tongue on this vowel. Rays are half a millimetre apart.
      const opening=x=>{
        const row=section(x).filter(p=>p.y>=6&&p.y<=45);
        assert.equal(row.length,79,id+' missing surface at '+x);
        return row.filter(p=>p.z<85).length*.5;
      };
      const heights=[-8,0,8].map(opening);
      const [left,centre,right]=heights;
      assert.ok(centre>=8&&Math.max(left,right)<=3,id+' '+quality+' '+heights.join(' '));
    }finally{dispose(actor);}
  }
});

test('On TH the tongue appears under the upper incisors and stays behind both lips',()=>{
  for(const id of ['mara','oda','tam'])for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id===id),quality});
    try{
      const line='There. The fifth one.';
      for(let i=0;i<=60;i++){
        const time=i/100;
        animate(actor,{action:'talk',dialogue:true,mood:'attentive',time,utterance:{line,time}});
        if(motion(actor).voice.tongue>=.98)break;
      }
      const row=mouthSection(actor)();
      // Sample from chin toward nose. Require at least one visible
      // millimetre each of tongue and enamel between the lip margins.
      const key={lower:'L',tongue:'D',teeth:'T',lip:'U'};
      const visible=row.map(p=>key[p.part]??'_').join('');
      assert.match(visible,/L{6,}D{2,}T{2,}U{6,}/,id+' '+quality+' '+visible);
      const front=name=>Math.max(...row.filter(p=>p.part===name).map(p=>p.z));
      assert.ok(front('tongue')+1<Math.min(front('lip'),front('lower')),id+' '+quality);
    }finally{dispose(actor);}
  }
});

test('Oda rounds both lips without pushing the lower margin ahead of the upper one',()=>{
  const track={duration:1.4,cues:[[.18,'M'],[.4,'W'],[.6,'UW'],[.8,'OW'],[1.1,'sil']]};
  for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id==='oda'),quality});
    try{
      const section=mouthSection(actor);
      for(const [time,phone] of track.cues){
        animate(actor,{action:'talk',dialogue:true,time,mood:'attentive',utterance:{line:'Mm. Woo.',time,track}});
        // The seam sits a little off centre. Sample the middle of the
        // fitted mouth and include the nearest visible surface only.
        const row=section(2);
        const front=name=>Math.max(...row.filter(p=>p.part===name).map(p=>p.z));
        const setback=front('lip')-front('lower');
        const gap=.5*row.filter(p=>p.y>=6&&p.y<=45&&p.z<85).length;
        const closed=phone==='M'||phone==='sil';
        assert.ok(setback>=0&&setback<4,quality+' '+phone+' setback '+setback);
        assert.ok(closed?gap===0:gap>=1.5,quality+' '+phone+' aperture '+gap);
        assert.ok(!row.some(p=>p.part==='teeth'),quality+' '+phone+' exposed an incisor');
      }
    }finally{dispose(actor);}
  }
});

test('Oda holds her spindle below her free palm during an accent and settles on an interruption',()=>{
  const actor=person(villagers.find(n=>n.id==='oda'));
  try{
    const {b}=motion(actor);
    const track={duration:3.5,cues:[[.2,'sil'],[1.9,'M'],[2.4,'AA',1],[2.67,'sil']]};
    const sample=(time,answer=false,reduced=false)=>{
      const utterance=answer?{line:'Yes.',time,start:2.4}:{line:'Mara.',time,track};
      animate(actor,{action:'talk',task:'shear',dialogue:true,mood:'attentive',time,utterance,reduced});
      const position=bone=>b.root.worldToLocal(bone.getWorldPosition(new Vector3()));
      assert.equal(b.job1.scale.x,1);
      return {hand:position(b['palm-1']),spindle:position(b.job1)};
    };
    const rest=sample(0),accent=sample(2.4),reply=sample(2.4,true),settled=sample(3.4,true);
    assert.ok(accent.hand.y>accent.spindle.y,'the spindle rose above the gesture');
    assert.ok(rest.hand.distanceTo(accent.hand)>.15);
    assert.ok(accent.hand.distanceTo(reply.hand)<.01&&accent.spindle.distanceTo(reply.spindle)<.01);
    assert.ok(rest.hand.distanceTo(settled.hand)<.03&&rest.spindle.distanceTo(settled.spindle)<.03);
    const quiet=sample(0,false,true),later=sample(2.4,false,true);
    assert.ok(quiet.hand.distanceTo(later.hand)<1e-6&&quiet.spindle.distanceTo(later.spindle)<1e-6);
  }finally{dispose(actor);}
});

test('Skin grain keeps comparable density on both cheeks',()=>{
  for(const quality of ['full','high']){
    const actor=person({...villagers.find(n=>n.id==='mara'),quality});
    try{
      const {attributes:{position:p,uv,portrait,sheen},index,drawRange}=actor.children[0].geometry;
      const sides=[[],[]];
      for(let i=drawRange.start;i<drawRange.start+drawRange.count;i+=3){
        const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2),x=Math.abs(p.getX(a));
        if(x<.043||x>.066||p.getY(a)<1.594||p.getY(a)>1.638||p.getZ(a)<.064||
          portrait.getX(a)!==1||sheen.array[a]!==5)continue;
        const area=t=>Math.abs((t.getX(a)-t.getX(b))*(t.getY(a)-t.getY(c))-
          (t.getY(a)-t.getY(b))*(t.getX(a)-t.getX(c)));
        if(area(p)>1e-6)sides[p.getX(a)>0?1:0].push(area(uv)/area(p));
      }
      const [left,right]=sides.map(side=>{
        assert.ok(side.length>20);
        return side.sort((a,b)=>a-b)[side.length>>1];
      });
      assert.ok(Math.min(left,right)>.68*Math.max(left,right),[quality,left,right].join(' '));
    }finally{dispose(actor);}
  }
});

// Trace the selected surface in the coordinates of the carried item.
// Include every corner of a triangle when it spans a seam between bones.
function surfaceOf(mesh,names){
  const {attributes,index,drawRange}=mesh.geometry;
  const joints=mesh.skeleton.bones.map(j=>names.includes(j.name));
  const faces=[],points=new Map();
  for(let i=drawRange.start;i<drawRange.start+drawRange.count;i+=3){
    if(!joints[attributes.skinIndex.getX(index.getX(i))])continue;
    for(let k=i;k<i+3;k++){
      const id=index.getX(k);
      if(!points.has(id))points.set(id,new Vector3());
      faces.push(points.get(id));
    }
  }
  assert.ok(points.size>100&&faces.length%3===0);
  return matrix=>{
    for(const [i,v] of points)mesh.getVertexPosition(i,v).applyMatrix4(matrix);
    return faces;
  };
}

test('The guard and the traveller keep the whole shaft clear of the shield',()=>{
  // Trace the axis and a ring just outside each leather grip. A test at
  // board vertices alone misses a shaft through the middle of a triangle.
  const matrix=new Matrix4(),hit=new Vector3();
  const gear=[
    {role:'guard',seed:'guard'},
    {weapon:'staff',shield:true,cape:true},
    {weapon:'axe',shield:true,cape:true,armor:'plate',handMark:'51-10',bodyMark:'51-11',handGrade:3}
  ];
  for(const spec of gear){
    const axe=spec.weapon==='axe',staff=spec.weapon==='staff';
    const axis=axe?'z':'y',direction=axe?new Vector3(0,0,1):new Vector3(0,1,0);
    const end=axe?.646:staff?1.12:1.38;
    const probes=[];
    for(let i=0;i<=12;i++){
      const a=i*Math.PI/6,r=i===12?0:axe?.0295:.025;
      const x=r*Math.cos(a),y=r*Math.sin(a);
      const origin=axe?new Vector3(x,y,-.173):new Vector3(x,staff?-.911:-.744,y);
      probes.push(new Ray(origin,direction));
    }
    const actor=person(spec);
    try{
      const mesh=actor.children[0],surface=surfaceOf(mesh,['shield']);
      const weapon=actor.getObjectByName('weapon');
      for(const action of ['idle','walk','ride','sit','work','gather','swim','roll','strike','block','parry']){
        for(const phase of [0,.25,.5,.75,1]){
          animate(actor,{action,phase,drawn:false,time:phase,dt:1/30,mounted:action==='ride',speed:action==='walk'?2:0});
          actor.updateMatrixWorld(true);
          matrix.copy(weapon.matrixWorld).invert().multiply(mesh.matrixWorld);
          const faces=surface(matrix);
          for(let i=0;i<faces.length;i+=3)for(const ray of probes){
            if(ray.intersectTriangle(faces[i],faces[i+1],faces[i+2],false,hit)&&hit[axis]<=end){
              assert.fail((spec.weapon||spec.role)+' crosses the shield during '+action+' at '+phase);
            }
          }
        }
      }
    }finally{dispose(actor);}
  }
});

test('A rolling traveller keeps each handle in the palm and clears the ground',()=>{
  for(const [weapon,hat] of [['spear','helm'],['axe','hood'],['longsword','crown'],['longbow','kerchief']]){
    const bow=weapon==='longbow',vertical=bow||weapon==='spear';
    const actor=person({weapon,hat,shield:!bow,cape:true,armor:'mail',sex:bow?'female':'male'});
    try{
      const skin=actor.children[0];
      const points=surfaceOf(skin,['weapon','shield','sheath','quiver','limb1','limb-1','nock','head','foot-1','foot1']);
      const grasp=(joint,side,upright)=>{
        const grip=actor.getObjectByName(joint),palm=actor.getObjectByName('palm'+side);
        const a=grip.getWorldPosition(new Vector3()),b=palm.getWorldPosition(new Vector3());
        assert.ok(a.distanceTo(b)<.004,weapon+' lost '+joint);
        // A correct pivot alone lets a handle turn across the fingers.
        const axis=new Vector3(0,upright?1:0,upright?0:1).transformDirection(grip.matrixWorld);
        const hand=new Vector3(0,0,1).transformDirection(palm.matrixWorld);
        assert.ok(axis.dot(hand)>.96,weapon+' turned across the palm');
      };
      for(let i=0;i<=24;i++){
        animate(actor,{action:'roll',time:i/48,phase:i/24,dt:1/48,speed:9.6,drawn:false});
        actor.updateMatrixWorld(true);
        grasp('weapon',bow?1:-1,vertical);
        if(!bow)grasp('shield',1,false);
        assert.ok(points(skin.matrixWorld).every(p=>p.y>=-.001),weapon+' crossed the floor at '+i);
      }
    }finally{dispose(actor);}
  }
});

function checkShieldCover(role,actions,drawn){
  const actor=person({role,seed:role});
  try{
    const mesh=actor.children[0],surface=surfaceOf(mesh,['shield']),{attributes}=mesh.geometry;
    const shield=actor.getObjectByName('shield'),bones=mesh.skeleton.bones;
    const names=new Set(['arm1','elbow1','hand1','cloak','tailL','tailR']);
    const testPoints=[];
    for(let i=0;i<attributes.skinIndex.count;i++){
      if(names.has(bones[attributes.skinIndex.getX(i)].name))testPoints.push(i);
    }
    assert.ok(testPoints.length>100);
    const p=new Vector3(),hit=new Vector3(),matrix=new Matrix4();
    const ray=new Ray(new Vector3(),new Vector3(-1,0,0));
    for(const action of actions){
      for(const phase of [.12,.47,.81]){
        animate(actor,{action,phase,time:phase*3.91,dt:drawn?undefined:.033,drawn,mounted:action==='ride',
          stride:drawn?phase:undefined,speed:action==='ride'?6.7:action==='walk'?1.9:action==='run'?5:0});
        actor.updateMatrixWorld(true);
        matrix.copy(shield.matrixWorld).invert().multiply(mesh.matrixWorld);
        const faces=surface(matrix);
        for(const i of testPoints){
          mesh.getVertexPosition(i,p).applyMatrix4(matrix);
          if(p.x<.103||Math.abs(p.y-.199)>.41||Math.abs(p.z+.016)>.36)continue;
          // A ray from outside first meets the visible face, even on a
          // sloped rim. Check that no cloth or skin sits in front of it.
          ray.origin.set(.6,p.y,p.z);
          let front=-Infinity;
          for(let j=0;j<faces.length;j+=3){
            if(ray.intersectTriangle(faces[j],faces[j+1],faces[j+2],false,hit))front=Math.max(front,hit.x);
          }
          if(front>.09)assert.ok(p.x<front+.001,action+' exposed cloth or skin through the shield');
        }
      }
    }
  }finally{dispose(actor);}
}

test('The captain keeps the cape and forearm clear of a stowed shield',()=>{
  checkShieldCover('captain',['ride','sit','doze','sleep'],false);
});

test('A guard keeps the shield in front of the sleeve through each patrol stride',()=>{
  checkShieldCover('guard',['idle','walk','run','ride'],true);
});

test('Oda’s back-mounted crook clears the cloak as she walks, runs and sits',()=>{
  const actor=person(villagers.find(n=>n.id==='oda'));
  try{
    const mesh=actor.children[0],pole=actor.getObjectByName('weapon');
    const coat=surfaceOf(mesh,['chest','cloak','tailR','tailL','spine','braid']);
    const matrix=new Matrix4(),hit=new Vector3();
    const probes=[[0,0],[.02,0],[-.02,0],[0,.02],[0,-.02]].map(([x,z])=>
      new Ray(new Vector3(x,-.911,z),new Vector3(0,1,0)));
    for(const action of ['talk','walk','run','sit','ride']){
      for(const stride of [0,.23,.5,.74]){
        animate(actor,{action,time:1.17+stride,stride,drawn:false});
        actor.updateMatrixWorld(true);
        const faces=coat(matrix.copy(pole.matrixWorld).invert().multiply(mesh.matrixWorld));
        for(let j=0;j<faces.length;j+=3)for(const ray of probes){
          if(ray.intersectTriangle(faces[j],faces[j+1],faces[j+2],false,hit)&&hit.y<1.12){
            assert.fail('The crook crossed the cloak on '+action+' at '+stride);
          }
        }
      }
    }
  }finally{dispose(actor);}
});

// Cast each exposed edge of the accessory through the posed forearm
// and hand. A wrist or palm position alone misses the fingertips.
function touches(gear,arm){
  const ray=new Ray(),hit=new Vector3();
  for(let i=0;i<gear.length;i++){
    const b=gear[i%3===2?i-2:i+1];
    ray.origin.copy(gear[i]);
    ray.direction.subVectors(b,ray.origin);
    const d=ray.direction.lengthSq();
    if(!d)continue;
    ray.direction.normalize();
    for(let j=0;j<arm.length;j+=3){
      if(ray.intersectTriangle(arm[j],arm[j+1],arm[j+2],false,hit)&&hit.distanceToSquared(ray.origin)<d)return true;
    }
  }
  return false;
}

test('A speaker can listen, gesture and run without putting a hand through a belt pouch',()=>{
  const bones=['elbow','hand','palm','digits','little','index','thumb','thumbTip','indexTip','digitsTip','littleTip'];
  const line='Who gave you that lantern? The day ends here.',identity=new Matrix4();
  for(const id of ['mara','oda','tam','ren']){
    const actor=person(villagers.find(n=>n.id===id));
    try{
      const mesh=actor.children[0],pouches=surfaceOf(mesh,['pouch-1','pouch1']);
      const arms=surfaceOf(mesh,bones.flatMap(k=>[k+'-1',k+'1']));
      for(const [action,time] of [['idle',1.48],['talk',0],['talk',2.64],['run',.217],['run',.729]]){
        animate(actor,{action,time,drawn:false,stride:time%1,dialogue:action==='talk',utterance:{line,time,start:0}});
        actor.updateMatrixWorld(true);
        assert.ok(!touches(pouches(identity),arms(identity)),id+' touched a pouch on '+action+' at '+time);
      }
    }finally{dispose(actor);}
  }
});

test('The tunic stays behind Mara’s belt where the two skirt panels meet',()=>{
  const actor=person(villagers.find(n=>n.id==='mara'));
  try{
    animate(actor,{action:'idle',time:1.48,drawn:false});
    actor.updateMatrixWorld(true);
    const root=actor.getObjectByName('root'),mesh=actor.children[0];
    const red=mesh.geometry.attributes.color;
    const sample=(x,y)=>{
      const ray=new Raycaster(new Vector3(x,y,-.36).applyMatrix4(root.matrixWorld),
        new Vector3(0,0,1).transformDirection(root.matrixWorld));
      const [hit]=ray.intersectObject(mesh,false);
      return red.getX(hit.face.a);
    };
    const leather=sample(0,.059);
    for(const x of [-.075,-.05,.05,.075])for(const y of [.034,.08]){
      assert.ok(sample(x,y)<2*leather,'tunic showing at '+x+', '+y);
    }
  }finally{dispose(actor);}
});

test('Oda steadies the spindle to listen and lifts it again when she resumes work',()=>{
  const actor=person(villagers.find(n=>n.id==='oda'));
  try{
    const spindle=actor.getObjectByName('job1'),root=actor.getObjectByName('root');
    const travel=action=>{
      const levels=[];
      for(let i=0;i<20;i++){
        const time=5+i/10;
        animate(actor,{action,task:'shear',dialogue:action==='talk',time,utterance:{line:'Ready?',time,start:0}});
        assert.equal(spindle.scale.x,1);
        levels.push(root.worldToLocal(spindle.getWorldPosition(new Vector3())).y);
      }
      return Math.max(...levels)-Math.min(...levels);
    };
    assert.ok(travel('talk')<.04);
    assert.ok(travel('idle')>.12);
  }finally{dispose(actor);}
});

test('The fletcher’s arrow stays outside the other sleeve',()=>{
  const actor=person(villagers.find(n=>n.id==='sefa'));
  try{
    const mesh=actor.children[0],arm=surfaceOf(mesh,['elbow-1','palm-1','hand-1']);
    const arrow=actor.getObjectByName('job1'),matrix=new Matrix4(),hit=new Vector3();
    const ray=new Ray(new Vector3(-.435,.016,.035),new Vector3(1,0,0));
    for(const time of [.24,1.51,2.79,4.72]){
      animate(actor,{action:'talk',dialogue:true,task:'fletch',time,utterance:{line:'Who called?',time,start:0}});
      actor.updateMatrixWorld(true);
      assert.equal(arrow.scale.x,1);
      const faces=arm(matrix.copy(arrow.matrixWorld).invert().multiply(mesh.matrixWorld));
      for(let i=0;i<faces.length;i+=3){
        if(ray.intersectTriangle(faces[i],faces[i+1],faces[i+2],false,hit)&&hit.x<.308){
          assert.fail('The arrow crossed the other hand or cuff at '+time);
        }
      }
    }
  }finally{dispose(actor);}
});

test('The seated rider’s cloak clears the bedroll',()=>{
  const rider=person({role:'hero',seed:'p1',cape:true,shield:true,style:'braid',sex:'female',armor:'plate',weapon:'axe'});
  const mount=animal('horse',{seed:'p1'});
  try{
    const mesh=rider.children[0],cloth=[],index=mesh.geometry.attributes.skinIndex;
    for(let i=0;i<index.count;i++){
      if(/^tail[LR]$/.test(mesh.skeleton.bones[index.getY(i)].name))cloth.push(i);
    }
    assert.ok(cloth.length>80);
    const point=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
    for(const speed of [0,3.8,8.7]){
      const state={action:'ride',mounted:true,drawn:false,time:3.27,speed};
      animate(rider,state);
      animate(mount,{...state,rider});
      rider.updateMatrixWorld(true);
      mount.updateMatrixWorld(true);
      let hits=0;
      for(let i=0;i<cloth.length;i+=29){
        mesh.getVertexPosition(cloth[i],point).applyMatrix4(mesh.matrixWorld);
        if(point.z>-.45||Math.abs(point.x)>.317)continue;
        ray.ray.origin.set(point.x,2,point.z);
        const hit=ray.intersectObject(mount,true)[0];
        if(!hit)continue;
        hits++;
        assert.ok(point.y>=hit.point.y-.002,'cloak under saddle at speed '+speed);
      }
      assert.ok(hits>=4);
    }
  }finally{dispose(rider);dispose(mount);}
});

test('Rowan keeps the scabbard outside the cape and clear of the shield',()=>{
  const actor=person({role:'hero',seed:'p1',weapon:'sword',armor:'cloth',shield:true,cape:true,
    style:'crop',skin:2,hair:1,beard:false,age:25,handMark:'1va9-c',bodyMark:'1va9-d'});
  try{
    const mesh=actor.children[0],sheath=actor.getObjectByName('sheath');
    const cape=surfaceOf(mesh,['cloak','tailL','tailR']),shield=surfaceOf(mesh,['shield']);
    const matrix=new Matrix4(),hit=new Vector3();
    const probes=[[0,0],[.022,.034],[-.022,.034],[.022,-.034],[-.022,-.034]]
      .map(([x,y])=>new Ray(new Vector3(x,y,.134),new Vector3(0,0,1)));
    for(const action of ['idle','walk','run','sit','kneel','gather','block','strike']){
      for(const drawn of [false,true])for(const phase of [0,.25,.5,.75]){
        animate(actor,{action,time:phase,phase,drawn});
        actor.updateMatrixWorld(true);
        matrix.copy(sheath.matrixWorld).invert().multiply(mesh.matrixWorld);
        for(const surface of [cape,shield]){
          const faces=surface(matrix);
          for(let i=0;i<faces.length;i+=3)for(const ray of probes){
            if(ray.intersectTriangle(faces[i],faces[i+1],faces[i+2],false,hit)&&hit.z<1.03){
              assert.fail(action+' scabbard through '+(surface===cape?'cape':'shield')+' at '+phase);
            }
          }
        }
      }
    }
  }finally{dispose(actor);}
});

test('The off hand stays on the pommel while walking and speaking',()=>{
  const point=new Vector3(),triangle=new Triangle(),matrix=new Matrix4();
  // Brass pommels measure roughly 80 mm across. Check the nearest surface
  // of the posed hand, since the joint itself sits inside the palm.
  for(const [weapon,centre] of [['dagger',-.123],['sabre',-.17],['sword',-.17],['longsword',-.227]]){
    const actor=person({role:'hero',weapon,seed:'p1',shield:true,cape:true,armor:'cloth'});
    try{
      const mesh=actor.children[0],hilt=actor.getObjectByName('weapon'),at=new Vector3(0,0,centre);
      const hand=surfaceOf(mesh,['palm1','digits1','digitsTip1','index1','indexTip1','little1','littleTip1','thumb1','thumbTip1']);
      for(const action of ['idle','walk','run','talk'])for(const time of [0,.61,1.17,1.83]){
        animate(actor,{action,time,drawn:false});
        actor.updateMatrixWorld(true);
        matrix.copy(hilt.matrixWorld).invert().multiply(mesh.matrixWorld);
        const faces=hand(matrix);
        let nearest=Infinity;
        for(let i=0;i<faces.length;i+=3){
          triangle.set(faces[i],faces[i+1],faces[i+2]).closestPointToPoint(at,point);
          nearest=Math.min(nearest,point.distanceTo(at));
        }
        assert.ok(nearest>.033&&nearest<.046,weapon+' during '+action+' measured '+nearest);
      }
    }finally{dispose(actor);}
  }
});

test('A loose cloak clears the dagger sheath during a right turn',()=>{
  const actor=person({role:'steward',seed:'steward'});
  try{
    const mesh=actor.children[0],sheath=actor.getObjectByName('sheath');
    const cape=surfaceOf(mesh,['cloak','tailL','tailR']);
    const matrix=new Matrix4(),hit=new Vector3();
    const probes=[-.02,0,.02].map(x=>new Ray(new Vector3(x,0,.13),new Vector3(0,0,1)));
    for(let i=0;i<32;i++){
      actor.rotation.y=Math.min(Math.max(0,i-6)*5.8/30,Math.PI);
      const moving=i>=18;
      animate(actor,{action:moving?'walk':'idle',time:i/30,dt:1/30,drawn:false,speed:moving?2.2:0});
      actor.updateMatrixWorld(true);
      const faces=cape(matrix.copy(sheath.matrixWorld).invert().multiply(mesh.matrixWorld));
      for(let j=0;j<faces.length;j+=3)for(const ray of probes){
        if(ray.intersectTriangle(faces[j],faces[j+1],faces[j+2],false,hit)&&hit.z<.45){
          assert.fail('steward cloak through dagger sheath on frame '+i);
        }
      }
    }
  }finally{dispose(actor);}
});
