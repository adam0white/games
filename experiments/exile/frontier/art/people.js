import * as THREE from '../../../kitchen/vendor/r187/three.module.js';
import { Form, TAU } from './forms.js';
import { burnished, finishes } from './finish.js';
import { costume, cord, dark, iron, wood } from './cloth.js';
import { head } from './head.js';
import { handTools } from './chores.js';
import { clothes } from './garb.js';
import { equipment, hand } from './gear.js';
import { rig, motion } from './rig.js';
import { pose } from './pose.js';
import { handJoints } from './hands.js';
import { packs } from './packs.js';

function humanoid(role) {
  const r = rig(), add = r.add;
  add('root', null, 0,.934,0);
  add('spine','root', 0,1.061,-.008);
  add('chest','spine', 0,1.231,-.008);
  add('neck','chest', 0,1.462,0);
  add('head','neck', 0,1.562,.021);
  add('lids','head', 0,1.673,.116);
  add('socket','head', 0,1.669,.115);
  add('eyes','socket', 0,1.669,.115);
  for(const s of [-1,1])add('brow'+s,'head',s*.032,1.687,.115);
  add('jaw','head', 0,1.624,.026);
  add('smile','head',0,1.598,.114);
  add('teeth','head',0,1.596,.121);
  add('braid','head', 0,1.590,-.102);
  add('cloak','chest', 0,1.459,-.157);
  add('tailL','cloak', .112,.924,-.244);
  add('tailR','cloak', -.112,.924,-.244);
  for (const s of [-1,1]) {
    add('hip'+s,'root', s*.106,.934,0);
    add('pouch'+s,'root',s*.146,.987,.112);
    add('job'+s,'root',s*hand[0],hand[1],hand[2]);
    add('knee'+s,'hip'+s, s*.106,.487,.022);
    add('foot'+s,'knee'+s, s*.106,.081,-.022);
    add('arm'+s,'chest', s*.229,1.421,-.010);
    add('elbow'+s,'arm'+s, s*hand[0],1.134,0);
    add('hand'+s,'elbow'+s,s*hand[0],.884,.013);
    handJoints(add,s);
  }
  add('weapon','root',-hand[0],hand[1],hand[2]);
  add('sheath','root',-hand[0],hand[1],hand[2]);
  add('shield','root',...hand);
  add('quiver','chest',-.188,1.331,-.210);
  for(const s of [-1,1])add('limb'+s,'weapon',-hand[0],hand[1]+s*.116,hand[2]);
  add('nock','weapon',hand[0],hand[1],-.196);
  add('arrow','nock',hand[0],hand[1],-.196);
  add('cargo','root',0,1.149,.328);
  add('tool','root',-hand[0],hand[1],hand[2]);
  add('line','root',-hand[0],hand[1],hand[2]);
  // The effects batch renders the same club before and after release.
  if(role==='raider')add('brand','root',-hand[0],hand[1],hand[2]);
  if(role==='wayfarer')add('pack','chest',0,1.41,-.176);
  return r;
}

// Temporary objects are part of the same skin. They never require a second
// shadow pass or a network request when an action starts.
function cargo(g, j) {
  g.bind = j.cargo;
  g.loft(0xc69c65, [[.945,.177,.123,0,.338,.62],[1.019,.245,.174,0,.336],
    [1.204,.226,.173,0,.336],[1.332,.174,.134,0,.347],[1.401,.052,.045,0,.340,.74],
    [1.456,.075,.062,0,.343]],10,(q,i,k)=>{q[3]*=1+.075*Math.cos(k*TAU/5);});
  g.beam(dark,[0,1.391,.339],[0,1.414,.339],.117,.103,8);
  g.loft(cord,[[1.115,.245,.180,0,.336],[1.147,.242,.179,0,.336]],10,null,false);
  // A camp mallet for basic work without a specialist tool equipped.
  g.bind=j.tool;
  const x=-hand[0],h=hand[1];
  g.beam(wood,[x,h,-.104],[x,h,.699],.043,.041,7);
  g.box(iron,x,h,.619,.087,.21,.093);
  g.box(cord,x,h-.094,.619,.090,.013,.095);
  g.box(cord,x,h+.094,.619,.090,.013,.095);
  g.bind = j.line;
  g.beam(wood,[-hand[0],hand[1],-.208],[-hand[0],hand[1],2.12],.038,.038,7,.17);
  for(const k of [.184,.237,1.137,2.064]){
    const width=k<.251?.043:k>2?.016:.029;
    g.beam(cord,[-hand[0],hand[1],k],[-hand[0],hand[1],k+.036],width,width,7);
  }
}

function dress(group, opts) {
  const p = costume(opts), r = humanoid(p.role), g = new Form(true, finishes(p)), j = r.ids;
  group.name = 'Exile · '+p.role;
  if (p.weapon==='bow') r.bones.weapon.position.x=hand[0];
  if (p.weapon==='bow') r.bones.nock.position.x=0;
  clothes(g,p,j);
  head(g,p,j);
  equipment(g,p,j);
  handTools(g,j,p.role);
  if(p.role==='hero')cargo(g,j);
  const pack=p.role==='wayfarer'?packs(g,p,j):null;
  if(pack)r.bones.pack.side=pack.side;
  const mesh = r.bind(group,g,[0,1.09,0],2.86,2.1);
  mesh.material=burnished;
  mesh.scale.setScalar(p.height);
  const data = { update:pose, p, opts, b:r.bones, mesh, pack, stroke:new Float32Array(10), gait:0 };
  motion(group,data);
  pose(data,{});
}

export function person(opts = {}) {
  const group = new THREE.Group();
  dress(group,{...opts});
  return group;
}

export function setGear(group, opts) {
  const current = motion(group);
  if (!current?.p) return group;
  const next = { ...current.opts, ...opts };
  if (Object.keys(opts).every(key => next[key] === current.opts[key])) return group;
  dress(group,next);
  const updated = motion(group);
  updated.gait = current.gait;
  updated.horseStride = current.horseStride;
  updated.frame = current.frame;
  updated.last = current.last;
  updated.started = current.started;
  current.mesh.skeleton.dispose();
  current.mesh.geometry.dispose();
  group.remove(current.mesh);
  return group;
}
