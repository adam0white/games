// Static ink on the maritime chart. The coastline, depth bands, buildings
// and footpaths are observations of the same world used by the helm.
import { TIDE_X, TIDE_LIMIT, coastPoint, seaMap } from '../tidewater.js';
import { SOUNDINGS, soundings } from './depths.js';
import { fnv1a, mulberry32 } from '../../../kit/seed.js';

export const SIZE=960,FRAME=65,SCALE=(SIZE-2*FRAME)/(2*TIDE_LIMIT);
export const px=x=>SIZE/2+(x-TIDE_X)*SCALE,py=z=>SIZE/2+z*SCALE;
export const gold='#f2c87a',paper='#f4e1af',ink='#19393d',red='#a43d29',aqua='#92d6ce';
const TAU=Math.PI*2;
export function line(ctx,x,z,u,v){
  ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(u,v);ctx.stroke();
}
export function disc(ctx,x,z,r,fill,stroke,width=1){
  ctx.beginPath();ctx.arc(x,z,r,0,TAU);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
export function path(ctx,points){
  ctx.beginPath();
  for(let k=0;k<points.length;k++){
    const q=points[k];
    if(k)ctx.lineTo(px(q.x),py(q.z));else ctx.moveTo(px(q.x),py(q.z));
  }
}
function contours(canvas,ctx,seed,rng){
  const n=TIDE_LIMIT*2,m=canvas.ownerDocument.createElement('canvas');
  m.width=m.height=n;
  const g=m.getContext('2d',{alpha:false}),sheet=g.createImageData(n,n),data=sheet.data;
  const heights=soundings(seaMap(seed),seed),start=(SOUNDINGS-n)/2;
  const prev=new Float32Array(n).fill(-5.6);
  for(let k=0,p=0;k<n;k++){
    let side=-5.6;
    const row=(k+start)*SOUNDINGS+start;
    for(let j=0;j<n;j++){
      const h=heights[row+j]*.01;
      const above=prev[j],ridge=(side-h)*.67+(above-h)*.43;
      const rock=h>1.62&&Math.abs(ridge)>.574;
      let r=36,b=95,v=84;
      let tone=rng()*10-6;
      if(h>=0){
        r=rock?168:h<1.27?235:196;
        v=rock?146:h<1.27?213:186;
        b=rock?114:h<1.27?157:126;
        tone+=Math.min(42,Math.max(-63,ridge*77))+rng()*12;
        if(Math.floor(h/2.4)!==Math.floor(Math.min(side,above)/2.4))tone-=27;
        if(side<0||above<0)tone-=51;
      }else{
        const band=h>-.83?4:h>-2.06?3:h>-3.57?2:h>-5.45?1:0;
        r+=band*19;v+=band*23;b+=band*19;
        if(h>-1.17&&h<-.17)tone+=.47<rng()?31:18;
        if((h< -4.13)!==(side< -4.13)||(h< -4.13)!==(above< -4.13))tone-=9;
        if(side>=0||above>=0)tone+=48;
        tone+=.021*k;
      }
      data[p++]=r+tone;data[p++]=v+tone;data[p++]=b+tone;data[p++]=255;
      prev[j]=side=h;
    }
  }
  g.putImageData(sheet,0,0);
  ctx.drawImage(m,FRAME,FRAME,SIZE-2*FRAME,SIZE-2*FRAME);
}

function rose(ctx,x,z){
  ctx.save();ctx.translate(x,z);
  disc(ctx,0,0,36,'#2048539c',paper,1.6);
  disc(ctx,0,0,42,null,'#ffefcc80',.91);
  for(let j=0;j<8;j++){
    const r=j%2?28:49;
    ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(-8,0);ctx.lineTo(0,8);ctx.closePath();
    ctx.fillStyle=j===0?'#de6f53':paper;ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(8,0);ctx.lineTo(0,8);ctx.closePath();
    ctx.fillStyle=j===0?red:'#c89850';ctx.fill();
    ctx.rotate(Math.PI/4);
  }
  disc(ctx,0,0,5.2,ink,paper,1.4);
  ctx.font='bold 27px Georgia,serif';ctx.textAlign='center';ctx.fillStyle=paper;
  ctx.fillText('N',0,-52);
  ctx.restore();
}

function graticule(ctx,rng){
  const n=SIZE-FRAME;
  ctx.save();ctx.beginPath();ctx.rect(FRAME,FRAME,n-FRAME,n-FRAME);ctx.clip();
  ctx.strokeStyle='#f1deac25';ctx.lineWidth=1;
  for(let k=-200;k<=200;k+=50){
    const v=py(k);
    line(ctx,v,FRAME,v,n);line(ctx,FRAME,v,n,v);
  }
  for(let j=0;j<8;j++){
    const a=j*TAU/16;
    const x=1.36*SIZE*Math.cos(a),z=1.36*SIZE*Math.sin(a);
    ctx.strokeStyle='#f2d69a26';line(ctx,132-x,159-z,132+x,159+z);
  }
  for(let k=0;k<725;k++){
    const x=FRAME+rng()*(SIZE-2*FRAME),z=FRAME+rng()*(SIZE-2*FRAME);
    ctx.strokeStyle='#f9edbf32';ctx.lineWidth=.714+rng()*.941;
    line(ctx,x,z,x+2+11*rng(),z-.881);
  }
  ctx.restore();
  rose(ctx,132,159);
  const width=50*SCALE,x=(SIZE-width)/2;
  ctx.fillStyle=paper;ctx.font='bold 24px Georgia,serif';ctx.textAlign='center';
  ctx.fillText('50 m',SIZE*.5,846);
  for(let k=0;k<5;k++){
    ctx.fillStyle=k%2?ink:paper;
    ctx.fillRect(x+width*k/5,855,width/5,7);
  }
  ctx.lineWidth=1.43;ctx.strokeStyle=paper;ctx.strokeRect(x,855,width,7);
}

function frame(ctx){
  ctx.save();
  ctx.strokeStyle='#b38c53';ctx.lineWidth=2;
  ctx.strokeRect(10,10,SIZE-20,SIZE-20);
  ctx.strokeStyle='#dbc28d';ctx.lineWidth=1;
  ctx.strokeRect(16,16,SIZE-32,SIZE-32);
  ctx.strokeStyle=gold;ctx.lineWidth=2;
  ctx.strokeRect(FRAME,FRAME,SIZE-2*FRAME,SIZE-2*FRAME);
  for(let side=0;side<2;side++){
    ctx.fillStyle=gold;ctx.strokeStyle=gold;
    ctx.textAlign='center';ctx.font='bold 19px Georgia,serif';
    const sign=side?1:-1,edge=side?SIZE-FRAME:FRAME;
    for(let k=-225;k<=225;k+=25){
      const a=py(k);
      ctx.lineWidth=k%50?1.1:2.01;
      line(ctx,edge,a,edge+sign*(k%50?5:10),a);
      if(k%100===0)ctx.fillText(Math.abs(k).toString(),side?SIZE-38:38,a+6);
    }
    for(let k=0;k<3;k++)disc(ctx,edge+22*sign,side?SIZE-FRAME-8-k*8:FRAME+8+k*8,1.482,gold);
  }
  ctx.restore();
}

function seaRocks(ctx,map,rng){
  for(const r of map.rocks){
    const x=px(r.x),z=py(r.z),size=r.radius*SCALE;
    if(r.kind==='reef'||r.kind==='pillar'){
      disc(ctx,x,z,size+5,'#83b0a995','#b7d5c480',1.48);
      ctx.strokeStyle='#dfebd9a8';ctx.lineWidth=1.6;
      ctx.beginPath();ctx.arc(x,z,size+7,3.4,5.51);ctx.stroke();
    }
    if(r.y>1.34&&r.kind!=='cliff')continue;
    ctx.beginPath();
    for(let k=0;k<7;k++){
      const a=k*TAU/7,d=(.759+.326*rng())*size;
      ctx.lineTo(x+d*Math.sin(a),z+d*Math.cos(a));
    }
    ctx.closePath();ctx.fillStyle='#544f44';ctx.fill();
    ctx.strokeStyle='#302d28';ctx.lineWidth=1.23;ctx.stroke();
    ctx.strokeStyle='#d3b883';ctx.lineWidth=1.42;
    line(ctx,x-.68*size,z+.16*size,x+.29*size,z-.613*size);
  }
}

function settlements(ctx,map){
  for(const t of map.trees){
    const x=px(t.x),z=py(t.z);
    const high=t.kind==='pine'||t.kind==='cypress';
    if(high){
      ctx.beginPath();ctx.moveTo(x,z-6);ctx.lineTo(x-2.77,z+2);ctx.lineTo(x+2.77,z+2);
      ctx.fillStyle='#38644b';ctx.fill();
    }else disc(ctx,x,z-1.7,2.91,'#78874b','#576034',1);
  }
  for(const b of map.buildings)if(b.width){
    const w=b.width*SCALE,d=b.depth*SCALE;
    ctx.save();ctx.translate(px(b.x),py(b.z));ctx.rotate(-b.angle);
    ctx.fillStyle=b.kind==='pan'?'#a4b19e':'#8f5737';
    ctx.fillRect(-w/2,-d/2,w,d);
    ctx.strokeStyle='#5d492d';ctx.lineWidth=1.6;ctx.strokeRect(-w/2,-d/2,w,d);
    ctx.strokeStyle='#ddae6e';ctx.lineWidth=1.37;line(ctx,-w/2,0,w/2,0);
    ctx.restore();
  }
  ctx.lineJoin='round';
  for(const i of map.islands){
    path(ctx,i.trail);ctx.lineWidth=5;ctx.strokeStyle='#fff2be';ctx.stroke();
    ctx.setLineDash([5,4]);ctx.lineWidth=2.5;ctx.strokeStyle='#86522d';ctx.stroke();ctx.setLineDash([]);
    const a=coastPoint(i,0,i.rz-6);
    ctx.save();ctx.translate(px(a.x),py(a.z));ctx.rotate(-i.angle);
    ctx.fillStyle='#6d482b';ctx.fillRect(-5.24,0,10.48,16*SCALE);
    ctx.fillRect(-8.16,12.16*SCALE,16.32,3.84*SCALE);
    ctx.strokeStyle='#f4c582';ctx.lineWidth=2.6;
    line(ctx,0,1,0,14*SCALE);line(ctx,-6.7,14*SCALE,6.7,14*SCALE);
    ctx.restore();
  }
  for(const b of map.buoys)disc(ctx,px(b.x),py(b.z),3.9,b.port?'#b73f2d':'#19805f',paper,1.57);
}

export function chartPaper(canvas,seed){
  const map=seaMap(seed),rng=mulberry32(fnv1a(seed+'-soundings'));
  const base=canvas.ownerDocument.createElement('canvas');
  base.width=base.height=SIZE;
  const ctx=base.getContext('2d',{alpha:false});
  ctx.fillStyle='#153740';ctx.fillRect(0,0,SIZE,SIZE);
  contours(base,ctx,seed,rng);
  graticule(ctx,rng);
  seaRocks(ctx,map,rng);
  settlements(ctx,map);
  frame(ctx);
  return base;
}
