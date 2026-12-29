// The dark foundation occupies a solid's footprint. Raise the roof towards
// screen-up, keeping its full outline inside that footprint at every bearing.
import { BRIDGE_LENGTH, LIMIT } from './valley.js';
import { TIDE_X, TIDE_LIMIT } from './tidewater.js';

const ink='#332a25',ivory='#ffefbf',brick='#a1432d',slate='#454a4e',tau=2*Math.PI;
function line(c,x,z,a,b,colour,width){
  c.strokeStyle=colour;c.lineWidth=width;
  c.beginPath();c.moveTo(x,z);c.lineTo(a,b);c.stroke();
}
function disc(c,x,z,r,colour){
  c.fillStyle=colour;c.beginPath();c.arc(x,z,r,0,tau);c.fill();
}
function box(c,u,v,colour){
  c.fillStyle=colour;c.fillRect(-u,-v,2*u,2*v);
  c.strokeStyle=ink;c.lineWidth=.078;c.strokeRect(-u,-v,2*u,2*v);
}

export function boundary(c,p,r,sea){
  const limit=sea?TIDE_LIMIT:LIMIT,x=sea?TIDE_X:0;
  if(Math.max(Math.abs(p.x-x),Math.abs(p.z))+r<limit)return;
  c.save();c.translate(x,0);
  let px=p.x-x,pz=p.z;
  for(let k=0;k<4;k++){
    c.rotate(Math.PI/2);[px,pz]=[pz,-px];
    if(pz+limit>r)continue;
    const a=Math.max(-limit,Math.floor(px-r)),b=Math.min(limit,px+r);
    c.fillStyle='#17242ae0';c.fillRect(-limit-r,-limit-r,2*(limit+r),r);
    line(c,a,-limit,b,-limit,ink,.23);
    line(c,a,-limit,b,-limit,'#f3d293',.085);
    c.strokeStyle='#849292';c.lineWidth=.105;c.beginPath();
    for(let i=Math.floor(a/.7)*.7;i<=b;i+=.7){
      c.moveTo(i,-limit-.14);c.lineTo(i+.22,-limit-(.5+.51*Math.abs(Math.cos(i*17))));
    }
    c.stroke();
  }
  c.restore();
}

export function boulder(c,x,z,r,ore=false){
  c.save();c.translate(x,z);c.scale(r,r);
  disc(c,0,0,1,ink);
  disc(c,0,0,.916,ore?'#384350':'#686358');
  c.beginPath();c.moveTo(-.88,-.007);c.lineTo(-.365,-.797);c.lineTo(.319,-.807);
  c.lineTo(.747,-.172);c.lineTo(.398,.382);c.lineTo(-.508,.334);c.closePath();
  c.fillStyle=ore?'#737f96':'#b0aa91';c.fill();
  line(c,-.822,-.022,-.393,-.741,ore?'#bed2da':'#ede0bd',.105);
  line(c,-.51,.338,-.604,.596,'#3e3835',.104);
  line(c,.39,.391,.628,.568,'#3e3835',.104);
  if(ore){
    line(c,-.523,-.359,-.037,-.087,'#ebb071',.146);
    line(c,-.037,-.087,.419,-.397,'#ffdf8f',.129);
  }
  c.restore();
}

function walls(c,b,u,v,yaw){
  const lift=Math.min(u*.48,v*.48,(b.height||2)*.21,.98);
  const dx=Math.sin(yaw)*lift,dz=-Math.cos(yaw)*lift;
  c.fillStyle='#281e1b5e';c.fillRect(-u-dx*.29,-v-dz*.29,u*2,v*2);
  box(c,u,v,'#4b372c');
  c.lineWidth=.151;c.strokeRect(-u,-v,2*u,2*v);
  const x=dx<0?u:-u,z=dz<0?v:-v;
  // Timber uprights and window embrasures on the viewer-facing sides.
  c.save();c.beginPath();c.rect(-u,-v,u*2,v*2);c.clip();
  for(let a=-u+.18;a<u;a+=.81)line(c,a,z,a+dx,z+dz,'#9c805d',.098);
  for(let a=-v+.18;a<v;a+=.81)line(c,x,a,x+dx,a+dz,'#9c805d',.098);
  for(let a=-u+.54;a<u;a+=1.62)line(c,a+dx*.27,z+dz*.27,a+dx*.751,z+dz*.751,'#241d1b',.207);
  for(let a=-v+.54;a<v;a+=1.62)line(c,x+dx*.27,a+dz*.27,x+dx*.751,a+dz*.751,'#241d1b',.207);
  c.restore();
  c.translate(dx*.5,dz*.5);
  return [u-Math.abs(dx)*.5,v-Math.abs(dz)*.5];
}

