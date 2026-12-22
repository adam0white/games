import * as T from '../kitchen/vendor/r187/three.module.js';
import { seeded } from '../kit/seed.js';
import { forecast } from './sim.js';

const fur = 0x9e5133, honey = 0xe4965a, cream = 0xffedc1, ink = 0x261f2a, white = 0xfffcf4;
const leaf = 0x81b547, pine = 0x196356, lime = 0xc8db57, coral = 0xff6546, gold = 0xffbc35;
const wood = 0x9e5332, oak = 0xd98a4b, foam = 0xbaffea, blush = 0xff8591;
const forms = {
  ball: new T.SphereGeometry(1, 14, 9), rock: new T.DodecahedronGeometry(1, 0),
  box: new T.BoxGeometry(), post: new T.CylinderGeometry(1, 1, 1, 12),
  cone: new T.ConeGeometry(1, 1, 9), ring: new T.TorusGeometry(1, .023, 5, 40),
};
const material = new T.MeshStandardMaterial({ roughness: .87, flatShading: true });
function group(parent, x=0, y=0, z=0, size=1) {
  const g = new T.Group();
  g.position.set(x,y,z);
  g.scale.setScalar(size);
  parent.add(g);
  return g;
}
// Batch rigid parts by primitive. Articulated groups keep their own pivot.
function shape(kind) {
  return (g,c,x,y,z,w,h=w,d=w) => {
    const m = new T.Object3D();
    m.position.set(x,y,z);
    m.scale.set(w,h,d);
    (g.parts ??= []).push({ kind, m, c });
    return m;
  };
}
const [ball,rock,box,post,cone,ring] = Object.keys(forms).map(shape);
function batch(g) {
  for (const child of g.children) batch(child);
  if (!g.parts) return;
  for (const kind of Object.keys(forms)) {
    const list=g.parts.filter(p => p.kind===kind);
    if (!list.length) continue;
    const mesh = new T.InstancedMesh(forms[kind], material, list.length);
    list.forEach(({ m,c }, i) => {
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
      mesh.setColorAt(i, new T.Color(c));
    });
    g.add(mesh);
  }
  delete g.parts;
}
function eyes(g,x,y,z,r) {
  for (const side of [-1,1]) {
    ball(g, ink, x*side,y,z,r,r*1.15,r);
    ball(g, white, x*side-r*.26,y+r*.51,z+r*.78,r*.32);
  }
}
function otter(g, tick, moment) {
  const head = group(g,0,1.28,.07);
  ball(g, fur,0,.64,0,.63,.87,.51);
  ball(g, cream,0,.72,.25,.49,.69,.34);
  ball(head, fur,0,0,0,.77,.61,.6);
  ball(head, honey,0,-.16,.26,.71,.43,.4);
  eyes(head,.325,.07,.535,.096);
  for (const i of [-1,1]) {
    ball(head, fur,i*.62,.29,-.12,.21,.21,.15);
    ball(head, honey,i*.64,.32,-.024,.117);
    ball(head, cream,i*.16,-.14,.55,.26,.2,.16);
    for (let k=0;k<3;k++) {
      ball(head, ink,i*(.21+.056*k),-.125-.05*(k%2),.705,.016);
      ball(head, cream,i*.56,-.12-.09*k,.57,.32,.014,.014).rotation.z = i*(.2-k*.16);
    }
    ball(g,fur,i*.42,.62,.44,.19,.36,.19).rotation.z = i*-.65;
    ball(g,fur,i*.34,.03,.38,.22,.14,.34);
  }
  ball(head, ink,0,0,.7,.157,.102,.098);
  ball(head, ink,0,-.31,.58,.082,.06,.047);
  ball(g,fur,-.69,.02,-.28,.81,.17,.24).rotation.y = -.42;
  const toy = group(g,0,.54,.73);
  if (moment === 'otterB') {
    for (let j=0;j<3;j++) rock(toy,[wood,0x99afa7,cream][j],0,j*.21,0,.29-.05*j,.14,.22);
  } else {
    ball(toy,moment === 'otterA' ? gold : 0x709899,0,0,0,.27,.21,.22);
    if (moment === 'otterA') {
      ball(toy,leaf,.09,.25,0,.16,.065,.06).rotation.z=.6;
      ball(toy,wood,0,.22,0,.026,.09,.03);
    }
  }
  tick.push(t => {
    head.rotation.set(-.2+.06*Math.sin(t*2), .33*Math.sin(.85*t),.14*Math.cos(1.3*t));
    const toss=moment==='otterA'? Math.max(0,Math.sin(t*2.8)) : 0;
    toy.position.y = .54 + .06*Math.sin(2*t) + toss*.67;
    toy.position.x = .37*toss;
    toy.position.z = .73 + toss*.27;
    toy.rotation.z = -toss*1.1;
  });
}
function bird(g, tick, moment, pink) {
  const plumage = pink ? blush : white, wing = pink ? 0xf74876 : 0xbfcec9;
  const height = pink ? .86 : .48;
  const body = group(g,0,height,0);
  for (const i of [-1,1]) {
    const bent = pink && i === 1;
    post(g,pink ? 0xc23e58 : oak,i*.18,bent ? .57 : height/2,0,.042,bent ? .46 : height)
      .rotation.x = bent ? -1 : 0;
    ball(g,coral,i*.18,bent ? .43 : .03,bent ? .29 : .09,.13,.045,.22);
    ball(body,wing,i*.42,.11,-.08,.2,.34,.67).rotation.x = .23;
    ball(body,ink,i*.29,.2,-.55,.16,.18,.36).rotation.x = .33;
  }
  ball(body,plumage,0,.1,0,.5,.46,.8);
  for(let k=0;k<10;k++) {
    const u=k/9;
    ball(body,plumage,0,.32+u*(pink ? .97 : .71),.48-.19*Math.sin(u*3.9),pink ? .128 : .23);
  }
  const head=group(body,0,pink ? 1.34 : 1.06,.61);
  ball(head,plumage,0,0,0,.33,.33,.37);
  eyes(head,.224,.055,.244,.062);
  ball(head,pink ? cream : gold,0,-.048,pink ? .41 : .61,.188,.139,pink ? .24 : .53);
  ball(head,pink ? ink : coral,0,pink ? -.189 : -.15,pink ? .575 : .62,
    .148,pink ? .18 : .21,pink ? .125 : .47).rotation.x = pink ? -.34 : .1;
  if (moment === 'flamingoA' || moment === 'pelicanB') {
    for (let i=0;i<5;i++) ball(head,i===2 ? gold : cream,.18*Math.sin(i*1.4),.31,.14*Math.cos(i*1.4),.092);
  }
  if (moment === 'pelicanA') {
    ball(head,0x87cecb,0,.06,.73,.36,.106,.12);
    cone(head,foam,-.35,.07,.73,.14,.21).rotation.z=1.57;
  }
  tick.push(t=>{
    head.rotation.y=.44*Math.cos(t*1.1);
    body.rotation.x=.09+.09*Math.sin(t*2)+(moment==='flamingoB'?.32*Math.sin(t*3):0);
  });
}
function turtle(g,tick,moment) {
  ball(g,cream,0,.38,0,.83,.31,.99);
  ball(g,pine,0,.49,0,.86,.57,1);
  for(let i=0;i<7;i++) rock(g,i===6 ? lime : leaf,i===6 ? 0 : .49*Math.cos(i*1.047),
    i===6 ? 1 : .84,i===6 ? 0 : .55*Math.sin(i*1.047),.29,.137,.31);
  for (const i of [-1,1]) for(const j of [-1,1]) ball(g,leaf,.66*i,.16,.63*j,.32,.17,.24);
  const head=group(g,0,.57,.91);
  ball(head,leaf,0,0,0,.43,.38,.39);
  ball(head,lime,0,-.11,.09,.4,.25,.34);
  eyes(head,.253,.092,.28,.078);
  if(moment==='turtleA') ball(head,0xff9ea0,0,.42,0,.18,.13,.17);
  if(moment==='turtleB') ball(head,leaf,.3,-.086,.42,.38,.05,.17).rotation.z=.35;
  tick.push(t=>head.position.y=.57+.11*Math.sin(t*1.8));
}
function tree(g,x,z,h,c) {
  post(g,wood,x,.6*h,z,.095*h,1.25*h);
  ball(g,0x639244,x,.265,z,.68*h,.04,.58*h);
  for(let j=0;j<3;j++) rock(g,c,x+Math.sin(j*3.7)*.26*h,(1.2+j*.35)*h,z,.79*h-j*.09*h,.77*h,.66*h);
}
function reeds(g,x,z,h) {
  for(let i=-2;i<=2;i++) {
    const y = h*(.8+.22*Math.cos(i*7));
    cone(g,i%2 ? leaf : lime,x+i*.11,y/2,z,.095,y).rotation.z=-i*.24;
    if(i%2) ball(g,wood,x+i*.19,y,z,.058,.16,.058);
  }
}
function lodge(g,x,z,c) {
  box(g,cream,x,.93,z,2.2,1.4,1.62);
  box(g,wood,x,.79,z+.83,.47,1.13,.04);
  for(const i of [-1,1]) {
    box(g,pine,x+i*.67,.97,z+.825,.49,.51,.04);
    box(g,gold,x+i*.67,.97,z+.85,.044,.51,.04);
    box(g,c,x,1.85,z+i*.535,2.59,.175,1.32).rotation.x=i*.51;
    for(let k=-4;k<=4;k++) box(g,wood,x+k*.28,1.903,z+i*.54,.04,.074,1.33).rotation.x=i*.51;
  }
  post(g,wood,x+.88,2.58,z,.032,1.42);
  box(g,gold,x+1.25,3.01,z,.74,.4,.06);
}
function person(g,x,z,c,skin,hat) {
  ball(g,0x855332,x,.41,z,.245,.024,.17);
  for(const i of [-1,1]) post(g,ink,x+.082*i,.57,z,.062,.35);
  post(g,c,x,.86,z,.179,.353);
  ball(g,skin,x,1.21,z,.218);
  ball(g,ink,x,1.32,z-.05,.228,.17,.226);
  for(const i of [-1,1]) {
    ball(g,ink,x+i*.079,1.215,z+.204,.025);
    ball(g,skin,x+i*.189,.88,z+.042,.065,.167,.077);
  }
  if(hat) {
    post(g,gold,x,1.43,z,.28,.046);
    post(g,oak,x,1.5,z,.186,.123);
  }
}

