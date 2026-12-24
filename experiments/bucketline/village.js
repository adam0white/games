import * as T from '../kitchen/vendor/r187/three.module.js';
import { seeded } from '../kit/seed.js';
import { follow } from '../kit/feel.js';
import { sites, burning, capacity, downwind, SPREAD, RUIN } from './sim.js';
import { goatAt } from './plan.js';

const {sin, cos, PI} = Math;
const ink = 0x262039, cream = 0xffe8bb, oak = 0x813f34, water = 0x56eaff;
export const colors = ['#ff7361','#5dcfee','#ffc044','#d1a0ff','#4eded1','#ff90bd'];
const places = sites.map(i => [(i%3-1)*4, i < 3 ? -1.85 : 2.15]);
// Each successive row adds a pair of flames. Eaves scorch at nine.
const fires = [
  { count:1, width:.42, height:.69, edge:0xff8927, core:0xffef96 },
  { count:3, width:.49, height:1.02, edge:0xff481a, core:0xffca42 },
  { count:5, width:.54, height:1.26, edge:0xe21b32, core:0xff9328 },
];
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
    const mesh = new T.InstancedMesh(geo,unlit ? glow : mat,2400);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name = kind;
    scene.add(mesh);
    batches[kind] = mesh;
  }
  const stamp = new T.Object3D(), color = new T.Color();
  // The fire screen brings its own plan of the village. See plan.js.
  let view = null, rise = 1;
  const place = i => view ? view.house(i) : places[i];
  function part(kind,c,x,y,z,w,h=w,d=w,rz=0,rx=0,ry=0) {
    const mesh = batches[kind], n = mesh.count++;
    stamp.position.set(x,y*rise,z);
    stamp.rotation.set(rx,ry,rz);
    stamp.scale.set(w,h*rise,d);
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
  // The fire screen fills a phone, so its ground runs past every edge.
  function square(level) {
    const rnd = seeded('square' + level), {x:wide} = view.box, {river,top} = view;
    const grass = [0x4fa583,0x44937f,0xb59b67,0x7c9965,0x508398][level];
    const dirt = [0xd9ab7c,0xd0a27a,0xe0c08d,0xc98c66,0xb99a82][level];
    box(grass,0,-.16,(top-9+river)/2,wide+3,.16,(river-top+9)/2);
    box(0x167d99,0,-.27,river+6,wide+3,.08,6);
    // The square, a lane to each door and a rounded end to each lane.
    pole(dirt,0,-.005,0,2.5,.014,1.75);
    box(dirt,0,.002,.1,view.column+.5,.012,.62);
    for (const i of sites) {
      const [x,z] = place(i), [,hz] = view.home(i), to = i < 3 ? 0 : hz;
      box(dirt,x,.003,(z+to)/2,.42,.012,Math.abs(to-z)/2+.2);
      pole(dirt,x-.4,.004,hz,1.25,.012,.52);
    }
    for (let i=0;i<150;i++) {
      const x = (rnd()*2-1)*wide, z = top+rnd()*(river-top-.4);
      gem(rnd()<.8?0x91c766:0xffe8a8,x,.04,z,.07,.08,.07);
    }
    for (let i=0;i<14;i++) {
      const a = i*PI/7;
      gem(0xeaca92,2.2*sin(a),.02,1.5*cos(a),.2,.02,.13);
    }
    const tree = (x,z,h) => {
      pole(oak,x,.22,z,.1,.22,.1);
      for (let k=0;k<3;k++) part('point',[0x124859,0x176566,0x38a47a][k],x,.47*h+.36*k*h,z,.66-k*.12,.51*h,.66-k*.12);
    };
    const back = place(0)[1]-1.7;
    for (let row=0;row<7;row++) for (let x=-wide-.4;x<wide+.6;x+=.95)
      tree(x+(row%2)*.48+rnd()*.2,back-row*.85-rnd()*.25,.75+rnd()*.6);
    // Trees at the sides only where a wide screen leaves room.
    const edge = view.column*1.5+.35;
    for (let x=edge;x<wide+.6;x+=.95) for (let z=back;z<river-.6;z+=1.05)
      if (rnd()<.8) for (const d of [-1,1]) tree(d*(x+rnd()*.3),z+rnd()*.4,.7+rnd()*.6);
    for (let x=-wide;x<wide;x+=.34) gem(0x61667a,x,.01,river+rnd()*.12,.24,.14,.22);
    for (let i=0;i<60;i++) light(0x58c7c9,(rnd()*2-1)*wide,-.17,river+.35+rnd()*3,.08+rnd()*.3,.01,.018);
  }
  function well(n,room) {
    const wz = view ? 0 : 4.41;
    pole(ink,0,.16,wz,.64,.19,.64);
    for (let i=0;i<11;i++) {
      const a=i*2*PI/11;
      box(i%2 ? 0xc39682 : cream,.57*sin(a),.28,wz+.57*cos(a),.153,.19,.1,0,0,a);
    }
    // The dark inside ends at .35. Keep the water above it and let it rise and
    // widen with the count, so 4 of 6 looks two thirds full.
    const full=n/room;
    if (n) pole(water,0,.355+full*.1,wz,.24+full*.26,.03,.24+full*.26);
    for (const x of [-.58,.58]) box(oak,x,.59,wz,.06,.58,.055);
    box(oak,0,1.15,wz,.73,.065,.065);
    pole(cream,0,.88,wz,.026,.26,.026);
  }
  function cottage(i,s) {
    const [x,z] = place(i), h = s.heat[i], c = colors[i];
    pole(0x285054,x+.1,.046,z+.05,1.48,.024,1.12);
    if (s.wet[i]) part('halo',water,x,.1,z,1.52,1.25,1.52,0,PI/2);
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
      const gx=x+(view ? goatAt(i)[0] : -1.27), gz=z+(view ? goatAt(i)[1] : .92);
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
  }
  function weather(s,t,post) {
    const wind=s.wind[s.turn] ?? 0;
    const dx=Math.abs(wind)===1 ? wind : 0, dz=dx ? 0 : wind/3;
    // Pale streaks in the lanes keep the wind visible even between fires.
    if (wind && !s.outcome) for (let j=0;j<6;j++) {
      const u=(t*.36+j/6)%1, lane=j%2 ? -2 : 2;
      const x=dx ? (u-.5)*12*dx : lane, z=dz ? (u-.5)*(view?16:10)*dz : view ? (j%3-1)*3.6 : .19+.18*(j%2);
      const length=.36*sin(PI*u);
      light(0xc1eee2,x,1.04,z,dx?length:.026,.025,dz?length:.026);
      part('bead',0xfff6cb,x+dx*length,1.04,z+dz*length,.058);
    }
    // Show actual open paths before water lands, including Cape's return wind.
    const open=i=>i>=0 && !s.wet[i] && i!==s.gap && s.heat[i]!==RUIN;
    const both=s.level>=4 && s.turn%2===1;
    for (const i of sites) {
      const [x,z]=place(i), h=s.heat[i];
      if (post===i) part('halo',0xffec80,x,.16,z,1.52,1.25,1.52,0,PI/2);
      if (s.wet[i]) for (let j=0;j<3;j++) {
        const u=(t*.68+j/3)%1, side=j===1 ? -1 : 1;
        const xx=x+side*(.18+.8*u), y=1.9-.44*u, zz=z-.5+.54*j;
        const shine=.08+.15*sin(PI*u);
        part('bead',water,xx,y,zz,.09,.11,.08);
        light(0xf4ffff,xx,y+.07,zz,shine,.028,.028);
        light(0xf4ffff,xx,y+.07,zz,.028,shine,.028);
      }
      if (!burning(h)) continue;
      if (!s.outcome && h>=SPREAD && open(i) &&
          (open(downwind(i,wind)) || (both && open(downwind(i,-wind))))) {
        const pulse=1+.09*sin(t*2*PI);
        part('halo',0xff633b,x,.86,z,1.36*pulse,1.1*pulse,1.36*pulse,0,PI/2);
      }
      const level=fires[h<SPREAD ? 0 : h<9 ? 1 : 2], {edge,core}=level;
      // Up close on the fire screen a low fire must still read as fire.
      const [count,width,height]=view ? h<SPREAD ? [h<4 ? 1 : 2,.52,.62+h*.09] : [level.count,level.width,level.height*1.12] : [level.count,level.width,level.height];
      const lean=view ? .13 : .32;
      for (let j=0;j<count;j++) {
        const offset=j-(count-1)/2, xx=x+offset*.46, zz=z+.23+.12*(j%2);
        const tall=height*(1-.15*Math.abs(offset)+.08*sin(t*8+i+j*2));
        part('fire',edge,xx,1.92,zz,width,tall,width,-dx*lean,dz*lean);
        part('fire',core,xx,2.02,zz+.29,width*.6,tall*.63,width*.6,-dx*lean,dz*lean);
        const u=(t*.75+(j+.5)/count)%1;
        part('bead',0xffcf66,xx+dx*u*1.25,2.26+u,zz+dz*u*1.25,.059,.11,.059,-dx*.5,dz*.5);
        if (h>=SPREAD) gem(0x564356,xx+dx*u,2.2+u,z-.28+dz*u,.24*u,.22*u,.23*u);
      }
    }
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
  const meshes=Object.values(batches);
  let board, counts;
  const positions = sites.map(i => { const [x,z] = place(i); return [x+1.39,z+.76]; });
  function draw(s,post,pair,t,dt,look,pass,replies,plan=null) {
    // The sim returns a new state on each turn. Between turns only animate
    // and upload the tail of each batch, leaving the village in place.
    const moved=plan?.key!==view?.key;
    if (moved) {
      view=plan;
      const {x=6,up=4,down=4}=plan?.box ?? {};
      Object.assign(camera,{left:-x,right:x,top:up,bottom:-down});
      camera.updateProjectionMatrix();
    }
    rise=view?.rise ?? 1;
    const changed=s!==board || moved;
    if (changed) {
      board=s;
      for (const m of meshes) m.count=0;
      if (view) square(s.level); else yard(s.level);
      for (const i of sites) cottage(i,s);
      rise=1;
      well(s.water,capacity(s));
      if (s.boat && view) {
        const z=view.river+.75;
        box(oak,view.dock,.05,z,1,.19,.38);
        for (const x of [-.65,0,.65].map(d=>view.dock+d)) box(cream,x,.25,z,.12,.04,.36);
      } else if (s.boat) {
        box(oak,-2.35,.05,4.9,1,.19,.38);
        for (const x of [-3,-2.35,-1.7]) box(cream,x,.25,4.9,.12,.04,.36);
      }
      counts=meshes.map(m=>m.count);
    }
    meshes.forEach((m,i)=>m.count=counts[i]);
    sky.intensity = look==='dawn'?2:1.15;
    sun.intensity = look==='dawn'?2.24:1.19;
    sky.color.set(look==='dawn'?0xfff1e7:0xc7ceff);
    moon.intensity = look==='dawn' ? .7 : 2.2;
    rise=view?.rise ?? 1;
    weather(s,t,post);
    rise=1;
    // The page draws the people on the fire screen. Here only the water flies.
    // The order lists people by number, not by who was tapped first.
    const seats=pair.toSorted((a,b)=>a-b), acts=i=>pass?.plan.actions[seats.indexOf(i)];
    if (view) for (const [k,i] of pair.entries()) {
      const [x,z]=view.stand(i,k,acts(i),post,pair.length);
      positions[i]=[x,z];
    }
    else for (const i of sites) {
      const k = pair.indexOf(i);
      const [hx,hz]=place(i);
      let x=hx+1.39, z=hz+.76;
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
        } else if (act!=='home' && act!=='watchRoof') {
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
        const holders=pair.filter(id=>i===post ? (plan.trip || acts(id)==='line') : id===i && acts(id)==='home');
        if (plan.shield.includes(i)) {
          part('halo',water,x,1.1,z,1.4,1.16,1.4,0,PI/2);
        }
        if (!holders.length) continue;
        const path=holders.map(id=>[positions[id][0],1,positions[id][1]]);
        if (i===post && plan.trip) path.unshift(view?[view.dock,.5,view.river+.75]:[-2.35,.5,4.9]);
        if (i===post && plan.water<s.water) path.unshift([0,1,view?0:4.4]);
        path.push([x,1.4*(view?.rise ?? 1),z]);
        for (let j=0;j<16;j++) {
          const f=(u*1.58-.32-j*.015)*(path.length-1);
          if (f<0 || f>=path.length-1) continue;
          const a=path[Math.floor(f)], b=path[Math.floor(f)+1], v=f%1;
          const [xx,y,zz]=a.map((q,k)=>q+(b[k]-q)*v);
          part('bead',j%3?water:0xffffff,xx,y+3.8*v*(1-v),zz,(.115-j*.004)*(view?1.7:1));
        }
      }
    }
    meshes.forEach((m,i)=>{
      const from=changed ? 0 : counts[i];
      if (m.count===from) return;
      for (const attr of [m.instanceMatrix,m.instanceColor]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(from*attr.itemSize,(m.count-from)*attr.itemSize);
        attr.needsUpdate=true;
      }
    });
  }
  return {scene,camera,draw};
}
export function village(canvas) {
  const gl = canvas.getContext('webgl2',{antialias:true,alpha:false});
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({canvas,context:gl,antialias:true});
  // Two samples across each CSS pixel on a 360 px board. Keep the canvas
  // at 3:2 and let CSS scale both dimensions so the labels never move.
  renderer.setSize(720,480,false);
  const board = stage();
  let size;
  return (...args) => {
    const plan=args[8], want=plan?.key;
    if (want!==size) {
      size=want;
      const dpr=Math.min(2,globalThis.devicePixelRatio || 1);
      if (plan) renderer.setSize(plan.w*dpr,plan.h*dpr,false);
      else renderer.setSize(720,480,false);
    }
    board.draw(...args);
    renderer.render(board.scene,board.camera);
  };
}
