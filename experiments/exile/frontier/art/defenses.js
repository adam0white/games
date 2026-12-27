import { TAU,tint } from './forms.js';
import { brass } from './cloth.js';
import { roof, door, windowBox, anvil } from './homes.js';
import { oak, bark, plank, stone, limestone, slate, royal, hinge, shadow, river, lamp, hanging, pennant, barrel } from './joinery.js';

// Course-shaded stone. Project a few dressed blocks onto the face rather than
// duplicating a complete second masonry shell.
function blocks(g,w,y0,y1,z,count,r) {
  g.detail(()=>{
    for(let i=0;i<count;i++) {
      const y=y0+r()*(y1-y0), x=(r()-.5)*w*.84;
      const h=.155+.088*r(),d=.204+.24*r();
      const c=tint(stone,.78+.59*r());
      g.face(c,[[x-d,y-h*.5,z],[x+d,y-h*.5,z],[x+d,y+h*.5,z],[x-d,y+h*.5,z]]);
    }
  });
}
function slit(g,x,y,z,s) {
  g.detail(()=>{
    g.box(tint(limestone,.91),x,y,z,.387*s,1.121*s,.139*s);
    g.box(shadow,x,y,z+.081*s,.120*s,.866*s,.042*s);
    g.box(shadow,x,y+.10*s,z+.08*s,.249*s,.088*s,.041*s);
    g.box(limestone,x,y-.551*s,z+.049*s,.431*s,.127*s,.228*s);
  });
}

function turret(g,r,rad,h,withRoof,color,elaborate=false) {
  const sides=10, da=TAU/sides, wall=tint(limestone,.90+r()*.084);
  const crown = withRoof?h*.707:h-.661, c=Math.cos(da*.5);
  const point=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r];
  for(let i=0;i<sides;i++) {
    const a=i*da;
    const band=(y0,y1,r0,r1,col)=>{
      g.face(col,[point(a-da*.5,r0,y0),point(a+da*.5,r0,y0),point(a+da*.5,r1,y1),point(a-da*.5,r1,y1)]);
    };
    band(-1.148,.631,rad*1.17,rad*1.11,stone);
    band(.631,.819,rad*1.11,rad,tint(limestone,.81));
    band(.819,crown-.769,rad,rad,tint(wall,.94+.096*r()));
    band(crown-.897,crown-.531,rad,rad*1.131,stone);
    band(crown-.531,crown,rad*1.131,rad*1.131,tint(limestone,.928));
    if(withRoof) {
      band(crown,crown+.188,rad*1.233,rad*1.228,bark);
      for(let k=0;k<5;k++) {
        const y0=crown+(h-crown)*(k/5), y1=crown+(h-crown)*((k+1)/5);
        const w=rad*(1.26-k*.25);
        band(y0+.090,y1+.146,w,Math.max(.043,w-rad*.283),tint(slate,.938+.085*(k%2)));
      }
    }
    g.place(0,0,0,a,()=>{
      const width=2*rad*Math.sin(da*.5);
      g.box(tint(limestone,.729),0,crown-.702,rad*c,.212*rad,.591,.337*rad);
      if(i%2===0 && crown>3.671)slit(g,0,crown-1.986,rad*c+.016,rad*.67);
      if(crown>7.1 && i%2===1)slit(g,0,crown-4.82,rad*c+.021,rad*.601);
      if(!withRoof) {
        g.box(limestone,0,crown+.273,rad*1.04,width*.71,.62,rad*.288);
        g.box(tint(limestone,1.14),0,crown+.603,rad*1.04,width*.754,.104,rad*.323);
      }
      blocks(g,width,.986,crown-.991,rad*c+.013,elaborate?6:3,r);
    });
  }
  if(!withRoof)g.loft(0x665c53,[[crown-.27,rad*1.079,rad*1.079],[crown-.041,rad*1.079,rad*1.079]],10);
  if(withRoof) {
    g.oval(brass,0,h+.083,0,.128,.187,.128,7,4);
    pennant(g,0,h+.062,0,elaborate?1.94:1.306,color,elaborate);
  }
}