export function build(s, focus, sunset) {
  const root = new T.Group(), tick = [], fixed=group(root);
  const rand=seeded('willows'+s.park), sky = forecast(s).weather;
  const water = sunset ? 0x5499ac : [0x36bcb5,0x51b8d0,0x348fab][s.park];
  box(fixed,water,0,-.25,0,60,.45,60);
  const both = !focus;
  const ids = both ? (s.phase === 'found' ? ['otter','flamingo'] : Object.keys(s.sites)) : [focus];
  const wide = ids.length > 1, deep = ids.length > 2;
  const land = sunset ? 0xe4ac52 : [0xa8d454,0x84cc7a,0xe1c66b][s.park];
  function island(x,z,a,b) {
    post(fixed,0x6bd3be,x,-.06,z,a+.36,.17,b+.36);
    post(fixed,0xffda8e,x,.05,z,a,.28,b);
    post(fixed,land,x,.17,z,a-.18,.19,b-.18);
  }
  for(let j=-3;j<=3;j++) {
    const z=-6+Math.cos(j*2)*.7-(deep?2.7:0), x=j*4;
    island(x,z,3.9,2.55);
    for(let a=0;a<4;a++) tree(fixed,x+rand()*3-1.5,z+rand()*2-1,1+rand(),[pine,0x388b53,leaf][a%3]);
    if(j===0 || (s.park===2 && j%2===0)) lodge(fixed,x,z+1.15,sunset?pine:coral);
  }
  for(const side of [-1,1]) {
    island(8*side,1,2.7,7);
    for(let j=-2;j<=2;j++) tree(fixed,side*(6.3+rand()),j*1.94,1.4+rand(),j%2?pine:leaf);
    island(side*4.5,7,3.6,2.6);
    reeds(fixed,side*3.4,4.6,1.02);
  }
  for (let i=0;i<110;i++) {
    const x=rand()*15-7.5,z=rand()*11-5;
    ball(fixed,i%3===0?foam:0x74dad0,x,.012,z,.07+rand()*.32,.012,.028);
    if(i%6===0) {
      post(fixed,leaf,x,.048,z,.22,.032,.17);
      if(i%12===0) rock(fixed,blush,x,.126,z,.1);
    }
  }
  for(let i=deep?-7:0;i<23;i++) {
    const z=i*.385-4.2;
    if(!wide && z>-.2) break;
    box(fixed,i%3===0?oak:0xe8ac66,0,.285,z,1.46,.24,.36);
    if(i%3===0) for(const side of [-1,1]) post(fixed,wood,.69*side,.27,z,.088,.82);
  }
  for(let i=0;i<Math.min(wide?5:3,Math.floor((s.logs.at(-1)?.visitors||0)/6));i++)
    person(fixed,i%2?.3:-.27,(deep?-5.82:-3.74)+i*.79,[coral,gold,pine][i%3],i%2?0x9d5634:0xffc395,false);
  if(wide) {
    person(fixed,.28,.44,pine,0xb76a40,true);
    // Moor the ferry at the tip of the boardwalk.
    const boat=group(root,0,.14,4.93);
    ball(boat,coral,0,0,0,1.75,.28,.57);
    ball(boat,cream,0,.101,0,1.67,.224,.523);
    ball(boat,oak,0,.154,0,1.45,.189,.398);
    for(const i of [-1,1]) box(boat,wood,i*.55,.35,0,.2,.058,.85);
    tick.push(t=>{boat.position.y=.14+.04*Math.sin(t*2);boat.rotation.z=.03*Math.sin(t*1.6);});
  }
  ids.forEach((id,index)=>{
    const x=wide ? (index%2?2.93:-2.93) : 0, z=deep ? (index<2?-1.94:2.04) : .77;
    const site=s.sites[id], size=deep?.72:wide?1:1.36;
    const a=wide?2.57:3.6,b=deep?1.91:wide?2.69:3.05;
    island(x,z,a,b);
    post(fixed,cream,x,.27,z+.29,a*.78,.04,b*.63);
    post(fixed,0x58d7ce,x,.3,z+.29,a*.72,.042,b*.59);
    const side=x>0?1:-1;
    if(!deep) tree(fixed,x+side*a*.69,z-b*.41,.95,0x60a340);
    reeds(fixed,x+side*a*.59,z+.74,.74);
    reeds(fixed,x-side*a*.61,z-.46,.51);
    for(let i=0;i<9;i++) {
      const u=(i+1)*Math.PI/10;
      rock(fixed,i%2?0xffedbc:0xb0af88,x+Math.cos(u)*a*.76,.36,z-b*.61*Math.sin(u),.26,.16+rand()*.16,.23);
      if(i%2) ball(fixed,coral,x+Math.cos(u)*a*.86,.48,z-b*.72*Math.sin(u),.104);
    }
    const gear=site?.gear||[];
    if(gear.includes('hide')) {
      const hut=group(root,x-side*a*.47,.27,z-b*.54,deep?.39:wide?.52:.69);
      lodge(hut,0,0,pine);
    }
    if(gear.includes('trail')) for(let j=-2;j<=2;j++) box(fixed,oak,x+j*.47,.33,z+b*.79,.42,.09,.41);
    if(gear.includes('lesson')) {
      box(fixed,wood,x+side*1.7,.75,z-.57,.88,.76,.11);
      box(fixed,pine,x+side*1.7,.76,z-.5,.74,.58,.06);
    }
    if(gear.includes('feed')) {
      for(const j of [-1,1]) box(fixed,gold,x-side*a*.72,.69,z+.48*j,.11,.89,.12);
      box(fixed,oak,x-side*a*.72,.71,z,.06,.56,.94);
    }
    if(s.keeper?.action==='trail' && id===s.focus) {
      // The field walk follows tracks in wet sand beside the pool.
      const mud=0x94532c, center=x-side*a*.61;
      ball(fixed,0xf4cc82,center,.377,z+.6,.41,.038,1.22);
      if(id==='otter'||id==='turtle') ball(fixed,oak,center,.42,z+.6,id==='otter'?.069:.022,.009,.95);
      for(let k=0;k<5;k++) {
        const dx=center+(k%2?-.17:.17), dz=z-.17+k*.34+(id==='pelican'?.023*k*k:0);
        ball(fixed,mud,dx,.43,dz,.078,.012,.081);
        for(let j=-1;j<=1;j++) ball(fixed,mud,dx+j*.068,.433,dz+.126-Math.abs(j)*.026,.028,.012,
          id==='flamingo'?.083:.034).rotation.y=j*.48;
      }
    }
    if(!wide) person(fixed,x+2.56,z-.42,pine,0xbd7854,true);
    const moment = s.logs.at(-1)?.focus===id && ['report','end'].includes(s.phase) ? s.logs.at(-1).sighting : '';
    const shy = site?.stress>=3;
    const actor=group(root,x,.36,z+.41,size*(shy?.82:1));
    actor.rotation.y=(wide?side:1)*(id==='flamingo'||id==='pelican'?-.87:-.22);
    if(id==='otter') otter(actor,tick,moment);
    else if(id==='turtle') turtle(actor,tick,moment);
    else bird(actor,tick,moment,id==='flamingo');
    const ripple=group(root,x,.345,z+.41);
    ring(ripple,foam,0,0,0,1,.8,1).rotation.x=Math.PI/2;
    ball(fixed,0x259489,x,.332,z+.44,size*.81,.014,size*.57);
    tick.push(t=>{
      actor.position.y=.355+.039*Math.sin(2*t+index);
      actor.rotation.z=.04*Math.sin(2*t);
      actor.position.x=x+.12*Math.sin(t*.74+index);
      ripple.scale.setScalar(size*(1.04+.12*Math.sin(t*2)));
    });
  });
  if(sky==='rain' && s.phase!=='found') {
    const rain=group(root);
    for(let i=0;i<72;i++) box(rain,foam,rand()*16-8,rand()*6,rand()*12-6,.014,.19,.014).rotation.z=-.21;
    tick.push(t=>rain.position.y=-(t*4%2));
  }
  batch(root);
  return { root, tick, deep, wide };
}

