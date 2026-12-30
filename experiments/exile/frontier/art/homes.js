import { tint, TAU, lerp } from './forms.js';
import { brass, linen, iron } from './cloth.js';
import { sizes } from './sizes.js';
import { oak,bark,plank,stone,limestone,plaster,slate,shadow,hinge,glass,clay,copper,
  river,royal,lamp,barrel,sack } from './joinery.js';

function arch(g,x,y,z,w,c) {
  const n=9;
  for(let k=0;k<n;k++) {
    const point=(a,r,d)=>[x+w*r*Math.cos(a),y+w*r*Math.sin(a),z+d];
    const a=Math.PI*k/n+.005,b=Math.PI*(k+1)/n-.005;
    const outer=k===4?.71:.664;
    const front=k===4?.129:.095;
    g.face(tint(c,k%2?.88:1),[point(a,.504,front),point(a,outer,front),point(b,outer,front),point(b,.504,front)]);
    g.face(tint(c,.58),[point(a,.504,front),point(b,.504,front),point(b,.504,0),point(a,.504,0)]);
    g.face(tint(c,.92),[point(a,outer,front),point(b,outer,front),point(b,outer,0),point(a,outer,0)]);
  }
}

export function door(g,x,y,z,w=1.07,h=2.15,castle=false) {
  const frame=castle ? limestone : bark;
  const mid=y+h-w*.5;
  const n=castle ? 12 : 7;
  g.box(shadow,x,(mid+y)/2,z,w*1.035,mid-y,.069);
  g.face(shadow,Array.from({length:15},(_,i)=>[x+w*.51*Math.cos(i*Math.PI/14),mid+w*.51*Math.sin(i*Math.PI/14),z+.037]));
  g.detail(()=>{
    for(let k=0;k<n;k++) {
      const v=2*(k+.5)/n-1;
      const t=mid-y+Math.sqrt(1-v*v)*w*.493;
      g.box(tint(castle?oak:plank,.83+.17*(k%3)), x+w*.5*v,y+t/2,z+.041,w*.955/n,t,.088);
    }
    for(const s of [-1,1]) {
      if(castle) {
        for(let i=0;i<6;i++) {
          const dh=(mid-y)/6;
          g.box(tint(frame,.91+(i%3)*.08),x+s*w*.581,y+dh*(i+.5),z+.012,w*(i%2?.179:.156),dh*.971,.206);
        }
      } else g.box(frame,x+s*w*.558,(mid+y)/2,z+.031,w*.116,mid-y,.188);
    }
    arch(g,x,mid,z+.022,w,frame);
    for(const dy of [.19,.67]) {
      const yy=y+dy*h;
      if(castle)g.box(hinge,x,yy,z+.082,w*.972,.151,.08);
      for(const s of [-1,1]) {
        if(!castle && s>0)continue;
        const ring=castle?.362:.27;
        if(!castle)g.box(hinge,x+s*ring*w,yy,z+.085,.415*w,.078,.033);
        g.oval(hinge,x+s*.1*w,yy,z+.096,.068,.068,.030,7,3);
        g.box(hinge,x+s*.451*w,yy,z+.095,.067,.204,.056);
        g.oval(brass,x+s*ring*w,yy,z+.112,.025,.025,.018,5,3);
      }
    }
    if(castle)g.box(hinge,x,y+h*.492,z+.080,.06,h*.983,.049);
    for(const s of (castle?[-1,1]:[1])) {
      const x0=x+w*s*(castle?.103:.278), y0=y+h*.442;
      g.oval(hinge,x0,y0,z+.109,.083,.089,.039,8,4);
      g.oval(brass,x0,y0,z+.144,.046,.049,.048,7,4);
      if(castle) {
        const at=a=>[x0+.127*Math.cos(a),y0-.143+.132*Math.sin(a),z+.179];
        for(let i=0;i<10;i++)g.beam(brass,at(TAU*i/10),at(TAU*(i+1)/10),.032,.032,5);
      }
    }
  });
  g.box(stone,x,y-.062,z+.198,w*1.34,.124,.462);
  g.box(tint(stone,.88),x,y-.181,z+.326,w*1.48,.136,.745);
}

