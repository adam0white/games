// Thirteen Keys. Occupied buildings hang a brass key for each household.
// When the families divide, both landings fly the same two-colour pennant.
import { Form, TAU, tint, mix } from './forms.js';
import { brass, cord, linen, leather, dark, iron } from './cloth.js';
import { oak, bark, plank, plaster, hinge, clay, copper, lamp, barrel, sack } from './joinery.js';
import { door, roof, windowBox } from './homes.js';
import { cloth } from './wind.js';

const teal=0x276063,russet=0x9c5437,reed=0xb5853e,gold=0xe7bb59;
const green=0x537339,flower=0xf8ae38;

function keys(g,x,y,z,n){
  g.box(dark,x,y,z,n*.131+.146,.148,.053);
  g.detail(()=>{
    for(let i=0;i<n;i++){
      const u=x+(i-(n-1)*.5)*.131,l=.114+(i%4)*.019;
      const p=a=>[u+.041*Math.cos(a),y-.045+.043*Math.sin(a),z+.064];
      for(let k=0;k<7;k++){
        g.face(brass,[p(TAU*k/7),p(TAU*(k+1)/7),
          [u+.024*Math.cos(TAU*(k+1)/7),y-.045+.024*Math.sin(TAU*(k+1)/7),z+.064],
          [u+.024*Math.cos(TAU*k/7),y-.045+.024*Math.sin(TAU*k/7),z+.064]]);
      }
      g.box(brass,u,y-.083-l*.5,z+.064,.023,l,.025);
      g.box(brass,u+.018,y-.066-l,z+.064,.055,.036,.026);
    }
  });
}

function ferry(g,x,y,z,h){
  g.beam(bark,[x,y,z],[x,y+h,z],.081,.082,8,.68);
  const top=y+h-.053;
  g.oval(brass,x,top+.074,z,.069,.103,.068,7,4);
  const start=g.xyz.length;
  for(let k=0;k<10;k++){
    const p=(i,t)=>{
      const u=i/10,s=1-.13*u-.218*u**5*(1-Math.abs(2*t-1));
      return [x+1.769*u*s,top-.309*u-.71*t+.106*Math.sin(u*6.1),z+.146*Math.sin(u*7.4),.86+.19*Math.cos(u*8.)];
    };
    for(const [a,b,c] of [[0,.441,teal],[.441,.561,linen],[.561,1,russet]]){
      g.face(c,[p(k,a),p(k,b),p(k+1,b),p(k+1,a)]);
    }
  }
  cloth(g,start,x,top,1.67,'pennant');
}

function sheaf(g,x,y,z,r){
  const straw=tint(reed,.79+r()*.31);
  g.loft(straw,[[y-.477,.179,.151,x,z,.69],[y-.138,.111,.127,x,z],[y,.077,.074,x,z],
    [y+.173,.153,.143,x,z],[y+.271,.146,.117,x+.037,z]],8,
    (v,k,i)=>{if(k>2)v[1]+=(r()-.5)*.121;v[3]*=.89+(i%2)*.27;});
  g.beam(russet,[x,y-.037,z],[x,y+.034,z],.204,.195,8);
  g.detail(()=>{
    for(let i=0;i<9;i++){
      const u=.162*Math.sin(i*2.399),v=.134*Math.cos(i*2.399);
      g.beam(i%3?gold:reed,[x+u*.46,y+.071,z+v*.46],[x+u,y+.39+r()*.093,z+v],.054,.058,5,.423);
    }
  });
}

function racks(g,r,n,low=false){
  for(const side of [-1,1]){
    g.beam(bark,[1.979+side*1.473,-.619,1.832],[1.979+side*1.473,2.494,1.788],.143,.155,7,.741);
    g.beam(oak,[1.979+side*1.473,1.517,1.788],[1.979+side*.798,2.332,1.778],.118,.131);
  }
  if(low)g.beam(bark,[.284,2.357,1.798],[3.623,2.357,1.798],.146,.151);
  for(const h of low?[1.117]:[1.117,2.271]){
    g.beam(plank,[.283,h,1.88],[3.633,h,1.88],.125,.124,7);
    for(let k=0;k<n;k++){
      const u=.833+k*.438;
      g.beam(cord,[u,h+.013,1.932],[u,h-.187,2.074],.031,.031,4);
      sheaf(g,u,h-.242,2.091,r);
    }
  }
}

