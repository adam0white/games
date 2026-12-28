// The live map uses the same world, camera bearing, controls and action
// receipts as the WebGL view. Coordinates are metres, with north at -z.
import { mulberry32 } from '../../kit/seed.js';
import { activeBuildings, clamp, distance, floorAt, geography, ground, hallAt,
  LIMIT, OFFSETS, PATHS, present, waterLevel, BRIDGE_LENGTH } from './valley.js';
import { atSea, seaFloor, tideLevel, seaMap, ISLANDS } from './tidewater.js';
import { plan } from './interior.js';
import { activeStations } from './vaults.js';
import { players, peaceful, hour } from './mechanics.js';
import { residentSpot, caravanAt } from './economy.js';
import { localCast } from './residents.js';
import { gone } from './absence.js';
import { carrierSpot, wayfarer } from './wayfarers.js';
import { seaPeople } from './story/straits.js';
import { signalPlace } from './signal-places.js';
import { hairs, skins } from './art/cloth.js';
import { paintedPortrait } from './ink-portrait.js';

const ink='#372f26',ivory='#fff2c3',rust='#a73d26',blue='#224e69',gold='#ffe68a',tau=2*Math.PI;
const islandList=Object.values(ISLANDS);
const shades={spring:[161,181,103],summer:[168,170,78],autumn:[187,142,77],winter:[208,219,209]};
const dots={iron:'#464451',stone:'#aaa795',herb:'#ffc3b2',grain:'#ebac31',fish:'#c6ede0'};
const hue=(x,z)=>Math.sin(x*3.84+z*1.57);
const tint=colour=>'#'+colour.toString(16).padStart(6,'0');
// A small patch of relief under the camera. Invalidate on changes of water
// or season. Keep the moving parts of the settlement off the cached paper.
function paper(w,p,r,sea){
  const canvas=document.createElement('canvas'),size=240;
  const x0=Math.floor(p.x)-r,z0=Math.floor(p.z)-r;
  const water=sea?tideLevel(w):waterLevel(w),grass=shades[w.season]||shades.spring;
  const noise=mulberry32(w.seed+31);
  canvas.width=canvas.height=size;
  const c=canvas.getContext('2d'),image=c.createImageData(size,size),pixels=image.data;
  const up=new Float32Array(size),submerged=new Uint8Array(size*size),u=2*r/size;
  for(let j=0;j<size;j++){
    let left;
    for(let i=0;i<size;i++){
      const x=x0+(i+.5)*u,z=z0+(j+.5)*u;
      const h=sea?seaFloor(w.seed,x,z):ground(x,z,w.seed);
      const pool=h<water,edge=Math.max(Math.abs(x),Math.abs(z))>LIMIT&&!sea;
      const band=Math.floor(h*1.3);
      const line=i&&j&&(band!==Math.floor(up[i]*1.3)||band!==Math.floor(left*1.3));
      const bank=h-water;
      const colour=pool?(bank<-.93?[52,114,128]:[93,155,155]):bank<.18?[215,195,137]:grass;
      const sun=!i||!j?0:clamp((left+up[i]-2*h)/u,-1.1,1);
      const shade=(noise()-.5)*13+sun*27+(line?-10:0)+(edge?-59:0)+hue(x*.18,z*.12)*6;
      const k=4*(i+j*size);
      submerged[i+j*size]=pool;
      for(let a=0;a<3;a++)pixels[k+a]=colour[a]+shade;
      pixels[k+3]=255;
      up[i]=left=h;
    }
  }
  c.putImageData(image,0,0);
  c.setTransform(1/u,0,0,1/u,-x0/u,-z0/u);
  c.lineCap=c.lineJoin='round';
  if(!sea){
    for(const [colour,width] of [['#95683d8f',3.08],['#d8b576',2.76],['#c79c60',1.71],['#dbba7f',1.53]]){
      c.strokeStyle=colour;c.lineWidth=width;
      for(const path of PATHS){
        c.beginPath();
        for(const q of path)c.lineTo(q.x,q.z);
        c.stroke();
      }
    }
    // Restore the water wherever a road crosses a ford.
    const drawn=c.getImageData(0,0,size,size);
    for(let i=0;i<pixels.length;i+=4){
      if(!submerged[i/4])continue;
      drawn.data[i]=pixels[i];drawn.data[i+1]=pixels[i+1];drawn.data[i+2]=pixels[i+2];
    }
    c.putImageData(drawn,0,0);
  }
  // Short strokes follow the water or break up a meadow. Mark only
  // background terrain, so an opening in a road stays legible at high zoom.
  for(let j=0;j<1300;j++){
    const x=noise()*size,z=noise()*size;
    const wet=submerged[Math.floor(z)*size+Math.floor(x)];
    c.strokeStyle=wet?'#d9f5e453':'#36552e30';c.lineWidth=u*.74;
    c.beginPath();c.moveTo(x*u+x0,z*u+z0);
    c.lineTo(x*u+x0+(wet?.82:.14),z*u+z0+(wet?0:-.16));c.stroke();
  }
  return {x0,z0,r,canvas,water,season:w.season,sea};
}
function indoor(c,w,p,site){
  const layout=plan(w.seed,site),x=OFFSETS[site],active=activeStations(w,p,site);
  c.save();c.translate(x,0);
  for(const border of [.13,0]){
    c.fillStyle=c.strokeStyle=border?ink:site==='inn'?'#c3935c':'#baaa8c';
    for(const q of layout.paths){
      c.lineWidth=2*(q.r+border);c.beginPath();
      c.moveTo(q.x,q.z);c.lineTo(q.x+q.dx,q.z+q.dz);c.stroke();
    }
    for(const q of layout.rooms){
      c.beginPath();
      if(q.round)c.arc(q.x,q.z,q.w+border,0,tau);
      else c.roundRect(q.x-q.w-border,q.z-q.d-border,2*(q.w+border),2*(q.d+border),.4);
      c.fill();
    }
  }
  for(const s of layout.solids){
    c.fillStyle='#64503d';c.strokeStyle=ink;c.lineWidth=.067;c.beginPath();
    if(s.r)c.arc(s.x,s.z,s.r,0,tau);
    else c.rect(s.x-s.w*.5,s.z-s.d*.5,s.w,s.d);
    c.fill();c.stroke();
  }
  for(const s of [...layout.stations,{...layout.exit,id:'exit'}]){
    if(s.kind==='enemy'&&peaceful(w))continue;
    c.fillStyle=s.id==='exit'?'#a2eeee':active[s.id]?'#998168':gold;
    c.strokeStyle=ink;c.lineWidth=.066;
    c.beginPath();c.arc(s.x,s.z,.38,0,tau);c.fill();c.stroke();
  }
  c.restore();
}
function footprint(c,w,b){
  c.save();c.translate(b.x,b.z);c.rotate(-b.angle||0);
  const bridge=b.kind==='bridge',pier=b.kind==='pier';
  const u=b.width*.5||b.radius||.64,v=b.depth*.5||b.radius||.64;
  c.lineWidth=.065;c.strokeStyle=ink;
  if(bridge||pier){
    if(pier)c.rotate(Math.PI/2);
    const a=pier?v:u,d=pier?u:v;
    for(let t=-a;t<a-.01;t+=.5){
      if(bridge&&!w.built.bridge&&Math.abs(t+.25)<=BRIDGE_LENGTH*.21)continue;
      c.fillStyle='#ad7647';c.fillRect(t,-d,.5,2*d);c.strokeRect(t,-d,.5,2*d);
    }
  }else if(b.kind==='field'){
    c.fillStyle='#aa703c';c.fillRect(-u,-v,u*2,v*2);
    for(let i=.27;i<u*2;i+=.55){c.fillStyle=w.season==='winter'?'#d1cdab':'#d7af48';c.fillRect(i-u,-v,.34,v*2);}
    c.strokeRect(-u,-v,u*2,v*2);
  }else if(b.kind==='cart'){
    for(const side of [-1,1]){
      c.fillStyle='#55392a';c.fillRect(side*u-.13,-v*.56,.26,v*1.1);
      c.fillRect(side*u*.58-.045,v,.09,1.41);
    }
    c.fillStyle='#b47746';c.fillRect(-u,-v,u*2,v*2);c.strokeRect(-u,-v,u*2,v*2);
    for(let t=-v+.24;t<v;t+=.24){c.beginPath();c.moveTo(-u,t);c.lineTo(u,t);c.stroke();}
    c.fillStyle=ivory;c.fillRect(-u*.97,-v*.86,1.94*u,v*1.51);c.strokeRect(-u*.97,-v*.86,1.94*u,v*1.51);
    c.fillStyle=rust;for(const j of [-.62,.33])c.fillRect(-u*.97,v*j,u*1.94,.12);
  }else if(b.kind==='campfire'){
    c.fillStyle='#6e4c36';c.beginPath();c.arc(0,0,.69,0,tau);c.fill();
  }else{
    const tent=b.kind==='tent',hut=u>1.5;
    c.fillStyle='#382f2460';c.fillRect(-u+.17,-v+.27,u*2,v*2);
    c.fillStyle=tent?'#d7ba80':hut?'#883a27':'#805330';
    c.fillRect(-u,-v,2*u,2*v);c.strokeRect(-u,-v,2*u,2*v);
    c.fillStyle=tent?'#eee0b6':hut?'#c5633c':'#b7814f';
    c.fillRect(-u,-v,2*u,v);
    c.beginPath();c.moveTo(-u,0);c.lineTo(u,0);c.stroke();
    if(tent||hut){
      c.strokeStyle=tent?blue:'#f0b2769c';c.lineWidth=.089;
      for(let i=-u+.26;i<u;i+=tent?u:.4){
        c.beginPath();c.moveTo(i,-v);c.lineTo(i,v);c.stroke();
      }
      c.fillStyle='#4c3225';c.fillRect(-.395,v-.23,.79,.35);
      c.fillStyle=ivory;c.fillRect(-.42,v+.12,.84,.12);
    }else{
      c.strokeRect(-u*.61,-v,u*1.22,2*v);
    }
  }
  c.restore();
}