export function windowBox(g,x,y,z,w,h,color,shutters=true) {
  g.box(bark,x,y,z,w+.148,h+.146,.092);
  g.box(0x343e44,x,y,z+.039,w,h,.084);
  g.detail(()=>{
    // Oiled glass, with cool sky above and amber lamplight at floor level.
    for(const s of [-1,1])for(const t of [-1,1]) {
      const pane=s===1 ? 0x647e87 : glass, edge=0xb58955;
      const c=t===1?pane:edge;
      const a=x+s*w*.246, b=y+t*h*.252;
      g.face(c,[[a-.22*w,b-.221*h,z+.084,.81],[a+.22*w,b-.221*h,z+.084,.74],
        [a+.22*w,b+.221*h,z+.084,1.22],[a-.22*w,b+.221*h,z+.084,1.06]]);
    }
    g.box(oak,x,y,z+.084,w+.025,.056,.042);
    g.box(oak,x,y,z+.084,.053,h+.035,.047);
    g.box(plank,x,y-h*.5-.072,z+.075,w+.311,.107,.279);
    g.box(oak,x,y+h*.5+.087,z+.052,w+.253,.101,.179);
    if(shutters)for(const s of [-1,1]) {
      const a=x+s*(w*.743+.110);
      g.box(color,a,y,z+.019,w*.43,h+.061,.079);
      for(const t of [-1,1])g.box(tint(color,.63),a,y+t*h*.32,z+.072,w*.462,.072,.061);
      g.beam(tint(color,1.18),[a-w*.174,y-.27*h,z+.071],[a+w*.174,y+.27*h,z+.071],.068,.047);
    }
  });
}

// Gable ridge along Z. Shingle courses project a little over the course below.
// Sparse individual slates avoid two triangles for every tile in distant roofs.
export function roof(g,w,d,eave,top,c,r) {
  const half=w*.5, depth=d*.5, rows=Math.max(5,Math.round((top-eave)*4));
  const drop=(s,t,z,y)=>[s*t*half,lerp(top,eave,t)-.138*Math.sin(t*Math.PI)+y,z];
  for(const s of [-1,1]){

    g.box(bark,half*s,eave-.042,0,.137,.159,d+.069);
    for(let i=0;i<rows;i++) {
      const t=i/rows,b=(i+1)/rows;
      const tile=tint(c,.907+.153*r());
      g.face(bark,[drop(s,t,-depth,-.086),drop(s,t,depth,-.086),drop(s,b,depth,-.086),drop(s,b,-depth,-.086)]);
      g.face(tile,[drop(s,t,-depth,0),drop(s,t,depth,0),drop(s,b,depth,.058),drop(s,b,-depth,.058)]);
      g.face(tint(c,.48),[drop(s,b,-depth,.058),drop(s,b,depth,.058),drop(s,b,depth,-.022),drop(s,b,-depth,-.022)]);
      g.detail(()=>{
        const tiles=Math.floor(d/.383);
        for(let j=0;j<tiles-1;j++) {
          if(r()>.34)continue;
          const z=-depth+(j+(i%2)*.50)*d/tiles, z2=z+.96*d/tiles;
          g.face(tint(tile,.71+.52*r()),[drop(s,t,z,.006),drop(s,t,z2,.006),drop(s,b,z2,.067),drop(s,b+.002,z,.066)]);
        }
      });
    }
    for(const z of [-depth,depth])for(let i=0;i<3;i++){
      g.beam(oak,drop(s,i/3,z,-.027),drop(s,(i+1)/3,z,-.027),.189,.142);
    }
  }
  g.beam(tint(c,.74),[0,top,-depth-.140],[0,top,depth+.14],.246,.246,8);
}