function boatshop(g){
  // Dena's bench. A high keel sits in two crutches. Three lower strakes
  // have been fitted, and the exposed ribs still carry chalk marks.
  g.box(oak,0,1.333,.724,2.917,.149,1.274);
  for(const s of [-1,1]){
    g.box(bark,s*1.049,.837,.719,.214,1.024,1.024);
    for(const z of [.345,1.083])g.box(plank,s*.812,1.499,z,.137,.301,.164);
  }
  const point=(i,k)=>{
    const u=(i-5)/5,v=k/3,a=Math.abs(u);
    return [u*1.459,1.476+a**3*.297+.46*v*v,.719+.591*(1-.902*u*u)*v];
  };
  for(let i=0;i<=10;i++){
    for(let k=-3;k<3;k++)g.beam(plank,point(i,k),point(i,k+1),.066,.081,5);
    if(!i)continue;
    for(let k=-2;k<1;k++)g.face(i%2?oak:plank,[point(i-1,k),point(i,k),point(i,k+1),point(i-1,k+1)]);
    for(const s of [-1,1])g.beam(teal,point(i-1,s*3),point(i,s*3),.071,.079,5);
    if(i%2===1)g.beam(linen,point(i,1.35),point(i,1.54),.074,.083,5);
  }
  g.beam(cord,[-1.451,2.116,.712],[-1.451,3.153,.712],.037,.037,5);
  g.beam(cord,[1.451,2.116,.712],[1.451,3.153,.712],.037,.037,5);
}

function shed(g,r,w,eave,top,front){
  g.box(bark,0,.124,0,w,.641,3.469);
  if(front)g.box(plaster,0,(eave+.36)*.5,0,w,eave-.36,3.379);
  else{
    g.box(tint(plaster,.64),0,(eave+.36)*.5,-1.581,w,eave-.36,.202);
    boatshop(g);
  }
  for(const s of [-1,1])g.place(0,0,0,s<0?Math.PI:0,()=>{
    g.face(tint(plaster,.832),[[-w*.5,eave,1.684],[w*.5,eave,1.684],[0,top-.119,1.684]]);
    for(const x of [-w*.487,w*.487]){
      g.box(bark,x,(eave-1.189)*.5,1.683,.161,eave+1.189,.182);
      g.beam(oak,[x,eave-.062,1.734],[0,top-.138,1.734],.139,.109);
      g.beam(bark,[x,1.366,1.721],[x*.531,2.608,1.721],.129,.09);
    }
    for(const y of [.397,2.689,eave])g.box(oak,0,y,1.741,w,.171,.135);
    g.box(bark,0,(eave+top)*.5,1.721,.137,top-eave,.138);
    g.box(hinge,0,eave+.397,1.751,.589,.471,.089);
    for(let i=-1;i<=1;i++)g.box(plank,0,eave+.396+.137*i,1.798,.615,.059,.061);
    if(front&&s===1)door(g,0,.371,1.71,1.066,2.016);
    else if(s<0)windowBox(g,0,1.759,1.697,.713,.793,russet);
    g.place(w*.5,0,0,Math.PI*.5,()=>{
      for(let i=0;i<8;i++)g.box(tint(plank,.789+.282*r()),0,.593+(i+.5)*(eave-.593)/8,0,3.377,(eave-.593)/8-.017,.038);
      g.beam(bark,[-1.562,.651,.059],[1.562,eave-.207,.059],.192,.082);
      g.box(oak,0,eave,.054,3.537,.246,.167);
      windowBox(g,0,1.991,.072,.657,.92,teal,false);
    });
  });
  if(front)g.box(plank,0,.076,2.106,1.562,.224,.522);
  roof(g,w+.312,3.996,eave-.064,top,tint(reed,.891),r);
}