function keep(c,u,v){
  box(c,u,v,'#71685d');
  const r=Math.min(.88,u*.25,v*.25);
  c.fillStyle='#4d4844';c.fillRect(-u+.38,-v+.38,2*u-.76,2*v-.76);
  c.fillStyle='#988869';c.fillRect(-u+.573,-v+.739,2*u-1.15,2*v-1.24);
  if(v>2.5){
    c.save();c.translate(0,-v*.147);
    const w=u*.483,h=v*.396;
    box(c,w+.196,h+.197,'#403935');
    c.fillStyle='#ddd2ad';c.fillRect(-w,h-.53,w*2,.622);
    for(let x=-w+.312;x<w;x+=.617)line(c,x,h-.318,x,h-.05,ink,.141);
    c.translate(0,-.46);box(c,w,h,'#34475a');
    c.fillStyle='#627384';c.fillRect(-w,-h,2*w,h);
    for(let x=-w+.307;x<w;x+=.406)line(c,x,-h,x,h,'#aabdcb76',.044);
    line(c,-w,0,w,0,'#e4c387',.13);c.restore();
    for(const side of [-1,1]){
      c.save();c.translate(side*u*.718,v*.154);
      box(c,u*.088,v*.446,slate);
      c.fillStyle='#58697a';c.fillRect(-u*.088,-v*.446,u*.088,v*.892);c.restore();
    }
  }
  for(const side of [-1,1]){
    c.fillStyle='#c2b69a';
    for(let a=-u+.36;a<u-.36;a+=.641)c.fillRect(a-.2,side*(v-.19)-.166,.402,.335);
    for(let a=-v+.36;a<v-.36;a+=.641)c.fillRect(side*(u-.19)-.166,a-.2,.335,.402);
    for(const end of [-1,1]){
      const x=side*(u-r),z=end*(v-r);
      disc(c,x,z,r,ink);disc(c,x,z,r*.882,'#cdbb98');disc(c,x,z,r*.674,'#405467');
      for(let i=0;i<8;i++){
        const a=tau*i/8;
        disc(c,x+Math.sin(a)*r*.83,z+Math.cos(a)*r*.83,r*.127,'#66594c');
      }
      line(c,x-r*.468,z,x,z-r*.46,'#879da2',.094);
    }
  }
  c.fillStyle=ink;c.fillRect(-.563,v-.442,1.126,.418);
  for(let a=-.417;a<.52;a+=.204)line(c,a,v-.407,a,v-.088,'#96795c',.062);
  // Garrison standard above the court.
  const size=Math.min(.514*u,1.371);
  c.translate(-size*.38,-v*.54);
  line(c,0,0,0,size*1.25,'#eed99f',.117);
  c.fillStyle=brick;c.beginPath();c.moveTo(0,0);c.lineTo(size,0);c.lineTo(size*.741,size*.283);
  c.lineTo(size,size*.57);c.lineTo(0,size*.57);c.fill();
  disc(c,.337*size,size*.282,.154*size,ivory);
}