function curtain(g,w,h,r,front=false) {
  g.box(tint(limestone,.873),0,(h-.772)/2,0,w,h+.772,.891);
  g.box(stone,0,.198,0,w+.027,1.312,1.116);
  g.box(stone,0,h-.332,0,w+.045,.372,1.166);
  g.box(limestone,0,h-.076,0,w+.061,.216,1.232);
  const count=Math.max(3,Math.round(w/1.22));
  for(let k=0;k<count;k++) {
    const px=(k+.5)*w/count-w*.5;
    g.box(limestone,px,h+.327,.046,.614,.789,.953);
    g.box(tint(limestone,1.091),px,h+.727,.046,.672,.096,1.043);
    if(k%2)slit(g,px,h-1.521,.473,.79);
  }
  if(front)hanging(g,royal,1.166,2.193,.90,h+.122,.597);
  blocks(g,w,.979,h-.579,.456,Math.floor(w*2.3),r);
}

export function tower(g,o,r) {
  turret(g,r,1.556,8.506,true,o.color??river,true);
  door(g,0,.132,1.554,1.038,2.154,true);
  lamp(g,-.919,2.624,1.536,1.089);
  lamp(g,.919,2.624,1.536,1.089);
}

export function keep(g,o,r) {
  const c=o.color??royal;
  // Outer curtain and tall watch over a lower return wall.
  for(const s of [-1,1]) {
    g.place(0,0,s*4.563,s===1?0:Math.PI,()=>curtain(g,13.768,4.541,r));
    g.place(s*6.493,0,0,s*Math.PI/2,()=>curtain(g,9.759,4.836,r));
    g.place(s*6.392,0,4.488,0,()=>turret(g,r,1.602,8.399,false,c));
    g.place(s*6.392,0,-4.359,0,()=>turret(g,r,1.544,s===-1?11.957:12.612,true,c));
    hanging(g,c,1.158,2.284,s*4.153,4.677,5.169);
  }
  // Hall and lookout roofs overlap in silhouette. A lantern roof crowns
  // the central gable and a banner flies from the stair turret.
  g.box(tint(limestone,.956),0,4.533,-.946,8.921,9.422,6.282);
  g.box(stone,0,8.924,-.946,9.227,.342,6.517);
  g.box(oak,0,9.231,-.946,9.207,.198,6.498);
  for(const s of [-1,1]){
    g.face(limestone,[[s*4.498,9.196,2.191],[0,12.021,2.191],[0,9.196,2.191]]);
    g.beam(oak,[s*4.241,9.244,2.216],[0,11.889,2.226],.191,.151);
    g.place(s*4.459,0,-.920,s*Math.PI/2,()=>{
      for(let i=-1;i<=1;i++)windowBox(g,i*1.811,7.138,.031,.64,1.36,c,false);
      blocks(g,5.989,5.621,8.416,.018,16,r);
    });
    g.face(limestone,[[s*4.498,9.196,-4.075],[0,12.021,-4.075],[0,9.196,-4.075]]);
    hanging(g,c,1.013,2.528,s*3.341,8.999,2.546);
  }
  for(let i=-2;i<=2;i++)windowBox(g,i*1.115,7.928,2.212,.573,1.256,c,false);
  g.place(0,0,-.963,0,()=>roof(g,9.534,6.998,9.267,12.239,slate,r));
  g.place(-2.676,0,-2.770,0,()=>turret(g,r,1.911,14.079,true,c,true));
  g.place(2.791,0,-2.968,0,()=>turret(g,r,1.327,12.783,true,c));
  // Gatehouse, closed oak leaves and iron draw chains.
  g.place(0,0,5.122,0,()=>{
    g.box(limestone,0,2.823,0,5.285,6.872,1.750);
    g.box(stone,0,5.911,0,5.484,.377,1.976);
    g.box(tint(limestone,.851),0,6.178,0,5.653,.314,2.088);
    for(let k=-2;k<=2;k++) {
      g.box(limestone,k*1.079,6.639,.640,.612,.735,.769);
      g.box(stone,k*1.079,7.016,.640,.678,.098,.818);
      g.box(stone,k*1.079,5.613,.903,.319,.672,.407);
    }
    door(g,0,.16,.925,2.711,4.063,true);
    for(const s of [-1,1]){
      lamp(g,s*2.155,3.261,1.181,1.337);
      slit(g,s*2.127,4.337,.882,.779);
      g.beam(hinge,[s*1.593,.324,1.248],[s*1.962,3.732,1.093],.076,.076,6);
    }
    hanging(g,c,1.299,1.269,0,6.002,1.163);
    blocks(g,4.211,4.58,5.710,.899,10,r);
  });
}

