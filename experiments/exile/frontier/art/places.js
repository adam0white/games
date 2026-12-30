import * as THREE from '../../../kitchen/vendor/r187/three.module.js';
import { random, distanceDetail } from './forms.js';
import { Joinery, finishSurface, workshop } from './surfaces.js';
import { chest, sign, banner, boat, levee, well, market, fold, field } from './goods.js';
import { scaffold, trestle } from './scaffold.js';
import { mill } from './mill.js';
import { keep, fort, tower, mine } from './defenses.js';
import { crane, spring, ruins, beacon, fox } from './landmarks.js';
import { belfry } from './belfry.js';
import { home, dryingTools } from './homes.js';
import { improvements } from './improvements.js';
import { evidence } from './evidence.js';
import { motion } from './rig.js';
import { breeze } from './wind.js';
import { freight } from './freight.js';
import { farmstead, ark, hitch } from './settlers.js';
import { campfire, cart, sacks, tent, bridge } from './camp.js';
import { barrel, crate, fence } from './joinery.js';

const clueSite={crane:'harbour',spring:'falls',ruins:'ruins',beacon:'summit',fox:'hollow'};
const builders = {
  trestle, campfire, cart, sacks, tent, bridge, mill, keep, fort, tower, mine, farmstead, ark, hitch,
  chest, sign, banner, boat, levee, well, market, fold, field,
  crane, spring, ruins, beacon, fox,
  cottage:home.bind(null,'cottage'), house:home.bind(null,'house'), inn:home.bind(null,'inn'),
  clinic(g,o,r,part){
    home('clinic',g,o,r);
    if(o.bell)return belfry(g,o.bell,part);
  },
  forge:home.bind(null,'forge'), granary:home.bind(null,'granary'),
  rut(g){
    g.oval(0x6d4a33,0,0,0,.19,.026,.34,9,3);
    for(const [x,z,r] of [[0,0,.108],[-.099,.132,.082],[.068,.215,.067],[.099,-.115,.061],[-.025,-.2,.077]])
      g.oval(0x978f83,x,.009,z,r,.42*r,1.12*r,6,3);
  },
  barrel: g=>barrel(g), crate: g=>crate(g), fence:(g,o)=>fence(g,o.length,o.gate)
};

function tickProp(data,state) {
  const t=state.time??0;
  if(data.tick)data.tick(t,state);
  for(const update of data.flags)update(t,state);
}

export function prop(kind, opts={}) {
  const build=builders[kind];
  if(typeof build!=='function') throw new Error('Unknown Exile prop: '+kind);
  const group = new THREE.Group(),flags=[];
  group.name='Exile · '+kind;
  function part(name,g,mat) {
    const geo=g.geometry(.91);
    if(!mat)finishSurface(g,geo);
    const mesh=new THREE.Mesh(geo,mat??workshop());
    mesh.name=kind+' · '+name;
    mesh.castShadow=mesh.receiveShadow=true;
    distanceDetail(mesh,36);
    const flag=breeze(mesh,g,opts.seed??kind);
    if(flag)flags.push(flag);
    group.add(mesh);
    return mesh;
  }
  const body=new Joinery(kind);
  const settings=opts.site?opts:{...opts,site:String(opts.seed??'').split('-')[0]};
  if(kind==='cart'&&settings.freight&&settings.site!=='camp')return freight(group,settings,part);
  const existing=!settings.frame||settings.rank||kind==='bridge';
  const tick=existing&&build(body,settings,random(opts.seed??kind),part);
  if(existing)improvements(body,kind,settings,random(settings.seed??kind));
  if(settings.frame)scaffold(body,kind,settings);
  const site=kind==='tent'&&settings.site==='woods'?'woods':clueSite[kind];
  if(site)evidence(body,site);
  if(existing&&kind==='granary'&&settings.site==='hill'){
    const low=body.index.length+body.details.length;
    body.detail(()=>dryingTools(body));
    const mesh=part('body',body),draw=mesh.onBeforeRender;
    mesh.onBeforeRender=function(renderer,scene,camera,...args){
      const geo=this.geometry;
      const close=camera.matrixWorld.elements[13]<this.matrixWorld.elements[13]+.45;
      geo.userData.activeCount=close?low:geo.index.count;
      draw.call(this,renderer,scene,camera,...args);
    };
  }else part('body',body);
  if(typeof tick==='function'||flags.length) {
    const data={tick,flags,update:tickProp};
    motion(group,data);
    tickProp(data,{});
  }
  return group;
}