function tiledRoof(c,u,v,kind){
  const tent=kind==='tent',shop=kind==='market';
  box(c,u,v,tent?'#bb986b':shop?'#833c2c':'#863c2b');
  c.fillStyle=tent?'#f5e7c0':'#bf5b36';c.fillRect(-u,-v,2*u,v);
  if(shop){
    for(let t=-u;t<u-.41;t+=.84){c.fillStyle='#f7dea9';c.fillRect(t,-v,.42,2*v);}
  }else if(tent){
    for(const end of [-1,1]){
      c.fillStyle='#d1b381';c.beginPath();c.moveTo(end*u,-v);c.lineTo(end*(u-.58),0);c.lineTo(end*u,v);c.fill();
      line(c,end*(u-.58),0,end*u,-v,ink,.047);line(c,end*(u-.58),0,end*u,v,ink,.047);
    }
    c.fillStyle='#3e3129';c.beginPath();c.moveTo(-.49,v);c.lineTo(0,.139);c.lineTo(.431,v);c.fill();
  }else{
    c.strokeStyle='#efb38884';c.lineWidth=.047;c.beginPath();
    for(let z=-v,i=0;z<v;z+=.411,i++){
      for(let x=-u+(i%2?.244:.581);x<u;x+=.677){
        c.moveTo(x,z);c.lineTo(x,Math.min(v,z+.41));
      }
      c.moveTo(-u,z);c.lineTo(u,z);
    }
    c.stroke();
    c.fillStyle='#352e2c';c.fillRect(u*.47,-v*.672,.46,.571);
    c.strokeStyle='#ecd3a4';c.lineWidth=.109;c.strokeRect(u*.47,-v*.672,.46,.42);
  }
  line(c,-u,0,u,0,ink,.19);line(c,-u,-.046,u,-.046,tent?'#5b7180':'#f0a365',.091);
  c.strokeStyle=ink;c.lineWidth=.094;c.strokeRect(-u,-v,2*u,2*v);
  if(kind==='mill'){
    c.rotate(.52);
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2);
      line(c,0,0,0,1.93,ink,.191);line(c,.15,.531,.15,1.93,ivory,.334);
    }
    c.rotate(-.52);
    disc(c,0,0,.367,ink);disc(c,0,0,.221,'#edb555');
  }
}

function deck(c,u,v,gap){
  for(const side of [-1,1]){
    const n=Math.ceil((u-gap)/.49),step=(u-gap)/n;
    for(let i=0;i<n;i++){
      const x=side*(gap+step*(i+.5));
      c.fillStyle=i%2?'#ba874f':'#c39460';c.fillRect(x-step*.5,-v,step,2*v);
      c.strokeStyle=ink;c.lineWidth=.048;c.strokeRect(x-step*.5,-v,step,2*v);
    }
    for(const edge of [-1,1]){
      const z=edge*(v-.112);
      line(c,side*gap,z,side*u,z,ink,.131);
      for(let i=1;i<=n;i+=3)disc(c,side*(gap+(i-.5)*step),z,.105,ink);
    }
  }
}