export function farmstead(g,o,r){
  const small=o.split||o.families===7;
  g.place(-1.901,0,-.289,0,()=>{
    shed(g,r,3.874,small?3.074:4.057,small?4.976:6.079,true);
    keys(g,0,2.692,1.814,o.families??13);
    lamp(g,1.084,2.472,2.002,.83);
    if(!small){
      windowBox(g,0,3.363,1.721,1.149,.602,teal);
      g.box(clay,-1.072,4.253,-.94,.617,3.164,.644);
      g.box(bark,-1.072,5.873,-.94,.687,.183,.747);
    }
  });
  if(small){
    for(const x of [.542,3.691])g.box(bark,x,1.108,-1.711,.183,4.433,.193);
    g.face(tint(plank,.83),[[.08,3.58,-2.03],[4.049,3.58,-2.03],[4.049,2.538,1.977],[.08,2.538,1.977]]);
    for(let i=0;i<10;i++){
      const z=-2.039+i*.421;
      g.beam(tint(reed,.84+.27*r()),[.04,3.091-.258*z,z],[4.103,3.091-.258*z,z],.111,.48);
    }
    for(const x of [.497,3.592])g.beam(bark,[x,3.429,-1.776],[x,2.492,1.856],.181,.174);
    g.beam(oak,[.111,2.547,1.973],[4.067,2.547,1.973],.181,.167);
    sack(g,1.547,0,.438,1.184);sack(g,2.316,0,.287,1.087);
    ferry(g,-.293,2.168,1.495,3.617);
  }else g.place(2.079,0,-.513,0,()=>shed(g,r,3.637,3.186,5.063,false));
  racks(g,r,small?4:6,!small);
  barrel(g,-3.418,0,1.778,.909);
}

function hull(g){
  // Clinker planks over a broad, shallow keel. Hard chines carry a dark
  // rubbing rail and a stripe of copper paint just above the waterline.
  const edges=[[.781,1],[.971,.72],[1,.17],[.987,-.596],[.752,-1],
    [-.752,-1],[-.987,-.596],[-1,.17],[-.971,.72],[-.781,1]];
  let last=-1;
  for(const [height,w,d,c] of [
    [-.582,3.426,1.641,hinge],[-.037,3.844,2.133,dark],[.112,3.959,2.208,clay],
    [.179,3.967,2.236,copper],[.29,4.017,2.224,oak],[.421,4.064,2.311,plank],
    [.599,4.087,2.312,oak],[.751,4.122,2.352,plank],[.767,4.134,2.388,bark],[.902,4.139,2.381,bark]]){
    const at=g.xyz.length/3;
    for(const [u,v] of edges)g.v(u*w,height+.089*Math.abs(u)**8,v*d,c);
    if(last>=0)g.stitch(last,at,edges.length);
    else g.cap(at,edges.length,false);
    last=at;
  }
  g.cap(last,edges.length,true);
  for(let i=-8;i<=8;i++){
    const span=7.737-Math.max(0,Math.abs(i)-5)*.458;
    g.box(tint(plank,.891+.081*(i%3)),0,.904,i*.251,span,.076,.241);
  }
  for(const s of [-1,1]){
    for(const z of [-1.58,1.684]){
      const x=s*3.617;
      g.beam(bark,[x,.893,z],[x,1.498,z],.196,.197,7);
      g.beam(cord,[x,1.121,z],[x,1.261,z],.25,.25,8);
      if(z<0)g.beam(cord,[x,1.241,z],[s*4.101,-.246,z*1.42],.049,.049,6);
    }
    g.beam(hinge,[s*3.674,1.403,-1.571],[s*3.664,1.403,1.679],.079,.082);
    // A shallow catenary and an iron collar that rises with the hull.
    const at=t=>[s*(3.617-.816*t),1.221-.347*Math.sin(t*Math.PI),1.684+.843*t];
    for(let i=0;i<9;i++)g.beam(cord,at(i/9),at((i+1)/9),.053,.052,6);
    g.beam(hinge,[s*2.801,1.135,2.527],[s*2.801,1.272,2.527],.315,.309,9);
    g.beam(cord,[s*2.801,1.174,2.527],[s*2.801,1.235,2.527],.338,.329,9);
    g.detail(()=>{
      for(let i=-5;i<=5;i++){
        const x=i*.569;
        for(const y of [.398,.717])g.oval(hinge,x,y,2.347*s,.027,.026,.021,5,3);
      }
      for(const x of [-2.301,2.301]){
        const u=1.943*s;
        g.beam(iron,[x-.231,.966,u],[x-.321,.644,2.446*s],.021,.022,4);
        g.beam(iron,[x+.239,.966,u],[x+.327,.642,2.446*s],.021,.022,4);
        g.beam(tint(cord,.63),[x-.366,.632,2.438*s],[x+.364,.632,2.438*s],.173,.187,8,.842);
        for(let k=0;k<4;k++){
          const a=x-.228+.144*k;
          g.beam(cord,[a,.632,2.438*s],[a+.048,.632,2.438*s],.177,.196,8);
        }
      }
    });
  }
}