export function river(canvas) {
  const renderer=new T.WebGLRenderer({ canvas, antialias:true, alpha:false });
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-7,7,5,-5,.1,90);
  const sun=new T.DirectionalLight(0xfff1cd,2.1);
  sun.position.set(-6,12,5);
  scene.add(new T.HemisphereLight(0xfff9ec,0xffdec2,1.86),sun);
  const still=matchMedia('(prefers-reduced-motion: reduce)');
  let current, key, last=0;
  function resize() {
    if (!current) return;
    const w=canvas.clientWidth||360,h=canvas.clientHeight||210, ratio=w/h;
    renderer.setSize(w,h,false);
    const half=Math.max(current.deep?4.5:current.wide?3.53:3.06,(current.wide?5.95:4.1)/ratio);
    Object.assign(camera,{left:-half*ratio,right:half*ratio,top:half,bottom:-half});
    const z=current.deep?0:.54;
    camera.position.set(0,(current.deep?18:12)+1,16+z);
    camera.lookAt(0,1,z);
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  new ResizeObserver(resize).observe(canvas);
  renderer.setAnimationLoop(ms=>{
    if(!current || document.hidden || still.matches || ms-last<32) return;
    last=ms;
    for(const fn of current.tick) fn(ms*.001);
    renderer.render(scene,camera);
  });
  return (s,focus,sunset)=>{
    const next=JSON.stringify([s.park,s.week,s.sites,s.phase==='found',s.logs.length,focus,sunset]);
    if(next===key) return;
    if(current) {
      scene.remove(current.root);
      current.root.traverse(o=>{ if(o.isInstancedMesh) o.dispose(); });
    }
    key=next;
    sun.color.setHex(sunset ? 0xff9451 : 0xfff1cd);
    current=build(s,focus,sunset);
    scene.add(current.root);
    current.tick.forEach(fn=>fn(0));
    resize();
  };
}
