// The live map uses the same world, camera bearing, controls and action
// receipts as the WebGL view. Coordinates are metres, with north at -z.
import { mapDistance } from './camera-motion.js';
import { mulberry32 } from '../../kit/seed.js';
import { activeBuildings, cartLane, clamp, distance, floorAt, geography, ground, hallAt,
  LIMIT, OFFSETS, PATHS, present, waterLevel, bearing, scaffoldAt } from './valley.js';
import { atSea, seaFloor, tideLevel, seaMap, ISLANDS } from './tidewater.js';
import { plan } from './interior.js';
import { activeStations } from './vaults.js';
import { CART_PACE, players, hour } from './mechanics.js';
import { residentSpot, caravanAt } from './economy.js';
import { localCast } from './residents.js';
import { gone } from './absence.js';
import { fallen, presentFoe } from './aftermath.js';
import { wakeAt } from './attendance.js';
import { carrierSpot, wayfarer, workshopAsleep } from './wayfarers.js';
import { seaPeople } from './story/straits.js';
import { signalPlace } from './signal-places.js';
import { hairs, skins } from './art/cloth.js';
import { paintedPortrait } from './ink-portrait.js';
import { NEEDLE_CHIME } from './needle.js';
import { drawPass, surveyBell } from './atlas-pass.js';
import { spriteInk } from './atlas-animals.js';
import { boulder, boundary, footprint } from './atlas-sites.js';
import { jaySites, oakStage } from './nature-jays.js';

