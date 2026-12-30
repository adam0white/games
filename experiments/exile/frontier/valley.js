// The drawing, the server and the path finder read the same ground and clearances.
// A scene seed changes the hills, tributaries, woodland, ore seams and forage.
// The old roads and village gates are surveyed landmarks. North is -Z.
import { atSea, seaFloor, seaWalkable } from './tidewater.js';
import { jayReserved, jayBlocked } from './nature-sites.js';
import { ARK_Z, keyPlots } from './key-sites.js';
import { mulberry32, fnv1a } from '../../kit/seed.js';
import { NEEDLE_BEACON, needleFloor, needleBlocked, needleReserved } from './needle.js';
import { plan, inside, height } from './interior.js';
import { sizes } from './art/sizes.js';
import { SITES, CAST } from './story/people.js';
import { currentRules, learningRules } from './rules.js';
import { gone } from './absence.js';

// Each interior has its own coordinate range. The same distance tests,
// attack arcs and player positions apply on the ground and below it.
export const LIMIT = 176;
export const OFFSETS={inn:1024,mine:2048,ruins:3072};
export const hallAt=x=>x<512?'':Math.abs(x-1024)<128?'inn':Math.abs(x-2048)<128?'mine':Math.abs(x-3072)<128?'ruins':'';
export const stationPoint=(site,at)=>({x:at.x+OFFSETS[site],z:at.z});
export const WATER = 0;
export const DECK = 1.25;
export const BRIDGE_LENGTH = 19;
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export const deltaAngle = (from,to) => Math.atan2(Math.sin(to-from), Math.cos(to-from));
export const bearing = (from,to) => Math.atan2(to.x-from.x, from.z-to.z);
export const roll = (...parts) => fnv1a(parts.join('|')) / 4294967296;
const mix=(a,b,t)=>a+(b-a)*t;
export function ramp(a,b,x) {
  const t=clamp((x-a)/(b-a),0,1);
  return t*t*(3-2*t);
}
export const SPAWN={x:-39,z:27,yaw:0.85};
const place=(id,x,z,elevation,radius,description,name=SITES[id])=>({id,name,x,z,elevation,radius,description});
export const PLACES = {
  camp:place('camp',-34,23,3.25,18,'A stranded cart and seven sacks of grain.'),
  crossing:place('crossing',-12,0,DECK,8,'Swim, mend the bridge or ride north to King’s Ford.'),
  mill:place('mill',49,-27,5,17,'The millers buy timber. The paddocks grow barley.'),
  mine:place('mine',-111,-83,17,13,'Ore in the cut. A warm forge under the crags.'),
  fort:place('fort',31,-89,11,14,'The old toll road climbs to the keep.'),
  keep:place('keep',93,-116,24,20,'Your brother holds court above the floodplain.'),
  hill:place('hill',-100,55,15,15,'Wind, wool, and pasture high above the water.'),
  marsh:place('marsh',73,92,1.7,13,'Marsh herbs grow along the reed beds.'),
  summit:place('summit',-49,-145,40,7,'A beacon above the snow line.','Greyspine'),
  woods:place('woods',-126,123,6,9,'The hunters left their caches in the forest.','Darkwood'),
  ruins:place('ruins',133,8,13,9,'A signal tower older than the road.','Eastwatch'),
  harbour:place('harbour',17,138,2.1,9,'Free ferry to South Roads and back.','Long Quay'),
  hollow:place('hollow',-50,-44,7.4,10,'A sheltered break in the old stone road.','Fox Hollow'),
  falls:place('falls',-15,-112,3,6,'A steep ford and a cold, clear spring.','King’s Ford'),
};
export const SITES_LIST=Object.values(PLACES);
export function placeNote(w,p,place){
  if(place.id==='keep'){
    if(gone(w,'varric')||p.story.generation>1)return 'The old court overlooks the floodplain.';
    if(p.story.endings.crown==='reign'){
      const {support=2,post}=p.story.council||{};
      const next=post?'Your adviser serves while you have support.':support===4?
        'Choose an adviser at home.':'Win all four votes to appoint an adviser.';
      return 'You took the watch oath here. Assembly support '+support+'/4. '+next;
    }
    if(p.story.endings.crown==='assembly')return 'Thirteen speakers hear complaints at the keep each week.';
  }
  if(place.id==='crossing'&&w.built.bridge)return 'The bridge is open to riders and walkers.';
  if(place.id==='camp'&&p.story.opening)return w.built.house?'Trade at the stall. Cook or rest in the longhouse.':'Trade, craft and build at camp.';
  return place.description;
}
export function nearestSite(pos) {
  let closest=PLACES.camp, d=Infinity;
  for(const p of SITES_LIST) {
    const r=distance(p,pos);
    if(r<d) { d=r;closest=p; }
  }
  return {site:closest,meters:d};
}
export function siteAt(pos) {
  const {site,meters}=nearestSite(pos);
  return meters<=site.radius+2 ? site.id : '';
}
// A coordinate hash allows the renderer to generate only the visible terrain tiles.
function lattice(x,z,seed){
  let h=(Math.imul(x,374761393)+Math.imul(z,668265263))^seed;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
export function noise(x,z,seed=0){
  const i=Math.floor(x),j=Math.floor(z),u=ramp(0,1,x-i),v=ramp(0,1,z-j);
  return mix(mix(lattice(i,j,seed),lattice(i+1,j,seed),u),mix(lattice(i,j+1,seed),lattice(i+1,j+1,seed),u),v);
}
export function riverX(z,seed){
  return (9*Math.sin(z*.026)+3.8*Math.sin(z*.064)+(noise(z*.02,7,seed)-.5)*9)*ramp(4,23,Math.abs(z));
}
export function riverWidth(z,seed){
  return 5.9+1.6*noise(z*.044,1,seed)+3*ramp(32,90,z)*ramp(151,113,z);
}
export function bank(x,z,seed){return Math.abs(x-riverX(z,seed))-riverWidth(z,seed)}
export function ground(x,z,seed){
  const shore=bank(x,z,seed);
  const ford=1-ramp(2.8,8,Math.min(Math.abs(z+111),Math.abs(z-70)));
  if(shore<0) return mix(0,mix(-2.6,-0.39,ford),ramp(0,4.9,-shore));
  let region=3.8;
  region+=ramp(51,164,-z)*(16+21*noise(x*.018,z*.012,seed+4));
  region+=ramp(61,148,Math.abs(x))*(6+11*noise(x*.026,z*.023,seed+2));
  region-=ramp(21,82,z)*ramp(155,78,x)*4.8;
  const rough=noise(x*.041,z*.041,seed)*.72+noise(x*.13,z*.13,seed+3)*.21+noise(x*.44,z*.44,seed+8)*.07;
  let h=region+(noise(x*.013,z*.013,seed)-.5)*10+(rough-.5)*(region*.4+3);
  // The rolling verge leaves a walkable contour into every settlement.
  h=Math.max(.48+rough*.75,h);
  for(const p of SITES_LIST){
    const dx=p.x-x,dz=p.z-z,ds=dx*dx+dz*dz;
    if(ds>=(p.radius+24)**2) continue;
    h=mix(p.elevation+0.08*(rough-.5),h,ramp(p.radius*.85,p.radius+24,Math.sqrt(ds)));
  }
  const nearBridge=(1-ramp(4,20,Math.abs(z)))*(1-ramp(9,25,Math.abs(x)));
  h=mix(h,DECK,nearBridge);
  const lip=mix(0.8+rough*.65,DECK,nearBridge);
  return shore<2.4?lip*ramp(0,2.4,shore):mix(lip,h,ramp(2.4,25,shore));
}
export function onBridge(w,x,z){
  return Math.abs(x)<=BRIDGE_LENGTH/2+.3 && Math.abs(z)<=1.72 && (w.built.bridge>0 || Math.abs(x)>BRIDGE_LENGTH*.21);
}
export function floorAt(w,x,z){
  if(atSea(x))return seaFloor(w.seed,x,z);
  const site=hallAt(x);
  return site?height(plan(w.seed,site),x-OFFSETS[site],z):onBridge(w,x,z)?DECK:needleFloor(x,z,ground(x,z,w.seed));
}
export function waterLevel(w) { return w.flood*.95; }
export function depth(w,x,z){return hallAt(x)||atSea(x)?0:Math.max(0,waterLevel(w)-floorAt(w,x,z))}
export function regionAt(x,z,seed){
  const y=ground(x,z,seed);
  if(y<0) return 'River Alder';
  if(y>25 || z<-129) return 'Greyspine';
  if(bank(x,z,seed)<6) return 'Alder banks';
  if(x>20&&z>53) return 'Reed fens';
  if(x<-62&&z>78) return 'Darkwood';
  if(x<-61&&z<-40) return 'Cinder hills';
  if(x>60&&z<-51) return 'Crownlands';
  return x>2?'Barley Vale':'Greywood';
}

export const PATHS=[
  ['woods',[-93,106],[-74,80],[-99,62],'hill',[-69,44],[-45,34],[-40,27],[-36,25],'camp',[-33,24.55],[-28,24],[-23,13],'crossing',[0,0],[13,0],[32,-11],[34,-26],[43,-28.4],'mill',[45,-30],[44,-33],[48,-51],[34,-69],'fort',[36,-85],[47,-86],[58,-95],[73,-107],[86,-109],'keep'],
  ['camp',[-35.8,22],[-35.7,17],[-32.4,15],[-31,10],[-34,5],[-46,1],[-40,-21],'hollow',[-57,-41],[-83,-56],'mine',[-108,-91],[-111,-111],[-86,-131],'summit'],
  ['mine',[-105,-80],[-77,-82],[-55,-90],[-30,-97],'falls',[0,-111],[18,-111],[18,-89],[24,-89.5],'fort'],
  ['mill',[48.93,-21],[49,-17],[55,-14],[78,-19],[103,-4],[125,9],'ruins',[128,49],[104,74],[86,93],[78,90.4],[73,89],'marsh',[49,108],[37,130],[28,149],[17.5,148],[18,141],'harbour'],
  ['camp',[-29,27],[-28.7,32],[-25,54],[-9,70],[21,70],[51,78],[61,93],'marsh'],
  ['hill',[-106,50],[-117,10],[-102,-32],'mine'],
  ['crossing',[-12,-12],[-27,-22],[-27,-47],[-26,-70],[-27,-106],'falls'],
].map(path=>path.map(p=>typeof p==='string'?PLACES[p]:{x:p[0],z:p[1]}));
const roadEdges=PATHS.flatMap(line=>line.slice(1).map((q,i)=>{
  const p=line[i],dx=q.x-p.x,dz=q.z-p.z;
  return {p,q,dx,dz,inv:1/(dx*dx+dz*dz)};
}));
export function roadDistance(x,z){
  let best=1e6;
  for (const {p,q,dx,dz,inv} of roadEdges) {
    if(x<Math.min(p.x,q.x)-10||x>Math.max(p.x,q.x)+10||z<Math.min(p.z,q.z)-10||z>Math.max(p.z,q.z)+10)continue;
    const t=clamp(((x-p.x)*dx+(z-p.z)*dz)*inv,0,1);
    best=Math.min(best,(x-p.x-dx*t)**2+(z-p.z-dz*t)**2);
  }
  return Math.sqrt(best);
}
// Construction reserves real space on the map even before the first log is cut.
export const PLOTS={
 house:['camp',-45,16,.62], field:['camp',-28,35,-.16], granary:['camp',-37,11,.15],
 forge:['camp',-48,27,1.35],tower:['camp',-25,27,-1.3],bridge:['crossing',0,0,0],
 boat:['crossing',-5.4,5,0],clinic:['marsh',80,86,-.56],levee:['mill',26,-17,-.25],
};
export const BUILDINGS=[];
function row(site,kind,x,z,angle=0,props={}){
  const [width,depth,height]=sizes[kind];
  const item={id:site+'-'+BUILDINGS.length,site,kind,x,z,angle,width,depth,height,...props};
  item.passable=['field','bridge','fold','boat','banner','sign','campfire','sacks'].includes(kind);
  BUILDINGS.push(item);
  return item;
}
for(const [build,[site,x,z,angle]] of Object.entries(PLOTS))row(site,build,x,z,angle,{build});
export const BARLEY_FIELD=BUILDINGS.find(b=>b.build==='field');
// Behind the south tent, wholly inside the camp clearing. Keep the old
// reservation in geography so no seeded resource or node id changes.
export const WEST_FIELD={...BARLEY_FIELD,x:-34.75,z:36.8,angle:-.05};
export const barleyField=w=>w&&learningRules(w)?WEST_FIELD:BARLEY_FIELD;
row('camp','campfire',-34,23);
row('camp','cart',-31.8,20,-.58);
export const GRAIN_CART=BUILDINGS.at(-1);
row('camp','sacks',-33.7,20.7,-.36);
const oldTent=row('camp','tent',-40.35,20.5,1.1);
const oldSouth=row('camp','tent',-34,30.8,-2.9);
// Leave room for the third horse to turn without touching the canvas.
const southTent={...oldSouth,x:-32.45,z:30.85,angle:-2.58};
const oldChest=row('camp','chest',-38.65,22.7,.8);
// One canvas face along the footpath. The chest is wholly inside that
// footprint. Keep the original reservations for seeded resource placement.
export const WEST_TENT={...oldTent,z:20.65,angle:.5};
export const WEST_CHEST={...oldChest,angle:WEST_TENT.angle,
  x:WEST_TENT.x+1.8*Math.sin(WEST_TENT.angle),z:WEST_TENT.z+1.8*Math.cos(WEST_TENT.angle)};
const entrance=b=>b===oldTent?WEST_TENT:b===oldChest?WEST_CHEST:b===oldSouth?southTent:b===fold?westFold:b;
row('camp','crate',-30.5,21.9,-.67);
row('camp','barrel',-29.3,21.35,.3);
row('camp','banner',-37.6,18.2,.4);
row('crossing','sign',-12,2);
row('crossing','boat',-5.7,-3.6);
row('crossing','cottage',-18,-6,.45);
row('crossing','banner',8.65,2.2);
row('mill','mill',51,-34,-.24);
row('mill','inn',42,-21,2.25);
row('mill','cottage',57,-23,-2);
row('mill','market',53,-20,-2.8);
row('mill','well',39,-32,.5);
row('mill','field',61,-33,.25);
row('mill','field',69,-33,.25);
row('mill','field',59,-42,.25);
row('mill','sacks',48,-31,.5);
row('mill','fence',63,-25,.3);
row('mill','cart',54.5,-28,.75);
row('mine','mine',-114,-89,.4);
row('mine','forge',-104,-86,-1.1);
row('mine','tower',-121,-80,1.6);
row('mine','cart',-118,-84,1.7);
row('fort','fort',28,-97,.25);
row('fort','tower',39,-90,-1.4);
row('fort','banner',34,-92);
row('fort','cottage',25,-84,2.6);
row('keep','keep',94,-126,-.15);
row('keep','tower',83,-121,.25);
row('keep','tower',105,-120,-.3);
row('keep','inn',104,-110,-1.7);
row('keep','market',86,-115,.95);
row('keep','cottage',93,-105,3.11);
row('keep','banner',98,-119,.3);
row('keep','banner',90,-119,.3);
// Keep the original reservation and node IDs. The smaller pen leaves the mine cart a turning lane.
const fold=row('hill','fold',-105,50,.2);
const westFold={...fold,x:-107.9,z:51.4,angle:fold.angle+Math.PI/2,width:4,depth:1.4};
row('hill','cottage',-98,48,-.1);
row('hill','barn' in sizes?'barn':'granary',-106,60,2);
row('hill','well',-95,58);
row('marsh','cottage',69,86,.5);
row('marsh','market',78,95,-1.75);
row('marsh','boat',71,96,-1.2);
row('summit','campfire',-49,-145);
row('summit','banner',-52,-147);
row('woods','tent',-129,120,.75);
row('woods','campfire',-126,123);
row('ruins','ruins',133,3,.02);
row('ruins','banner',130,6,-.35);
row('harbour','market',21,136,-1);
row('harbour','inn',25,141,-1.75);
row('harbour','boat',9.2,137);
row('hollow','campfire',-50,-44);
row('hollow','tent',-54,-47,.67);
row('falls','sign',-16,-114);
row('harbour','crane',13.3,142.3,-1.52);
row('falls','spring',-19.1,-115.5,.72);
row('summit','beacon',NEEDLE_BEACON.x,NEEDLE_BEACON.z,NEEDLE_BEACON.angle);
row('hollow','fox',-46,-47.6,-.81);
export const DOORS=Object.fromEntries(['house','mine','ruins'].map(kind=>{
  const b=BUILDINGS.find(x=>x.kind===kind),d=b.depth*.5+1.18;
  const site=kind==='house'?'inn':kind;
  return [site,{id:site,x:b.x+d*Math.sin(b.angle),z:b.z+d*Math.cos(b.angle),yaw:-b.angle+Math.PI,site:b.site}];
}));
// The three tankard signs mark outdoor thresholds. DOORS.inn leads to the
// separate Longhouse interior at camp. Buildings face local +Z.
export const INNS=Object.fromEntries(BUILDINGS.filter(b=>b.kind==='inn').map(b=>{
  const s=Math.sin(b.angle),c=Math.cos(b.angle),d=b.depth/2+1.18;
  return [b.site,{site:b.site,x:b.x+d*s,z:b.z+d*c,s,c}];
}));
export function innDoor(p){
  const step=INNS[siteAt(p)];
  if(!step)return null;
  const {s,c}=step,dx=p.x-step.x,dz=p.z-step.z;
  const front=dx*s+dz*c+1.18;
  return front>=0&&front<=2.3&&Math.abs(dx*c-dz*s)<=1.5?step:null;
}
const pegs=Object.freeze({});
export function scaffoldAt(w,b){
  if(w.lived!==1||!b.build)return;
  return w.sites?.[b.build]?.done||(Object.values(w.players).some(p=>p.work?.build===b.build)?pegs:null);
}
export function present(w,b){return !b.build||b.kind==='bridge'||w.built[b.build]>0}
export function inFootprint(x,z,b,margin=.38){
  const dx=x-b.x,dz=z-b.z;
  if(Math.abs(dx)>b.width+b.depth+margin||Math.abs(dz)>b.width+b.depth+margin)return false;
  const c=Math.cos(b.angle),s=Math.sin(b.angle);
  return Math.abs(dx*c-dz*s)<b.width*.5+margin && Math.abs(dx*s+dz*c)<b.depth*.5+margin;
}
export function homeFor(id,w){
  if(id!=='home')return CAST.find(n=>n.id===id)?.site;
  const {x,z}=currentRules(w)?WEST_CHEST:oldChest;
  return {x,z};
}
export const WORKERS = CAST.map((n,i)=>{
  const offsets=[[ -2,1.2 ],[-.25,-1.15],[-1,1.1],[.9,-1],[.2,-.8],[0,-.5],[.9,.3],[-1,.3]];
  const [dx,dz]=offsets[i],p=PLACES[n.site];
  return {id:n.id,site:n.site,x:p.x+dx,z:p.z+dz};
});

const CELLSIZE=8;
function cells(points) {
  const grid=new Map();
  const key=(x,z)=>(x+64)*256+z+64;
  for (const p of points) {
    const index=key(Math.floor(p.x/CELLSIZE),Math.floor(p.z/CELLSIZE));
    if(!grid.has(index))grid.set(index,[]);
    grid.get(index).push(p);
  }
  return (x,z,r)=>{
    const result=[];
    for(let i=Math.floor((x-r)/CELLSIZE);i<=Math.floor((x+r)/CELLSIZE);i++) {
      for(let j=Math.floor((z-r)/CELLSIZE);j<=Math.floor((z+r)/CELLSIZE);j++){
        const cell=grid.get(key(i,j));
        if(cell) for(const p of cell) if((p.x-x)**2+(p.z-z)**2<=r*r)result.push(p);
      }
    }
    return result;
  };
}
const structures=cells(BUILDINGS.filter(b=>!b.passable));
const withEntrance=cells(BUILDINGS.filter(b=>!b.passable&&b!==oldChest).map(entrance));
const cache=new Map();
export function geography(seed) {
  if(cache.has(seed))return cache.get(seed);
  const rng=mulberry32(seed^0xc8f361ba),nodes=[];
  const add=(kind,x,z,scale=1)=>{
    if(kind==='fish'){
      const channel=riverX(z,seed);
      x=channel+Math.sign(x-channel)*(riverWidth(z,seed)-.49);
    }
    const y=ground(x,z,seed);
    nodes.push({key:nodes.length,kind,x,z,y,scale,angle:rng()*6.283,variant:Math.floor(rng()*5)});
  };
  // The opening always has enough reachable materials for the first camp decision.
  for (const [type,x,z] of [['wood',-47,31.5],['wood',-44.7,22.3],['wood',-31,14],['wood',-23.4,24.4],
    ['grain',-34,33],['grain',-23,30],['herb',-40,31],['herb',-29,25],
    ['stone',-39,33],['stone',-41,33],['iron',-51,18],['fish',riverX(9,seed)-riverWidth(9,seed)+.4,9]]) add(type,x,z);
  for(let i=0;i<2900;i++){
    const x=(rng()-.5)*LIMIT*1.98,z=(rng()-.5)*LIMIT*1.98;
    if(needleReserved(x,z,1.2)||roadDistance(x,z)<2.75 || BUILDINGS.some(b=>inFootprint(x,z,b,1.12)) ||
       SITES_LIST.some(p=>(x-p.x)**2+(z-p.z)**2<(p.id==='camp'?17:6)**2))continue;
    const shore=bank(x,z,seed);
    const area=noise(x*.032,z*.032,seed+733);
    const n=rng();
    let kind;
    if(shore<1.5) {
      if(shore<-.9 || n>.65)continue;
      kind='fish';
    }else if(z< -70&&x< -30&&n<.4)kind=n<.15?'iron':'stone';
    else if(z>52&&x>12&&n<.35)kind='herb';
    else if(n<.09)kind='stone';
    else if(n<.15)kind='herb';
    else if(n<.22)kind='grain';
    else if(n<.245)kind='iron';
    else if(area<.48 && !(x<-71&&z>50)) continue;
    else kind='wood';
    const scale=kind==='wood' ? .6+rng()*.85 : .68+rng()*.6;
    if(nodes.some(p=>(p.x-x)**2+(p.z-z)**2<(kind==='wood'?2.9:1.9)**2))continue;
    add(kind,x,z,scale);
  }
  // Clear the three surveyed plots only after sampling. Keeping the random
  // stream independent of the treaty preserves all other resource positions.
  const keys=keyPlots(riverX(ARK_Z,seed)+riverWidth(ARK_Z,seed));
  const kept=nodes.filter(n=>!jayReserved(n.x,n.z)&&!keys.all.some(b=>inFootprint(n.x,n.z,b,1.16)));
  for(const [key,n] of kept.entries())n.key=key;
  const full=Object.fromEntries(['farm','quay','both','road'].map(k=>[k,BUILDINGS.concat(keys[k])]));
  const data={keys,full,nodes:kept,near:cells(kept)};
  if(cache.size>=6)cache.delete(cache.keys().next().value);
  cache.set(seed,data);
  return data;
}
// Every observer sees the same structures after a settlement.
const westPlots=new WeakMap(),entrancePlots=new WeakMap();
export function activeBuildings(w){
  const plots=w.treaty?.outcome?geography(w.seed).full[w.treaty.outcome]:BUILDINGS;
  const current=currentRules(w);
  if(!current&&barleyField(w)===BARLEY_FIELD)return plots;
  const cache=current?entrancePlots:westPlots;
  if(!cache.has(plots))cache.set(plots,plots.map(b=>b===BARLEY_FIELD?WEST_FIELD:current?entrance(b):b));
  return cache.get(plots);
}
export function blocked(w,x,z,r=.35){return occupied(w,x,z,r);}
function occupied(w,x,z,r,except){
  if(atSea(x))return !seaWalkable(w,x,z,r);
  const site=hallAt(x);
  if(site)return !inside(plan(w.seed,site),x-OFFSETS[site],z,r);
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.max(Math.abs(x),Math.abs(z))>LIMIT-r)return true;
  if(needleBlocked(x,z,r)||jayBlocked(x,z,r))return true;
  if(w.treaty?.outcome)for(const b of geography(w.seed).keys[w.treaty.outcome])if(inFootprint(x,z,b,r))return true;
  const near=currentRules(w)?withEntrance:structures;
  for(const b of near(x,z,13))if(b!==except&&(present(w,b)||w.lived===1&&w.sites?.[b.build])&&inFootprint(x,z,b,r))return true;
  for(const n of geography(w.seed).near(x,z,r+1.3)){
    if((w.regrow[n.key]??0)>w.tick)continue;
    const radius=n.kind==='wood'?.24:n.kind==='stone'||n.kind==='iron'?.58:0;
    if(radius && (n.x-x)**2+(n.z-z)**2<(r+radius*n.scale)**2)return true;
  }
  return false;
}
// Both endpoints can be clear while the segment clips a corner. Test the
// two tent axes and the segment normal against the same box as inFootprint.
const walls=[WEST_TENT,southTent].map(tent=>({tent,c:Math.cos(tent.angle),s:Math.sin(tent.angle)}));
// Only a rendered axle or a map copy belongs here. The passenger sits
// 1.284 m behind it. The wheels and horse need more room than a walker.
export function cartLane(w,pt,angle){
  if(!currentRules(w))return;
  const x=Math.cos(angle),z=Math.sin(angle);
  const near=Math.min(distance(pt,WEST_TENT),distance(pt,southTent));
  if(near>=12)return;
  const lead=.45*ramp(12,8,near);
  pt.x+=lead*z;pt.z+=lead*x;
  for(const {tent,c,s} of walls){
    const dx=pt.x-tent.x,dz=pt.z-tent.z;
    if(dx*dx+dz*dz>71)continue;
    // Project the canvas, rear tyre, front axle, shafts and nose onto
    // the four axes. Blend nearby face normals so a corner cannot flip
    // the push direction from one wall to the other in a single frame.
    const hits=[];
    let vx=0,vz=0;
    function axis(a,b){
      const side=Math.abs(a*x-b*z),along=a*z+b*x;
      const d=tent.width/2*Math.abs(a*c-b*s)+tent.depth/2*Math.abs(a*s+b*c);
      const back=Math.max(1.04*side+Math.max(2.08*along,-along),
        .69*side-3.67*along,.57*side-4.67*along);
      const depth=d+back-a*dx-b*dz;
      if(depth<=0)return false;
      const weight=Math.exp(-depth);
      vx+=weight*a;vz+=weight*b;hits.push({a,b,depth});
      return true;
    }
    if(!axis(c,-s)||!axis(-c,s)||!axis(s,c)||!axis(-s,-c)||
       !axis(x,-z)||!axis(-x,z)||!axis(z,x)||!axis(-z,-x))continue;
    let limit=Infinity;
    for(const {a,b,depth} of hits){
      const dot=vx*a+vz*b;
      if(dot>0)limit=Math.min(limit,depth/dot);
    }
    if(Number.isFinite(limit)){pt.x+=limit*vx;pt.z+=limit*vz;}
  }
}
export function nearCampTent(x,z,r){
  for(const {tent} of walls)if(inFootprint(x,z,tent,r))return tent;
}
export function crossedTent(w,x,z,dx,dz,r){
  if(!currentRules(w))return;
  for(const wall of walls)if(crosses(wall,x,z,dx,dz,r))return wall;
}
function crosses({tent,c:tentCos,s:tentSin},x,z,dx,dz,r){
  const rx=x-tent.x,rz=z-tent.z;
  if(Math.abs(rx)>6+r+Math.abs(dx)||Math.abs(rz)>6+r+Math.abs(dz))return false;
  const width=tent.width/2+r,depth=tent.depth/2+r;
  const u=rx*tentCos-rz*tentSin,v=rx*tentSin+rz*tentCos;
  const clearance=Math.max(Math.abs(u)-width,Math.abs(v)-depth);
  if(clearance<0)return false; // allow escape after displacement
  // Rounding x and z for the room can remove up to 0.708 mm of clearance.
  // Leave that space even when a step would end just shy of the wall.
  const pad=Math.min(.00075,clearance),a=width+pad,b=depth+pad;
  const du=(dx*tentCos-dz*tentSin)/2,dv=(dx*tentSin+dz*tentCos)/2;
  if(Math.abs(u+du)>=a+Math.abs(du)||Math.abs(v+dv)>=b+Math.abs(dv))return false;
  return Math.abs(u*dv-v*du)<a*Math.abs(dv)+b*Math.abs(du);
}
// Clip only the inward component at the first face. Never pick a side
// for a head-on press or a direct corner hit. Ignore stick rounding.
export function slideAlong(w,p,dx,dz,r,{tent,c:tentCos,s:tentSin}){
  const x=p.x-tent.x,z=p.z-tent.z;
  const u=x*tentCos-z*tentSin,v=x*tentSin+z*tentCos,du=dx*tentCos-dz*tentSin,dv=dx*tentSin+dz*tentCos;
  const a=Math.abs(u)-tent.width/2-r,b=Math.abs(v)-tent.depth/2-r;
  const t=u*du<0?a/Math.abs(du):-1,h=v*dv<0?b/Math.abs(dv):-1;
  if(Math.abs(t-h)<1e-10)return;
  const side=t>h,tangent=side?dv:du,along=Math.abs(tangent)<=1e-5?0:tangent;
  // Leave a millimetre for motion packets rounded in both world axes.
  const gap=Math.max(0,(side?a:b)-.001);
  const ax=side?-Math.sign(u)*gap:along,az=side?along:-Math.sign(v)*gap;
  const sx=ax*tentCos+az*tentSin,sz=az*tentCos-ax*tentSin;
  if(occupied(w,p.x+sx/2,p.z+sz/2,r+Math.hypot(sx,sz)/2,tent)||
     crossedTent(w,p.x,p.z,sx,sz,r)||blocked(w,p.x+sx,p.z+sz,r))return;
  p.x+=sx;p.z+=sz;
}
// A rotated wall can stop both world axes even on a glancing approach.
// Keep only the requested component parallel to that face.
const campTents=BUILDINGS.filter(b=>b.site==='camp'&&b.kind==='tent');
export function slideAtTent(w,p,dx,dz,r){
  const {x,z}=p;
  const b=campTents.find(b=>inFootprint(x+dx,z+dz,b,r));
  if(!b||(dx&&!inFootprint(x+dx,z,b,r))||(dz&&!inFootprint(x,z+dz,b,r)))return;
  const c=Math.cos(b.angle),s=Math.sin(b.angle);
  const outsideX=Math.abs((x-b.x)*c-(z-b.z)*s)>=b.width/2+r;
  const outsideZ=Math.abs((x-b.x)*s+(z-b.z)*c)>=b.depth/2+r;
  if(outsideX===outsideZ)return; // inside or beyond a corner
  const tx=outsideX?s:c,tz=outsideX?c:-s,d=dx*tx+dz*tz;
  // Recorded controls round to five decimals. Discard that much error
  // even for a light head-on stick press. A step is under one metre.
  if(Math.abs(d)<=1e-5)return;
  const sx=d*tx,sz=d*tz;
  // The segment stays parallel to this tent. Cover every other obstacle
  // with the midpoint and half the step added to the walker's radius.
  if(occupied(w,x+sx/2,z+sz/2,r+Math.abs(d)/2,b)||blocked(w,x+sx,z+sz,r))return;
  p.x+=sx;p.z+=sz;
}
export function findSpace(w,x,z,r=.4){
  for(let i=0;i<270;i++){
    const d=.55*Math.sqrt(i),a=i*2.399963;
    const px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
    if(!blocked(w,px,pz,r)&&depth(w,px,pz)<.45)return {x:px,z:pz};
  }
  return {x:SPAWN.x,z:SPAWN.z};
}
