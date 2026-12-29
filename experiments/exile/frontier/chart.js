// Alder Valley is measured in metres. It uses the same north, bends and
// crossings as the walker. Never stretch this square to fit its parent.
import { LIMIT, PATHS, PLACES, clamp, ground, bank, geography, bearing, distance } from './valley.js';
import { NEEDLE_ROUTE, NEEDLE_BELL } from './needle.js';
import { mulberry32 } from '../../kit/seed.js';
import { players } from './mechanics.js';
import { carrierSpot, marker } from './wayfarers.js';
import { gone } from './absence.js';
import { caravanAt } from './economy.js';

export const NEEDLE_GATE={...NEEDLE_BELL,id:'survey',name:'Needle Gate'};
const paperInk='#c8c5a4',boundary='#294455';
const water=[21,87,107],land=[39,66,68],high=[90,105,98];
const green='#8cbd9b',textInk='#f1e7cc',halo='#102831';
const roadLight='#ddbd77',roadDark='#172327',track='#ffd37d',waterRoute='#ff937f';
const jewel='#64ddc1',accent='#09202a',box='#172832',label='#ffedbf';
const EDGE=192,side=EDGE*2,density=3;
const coord=n=>n+EDGE;
let lastKey=-1,paper;

// Draw relief once. For each contour cell use the actual slope and elevation.
function drawBase(seed){
  lastKey=seed;
  const rng=mulberry32(seed+7);
  paper=document.createElement('canvas');
  paper.width=paper.height=side*density;
  const c=paper.getContext('2d',{alpha:false}),base=document.createElement('canvas');
  base.width=base.height=side;
  const g=base.getContext('2d'),dots=g.createImageData(side,side),prev=new Float32Array(side);
  for(let j=0;j<side;j++){
    let left=0;
    for(let i=0;i<side;i++){
      const x=i-EDGE,z=j-EDGE,h=ground(x,z,seed),edge=bank(x,z,seed);
      const shade=clamp((left-h)*.3+(prev[i]-h)*.19,-.34,.34);
      const rim=Math.max(Math.abs(x),Math.abs(z))>LIMIT;
      const line=Math.floor(h/4)!==Math.floor(left/4)||Math.floor(h/4)!==Math.floor(prev[i]/4);
      const altitude=clamp((h-4)/28,0,1);
      const tone=1+(rng()-.5)*.092+(edge<0?(edge>-.9?.32:0):shade-(line?.14:0))-(rim?.14:0);
      const at=4*(j*side+i);
      for(let k=0;k<3;k++){
        const value=edge<0?water[k]:land[k]+(high[k]-land[k])*altitude;
        dots.data[at+k]=tone*value;
      }
      dots.data[at+3]=255;
      left=h;prev[i]=h;
    }
  }
  g.putImageData(dots,0,0);c.scale(density,density);
  c.drawImage(base,0,0);
  c.fillStyle=green;
  for(const tree of geography(seed).nodes){
    if(tree.kind!=='wood')continue;
    const x=coord(tree.x),y=coord(tree.z),size=1.1+rng()*1.2;
    c.globalAlpha=.26+rng()*.33;
    c.beginPath();c.moveTo(x-size,y+.7);c.lineTo(x,y-size*2);c.lineTo(x+size,y+.7);c.fill();
    c.fillRect(x-.43,y,.86,1.9);
  }
  c.globalAlpha=1;c.lineJoin='round';
  for(const path of PATHS){
    line(c,path,roadDark,2.8);line(c,path,roadLight,1.48);
  }
  c.strokeStyle=paperInk;c.globalAlpha=.81;c.lineWidth=.75;
  c.strokeRect(4,4,side-8,side-8);c.lineWidth=.32;
  c.strokeRect(6,6,side-12,side-12);
  c.strokeStyle=boundary;
  for(let x=16;x<=side-16;x+=32){
    c.beginPath();c.moveTo(x,6);c.lineTo(x,9);c.moveTo(x,side-6);c.lineTo(x,side-9);
    c.moveTo(6,x);c.lineTo(9,x);c.moveTo(side-6,x);c.lineTo(side-9,x);c.stroke();
  }
  c.globalAlpha=1;
  c.textAlign='center';c.font='bold 13px Georgia';c.fillStyle=paperInk;c.fillText('N',side-31,24);
  c.save();c.translate(side-31,42);
  c.strokeStyle=paperInk;c.lineWidth=1;
  c.beginPath();c.arc(0,0,9,0,2*Math.PI);c.stroke();
  for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(0,-14);c.lineTo(-3,0);c.lineTo(0,2);c.fill();
    c.beginPath();c.moveTo(0,-14);c.lineTo(3,0);c.lineTo(0,2);c.stroke();c.rotate(Math.PI/2);
  }
  c.restore();
  // A fixed 50 m scale. Never stretches independently of the projection.
  c.strokeStyle=textInk;c.lineWidth=1.6;c.beginPath();
  c.moveTo(18,side-24);c.lineTo(18,side-19);c.lineTo(68,side-19);c.lineTo(68,side-24);
  c.moveTo(43,side-19);c.lineTo(43,side-22);c.stroke();
  c.fillStyle=textInk;c.font='600 10.5px system-ui';c.fillText('50 m',43,side-25);
}