export function footprint(c,w,b,yaw,frame){
  const angle=b.angle||0,kind=b.kind;
  let u=b.width*.5||b.radius||.64,v=b.depth*.5||b.radius||.64;
  c.save();c.translate(b.x,b.z);c.rotate(-angle);
  if(frame){
    // Leave the working building in service during an upgrade. Show the
    // broken span under its new piers until the crossing is safe.
    if(w.built[b.build]||kind==='bridge'){
      c.restore();footprint(c,w,b,yaw);
      c.save();c.translate(b.x,b.z);c.rotate(-angle);
    }
    if(kind==='bridge')u=3.4;
    if(frame.stone&&kind!=='bridge'&&!w.built[b.build])box(c,u,v,'#938374');
    if(kind!=='bridge'){
      c.strokeStyle=ink;c.lineWidth=.22;c.strokeRect(-u,-v,2*u,2*v);
      c.strokeStyle='#edb555';c.lineWidth=.124;c.setLineDash([.46,.22]);c.strokeRect(-u,-v,2*u,2*v);
      c.setLineDash([]);
      if(frame.wood)for(const side of [-1,1]){
        line(c,-u,side*v,u,-side*v,ink,.21);
        line(c,-u,side*v,u,-side*v,'#d79758',.11);
      }
    }
    for(const x of [-u,u])for(const z of [-v,v]){
      disc(c,x,z,.24,ink);disc(c,x,z,.15,'#ffc756');
    }
    c.restore();return;
  }
  if(kind==='bridge'){
    // Match the shared deck and the remaining stubs at the broken span.
    deck(c,BRIDGE_LENGTH*.5+.3,1.72,w.built.bridge?0:BRIDGE_LENGTH*.21);
  }else if(kind==='pier'){
    c.rotate(Math.PI/2);deck(c,v,u,0);
  }else if(kind==='field'){
    box(c,u,v,'#aa703c');
    for(let i=.27;i<u*2;i+=.55){c.fillStyle=w.season==='winter'?'#d1cdab':'#d7af48';c.fillRect(i-u,-v,.34,v*2);}
  }else if(kind==='cart'){
    if(!b.passable)[u,v]=walls(c,b,u,v,yaw+angle);
    for(const side of [-1,1]){
      c.fillStyle='#55392a';c.fillRect(side*u-.13,-v*.56,.26,v*1.1);
      c.fillRect(side*u*.58-.045,v,.09,1.41);
    }
    box(c,u,v,'#b47746');box(c,u*.881,v*.823,ivory);
    c.fillStyle=brick;for(const j of [-.62,.33])c.fillRect(-u*.89,v*j,u*1.78,.126);
  }else if(kind==='campfire'){
    disc(c,0,0,.69,'#6e4c36');
  }else if(kind==='banner'||kind==='sign'){
    c.rotate(angle+yaw);
    const flag=kind==='banner';
    line(c,0,0,0,flag?-1.712:-.979,ink,.124);
    c.translate(flag?.321:0,flag?-1.347:-.689);
    box(c,flag?.343:.532,flag?.347:.211,flag?brick:'#c6955e');
    line(c,-.184,0,.163,0,flag?ivory:ink,.084);
  }else if(kind==='sacks'){
    for(let i=-1;i<=1;i++){disc(c,i*.521,i%2*.198,.391,ink);disc(c,i*.521,i%2*.198,.337,'#d8b782');}
  }else if(kind==='boat'){
    c.beginPath();c.moveTo(0,-v);c.bezierCurveTo(u,-v,u,v,0,v);c.bezierCurveTo(-u,v,-u,-v,0,-v);
    c.fillStyle='#905633';c.fill();c.strokeStyle=ink;c.lineWidth=.098;c.stroke();
    for(const t of [-.47,0,.47])line(c,-u*.52,t*v,u*.52,t*v,'#e1ae6f',.192);
  }else if(kind==='fold'){
    c.strokeStyle='#865433';c.lineWidth=.119;c.setLineDash([.56,.34]);c.strokeRect(-u,-v,2*u,2*v);
  }else{
    [u,v]=walls(c,b,u,v,yaw+angle);
    if(['fort','tower','keep','ruins'].includes(kind))keep(c,u,v);
    else if(kind==='well'||kind==='barrel'||kind==='beacon'||kind==='spring'){
      const r=Math.min(u,v),lens=kind==='beacon';
      box(c,u,v,lens?slate:'#796148');
      disc(c,0,0,r*.919,ink);disc(c,0,0,r*.796,lens?'#d9a645':'#b4a488');
      disc(c,0,0,r*.578,kind==='barrel'?'#7a4c2d':'#335e6b');
      disc(c,-r*.156,-r*.179,r*.181,ivory);
      if(lens)line(c,0,-v,0,v,'#ffd775',.121);
    }else if(kind==='mine'){
      box(c,u,v,slate);
      for(let i=-2;i<=2;i++)boulder(c,i*u*.36,-v*.367,v*.42);
      c.fillStyle='#1f1d1b';c.fillRect(-.861,.043,1.722,v-.043);
      line(c,-1,0,1,0,'#b8834d',.178);
      for(const side of [-1,1])line(c,side*.916,0,side*.916,v,'#b8834d',.157);
    }else if(u>1.38&&v>.84)tiledRoof(c,u,v,kind);
    else{
      box(c,u,v,'#af7644');
      for(const side of [-1,1])line(c,side*u*.617,-v,side*u*.617,v,ink,.097);
    }
  }
  c.restore();
}