export function atlas(canvas,gear){
  const c=canvas.getContext('2d',{alpha:false});
  if(!c)throw Error('No drawing surface');
  const portrait=paintedPortrait();
  let width=0,height=0,u=0,yScale=0,cos=0,sin=0,x0=0,z0=0,ox=0,oy=0,land,world;
  function project(x,y,z){
    if(!world)return {x:0,y:0,visible:false};
    const dx=x-x0,dz=z-z0;
    const a=ox+u*(dx*cos+dz*sin),b=oy+yScale*(dz*cos-dx*sin);
    const lift=y===null?0:Math.max(0,y-floorAt(world,x,z))*u*.61;
    return {x:a,y:b-lift,visible:a>=0&&a<width&&b-lift>0&&b-lift<height};
  }
  function oval(x,y,w,h,colour,edge=ink){
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
    c.fillStyle=colour;c.fill();
    if(edge){c.strokeStyle=edge;c.stroke();}
  }
  function shape(points,colour,edge=ink){
    c.beginPath();
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fillStyle=colour;c.fill();
    if(edge){c.strokeStyle=edge;c.stroke();}
  }
  function flame(x,y,size,clock){
    c.save();c.translate(x,y);c.scale(size,size);
    const f=.08*Math.sin(clock*.84);
    c.lineWidth=.044;oval(0,0,.6,.37,'#743a25');
    shape([-.31,0,-.52,-.66,-.16,-.49,.1+f,-1.19+f,.39,-.45,.49,-.65,.4,.05],'#ed6625','#af4824');
    oval(0,-.28,.19,.32,gold,null);c.restore();
  }
  function tree(n,season,hero){
    const at=project(n.x,null,n.z);
    const size=u*n.scale;
    c.save();c.translate(at.x,at.y);c.scale(size,size);c.lineWidth=.054;
    oval(.22,.03,.82,.35,'#2e342655',null);
    if(Math.abs(hero.x-at.x)<size&&at.y>hero.y&&at.y-hero.y<2.6*size)c.globalAlpha=.33;
    c.fillStyle='#593924';c.fillRect(-.112,-1.4,.224,1.5);
    const snow=season==='winter',fall=season==='autumn',leaf=snow?'#e4e7da':fall?'#b56023':'#456e42';
    if(n.variant%2){
      oval(.07,-1.33,.77,.86,leaf);
      oval(-.37,-1.68,.58,.59,leaf);
      oval(.28,-1.94,.63,.58,snow?'#fcf8e3':fall?'#e0972b':'#75964e');
      oval(.14,-2.12,.28,.15,'#fff8a845',null);
    }else for(let j=0;j<3;j++){
      const y=-j*.48-.47,r=.83-j*.153;
      shape([-r,y,0,y-1.28,r,y,0,y+.16],j===0?'#22473c':leaf);
      shape([-r,y,0,y-1.28,-.073,y,0,y+.16],'#ebefcc54',null);
    }
    c.restore();
  }
  function pawn(q,cloth,local,enemy,now){
    const at=project(q.x,null,q.z);
    const size=Math.max(u,10);
    c.save();c.translate(at.x,at.y);c.scale(size,size);c.lineWidth=.052;
    const f=q.speed?.063*Math.sin(now*.63):0;
    oval(.09,.03,.55,.239,'#312b2275',null);
    if(local||enemy){
      c.save();c.scale(1,.73);c.rotate((q.yaw||0)-Math.atan2(sin,cos));
      c.strokeStyle=local?ivory:rust;c.lineWidth=.074;c.beginPath();c.arc(0,0,.79,0,tau);c.stroke();
      shape([0,-2.44,-.215,-1.82,0,-1.97,.215,-1.82],local?gold:rust);
      if(q.block)shape([-.58,-.68,0,-.83,.58,-.68,0,-.99],blue);
      if(q.attack||q.motion==='swing'&&q.until>now){
        c.strokeStyle=enemy?'#ef6b36':'#fff0bd';c.lineWidth=.152;c.beginPath();c.arc(0,0,1.8,-2.5,-.65);c.stroke();
      }
      c.restore();
    }
    if(q.health===0)c.rotate(-1.33);
    if(q.mounted||q.aboard)c.translate(0,-.36);
    oval(-.141,-.137+f,.12,.176,'#52331f');oval(.141,-.137-f,.12,.176,'#52331f');
    shape([-.33,-.194,-.27,-.73,0,-.868,.27,-.73,.33,-.194,0,-.13],cloth);
    c.fillStyle=gold;c.fillRect(-.262,-.414,.524,.062);
    const face=q.look?tint(skins[q.look.skin]):'#d79d65';
    const hair=enemy?'#777778':q.look?tint(hairs[q.look.hair]):'#523725';
    oval(0,-.945+f*.46,.258,.28,face);
    shape([-.268,-.96,-.263,-1.13,-.14,-1.24,.12,-1.24,.282,-1.11,.282,-.98,.097,-1.038,-.074,-.96],hair);
    if(!local){
      oval(-.092,-.93,.022,.035,ink,null);oval(.092,-.93,.022,.035,ink,null);
    }
    if(q.aboard||q.mounted){
      c.strokeStyle=ivory;c.lineWidth=.035;
      c.beginPath();c.moveTo(-.36,-.41);c.lineTo(.36,-.41);c.stroke();
    }
    if(local){oval(0,-.542,.25,.245,blue,ivory);shape([0,-.68,.138,-.554,0,-.39,-.138,-.554],gold,null);}
    c.restore();
  }
  function creature(q,horse){
    const at=project(q.x,null,q.z),wool=q.kind==='sheep';
    const colour=horse?'#924729':wool?ivory:q.kind==='boar'?'#74422e':'#b88a57';
    c.save();c.translate(at.x,at.y);
    const scale=(horse?1.23:.81)*u;c.scale(scale,scale);c.lineWidth=.053;
    oval(0,0,.69,.25,'#392f295f',null);
    if(Math.sin((q.yaw||0)-Math.atan2(sin,cos))<0)c.scale(-1,1);
    for(const x of [-.38,.3])oval(x,-.256,.09,.27,'#744530');
    oval(0,-.524,.682,.314,colour);
    if(horse)shape([.22,-.679,.387,-1.25,.707,-1.19,.66,-.55],colour);
    const y=horse?-1.2:-.709;
    oval(.65,y,.275,.216,horse?colour:'#594535');
    shape([.492,y-.145,.49,y-.41,.631,y-.186],q.id==='a0'?blue:colour);
    oval(.723,y-.047,.041,.044,ivory,null);
    c.restore();
  }
  function ship(s,yaw){
    const at=project(s.x,null,s.z);
    c.save();c.translate(at.x,at.y);c.scale(u,yScale);c.rotate(s.yaw-yaw);c.lineWidth=.13;
    shape([0,-3.7,-1.23,-1.2,-1.18,1.9,-.8,3,.8,3,1.18,1.9,1.23,-1.2],'#8e542c');
    shape([0,-2.8,-.74,-1.04,-.75,1.8,.75,1.8,.74,-1.04],'#d3a26a');
    shape([-1.43,-1.5,1.43,-1.5,1.08,.24,-1.08,.24],ivory);
    c.restore();
  }
  function frame(w,p,opts){
    world=w;
    const dpr=Math.min(1.5,devicePixelRatio||1);
    width=canvas.clientWidth||1;height=canvas.clientHeight||1;
    const W=Math.round(width*dpr),H=Math.round(height*dpr);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    c.setTransform(dpr,0,0,dpr,0,0);c.lineJoin=c.lineCap='round';
    const sea=atSea(p.x),site=hallAt(p.x);
    const yaw=opts.yaw;cos=Math.cos(yaw);sin=Math.sin(yaw);
    x0=p.x;z0=p.z;ox=width*(opts.intro&&width>height?.722:.5);oy=height*.59;
    u=clamp(Math.min(height/12,width/12),17,72)*(opts.mode==='high'?.53:opts.mode==='eyes'?1.4:1)*
      (opts.focal||1)/opts.zoom*(sea&&p.aboard?.48:1);
    yScale=u*clamp(.64+opts.pitch*.36,.5,.99);
    const radius=Math.ceil(Math.hypot(width*.74/u,height*.7/yScale))+5;
    const clock=opts.reduced?0:w.tick;
    const hero=project(p.x,null,p.z);
    const within=q=>distance(p,q)<radius;
    const limit=site?'#433935':'#497c84';
    c.fillStyle=limit;c.fillRect(0,0,width,height);
    const field=sea?seaMap(w.seed):null;
    c.save();c.transform(u*cos,-yScale*sin,u*sin,yScale*cos,ox,oy);c.translate(-x0,-z0);
    if(site)indoor(c,w,p,site);
    else{
      if(!land||land.sea!==sea||land.season!==w.season||Math.abs(land.water-(sea?tideLevel(w):waterLevel(w)))>.14||
         x0-radius<land.x0||z0-radius<land.z0||x0+radius>land.x0+land.r*2||z0+radius>land.z0+land.r*2||
         land.r>radius*3)land=paper(w,p,radius+14,sea);
      c.drawImage(land.canvas,land.x0,land.z0,land.r*2,land.r*2);
      if(sea)for(const i of islandList)if(within(i.pier))footprint(c,w,{kind:'pier',...i.pier});
      for(const b of sea?field.buildings:activeBuildings(w))if(within(b)&&present(w,b))footprint(c,w,b);
    }
    c.restore();
    let profile;
    const sprites=[];
    const queue=(q,draw)=>{if(within(q))sprites.push([project(q.x,null,q.z).y,draw]);};
    const local=(q,who)=>{
      if(gone(w,who.id))return;
      if(who.id===opts.speaker)profile=who;
      queue(q,()=>pawn(q,who.color||'#9f592b',false,false,clock));
    };
    if(!site&&!sea){
      for(const n of geography(w.seed).near(p.x,p.z,radius)){
        if(w.regrow[n.key]>w.tick||!within(n))continue;
        if(n.kind==='wood')queue(n,()=>tree(n,w.season,hero));
        else{
          const at=project(n.x,null,n.z);c.lineWidth=1.5;
          oval(at.x,at.y,u*.325,u*.244,dots[n.kind]||gold);
          oval(at.x-u*.061,at.y-u*.087,u*.126,u*.06,ivory,null);
        }
      }
      for(const b of activeBuildings(w))if(b.kind==='campfire'&&within(b)){
        const at=project(b.x,null,b.z);flame(at.x,at.y,u,clock);
      }
      if(w.trial?.id==='ferry'){
        const t=w.trial;
        const waiting=t.need-t.saved-Object.values(t.carrying).reduce((s,n)=>s+n,0);
        for(const [x,z,count] of [[-14.42,-1.6,waiting],[-34.45,19.54,t.saved]]){
          for(let i=0;i<count;i++){
            const at=project(x+(i%5-2)*.51,null,z+Math.floor(i/5)*.47);
            c.lineWidth=1.6;oval(at.x,at.y,u*.244,u*.29,'#f8cf7c');
          }
        }
      }
      if(w.trial?.id==='relay')for(let i=0;i<=w.trial.step&&i<w.trial.route.length;i++){
        const q=signalPlace(w,w.trial.route[i]),at=project(q.x,null,q.z);
        flame(at.x,at.y,u,clock);
      }
      for(const n of localCast(p.story,w))local(residentSpot(w,n.id),n);
      for(const a of w.carriers)local(carrierSpot(w,a),wayfarer(w.seed,a.trade));
      for(const a of w.herds)queue(a,()=>creature(a,false));
      if(!w.caravan.arrived&&!gone(w,'drover')){
        const a=caravanAt(w);
        if(within(a)){
          c.save();c.transform(u*cos,-yScale*sin,u*sin,yScale*cos,ox,oy);c.translate(-x0,-z0);
          footprint(c,w,{...a,kind:'cart',width:1.6,depth:2.56});
          c.restore();
        }
      }
    }
    if(sea){
      for(const q of field.rocks)if(within(q)){
        const pt=project(q.x,null,q.z);
        oval(pt.x,pt.y,u*q.radius,yScale*q.radius,'#736959');
      }
      for(const n of field.trees)queue(n,()=>tree(n,w.season,hero));
      for(const n of seaPeople)local(ISLANDS[n.site].keeper,n);
      for(const s of Object.values(w.ships))if(within(s))ship(s,yaw);
    }
    for(const a of w.enemies)if(a.health>0&&!gone(w,a.id))queue(a,()=>pawn(a,rust,false,true,clock));
    for(const q of players(w)){
      if(q.id===p.id)continue;
      if(!q.mounted&&!site&&!sea)queue(q.horse,()=>creature(q.horse,true));
      queue(q,()=>{if(q.mounted)creature(q,true);pawn(q,q.look.color,false,false,clock);});
    }
    if(!p.mounted&&!site&&!sea)queue(p.horse,()=>creature(p.horse,true));
    sprites.sort((a,b)=>a[0]-b[0]);
    for(const [,draw] of sprites)draw();
    for(const f of w.fires)if(within(f)){
      const at=project(f.x,null,f.z);
      flame(at.x,at.y,u,clock);
    }
    if(!opts.portrait){
      if(p.mounted)creature(p,true);
      pawn(p,p.look.color,true,false,clock);
    }
    for(const s of w.shots){
      const at=project(s.x,null,s.z);
      oval(at.x,at.y-u*.52,4,4,s.hostile?'#ff8450':ivory);
    }
    const dim=hour(w)<5||hour(w)>19;
    c.fillStyle=opts.look==='ember'?'#cd632531':opts.look==='north'?'#294f8040':'#fbe4aa0c';
    c.fillRect(0,0,width,height);
    if(dim||w.weather==='storm'){
      c.fillStyle='#0e213657';c.fillRect(0,0,width,height);
    }
    const vignette=c.createRadialGradient(ox,oy,height*.16,ox,oy,Math.max(width*.7,height*.74));
    vignette.addColorStop(0,'#1a1f1000');vignette.addColorStop(1,'#121b23a2');
    c.fillStyle=vignette;c.fillRect(0,0,width,height);
    if(opts.portrait||profile){
      const small=width<=680&&width<=height;
      const close=profile?opts.talkFrame==='close':opts.detail;
      const size=small?height*(close?.53:.69):close?Math.min(height*1.06,width*1.22):Math.min(height*.89,width*1.24);
      const x=width*(small?.5:profile?.218:.765);
      const y=small?height*(close?.256:.337):close?height-size*.488:height*.451;
      c.fillStyle='#10212866';c.fillRect(0,0,width,height);
      portrait.draw(c,profile||gear(p),profile?0:opts.angle||0,close,x,y,size,opts.mood,p.story.ties?.[profile?.id]?.state);
    }
  }
  return {frame,project,atlas:true,dispose(){portrait.dispose();land=null;},reset(){}};
}