function blossom(g,x,y,z,w,r) {
  g.detail(()=>{
    g.box(oak,x,y,z,w,.188,.242);
    g.box(plank,x,y+.076,z,w+.041,.066,.267);
    for(let i=0;i<8;i++) {
      const px=x+w*(i/8-.448);
      const dy=.179+r()*.155;
      g.face(i%2 ? 0x587242 : 0x77944e,[[px-.088,y,z+.057],[px+.081,y,z+.083],[px+r()*.106,y+dy,z+.135]]);
      if(i%2===0)g.oval(i%4?0xe6b63c:0xd76243,px,y+dy-.036,z+.146,.058,.061,.055,5,3);
    }
  });
}

function innSign(g,x,y,z) {
  g.beam(oak,[x,y,z],[x,y,z+.855],.121,.124);
  g.beam(oak,[x,y-.396,z],[x,y,z+.572],.087,.089);
  for(const t of [.185,.708])g.beam(hinge,[x,y,z+t],[x,y-.369,z+t],.042,.049,6);
  g.box(oak,x,y-.583,z+.455,.098,.685,.799);
  for(const s of [-1,1]) {
    const u=x+s*.057;
    g.box(river,u,y-.583,z+.455,.014,.593,.710);
    // Painted white pitcher and handle.
    g.face(linen,[[u+s*.017,y-.797,z+.299],[u+s*.017,y-.797,z+.523],[u+s*.017,y-.625,z+.571],
      [u+s*.017,y-.427,z+.481],[u+s*.017,y-.427,z+.358],[u+s*.017,y-.625,z+.258]]);
    g.box(linen,u,y-.441,z+.412,.059,.057,.235);
    g.box(0xf8dea6,u,y-.591,z+.555,.048,.049,.147);
    g.box(0xf8dea6,u,y-.478,z+.555,.05,.049,.147);
    g.box(0xf8dea6,u,y-.538,z+.606,.052,.109,.042);
  }
}

export function anvil(g,x,z) {
  g.loft(oak,[[0,.313,.273,x,z],[.48,.266,.249,x,z]],9);
  g.box(hinge,x,.552,z,.584,.132,.427);
  g.box(iron,x,.733,z,.350,.249,.251);
  g.box(hinge,x,.863,z,.765,.170,.356);
  g.beam(iron,[x-.32,.861,z],[x-.704,.904,z],.143,.281,7,.105);
  g.beam(plank,[x+.125,.949,z+.311],[x-.086,.966,z-.157],.056,.067,6);
  g.box(0x544e46,x-.061,1.004,z-.102,.253,.129,.11);
}

// Kept beside the roof dimensions so the smoke follows each silhouette.
export function chimneyTop(kind) {
  if(!['house','inn','forge','clinic','cottage'].includes(kind))return null;
  const [w,,h]=sizes[kind];
  return {x:(w-.704)*.2585,y:kind==='forge'?h:h-.073,z:-.674};
}

// Only the lowest part of the store survives the exterior cutaway.
function dryingFloor(g,w,d){
  const X=w/2-.035,Z=d/2-.035;
  g.face(tint(oak,.51),[[-X,.161,-Z],[-X,.161,Z],[X,.161,Z],[X,.161,-Z]]);
  for(let i=0;i<13;i++){
    const x=X*(2*i/13-1),b=x+2*X/13-.012,s=.35*Math.sin(i*4);
    const ends=[-Z,-.77+s,.69+s,Z];
    for(let j=0;j<3;j++){
      const u=ends[j],v=ends[j+1]-.012,k=.74+.107*Math.cos(5*i+2*j);
      g.face(plank,[[x,.172,u,k],[x,.172,v,k],[b,.172,v,j===2?k*.68:k+.17],[b,.172,u,j?k+.14:k*.64]]);
    }
    const a=x+.09+s*.17,z=ends[1+i%2];
    g.face(tint(oak,.82),[[a,.174,z],[a+.027,.174,z+.18+s*.36],[a+.02,.174,z]]);
  }
}