function line(c,points,color,width){
  c.beginPath();for(const [i,q] of points.entries())c[i?'lineTo':'moveTo'](coord(q.x),coord(q.z));
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function circle(c,x,y,r,fill,edge,width=1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke();}
}
// Each shape is the corresponding landmark a traveller can see on approach.
const marks={
  camp:'M-7 5h14L0-6zm5 0L0 1l2 4M-2-7l2 2 2-2',
  crossing:'M-7 4h14m-14-5h14m-12-3v7m10-7v7m-7-4v3m4-3v3',
  fort:'M-6-5v10H6V-5H3v3H1v-3h-2v3h-2v-3Zm5 10V2q1-2 2 0v3',
  mill:'M0-6V6M-6 0H6M-5-5 5 5M-5 5 5-5M-6 0A6 6 0 1 0 6 0 6 6 0 1 0-6 0',
  mine:'M-6 6 4-5M-3-6Q4-6 6 3M-6 0l6 6',
  keep:'M-6-3V6H6v-9l-2-2-2 2v2h-4v-2l-2-2zM-1 6V3q1-2 2 0v3M0-1v-6l3 1-3 1',
  hill:'M-7 5 0-5l7 10ZM-3 0l3 2 3-2',
  marsh:'M-7 4q3-2 7 0t7 0M0 3v-8M-3 2l-2-6m8 6 2-6',
  summit:'M-7 5 0-6 7 5Zm4-6L0 1l3-2',
  woods:'M-5 4 0-6l5 10h-10M0 4v2',
  ruins:'M-4 5v-9l3 1v-3h5V5Zm4-8v3M-6 5H6',
  harbour:'M0-2v-4a2 2 0 1 0 .1 0V6M-4-2h8M-6 1q1 5 6 5t6-5',
  hollow:'M-6-5l4 3h4l4-3v6L0 6-6 1Zm3 5 1 1m4 0 1-1',
  survey:'M-6 4H6Q4 2 4-1a4 4 0 0 0-8 0Q-4 2-6 4ZM0-5v-2M-1 6h2',
  falls:'M-6-4Q-1-4-1 1v3M0-4q4 0 4 4M-6 4q3-2 6 0t6 0',
};
// The bend between the ferry and camp is short. Keep their names on
// opposite sides of the river. Desktops have space for the full name.
const labels={
  camp:['Greywood',-15,-3,'right'],crossing:['Ferry',15,1,'left'],mill:['Mill',0,-20],
  mine:['Mine',0,-21],fort:['Fort',16,4,'left'],keep:['Keep',0,-21],hill:['Hill',0,22],
  marsh:['Marsh',0,22],summit:['Greyspine',-14,-6,'right'],survey:['Needle Gate',14,-8,'left'],woods:['Darkwood',0,-20],
  ruins:['Eastwatch',0,21],harbour:['Quay',0,21],hollow:['Fox Hollow',-1,-19],falls:['King’s Ford',-14,-10,'right'],
};
function landmark(c,s,m,goal,size,small){
  const x=coord(s.x),y=coord(s.z),sel=m.selected===s.id,pin=s.id===goal?.site;
  const [short,dx,dy,align='center']=m.inset?[labels[s.id][0],0,s.z<m.inset.z?-23:23]:labels[s.id];
  const text=s.id==='marsh'&&m.bell?'Marsh Bell':small?short:s.name;
  const value=m.values[s.id];
  const active=sel||pin;
  const ink=sel?accent:m.trade&&value?label:textInk;
  const island=sel?jewel:m.trade&&value?box:halo;
  const r=value?clamp(size*.94,10,14):9;
  if(active)circle(c,x,y,r+2.45,halo,jewel,1.34);
  if(value){
    const half=Math.max(r,value.length*size*.34+2);
    c.beginPath();c.roundRect(x-half,y-r,2*half,2*r,7);
    c.fillStyle=island;c.fill();c.lineWidth=1.35;c.strokeStyle=active?jewel:halo;c.stroke();
    c.textAlign='center';c.font='bold '+size+'px system-ui';c.fillStyle=ink;c.fillText(value,x,y+.35);
  }else{
    circle(c,x,y,r,island,sel?halo:box,1.2);
    c.save();c.translate(x,y);c.lineWidth=1.45;c.strokeStyle=ink;c.stroke(new Path2D(marks[s.id]));c.restore();
  }
  c.textAlign=align;
  c.font=(active?'bold ':'600 ')+size+'px system-ui';
  const tw=c.measureText(text).width,margin=8;
  const left=m.inset?coord(m.inset.x)-m.inset.span/2:0;
  const right=m.inset?left+m.inset.span:side;
  const l=align==='left'?0:align==='right'?tw:tw/2;
  const extra=align==='left'?r-7:align==='right'?7-r:0;
  const tx=clamp(x+dx+extra,left+margin+l,right-margin-tw+l),ty=y+dy;
  c.lineWidth=3;c.strokeStyle=halo;c.strokeText(text,tx,ty);c.fillStyle=textInk;c.fillText(text,tx,ty);
  return {x,y,id:s.id,left:tx-l,right:tx-l+tw,ty};
}