function palisade(g,w,r) {
  const n=Math.ceil(w/.39);
  for(let k=0;k<n;k++) {
    const x=(k+.5)*w/n-w*.5, h=2.76+r()*.229;
    const a=tint(oak,.76+r()*.46);
    g.beam(a,[x,-.659,0],[x,h,0],w/n*1.18,.391,6,.983);
    g.beam(tint(plank,1.04),[x,h,0],[x+r()*.058,h+.367,0],w/n*1.149,.373,6,.045);
  }
  for(const y of [.742,2.138])g.box(bark,0,y,.193,w,.216,.143);
}

export function fort(g,o,r) {
  const c=o.color??royal;
  g.place(0,0,-3.276,0,()=>palisade(g,10.844,r));
  for(const s of [-1,1]){
    g.place(s*5.376,0,0,s*Math.PI/2,()=>palisade(g,6.693,r));
    g.place(s*4.312,0,2.503,0,()=>palisade(g,2.478,r));
    g.place(s*3.001,0,2.307,0,()=>turret(g,r,1.302,6.869,true,c));
    hanging(g,c,.904,1.688,s*2.991,4.384,3.774);
  }
  g.box(tint(limestone,.791),0,1.922,2.390,4.729,4.835,1.108);
  g.box(oak,0,4.399,2.36,4.912,.33,1.389);
  for(let k=-2;k<=2;k++)g.box(limestone,.910*k,4.811,2.602,.467,.638,.659);
  door(g,0,.163,3.018,2.19,3.431,true);
  for(const s of [-1,1])lamp(g,s*1.517,2.751,3.288,1.167);
  g.box(bark,0,2.014,-1.275,5.778,4.185,3.314);
  g.place(0,0,-1.275,0,()=>roof(g,6.297,3.968,4.047,5.851,slate,r));
}

export function mine(g,o,r) {
  for(let i=0;i<11;i++){
    const a=Math.PI*i/10;
    const x=1.812*Math.cos(a), y=2.527*Math.sin(a);
    g.oval(tint(stone,.62+r()*.611),x,y,-.347,.619+r()*.136,.805+r()*.24,.968+r()*.223,6,4,r());
  }
  g.face(shadow,[[-1.39,-.328,.31],[1.39,-.328,.31],[1.39,2.266,.31],[0,2.977,.31],[-1.39,2.266,.31]]);
  for(const s of [-1,1]) {
    g.beam(oak,[s*1.298,-.474,.785],[s*1.069,2.467,.785],.292,.299);
    g.beam(bark,[s*1.168,1.510,.951],[s*.441,2.446,.951],.203,.159);
    g.box(hinge,s*1.129,2.453,.878,.124,.518,.459);
    g.beam(hinge,[s*.411,.138,.325],[s*.411,.138,1.539],.092,.070);
  }
  g.box(plank,0,2.478,.812,3.296,.334,.412);
  for(let k=0;k<4;k++)g.box(oak,0,.046,.435+k*.298,1.162,.135,.129);
  lamp(g,-1.397,2.499,1.188,1.091);
  barrel(g,1.828,0,.809,.851);
  anvil(g,-1.782,1.202);
}