function mooring(part){
  const g=new Form();
  for(const s of [-1,1]){
    const x=s*2.801,z=2.527;
    g.loft(bark,[[-1.877,.124,.127,x,z],[.4,.111,.109,x,z],[2.187,.114,.116,x,z]],9,
      (v,k,i)=>{v[3]*=i%2?.861:1.18;});
    g.beam(plank,[x,2.157,z],[x,2.229,z],.241,.236,9);
    g.beam(hinge,[x,2.012,z],[x,2.088,z],.248,.248,9);
    for(let i=0;i<4;i++)g.beam(i===3?teal:linen,[x,1.424+i*.103,z],[x,1.455+i*.103,z],.235,.236,9);
  }
  const piles=part('piles',g);
  let body;
  return (time,state)=>{
    body??=piles.parent.getObjectByName('ark · body');
    const gust=state.reduced?0:state.weather==='storm'?1.68:1;
    body.position.y=.026*Math.sin(time*1.314)*gust;
    body.rotation.x=.007*Math.sin(time*1.164+.691)*gust;
    body.rotation.z=.008*Math.cos(time*.942)*gust;
    piles.position.y=-piles.parent.position.y;
  };
}

function garden(g,r,x,z){
  g.box(0x473022,x,1.207,z,2.274,.41,.663);
  for(const s of [-1,1]){
    g.box(oak,x+s*1.169,1.256,z,.092,.561,.753);
    for(const y of [1.081,1.337])g.box(plank,x,y,z+s*.37,2.333,.242,.059);
    g.box(hinge,x+s*.841,1.225,z+.41,.074,.524,.061);
  }
  for(let k=0;k<7;k++){
    const u=x+(k-3)*.287,v=z+.115*(k%2?1:-1);
    const c=mix(green,0x9aa848,r());
    for(let j=0;j<9;j++){
      const a=j*2.4,dx=Math.sin(a),dz=Math.cos(a),h=1.511+r()*.248;
      g.face(tint(c,.766+r()*.41),[[u,1.379,v,.47],[u+dx*.139+dz*.074,h,v+dz*.139-dx*.074],
        [u+dx*.207,h+.083,v+dz*.207,1.32],[u+dx*.129-dz*.064,h,v+dz*.129+dx*.064]]);
    }
    if(k%3!==0)continue;
    g.beam(green,[u,1.391,v],[u+.091,1.919,v+.059],.023,.018,4);
    g.oval(k%2?linen:flower,u+.091,1.915,v+.052,.086,.044,.083,7,3);
  }
}

function canopy(g,w,eave){
  const p=(t,x)=>[x,eave+.918*(1-t*t),t*1.632-.437];
  for(let i=0;i<14;i++){
    const a=i/7-1,b=(i+1)/7-1;
    g.face(tint(teal,.722+(i%3)*.166),[p(a,-w),p(a,w),p(b,w),p(b,-w)]);
    for(const s of [-1,1]){
      g.face(plaster,[[s*(w-.203),eave,-.437],p(a,s*(w-.203)),p(b,s*(w-.203))]);
      g.beam(oak,p(a,s*w),p(b,s*w),.136,.143);
    }
    for(let j=-2;j<=2;j++){
      const x=j*w*.321;
      g.beam(tint(copper,.716),p(a,x),p(b,x),.082,.091);
    }
  }
  for(const s of [-1,1])g.beam(bark,p(s,-w),p(s,w),.142,.163);
}

