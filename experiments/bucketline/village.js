import * as T from '../kitchen/vendor/r187/three.module.js';
import { seeded } from '../kit/seed.js';
import { follow } from '../kit/feel.js';
import { sites, burning, RUIN } from './sim.js';

const {sin, cos, PI} = Math;
const ink = 0x262039, cream = 0xffe8bb, oak = 0x813f34, water = 0x56eaff;
export const colors = ['#ff7361','#5dcfee','#ffc044','#d1a0ff','#4eded1','#ff90bd'];
const place = i => [(i%3-1)*4, i < 3 ? -1.85 : 2.15];
const shapes = {
  box:new T.BoxGeometry(2,2,2), gem:new T.DodecahedronGeometry(1),
  pole:new T.CylinderGeometry(1,1,2,12), point:new T.ConeGeometry(1,2,9),
  halo:new T.TorusGeometry(1,.045,6,40), fire:new T.OctahedronGeometry(1),
  light:new T.BoxGeometry(2,2,2), bead:new T.IcosahedronGeometry(1),
};

// A miniature theatre. One instanced draw per shape, including the moving parts.
export function stage() {
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-6,6,4,-4,.1,80);
  camera.position.set(0,16,14);
  camera.lookAt(0,.23,0);
  const sky = new T.HemisphereLight(0xffedda,0xd794c1,1.5);
  const sun = new T.DirectionalLight(0xffe7c3,2.1);
  sun.position.set(-4,8,4);
  const moon = new T.DirectionalLight(0x96dfff,1.7);
  moon.position.set(3,2,-5);
  scene.add(sun,sky,moon);
  const batches = {}, mat = new T.MeshStandardMaterial({flatShading:true,roughness:1});
  const glow = new T.MeshBasicMaterial();
  for (const [kind,geo] of Object.entries(shapes)) {
    const unlit = ['light','bead','fire','halo'].includes(kind);
    const mesh = new T.InstancedMesh(geo,unlit ? glow : mat,800);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name = kind;
    scene.add(mesh);
    batches[kind] = mesh;
  }
  const stamp = new T.Object3D(), color = new T.Color();
  function part(kind,c,x,y,z,w,h=w,d=w,rz=0,rx=0,ry=0) {
    const mesh = batches[kind], n = mesh.count++;
    stamp.position.set(x,y,z);
    stamp.rotation.set(rx,ry,rz);
    stamp.scale.set(w,h,d);
    stamp.updateMatrix();
    mesh.setMatrixAt(n,stamp.matrix);
    mesh.setColorAt(n,color.set(c));
  }
  const box = (...a) => part('box',...a), gem = (...a) => part('gem',...a);
  const pole = (...a) => part('pole',...a), light = (...a) => part('light',...a);
  function yard(level) {
    const rnd = seeded('bank' + level);
    const grass = [0x45997b,0x3c897a,0xb59b67,0x7c9965,0x508398][level];
    box(0x167d99,0,-.27,0,9,.08,8);
    box(grass,0,-.16,-1,6.4,.16,5.55);
    box(0xcf9c71,0,.01,.28,6,.012,.42);
    for (const x of [-2,2]) box(0xbd9164,x,.01,0,.43,.015,4.55);
    for (let i=0;i<100;i++) {
      const x = rnd()*12-6, z = rnd()*9-4.6;
      if (Math.abs(z-.28)<.33 || Math.abs(Math.abs(x)-2)<.4)
        gem(0xeaca92,x,.035,z,.14,.017,.09);
      else gem(0x91c766,x,.04,z,.08,.09,.08);
    }
    for (let i=0;i<23;i++) {
      const x = i < 15 ? i*.86-6 : (i%2 ? 5.72 : -5.72);
      const z = i < 15 ? -4.6 + rnd()*.46 : (i-15)*1.13-3.7;
      const h = .65+rnd()*.71;
      pole(oak,x,.22,z,.092,.22,.092);
      for (let k=0;k<3;k++) part('point',[0x124859,0x176566,0x38a47a][k],
        x,.47*h+.36*k*h,z,.6-k*.11,.51*h,.6-k*.11);
    }
    for (let i=0;i<36;i++) gem(0x61667a,i/3-6,.01,4.54+rnd()*.14,.23,.14,.22);
    for (let i=0;i<39;i++) light(0x58c7c9,rnd()*12-6,-.17,4.85+rnd(),.08+rnd()*.3,.01,.018);
    for (let i=-4;i<=4;i++) box(0xb26744,i*.22,.01,4.6,.1,.055,.75);
  }
  function well(n) {
    pole(ink,0,.16,4.41,.64,.19,.64);
    for (let i=0;i<11;i++) {
      const a=i*2*PI/11;
      box(i%2 ? 0xc39682 : cream,.57*sin(a),.28,4.41+.57*cos(a),.153,.19,.1,0,0,a);
    }
    if (n) pole(water,0,.18+n*.034,4.41,.47,.03,.47);
    for (const x of [-.58,.58]) box(oak,x,.59,4.41,.06,.58,.055);
    box(oak,0,1.15,4.41,.73,.065,.065);
    pole(cream,0,.88,4.41,.026,.26,.026);
  }
  function cottage(i,s,t,post) {
    const [x,z] = place(i), h = s.heat[i], c = colors[i];
    pole(0x285054,x+.1,.046,z+.05,1.48,.024,1.12);
    if (post === i || s.wet[i]) part('halo',post===i?0xffec80:water,x,.1,z,1.52,1.25,1.52,0,PI/2);
    if (h === RUIN) {
      for (let j=-2;j<=2;j++) box(0x43323d,x+j*.36,.24,z+sin(j*3),.2,.21,.55,j*.27);
      box(ink,x+.76,.54,z-.45,.18,.53,.18);
      return;
    }
    box(oak,x,.56,z,1,.51,.74);
    box(cream,x,.62,z,.96,.43,.77);
    box(ink,x,.45,z+.78,.19,.38,.04);
    box(c,x,.44,z+.83,.14,.31,.03);
    box(oak,x,.13,z+.93,.31,.07,.14);
    for (const side of [-1,1]) {
      const xx=x+side*.58;
      box(oak,xx,.63,z+.8,.2,.24,.035);
      light(h ? 0xff8327 : 0xffdf80,xx,.63,z+.85,.155,.18,.02);
      box(oak,xx,.63,z+.89,.019,.18,.01);
      box(0x4c2531,x+side*.56,1.28,z,.68,.105,.94,-side*.48);
      box(c,x+side*.56,1.38,z,.68,.08,.95,-side*.48);
      for (let j=1;j<=3;j++) box(c,x+side*(j*.29),1.77-j*.15,z,.05,.05,.97,-side*.48);
    }
    box(oak,x,1.71,z,.095,.08,1);
    box(0x87404b,x+.63,1.48,z-.31,.15,.37,.15);
    box(0xe2916b,x+.63,1.86,z-.31,.2,.06,.2);
    for (let j=0;j<3;j++) gem(j===1 ? 0x95bd46 : 0x297150,x-1.13,.24,z+.28*j,.26,.34,.25);
    if (s.goat===i) {
      const gx=x-1.27, gz=z+.92;
      for(const dx of [-.14,.14]) pole(ink,gx+dx,.17,gz,.044,.14,.04);
      gem(cream,gx,.33,gz,.29,.18,.16);
      gem(cream,gx+.22,.52,gz,.16,.16,.16);
      for(const d of [-1,1]) part('point',oak,gx+.22+d*.09,.7,gz,.05,.14,.05,-d*.29);
    }
    if (s.axe || s.gap===i) {
      box(oak,x-1.24,.12,z-.71,.35,.07,.4);
      if(s.axe) {
        box(0xc5854c,x-1.24,.42,z-.71,.3,.3,.35);
        box(ink,x-1.24,.76,z-.71,.38,.08,.4);
      }
    }
    if(s.gap===i) part('halo',cream,x,.08,z,1.63,1.45,1.63,0,PI/2);
    if(s.due===i) part('halo',0xff6699,x,1.25,z,1.47,1.23,1.47,0,PI/2);
    if (burning(h)) {
      const wind = s.wind[s.turn] || 1, dx = Math.abs(wind)===1 ? wind : 0, dz = dx ? 0 : wind/3;
      for (let j=0;j<6;j++) {
        const a = j*2.4+i, flick = .82 + .17*sin(t*8+a);
        const size = (.34 + h*.065)*flick;
        const xx=x+.72*sin(a), zz=z+.46*cos(a);
        part('fire',j%2?0xff631c:0xff3823,xx,1.49+.3*size,zz,size*.73,size*1.5,size*.75,-dx*.24,dz*.24);
        part('fire',0xffdc50,xx,1.53+.25*size,zz+.18,size*.44,size,size*.45,-dx*.24,dz*.24);
        const u=(t*.68+j/6)%1;
        part('bead',0xffb329,xx+dx*u,1.7+1.6*u,zz+dz*u,.045,.095,.045,-dx*.4);
        gem(j%2 ? 0x6b5360 : 0x473948,x+.32*sin(a)+dx*u,1.75+u*1.51,z-.38+dz*u,.3*u,.26*u,.28*u);
      }
    }
    if (s.wet[i]) for (let j=0;j<4;j++) part('bead',water,x+.36*j-.54,1.82+.12*sin(t*3+j),z+.44,.06,.1,.06);
  }
  function person(i,x,z,stride,lift,spent) {
    const c=colors[i], skin=[0xf3b57f,0xb97149,0xe39968,0x9f5e48,0xf5bc85,0xd79367][i];
    const y=spent ? .43 : .55;
    pole(0x304958,x,.075,z,.3,.016,.2);
    for (const d of [-1,1]) {
      box(ink,x+.107*d,.18,z+stride*d,.092,.15,.095);
      gem(c,x+d*.22,y-.05+lift,z+.11,.095,.15,.115);
      gem(skin,x+d*.21,y-.11+lift,z+.24,.09);
    }
    pole(c,x,y-.09,z,.21,.205,.2);
    gem(skin,x,y+.24,z+.06,.277,.29,.259);
    gem(ink,x,y+.35,z-.04,.29,.26,.264);
    for (const d of [-1,1]) gem(ink,x+d*.094,y+.246,z+.3,.029,.044,.02);
    pole(c,x,y+.5,z,.325,.041,.32);
    gem(c,x,y+.52,z,.247,.141,.24);
    pole(0x33485f,x,y-.17+lift,z+.41,.149,.14,.15);
    pole(water,x,y-.03+lift,z+.41,.133,.017,.134);
  }
  let terrain = -1, counts;
  const positions = sites.map(i => { const [x,z] = place(i); return [x+1.39,z+.76]; });
  function draw(s,post,pair,t,dt,look,pass,replies) {
    if (s.level !== terrain) {
      terrain = s.level;
      for (const m of Object.values(batches)) m.count=0;
      yard(terrain);
      counts = Object.values(batches).map(m=>m.count);
    }
    Object.values(batches).forEach((m,i)=>m.count=counts[i]);
    sky.intensity = look==='dawn'?2:1.15;
    sun.intensity = look==='dawn'?2.24:1.19;
    sky.color.set(look==='dawn'?0xfff1e7:0xc7ceff);
    moon.intensity = look==='dawn' ? .7 : 2.2;
    for (const i of sites) cottage(i,s,t,post);
    well(s.water);
    if (s.boat) {
      box(oak,-2.35,.05,4.9,1,.19,.38);
      for (const x of [-3,-2.35,-1.7]) box(cream,x,.25,4.9,.12,.04,.36);
    }
    for (const i of sites) {
      const k = pair.indexOf(i);
      const [hx,hz]=place(i);
      const home = [hx+1.39,hz+.76];
      let [x,z] = home;
      if (k>=0) {
        const act=pass?.plan.actions[k] ?? replies?.[i].action;
        const [tx,tz]=place(act==='home'?i:post);
        if (act==='river') {
          const u=(k+1)/3;
          x=-2.35+(tx+2.35)*u-.67;
          z=4.7+(tz-4.7)*u;
        } else if (act==='rescue' || act==='shed') {
          x=hx-1.25;
          z=hz+(act==='shed'?-.63:1.12);
        } else if (act==='pump' || act==='dry') {
          x=k===0?-.95:.95;
          z=4.24;
        } else if (act!=='home') {
          x=tx+(k===0?-1.25:1.23);
          z=tz-.16;
          if (pass?.plan.relay && !k) { x=tx*.53-.43; z=(tz+4.2)*.5; }
        }
      }
      const p=positions[i];
      p[0]=follow(p[0],x,dt,13); p[1]=follow(p[1],z,dt,13);
      if (s.spare[i]) {
        pole(0xffca52,p[0]-.34,.39,p[1]+.18,.14,.15,.14);
        pole(water,p[0]-.34,.55,p[1]+.18,.12,.02,.12);
      }
      const walking=Math.abs(p[0]-x)+Math.abs(p[1]-z)>.09;
      person(i,...p,walking ? .16*sin(t*25) : 0,k>=0 ? .19+.05*sin(t*9) : 0,s.energy[i]<2);
    }
    if (pass) {
      const {u,plan}=pass;
      for (const i of sites) if (plan.cool[i]) {
        const [x,z]=place(i);
        const holders=pair.filter((id,k)=>i===post ? (plan.trip || plan.actions[k]==='line') : id===i && plan.actions[k]==='home');
        if (plan.shield.includes(i)) {
          part('halo',water,x,1.1,z,1.4,1.16,1.4,0,PI/2);
        }
        if (!holders.length) continue;
        const path=holders.map(id=>[positions[id][0],1,positions[id][1]]);
        if (i===post && plan.trip) path.unshift([-2.35,.5,4.9]);
        if (i===post && plan.water<s.water) path.unshift([0,1,4.4]);
        path.push([x,1.4,z]);
        for (let j=0;j<16;j++) {
          const f=(u*1.58-.32-j*.015)*(path.length-1);
          if (f<0 || f>=path.length-1) continue;
          const a=path[Math.floor(f)], b=path[Math.floor(f)+1], v=f%1;
          const [xx,y,zz]=a.map((q,k)=>q+(b[k]-q)*v);
          part('bead',j%3?water:0xffffff,xx,y+3.8*v*(1-v),zz,.115-j*.004);
        }
      }
    }
    for (const m of Object.values(batches)) {
      m.instanceMatrix.needsUpdate=true;
      if (m.instanceColor) m.instanceColor.needsUpdate=true;
    }
  }
  return {scene,camera,draw};
}
export function village(canvas) {
  const gl = canvas.getContext('webgl2',{antialias:true,alpha:false});
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.setSize(960,640,false);
  const board = stage();
  return (...args) => {
    board.draw(...args);
    renderer.render(board.scene,board.camera);
  };
}