// Append these details last so a low camera can keep the floor alone.
export function dryingTools(g){
  const grain=0xe3ac4b,reed=0xc99150;
  function shade(y,z,end,a,b,c){
    g.face(c,[[-a,y,z,.77],[-b,y,end,.77],[0,y,end,.23],[0,y,z,.23]]);
    g.face(c,[[0,y,z,.23],[0,y,end,.23],[b,y,end,.77],[a,y,z,.77]]);
  }
  function husk(x,y,z,i){
    const u=.027*Math.cos(4*i),v=.027*Math.sin(4*i);
    g.face(i%3?0xffda82:0xb27936,[[x-u,y,z-v],[x-v*.48,y+.007,z+u*.48],[x+u,y,z+v],[x+v*.48,y,z-u*.48]]);
  }
  // A willow sieve with a bound rim and a little barley left to tip out.
  g.place(-1.46,0,.42,.28,()=>{
    g.loft(plank,[[.175,.493,.447,0,0,.74],[.175,.319,.281,0,0,.17]],16,null,false);
    g.loft(reed,[[.172,.324,.285,0,0,.43],[.234,.407,.365],[.29,.439,.392,0,0,.69],
      [.312,.45,.404],[.331,.441,.396],[.332,.407,.361],[.273,.387,.343,0,0,.42]],24,
      (p,i,j)=>{p[3]*=(i+j)%2?.73:1.22;if(i>=3&&j%6===0)p[5]=river;},false);
    g.loft(grain,[[.274,.39,.346,0,0,.63],[.306,.244,.212,.032,.016],[.316,.11,.09,.061,.03,1.16]],16);
    for(let i=0;i<20;i++){
      const a=i*2.4,r=.25*Math.sqrt((i+.5)/20);
      husk(.047+r*Math.cos(a),.323-.064*r,.025+r*.8*Math.sin(a),i);
      if(i<13)husk(.28+.048*i,.177,-.374+.103*Math.sin(i*5),i);
    }
  });
  // Split twigs splay out from the cord of a short hand broom.
  g.place(-1.25,0,-.97,.65,()=>{
    shade(.175,-.626,0,.272,.095,plank);
    shade(.175,0,.676,.081,.062,plank);
    for(let j=-6;j<=6;j++)g.beam(tint(reed,.77+(j+6)%4*.14),
      [j*.038,.191,-.607+.04*Math.sin(4*j)],[j*.007,.222,.014],.043,.041,5,.74);
    g.beam(0xd09961,[0,.221,-.013],[0,.203,.656],.079,.069,8,.85);
    for(const v of [-.12,-.043])g.beam(river,[0,.216,v],[0,.216,v+.041],.206,.092,10,.93);
  });
  // The linen has two blue selvedges. Draw each row across the cloth,
  // then stitch it to the last row, leaving both ends open.
  g.place(1.025,0,-.061,-.045,()=>{
    function grid(nx,nz,point){
      const ids=[];
      for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
        const k=ids.length;
        ids.push(g.v(...point(i,j,j/nz)));
        if(i&&j)g.quad(ids[k-nx-2],ids[k-1],ids[k],ids[k-nx-1]);
      }
    }
    const edge=[-.87,-.839,-.78,-.73,-.697,-.672,0,.672,.697,.73,.78,.839,.87];
    grid(12,10,(i,j,t)=>{
      const x=edge[i],k=Math.min(i,12-i),wave=Math.sin(j*2.4+x*3);
      return [x+.019*wave,k?.187+.011*wave*Math.abs(x):.176,(t-.5)*3.53+.032*Math.cos(x*7+j),
        k===0?bark:k===2||k===3?river:linen,.83+.129*wave];
    });
    // Curved passes of the wooden rake leave low, uneven ridges.
    grid(12,8,(i,j,t)=>{
      const a=(i-6)*.1,rim=!i||i===12||!j||j===8,k=Math.sin(i*4+j*3);
      const x=a*(j&&j<8?1:.84)+.057*Math.sin(t*4.5),z=lerp(-1.481+.46*a*a,.59+.51*a,t)+k*.04;
      const y=rim?.192:.219+.047*(i%2)+.008*k;
      if(!rim&&i%2&&j%3)husk(x,y+.004,z,i+j);
      return [x,y,z,grain,rim?.56:.795+.36*(i%2)+.125*k];
    });
    for(let i=0;i<14;i++)husk(-.532+.062*i,.195,-1.498-.104*Math.sin(i*8),i);
    g.place(.27,0,.736,-.56,()=>{
      shade(.194,.03,1.107,.079,.051,linen);
      g.box(0xc4844b,0,.239,0,.817,.104,.074);
      g.beam(0xd69f62,[0,.263,0],[0,.213,1.107],.063,.063,8,.83);
      for(const s of [-1,1])g.beam(oak,[s*.309,.252,.026],[0,.248,.344],.041,.04,5);
      g.beam(river,[0,.252,.301],[0,.247,.391],.082,.082,8);
    });
  });
}