const ink='#372f26',ivory='#fff2c3',rust='#a73d26',blue='#224e69',gold='#ffe68a',tau=2*Math.PI;
const islandList=Object.values(ISLANDS);
const shades={spring:[161,181,103],summer:[168,170,78],autumn:[187,142,77],winter:[208,219,209]};
const dots={herb:'#ffc3b2',grain:'#ebac31',fish:'#c6ede0'};
const hue=(x,z)=>Math.sin(x*3.84+z*1.57);
const tint=colour=>'#'+colour.toString(16).padStart(6,'0');
// The ferry trial raises the river every tick. Cache the dry relief and
// recolour it without resampling the whole terrain on a change of depth.
function paper(w,p,r,sea){
  const canvas=document.createElement('canvas'),size=240;
  const x0=Math.floor(p.x)-r,z0=Math.floor(p.z)-r;
  const grass=shades[w.season]||shades.spring;
  const noise=mulberry32(w.seed+31);
  canvas.width=canvas.height=size;
  const c=canvas.getContext('2d'),image=c.createImageData(size,size),pixels=image.data;
  const heights=new Float32Array(size*size),tone=new Int8Array(size*size),u=2*r/size;
  for(let j=0;j<size;j++){
    let left;
    for(let i=0;i<size;i++){
      const x=x0+(i+.5)*u,z=z0+(j+.5)*u;
      const h=sea?seaFloor(w.seed,x,z):ground(x,z,w.seed);
      const index=i+j*size,up=heights[index-size];
      const edge=Math.max(Math.abs(x),Math.abs(z))>LIMIT&&!sea;
      const band=Math.floor(h*1.3);
      const line=i&&j&&(band!==Math.floor(up*1.3)||band!==Math.floor(left*1.3));
      const colour=h<.41?[224,198,138]:grass;
      const sun=!i||!j?0:clamp((left+up-2*h)/u,-1.1,1);
      const shade=(noise()-.5)*13+sun*27+(line?-10:0)+(edge?-59:0)+hue(x*.18,z*.12)*6;
      const k=4*index;
      tone[index]=shade;
      for(let a=0;a<3;a++)pixels[k+a]=colour[a]+shade;
      pixels[k+3]=255;
      heights[index]=left=h;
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
  }
  c.strokeStyle='#36552e30';c.lineWidth=u*.74;c.beginPath();
  for(let j=0;j<1300;j++){
    const x=x0+noise()*r*2,z=z0+noise()*r*2;
    c.moveTo(x,z);c.lineTo(x+.14,z-.16);
  }
  c.stroke();
  const dry=c.getImageData(0,0,size,size).data;
  const tile={x0,z0,r,canvas,season:w.season,sea,seed:w.seed,wet};
  // The river threshold is the one used in moveHero. On the islands,
  // seaWalkable stops walkers much closer to shore.
  const threshold=sea?.2:.84;
  function wet(level){
    tile.water=level;
    pixels.set(dry);
    for(let i=0;i<heights.length;i++){
      const depth=level-heights[i];
      if(depth<=0)continue;
      const deep=depth>threshold,t=tone[i]*.52;
      const light=t+(deep?Math.max(-7,13-(depth-threshold)*13):21*(1-depth/threshold));
      pixels[4*i]=(deep?28:101)+light;
      pixels[4*i+1]=(deep?82:175)+light;
      pixels[4*i+2]=(deep?110:161)+light;
    }
    c.putImageData(image,0,0);
    // Waves mean deep water. Rounded stones are visible through the
    // shallows. Anchor them to metres so they stay put across tile edges.
    const waves=tile.waves=[],stones=tile.stones=new Path2D();
    for(let j=Math.ceil(z0/2.11);j<(z0+2*r)/2.11;j++){
      for(let i=Math.ceil(x0/3.71);i<(x0+2*r)/3.71;i++){
        const x=i*3.71+Math.sin(j*32.7+i)*.88,z=j*2.11+Math.cos(i*5+j)*.41;
        const row=Math.floor((z-z0)/u)*size,col=Math.floor((x-x0)/u);
        if(col<0||col>=size)continue;
        const depth=level-heights[row+col];
        if(depth>threshold)waves.push(x,z);
        else if(depth>0){
          stones.moveTo(x+.218,z);stones.ellipse(x,z,.218,.109,0,0,tau);
          stones.moveTo(x+.404,z-.175);stones.ellipse(x+.303,z-.175,.101,.068,0,0,tau);
        }
      }
    }
    tile.bearing=null;
  }
  return tile;
}

// The water turns with the map. Keep wave crests horizontal, including
// on both east-west crossings where the view often turns through 90°.
function ripples(c,tile,yaw){
  if(!tile.waves.length)return;
  if(tile.bearing!==yaw){
    tile.bearing=yaw;
    const path=tile.crests=new Path2D(),s=Math.sin(yaw),t=Math.cos(yaw);
    for(let i=0;i<tile.waves.length;i+=2){
      const x=tile.waves[i]*t+tile.waves[i+1]*s,z=tile.waves[i+1]*t-tile.waves[i]*s;
      path.moveTo(x-.62,z);path.quadraticCurveTo(x-.28,z+.19,x,z-.074);
      path.quadraticCurveTo(x+.32,z+.19,x+.63,z);
      path.moveTo(x-.28,z+.23);path.quadraticCurveTo(x,z+.376,x+.22,z+.23);
    }
  }
  c.save();c.rotate(yaw);c.lineWidth=.063;c.strokeStyle='#d7fbf07e';c.stroke(tile.crests);c.restore();
}
function indoor(c,w,p,site){
  const layout=plan(w.seed,site),x=OFFSETS[site],active=activeStations(w,p,site);
  c.save();c.translate(x,0);
  for(const [border,colour] of [[.42,'#2d2725'],[.26,'#675846'],[.094,'#e2c48f'],[0,site==='inn'?'#c3935c':'#baaa8c']]){
    c.fillStyle=c.strokeStyle=colour;
    for(const q of layout.paths){
      c.lineWidth=2*(q.r+border);c.beginPath();
      c.moveTo(q.x,q.z);c.lineTo(q.x+q.dx,q.z+q.dz);c.stroke();
    }
    for(const q of layout.rooms){
      c.beginPath();
      if(q.round)c.arc(q.x,q.z,q.w+border,0,tau);
      else if(q.cut){
        for(const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const x=q.x+sx*(q.w+border),z=q.z+sz*(q.d+border);
          if(sx===sz){c.lineTo(x,z-sz*q.cut);c.lineTo(x-sx*q.cut,z);}
          else{c.lineTo(x-sx*q.cut,z);c.lineTo(x,z-sz*q.cut);}
        }
      }else c.rect(q.x-q.w-border,q.z-q.d-border,2*(q.w+border),2*(q.d+border));
      c.fill();
    }
  }
  for(const s of layout.solids){
    if(s.r){boulder(c,s.x,s.z,s.r,s.kind.startsWith('ore'));continue;}
    c.fillStyle='#64503d';c.strokeStyle=ink;c.lineWidth=.067;c.beginPath();
    c.rect(s.x-s.w*.5,s.z-s.d*.5,s.w,s.d);
    c.fill();c.stroke();
  }
  for(const s of [...layout.stations,{...layout.exit,id:'exit'}]){
    if(s.kind==='enemy')continue;
    c.fillStyle=s.id==='exit'?'#a2eeee':active[s.id]?'#998168':gold;
    c.strokeStyle=ink;c.lineWidth=.066;
    c.beginPath();c.arc(s.x,s.z,.38,0,tau);c.fill();c.stroke();
  }
  c.restore();
}
export function atlas(canvas,gear){
  const c=canvas.getContext('2d',{alpha:false});
  if(!c)throw Error('No drawing surface');
  const portrait=paintedPortrait();
  let playerBox,playerSize;
  let width=0,height=0,u=0,yScale=0,cos=0,sin=0,x0=0,z0=0,ox=0,oy=0,land,pass,world,range;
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
    oval(0,0,.244,.183,'#634328');
    c.fillStyle='#593924';c.fillRect(-.151,-1.4,.302,1.5);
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
  const {animal,armour}=spriteInk(c,shape,oval);
  function stance(q,local,now){
    c.save();c.scale(1,.73);c.rotate((q.yaw||0)-Math.atan2(sin,cos));
    c.strokeStyle=local?ivory:rust;c.lineWidth=.074;c.beginPath();c.arc(0,0,.79,0,tau);c.stroke();
    shape([0,-2.44,-.215,-1.82,0,-1.97,.215,-1.82],local?gold:rust);
    if(q.block)shape([-.58,-.68,0,-.83,.58,-.68,0,-.99],blue);
    if(q.attack||q.motion==='swing'&&q.until>now){
      c.strokeStyle=local?'#fff0bd':'#ef6b36';c.lineWidth=.152;c.beginPath();c.arc(0,0,1.8,-2.5,-.65);c.stroke();
    }
    c.restore();
  }
  function pawn(q,cloth,local,enemy,now,sleeping=false){
    const at=project(q.x,null,q.z);
    const size=local?playerSize:Math.max(u,10);
    c.save();c.translate(at.x,at.y);c.scale(size,size);c.lineWidth=.052;
    const f=q.speed?.063*Math.sin(now*.63):0;
    oval(.09,.03,.55,.239,'#312b2275',null);
    if(local||enemy&&q.health>0)stance(q,local,now);
    if(q.health===0)c.rotate(-1.33*(enemy?fallen(world,q,!now):1));
    const lift=q.mounted?.61:q.aboard?.36:0;
    if(lift)c.translate(0,-lift);
    // The pawn keeps a minimum size at wide zoom, unlike a world marker.
    // Reserve its actual head, shield and feet, including the saddle lift.
    if(local)playerBox={left:at.x-.46*size-2,right:at.x+.46*size+2,
      top:at.y-(1.32+lift)*size-2,bottom:at.y+.2*size+2};
    oval(-.141,-.137+f,.12,.176,'#52331f');oval(.141,-.137-f,.12,.176,'#52331f');
    shape([-.33,-.194,-.27,-.73,0,-.868,.27,-.73,.33,-.194,0,-.13],cloth);
    c.fillStyle=gold;c.fillRect(-.262,-.414,.524,.062);
    const face=q.look?tint(skins[q.look.skin]):'#d79d65';
    const hair=enemy?'#777778':q.look?tint(hairs[q.look.hair]):'#523725';
    oval(0,-.945+f*.46,.258,.28,face);
    shape([-.268,-.96,-.263,-1.13,-.14,-1.24,.12,-1.24,.282,-1.11,.282,-.98,.097,-1.038,-.074,-.96],hair);
    if(sleeping){
      c.strokeStyle=ink;c.lineWidth=.032;
      c.beginPath();c.moveTo(-.15,-.92);c.lineTo(-.055,-.92);c.moveTo(.055,-.92);c.lineTo(.15,-.92);c.stroke();
      const k=Math.max(10,size*.22)/size;
      c.translate(.19,-1.23);c.scale(k,k);
      c.beginPath();c.moveTo(0,-1);c.lineTo(.75,-1);c.lineTo(0,0);c.lineTo(.75,0);
      c.lineWidth=.39;c.stroke();c.strokeStyle=ivory;c.lineWidth=.19;c.stroke();
    }else if(!local){
      oval(-.092,-.93,.022,.035,ink,null);oval(.092,-.93,.022,.035,ink,null);
    }
    if(q.aboard||q.mounted){
      c.strokeStyle=ivory;c.lineWidth=.035;
      c.beginPath();c.moveTo(-.36,-.41);c.lineTo(.36,-.41);c.stroke();
    }
    if(local){oval(0,-.542,.25,.245,blue,ivory);shape([0,-.68,.138,-.554,0,-.39,-.138,-.554],gold,null);}
    if(q.work?.build){
      c.translate(.32,-.63);c.rotate(now?.7+.87*Math.sin(now*.31):.7);
      c.fillStyle='#e0ac71';c.fillRect(-.061,-.94,.12,.97);
      c.fillStyle=ink;c.fillRect(-.31,-1.02,.62,.32);
      c.fillStyle=ivory;c.fillRect(-.25,-.98,.5,.21);
    }
    if(enemy)armour(q.kind);
    c.restore();
  }
  function creature(q,now,kind=q.kind,scale=Math.max(u,10)){
    const at=project(q.x,null,q.z);
    c.save();c.translate(at.x,at.y);c.scale(scale,scale);
    oval(0,0,.69,.25,'#392f295f',null);
    if(kind==='wolf'&&q.health>0||kind==='boar'&&(q.motion==='warn'||q.motion==='charge'))stance(q,false,now);
    if(Math.sin((q.yaw||0)-Math.atan2(sin,cos))<0)c.scale(-1,1);
    animal(q,kind,world.day,now,kind==='wolf'?fallen(world,q,!now):0);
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
  function cart(w,q,yaw){
    c.save();c.transform(u*cos,-yScale*sin,u*sin,yScale*cos,ox,oy);c.translate(-x0,-z0);
    footprint(c,w,{...q,kind:'cart',width:1.6,depth:2.56,passable:true},yaw);
    c.restore();
  }
  function driver(q,clock){
    const ahead=d=>({x:q.x+d*Math.sin(q.angle),z:q.z+d*Math.cos(q.angle)});
    creature({...ahead(2.75),speed:q.speed,yaw:Math.PI-q.angle},clock,'horse');
    const seat=ahead(.63),at=project(seat.x,null,seat.z);
    pawn({...seat,aboard:true},'#96482a',false,false,clock);
    c.save();c.translate(at.x,at.y);c.scale(u,u);c.lineWidth=.041;
    oval(0,-1.56,.31,.17,'#9f562f');
    oval(0,-1.5,.394,.052,'#edb96e');
    c.restore();
  }
  function passenger(w,q,yaw,clock,local){
    const ride={...q,angle:Math.PI-q.yaw,speed:CART_PACE};
    cartLane(w,ride,ride.angle);
    cart(w,ride,yaw);driver(ride,clock);
    pawn({...q,x:ride.x-1.284*Math.sin(q.yaw),z:ride.z+1.284*Math.cos(q.yaw),mounted:true},q.look.color,local,false,clock);
  }
  function frame(w,p,opts){
    playerBox=null;
    world=w;
    const dpr=Math.min(1.5,devicePixelRatio||1);
    width=canvas.clientWidth||1;height=canvas.clientHeight||1;
    const W=Math.round(width*dpr),H=Math.round(height*dpr);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    c.setTransform(dpr,0,0,dpr,0,0);c.lineJoin=c.lineCap='round';
    const sea=atSea(p.x),site=hallAt(p.x);
    const yaw=opts.worksite?bearing(p,opts.worksite):opts.yaw;cos=Math.cos(yaw);sin=Math.sin(yaw);
    x0=p.x;z0=p.z;ox=width*(opts.intro&&width>height?.722:.5);
    // Leave room between the field goal and the interaction row on phones.
    oy=height>width&&!opts.intro?clamp(height-287,height*.495,height*.59):height*.59;
    range=mapDistance(range,opts);
    u=clamp(Math.min(height/12,width/12),17,72)*(opts.focal||1)/range*(sea&&p.aboard?.48:1);
    yScale=u*clamp(.64+opts.pitch*.36,.5,.99);
    if(opts.worksite){
      // Keep the plot between the quest and the interaction bar.
      oy=height*.62;
      u=Math.min(u,height*.29/Math.max(6,distance(p,opts.worksite)),width/11);
      yScale=u*.72;
    }
    const wagon=opts.wagon&&!opts.practice&&!w.caravan.arrived&&!gone(w,'drover')&&caravanAt(w);
    if(wagon){
      // The offer sits below the map in portrait and on the right in
      // landscape. Fit the team and rider in the remaining space even
      // when the offer wraps or the player zoomed in before speaking.
      const panel=canvas.ownerDocument?.querySelector('#panel[data-page=talk]')?.getBoundingClientRect();
      const below=panel?.width>width*.75;
      const wide=below?width:panel?.left||width,tall=below?panel.top:height;
      x0=wagon.x+.2*(p.x-wagon.x);z0=wagon.z+.2*(p.z-wagon.z);
      ox=wide*.5;oy=tall*.55;
      u=clamp(Math.min(wide/10.8,tall/9.8),12,88);yScale=u*.72;
    }
    // At close zoom on a short phone the goal can cover the rider's
    // head and shield. Fit the local symbol between goal and actions.
    // Preserve world scale and allow room for the bearing and the ring.
    playerSize=Math.max(u,10);
    const gap=opts.mapSpace;
    if(gap?.top&&gap.bottom>gap.top&&!opts.worksite&&!p.cart&&!p.aboard){
      const above=p.mounted?1.94:1.84,below=.62;
      playerSize=Math.min(playerSize,Math.max(10,(gap.bottom-gap.top)/(above+below)));
      oy=clamp(oy,gap.top+above*playerSize,gap.bottom-below*playerSize);
    }
    const radius=wagon?Math.ceil(Math.hypot(Math.max(ox,width-ox)/u,Math.max(oy,height-oy)/yScale))+10:
      Math.ceil(Math.hypot(width*.74/u,height*.7/yScale))+5;
    const clock=opts.reduced?0:w.tick;
    // Practice moves the rider and horse while the market clock stands still.
    const motionTick=opts.reduced?0:opts.motionTick??clock;
    const hero=project(p.x,null,p.z);
    const within=q=>distance(p,q)<radius;
    const visible=(q,r)=>{
      const dx=q.x-x0,dz=q.z-z0;
      const x=ox+u*(dx*cos+dz*sin),y=oy+yScale*(dz*cos-dx*sin);
      return x>=-r*u&&x<=width+r*u&&y>=-r*u&&y<=height+r*u;
    };
    const limit=site?'#433935':'#497c84';
    c.fillStyle=limit;c.fillRect(0,0,width,height);
    const field=sea?seaMap(w.seed):null;
    c.save();c.transform(u*cos,-yScale*sin,u*sin,yScale*cos,ox,oy);c.translate(-x0,-z0);
    if(site)indoor(c,w,p,site);
    else{
      if(!land||land.sea!==sea||land.seed!==w.seed||land.season!==w.season||
         x0-radius<land.x0||z0-radius<land.z0||x0+radius>land.x0+land.r*2||z0+radius>land.z0+land.r*2||
         land.r>radius*3)land=paper(w,p,radius+14,sea);
      const level=sea?tideLevel(w):waterLevel(w);
      if(land.water==null||Math.abs(land.water-level)>(sea?.025:0))land.wet(level);
      c.drawImage(land.canvas,land.x0,land.z0,land.r*2,land.r*2);
      ripples(c,land,yaw);
      c.fillStyle='#dfebc4b0';c.fill(land.stones);
      c.lineWidth=.036;c.strokeStyle='#37797687';c.stroke(land.stones);
      if(!sea){
        const a=Math.max(ox,width-ox)/u,b=oy/yScale;
        pass=drawPass(c,p,Math.abs(cos*a)+Math.abs(sin*b),Math.abs(sin*a)+Math.abs(cos*b),pass);
      }
      boundary(c,p,radius,sea);
      if(sea){
        for(const i of islandList)if(within(i.pier))footprint(c,w,{kind:'pier',...i.pier},yaw);
        for(const q of field.posts)if(within(q)){
          if(q.width){
            c.save();c.translate(q.x,q.z);c.rotate(-Math.atan2(q.s,q.c));
            c.fillStyle=ink;c.fillRect(-q.width/2,-q.depth/2,q.width,q.depth);c.restore();
          }else boulder(c,q.x,q.z,q.radius);
        }
      }
      for(const b of sea?field.buildings:activeBuildings(w)){
        if(!within(b))continue;
        const frame=scaffoldAt(w,b);
        if(!frame&&!present(w,b))continue;
        const reach=b.kind==='bridge'?11:b.radius||Math.hypot(b.width,b.depth)*.5+2;
        if(visible(b,reach))footprint(c,w,b,yaw,frame);
      }
    }
    c.restore();
    let profile,speakerAsleep=false;
    const sprites=[];
    const queue=(q,draw)=>{if(within(q)&&visible(q,6))sprites.push([project(q.x,null,q.z).y,draw]);};
    const local=(q,who)=>{
      if(gone(w,who.id)||(who.id!==opts.speaker&&!within(q)))return;
      const sleeping=who.trade?!q.speed&&workshopAsleep(w,who.trade):!!wakeAt(w,who.id);
      if(who.id===opts.speaker){profile=who;speakerAsleep=sleeping;}
      queue(q,()=>pawn(q,who.color||'#9f592b',false,false,clock,sleeping));
    };
    if(!site&&!sea){
      if(within(NEEDLE_CHIME))surveyBell(c,shape,oval,project(NEEDLE_CHIME.x,null,NEEDLE_CHIME.z),u,
        w.bellAt>=0&&!opts.reduced?w.tick-w.bellAt:-1);
      for(const grove of jaySites()){
        queue(grove,()=>tree({...grove,scale:2,variant:1},w.season,hero));
        for(const [i,q] of grove.plots.entries())if(within(q)){
          const at=project(q.x,null,q.z);
          const stage=oakStage(w,w.orchard?.[grove.id]?.beds[i]);
          c.lineWidth=.087*u;oval(at.x,at.y,.334*u,.334*yScale,'#5d3927','#c8b194');
          if(stage==='trees'||stage==='saplings')
            queue(q,()=>tree({...q,scale:stage==='trees'?1.4:.61,variant:1},w.season,hero));
        }
      }
      for(const n of geography(w.seed).near(p.x,p.z,radius)){
        if(w.regrow[n.key]>w.tick||!visible(n,n.kind==='wood'?4:.8))continue;
        if(n.kind==='wood')queue(n,()=>tree(n,w.season,hero));
        else if(n.kind==='stone'||n.kind==='iron'){
          const at=project(n.x,null,n.z);
          c.save();c.translate(at.x,at.y);c.scale(u,yScale);
          boulder(c,0,0,.58*n.scale,n.kind==='iron');c.restore();
        }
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
      for(const a of w.herds)queue(a,()=>creature(a,clock));
      if(!wagon&&!opts.practice&&!w.caravan.arrived&&!gone(w,'drover')){
        const a=caravanAt(w);
        if(within(a))cart(w,a,yaw);
      }
    }
    if(sea){
      for(const q of field.rocks)if(within(q)&&visible(q,q.radius)){
        const pt=project(q.x,null,q.z);
        c.save();c.translate(pt.x,pt.y);c.scale(u,yScale);boulder(c,0,0,q.radius);c.restore();
      }
      for(const n of field.trees)queue(n,()=>tree(n,w.season,hero));
      for(const n of seaPeople)local(ISLANDS[n.site].keeper,n);
      for(const s of Object.values(w.ships))if(within(s))ship(s,yaw);
    }
    for(const a of w.enemies)if(presentFoe(w,a))
      queue(a,()=>a.kind==='wolf'?creature(a,clock):pawn(a,rust,false,true,clock));
    for(const q of players(w)){
      if(q.id===p.id)continue;
      if(q.motion==='cart'){queue(q,()=>passenger(w,q,yaw,clock,false));continue;}
      if(!q.mounted&&!site&&!sea)queue(q.horse,()=>creature(q.horse,clock,'horse'));
      queue(q,()=>{if(q.mounted)creature(q,clock,'horse');pawn(q,q.look.color,false,false,clock);});
    }
    if(!p.cart&&!p.mounted&&!site&&!sea)queue(p.horse,()=>creature(p.horse,motionTick,'horse'));
    sprites.sort((a,b)=>a[0]-b[0]);
    for(const [,draw] of sprites)draw();
    for(const f of w.fires)if(within(f)){
      const at=project(f.x,null,f.z);
      flame(at.x,at.y,u,clock);
    }
    if(p.cart)passenger(w,p,yaw,motionTick,true);
    else if(!opts.portrait){
      if(p.mounted)creature(p,motionTick,'horse',playerSize);
      pawn(p,p.look.color,true,false,motionTick);
    }
    if(wagon){cart(w,wagon,yaw);driver(wagon,clock);}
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
      const close=profile?Number(opts.talkFrame==='close'):opts.detailMix??Number(!!opts.detail);
      const blend=(a,b)=>a+(b-a)*close;
      const size=small?height*blend(.69,.53):blend(Math.min(height*.89,width*1.24),Math.min(height*1.06,width*1.22));
      const x=width*(small?.5:profile?.218:.765);
      const y=small?height*blend(.337,.256):blend(height*.451,height-size*.488);
      c.fillStyle='#10212866';c.fillRect(0,0,width,height);
      portrait.draw(c,profile||gear(p),profile?0:opts.angle||0,close,x,y,size,opts.mood,p.story.ties?.[profile?.id]?.state,speakerAsleep);
    }
  }
  return {frame,project,playerBox:()=>playerBox,atlas:true,dispose(){portrait.dispose();land=pass=null;},reset(){}};
}