function moving(c,w,p,mark,m){
  const {trade}=m;
  // Only the two village stalls are interactive on the practice inset.
  if(!trade&&!m.inset){
    for(const carrier of w.carriers){
      if(gone(w,marker(carrier.trade)))continue;
      const q=carrierSpot(w,carrier),r=carrier.trade===mark?.carrier?5:3;
      c.save();c.translate(coord(q.x),coord(q.z));c.rotate(Math.PI/4);
      c.strokeStyle='#fff1c3';c.lineWidth=1;c.fillStyle='#225946';
      c.fillRect(-r,-r,r*2,r*2);c.strokeRect(-r,-r,r*2,r*2);c.restore();
    }
    if(!w.caravan.arrived&&!gone(w,'drover')){
      const wagon=caravanAt(w);
      circle(c,coord(wagon.x),coord(wagon.z),3.65,'#972f30','#fff5d1');
    }
  }
  const here=players(w);
  for(const q of [...here.filter(q=>q.id!==p.id),p]){
    if(Math.abs(q.x)>EDGE||Math.abs(q.z)>EDGE)continue;
    // When standing in a market, outline the stall instead of hiding its price.
    if(trade&&m.here&&distance(q,PLACES[m.here])<14){
      if(q===p){
        c.beginPath();c.arc(coord(PLACES[m.here].x),coord(PLACES[m.here].z),16,0,Math.PI*2);
        c.lineWidth=2;c.strokeStyle='#45bce9';c.stroke();
      }
      continue;
    }
    c.save();c.translate(coord(q.x),coord(q.z));c.rotate(q.yaw);c.lineJoin='round';
    c.fillStyle=q===p?'#1382aa':'#aa4437';c.strokeStyle='#fff8db';c.lineWidth=1.5;
    c.beginPath();c.moveTo(0,-9);c.lineTo(-5,5);c.lineTo(0,3);c.lineTo(5,5);c.closePath();c.fill();c.stroke();c.restore();
  }
}
export function atlas(canvas,w,p,mark,m,choose){
  if(!canvas)return;
  if(lastKey!==w.seed||!paper)drawBase(w.seed);
  canvas.width=canvas.height=side*density;
  const c=canvas.getContext('2d',{alpha:false});
  // For a local route the drawing and the tap targets must use the same
  // square in world metres. Keep the normal full-valley projection exact.
  const {x=0,z=0,span=side}=m.inset||{},left=coord(x)-span/2,top=coord(z)-span/2;
  const scale=canvas.width/span;
  c.drawImage(paper,left*density,top*density,span*density,span*density,0,0,canvas.width,canvas.height);
  c.scale(scale,scale);c.translate(-left,-top);
  c.textAlign='center';c.lineJoin=c.lineCap='round';
  c.textBaseline='middle';
  const gate=!m.trade&&!m.inset;
  if(gate)line(c,NEEDLE_ROUTE,w.bellAt<0?paperInk:track,1.2);
  const route=m.route;
  if(route){
    line(c,route.points,halo,4.7);c.setLineDash([6,3.8]);
    line(c,route.points,route.water?.swim?waterRoute:track,2.45);c.setLineDash([]);
  }
  const css=canvas.getBoundingClientRect().width||420;
  const font=clamp(11*span/css,m.inset?7:10.7,15);
  const hit=m.sites.map(q=>landmark(c,q,m,mark,font,css<(m.inset?210:454)));
  if(gate)hit.push(landmark(c,NEEDLE_GATE,m,mark,font,false));
  moving(c,w,p,mark,m);
  canvas.onclick=e=>{
    const b=canvas.getBoundingClientRect(),x=left+(e.clientX-b.left)*span/b.width,y=top+(e.clientY-b.top)*span/b.height;
    const near=hit.map(q=>({id:q.id,d:Math.min(Math.hypot(q.x-x,q.y-y),Math.hypot(clamp(x,q.left,q.right)-x,q.ty-y)+6)}))
      .sort((a,b)=>a.d-b.d)[0];
    if(near&&near.d<=Math.max(14,22*span/b.width))choose(near.id);
  };
}
export function direction(from,to){
 const a=bearing(from,to)+2*Math.PI;
 return ['N','NE','E','SE','S','SW','W','NW'][Math.round(a*4/Math.PI)%8];
}