export function home(kind,g,o,r) {
  const [width,depth,h]=sizes[kind];
  const shop=kind==='inn', hospital=kind==='clinic', smith=kind==='forge', barn=kind==='granary';
  const tall=shop||kind==='house';
  const c=o.color??(hospital?copper:shop?royal:river);
  const wall=barn?plank:hospital?0xe8debe:tint(plaster,.89+r()*.15);
  const tile=o.roof??(hospital?copper:smith?slate:barn?0xb58142:shop?0x854235:[slate,clay,0x69594d][Math.floor(r()*3)]);
  const w=width-.704,d=depth-.641, x=w/2,z=d/2;
  const top=h*(tall?.928:.919), eave=tall?h*.612:2.855;
  const radius=.40+(smith?.12:0);
  const doorX=tall?0:smith?-.82:-.741;
  const floor=barn?.554:.178;
  // Foundation and stones at corners.
  const base=barn?.514:smith?.724:.473;
  g.box(tint(stone,.81),0,(base-.79)/2,0,w+.19,base+.79,d+.12);
  g.box(limestone,0,base-.057,0,w+.241,.144,d+.169);
  if (barn) {
    if(o.site==='hill')g.detail(()=>dryingFloor(g,w,d));
    for(const s of [-1,1])g.box(bark,x*s,.20,z,.251,1.226,.261);
    for(let i=0;i<3;i++)g.box(plank,doorX,floor-.16*(i+1),z+.367+i*.185,1.36,.144,.215);
  }
  g.box(wall,0,(base+eave)/2,0,w,eave-base,d);
  // Half-timber facades. Both gables have a loft window.
  for(let i=0;i<4;i++) {
    const front=i===0, gable=i%2===0;
    const f=gable?z:x, a=gable?x:z;
    g.place(0,0,0,i*Math.PI/2,()=>{
      const j=front?3:2;
      for(let k=0;k<j;k++) {
        const px=-a+r()*a*1.78, y=.035+r()*.266;
        g.box(tint(stone,.85+.37*r()),px,y,f+.067,.193+r()*.286,.125+r()*.115,.068);
      }
      for(const y of [base+.067,eave-.068])g.box(bark,0,y,f+.034,2*a+.216,.154,.141);
      for(const s of [-1,1]){
        g.box(oak,s*(a-.018),(base+eave)*.5,f+.029,.179,eave-base,.158);
        if(!front||tall)g.box(oak,s*a*.389,(base+eave)*.5,f+.029,.128,eave-base,.127);
        if(!front&&!barn) {
          g.beam(oak,[s*(a-.063),base+.08,f+.034],[s*a*.412,2.414,f+.034],.132,.093);
        }
      }
      if(tall) {
        g.box(bark,0,2.626,f+.077,2*a+.207,.225,.251);
        for(let s=-1;s<=1;s++)windowBox(g,s*a*.629,3.39,f+.052,.581,.839,c,false);
        for(const s of [-1,1]) {
          g.beam(oak,[s*(a-.059),2.686,f+.107],[s*a*.772,eave-.096,f+.107],.132,.072);
          g.beam(oak,[s*(a-.039),eave-.117,f+.107],[s*a*.774,2.699,f+.107],.132,.072);
        }
      }
      if(barn) {
        for(let u=-a+.317;u<a-.197;u+=.298)g.box(oak,u,(eave+base)/2,f+.021,.048,eave-base,.035);
      }
      if(gable) {
        g.face(wall,[[-a-.107,eave-.072,f],[a+.107,eave-.072,f],[0,top-.035,f]]);
        for(const s of [-1,1]) {
          g.beam(oak,[s*(a+.079),eave-.077,f+.023],[0,top-.147,f+.023],.12,.084);
          g.beam(oak,[s*(a-.061),eave+.039,f+.054],[s*.572,eave+.92,f+.054],.119,.113);
          g.box(oak,s*.531,eave+.524,f+.038,.139,1.084,.095);
        }
        g.box(oak,0,eave+.996,f+.061,1.24,.128,.128);
        if(top-eave>1.2)g.box(oak,0,eave+.47*(top-eave)+.483,f+.04,.124,top-eave-1.05,.102);
        windowBox(g,0,eave+.518,f+.041,.515,.632,c,false);
      }
      if(front) {
        door(g,doorX,floor,f+.023,barn?1.329:1.022,barn?1.931:2.073);
        lamp(g,doorX-.939,2.199,f+.345,.864);
        const a0=tall?a*.651:.868;
        if(!smith) {
          for(const side of (tall?[-1,1]:[1])) {
            windowBox(g,side*a0,1.589,f+.032,.772,.858,c,true);
            if(!barn)blossom(g,side*a0,.939,f+.166,.958,r);
          }
        } else anvil(g,.91,f+.128);
        if(shop)innSign(g,a-.128,2.794,f+.063);
        if(hospital) {
          g.box(copper,doorX,2.522,f+.183,.832,.351,.085);
          for(const s of [-1,1]) {
            g.beam(linen,[doorX,2.386,f+.241],[doorX+s*.293,2.641,f+.241],.03);
            g.face(linen,[[doorX+s*.142,2.517,f+.245],[doorX+s*.104,2.661,f+.245],[doorX+s*.233,2.594,f+.245]]);
          }
        }
      } else {
        windowBox(g,0,1.566,f+.042,.689,.786,c,!barn);
      }
    });
  }
  roof(g,width-.159,depth-.261,eave,top,tile,r);
  if(!barn) {
    const {x:chimneyX,y:high,z:flue}=chimneyTop(kind);
    const from=lerp(top,eave,.662)-.374;
    g.box(stone,chimneyX,(from+high)/2,flue,radius+.147,high-from,radius+.141);
    g.box(0x6e6257,chimneyX,high-.132,flue,radius+.274,.197,radius+.257);
    g.box(shadow,chimneyX,high-.027,flue,radius*.769,.046,radius*.797);
    for(let i=0;i<4;i++)g.box(tint(limestone,.82+.11*(i%2)),chimneyX+.108*(i%2?1:-1),
      high-.437-.194*i,-.671+radius*.5+.073,.208,.138,.047);
  } else {
    sack(g,.634,.008,z+.107,.77);
    sack(g,1.126,.008,z+.113,.98,0xca9c63,true);
  }
  if(shop)barrel(g,-x+.384,0,z+.117,.821);
}