export function ark(g,o,r,part){
  const small=o.split||o.families===6,half=small?2.088:2.864,eave=small?3.646:4.782;
  hull(g);
  g.box(plaster,0,(eave+.926)*.5,-.437,half*2,eave-.926,2.523);
  for(const s of [-1,1]){
    for(const z of [-1.683,.814])g.box(oak,half*s,(eave+.893)*.5,z,.181,eave-.893,.176);
    g.place(0,0,-.437,s>0?0:Math.PI,()=>{
      for(const y of [1.154,3.333,eave])g.box(bark,0,y,1.291,half*2,.168,.113);
      for(const u of [-1,1]){
        g.box(oak,u*.673,(eave+.959)*.5,1.293,.127,eave-.959,.116);
        windowBox(g,u*(.611+half*.417),2.313,1.283,.658,.897,teal,!small);
        if(!small)windowBox(g,u*1.222,4.03,1.276,.833,.649,teal,false);
      }
      if(s>0)door(g,0,.942,1.289,.914,2.009);
      else windowBox(g,0,2.23,1.277,.879,.745,teal,false);
    });
    g.place(s*half,0,-.471,s*Math.PI*.5,()=>{
      windowBox(g,0,2.231,0,.658,.913,russet);
      if(!small)windowBox(g,0,3.981,0,.762,.761,russet,false);
    });
    garden(g,r,s*1.946,1.808);
  }
  keys(g,0,3.332,.918,o.families??13);
  canopy(g,half+.203,eave);
  g.beam(hinge,[1.433,eave,-1.296],[1.433,eave+1.294,-1.296],.261,.269,8);
  g.loft(copper,[[eave+1.292,.242,.242,1.433,-1.296],[eave+1.486,.071,.071,1.433,-1.296]],8);
  lamp(g,-.784,3.046,1.155,.81);
  if(small){
    ferry(g,-2.822,.961,.416,4.652);
    barrel(g,2.933,.944,-.874,1.012);
  }else{
    barrel(g,3.301,.944,-.817,.828);
  }
  const pipe=half+.194,barrelX=small?2.933:3.301;
  g.beam(copper,[pipe,eave-.064,.79],[pipe,eave-.396,.79],.113,.113,7);
  g.beam(copper,[pipe,eave-.396,.79],[pipe,2.172,-.776],.111,.111,7);
  g.beam(copper,[pipe,2.172,-.776],[barrelX,1.963,-.776],.112,.112,7);
  return mooring(part);
}

export function hitch(g){
  for(const s of [-1,1]){
    const x=s*1.49;
    g.box(bark,x,.411,0,.167,1.501,.197);
    g.box(iron,x,1.128,0,.189,.079,.223);
  }
  g.box(plank,0,.953,0,3.419,.182,.183);
  for(let k=-2;k<=2;k++){
    const x=k*.54;
    g.box(hinge,x,.929,.108,.138,.134,.047);
    const p=a=>[x+.091*Math.sin(a),.833+.103*Math.cos(a),.142];
    for(let i=0;i<8;i++)g.beam(iron,p(i*TAU/8),p((i+1)*TAU/8),.022,.022,4);
  }
  for(const s of [-1,1])g.place(s*.628,0,.13,s*.138,()=>{
    g.box(s>0?teal:russet,0,.254,0,.962,.537,.578);
    g.box(leather,0,.537,0,.986,.125,.609);
    for(const x of [-.319,.319]){
      g.box(dark,x,.296,0,.069,.641,.623);
      g.box(brass,x,.476,.326,.091,.089,.026);
    }
    g.box(brass,0,.454,.329,.112,.153,.041);
    g.beam(hinge,[-.131,.33,.324],[.131,.33,.324],.039,.045,6);
  });
}
