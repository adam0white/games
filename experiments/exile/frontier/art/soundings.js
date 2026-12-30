// Equipment left by the Tern's crew. Each installation changes in place
// when a player fits the missing part. The light and the moving part both
// revert if the next crew has yet to repair that station.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { Form, TAU, glow, tint } from './forms.js';
import { own } from './rig.js';
import { brass, cord, iron, linen, steel } from './cloth.js';
import { oak,bark,plank,split,hinge,shadow,royal,river,copper } from './joinery.js';
import { chime } from './instruments.js';
import { coastMesh } from './coast.js';

function desk(g,x,y,z,width){
  for(const s of [-1,1]){
    g.box(oak,x+s*width*.418,y/2,z,.114,y,.436);
    g.box(copper,x+s*width*.418,y*.353,z,.13,.106,.455);
  }
  g.box(plank,x,y-.08,z,width,.16,.621);
  g.box(bark,x,y-.227,z,width-.077,.139,.547);
}

function list(g,x,y,z,roll=false){
  g.box(bark,x,y+.043,z,.527,.086,.351);
  g.box(linen,x,y+.078,z,.501,.039,.328);
  g.box(royal,x,y+.091,z,.018,.021,.399);
  g.detail(()=>{
    for(const s of [-1,1])for(let j=0;j<7;j++){
      const a=x+s*.119,b=z-.124+.041*j;
      g.box(0x7b5b49,a+(roll?.021:0),y+.099,b,(roll?.087:.141)+.049*(j%2),.004,.013);
      if(roll){
        g.box(0x755743,a-.074,y+.099,b,.028,.005,.027);
        g.box(linen,a-.074,y+.102,b,.017,.005,.015);
      }
    }
    g.oval(royal,x+.17,y+.116,z+.073,.037,.017,.038);
  });
}

function customs(g){
  desk(g,0,.974,0,1.699);
  list(g,.371,.974,.086,true);
  g.box(0x6c422a,-.349,1.119,-.041,.446,.31,.374);
  g.box(brass,-.349,1.18,.151,.093,.087,.018);
  g.box(brass,-.349,1.279,-.041,.456,.029,.384);
  // A missing passenger has already been back for her boots.
  for(const s of [-1,1]){
    const x=.136*s;
    g.oval(0x3e2a23,x,.129,.272,.106,.123,.187,8,4);
    g.loft(oak,[[.132,.092,.102,x,.217],[.378,.106,.103,x,.216],[.462,.123,.132,x,.214]],8,null,false);
    g.loft(shadow,[[.414,.117,.121,x,.216],[.427,.123,.119,x,.216]],8);
    g.box(brass,x,.347,.317,.108,.047,.019);
  }
  g.loft(plank,[[.501,.19,.196,0,.208],[.841,.23,.23,0,.208],[.846,.21,.21,0,.208],
    [.729,.19,.19,0,.208]],11,(q,j,k)=>{q[3]*=k%2?.8:1;});
  for(const h of [.554,.791])g.beam(hinge,[0,h,.208],[0,h+.029,.208],h>.6?.472:.42,h>.6?.472:.42,11);
  g.box(oak,-.674,1.612,-.212,.162,3.312,.174);
  g.box(oak,-.24,2.804,-.211,1.149,.177,.184);
  g.beam(oak,[-.743,2.143,-.21],[.046,2.828,-.214],.136,.121);
  g.beam(cord,[.216,2.798,-.199],[.217,1.439,-.198],.038,.04,5);
  g.beam(split,[.204,1.432,-.198],[.233,1.256,-.198],.073,.081,6);
}

function splice(g){
  for(const s of [-1,1]){
    g.beam(oak,[s*.697,-.41,0],[s*.6,3.024,0],.219,.214,7);
    for(let j=0;j<3;j++)g.beam(cord,[s*.609,2.46+j*.063,0],[s*.606,2.52+j*.063,0],.257,.257,7);
  }
  g.box(bark,0,2.824,0,1.806,.262,.254);
  g.loft(0xa47946,[[1.873,.551,.551],[1.96,.549,.549],[2.02,.412,.412],[2.45,.319,.319],
    [2.516,.173,.173]],14,null,false);
  g.loft(brass,[[1.91,.556,.556],[1.973,.554,.554]],14,null,false);
  g.beam(iron,[0,2.521,0],[0,2.8,0],.127,.123,7);
  g.beam(cord,[0,2.219,.017],[.062,.722,.109],.082,.081,8);
  for(let j=0;j<4;j++)g.beam(0x97673d,[.046,1.096+.057*j,.069],[.044,1.151+.057*j,.07],.124,.124,8);
  g.box(linen,.137,1.31,.151,.362,.243,.021);
  for(let j=0;j<4;j++)g.box(0x67554b,.112,1.381-j*.049,.164,.238-.029*(j%2),.012,.01);
  g.oval(royal,.266,1.247,.179,.047,.047,.016);
  g.beam(oak,[-.357,.407,.076],[.372,.407,.074],.551,.551,9);
  for(let j=0;j<9;j++){
    const x=-.25+j*.06;
    g.beam(j%2?cord:0xa1744b,[x,.408,.079],[x+.058,.408,.079],.599,.599,10);
  }
}

function grafts(g){
  const leaf=0x68782b;
  for(const s of [-1,1]){
    g.box(oak,s*.778,1.273,-.251,.136,3.34,.137);
    g.beam(plank,[s*.776,2.392,-.253],[s*.773,2.812,.391],.104,.084);
    g.box(bark,s*.772,2.83,.04,.155,.14,1.821);
  }
  for(let j=0;j<6;j++){
    const z=(j-2.5)*.317;
    g.box(plank,0,2.937,z,2.177,.115,.139);
    g.oval(tint(leaf,.911+.145*(j%2)),0,2.991,z,1.143,.304,.318,9,4);
  }
  for(let j=0;j<8;j++){
    const x=-.89+j*.254,h=2.791-.26*Math.cos(j*3.17);
    g.beam(0x5b6324,[x,2.931,.737],[x+.067,h,.737],.032,.032,5);
    g.oval(leaf,x,h,.751,.169,.177,.134,6,4);
    g.oval(0xa7a13c,x+.124,h-.066,.751,.124,.165,.122,6,4);
  }
  desk(g,0,.773,.032,1.476);
  g.box(oak,0,.86,.02,1.329,.217,.442);
  g.box(0x586534,0,.966,.025,1.299,.044,.416);
  for(let j=0;j<11;j++){
    const x=(j-5)*.113,z=j%2?.118:-.079,y=1.427+.213*Math.sin(j*3.41);
    g.beam(bark,[x,.92,z],[x+.024,y,z],.033,.024,5);
    g.beam(oak,[x,y-.194,z],[x-.091,y-.033,z],.023,.017,4);
    for(const s of [-1,1])g.face(s===1?leaf:0x869f42,[[x+.024,y,z],[x+s*.073,y+.078,z+.041],
      [x+s*.14,y+.102,z],[x+s*.091,y+.018,z-.03]]);
    g.box(linen,x+.02,y-.161,z+.03,.092,.152,.017);
    for(let n=0;n<1+j%3;n++)g.box(royal,x+.001+n*.019,y-.17,z+.042,.012,.061,.009);
  }
  g.box(linen,.058,.871,.249,.336,.207,.026);
  g.beam(royal,[-.079,.943,.267],[.06,.856,.267],.023,.018);
  g.beam(royal,[.06,.856,.267],[.221,.942,.267],.023,.018);
  g.oval(royal,.06,.847,.286,.033,.033,.021);
}

function drum(g){
  g.beam(oak,[-.566,-.727,-.201],[-.566,7.929,-.201],.461,.439,10,.61);
  for(const y of [2.32,4.57,7.03]){
    const r=.481-.0181*y;
    g.beam(0xfff6e3,[-.566,y,-.202],[-.566,y+.241,-.202],r,r,10);
  }
  g.box(oak,.053,2.314,-.218,1.681,.139,.158);
  g.beam(oak,[-.585,1.823,-.186],[.332,2.338,-.19],.161,.142);
  for(const s of [-1,1])g.beam(cord,[.139+.341*s,2.244,-.191],[.139+.47*s,1.753,.018],.054,.05,6);
  const at=(k,r,z)=>[.138+r*Math.sin(k*TAU/16),1.496+r*Math.cos(k*TAU/16),z];
  for(let k=0;k<16;k++){
    g.face(k%2?oak:plank,[at(k,.527,-.249),at(k+1,.527,-.249),at(k+1,.527,.162),at(k,.527,.162)]);
    g.beam(k%2?brass:split,at(k,.526,.162),at(k+1,.526,.162),.074,.079);
    g.beam(cord,at(k,.534,.153),at(k+1,.541,-.222),.029,.03,5);
  }
  g.beam(shadow,[.138,1.496,-.177],[.138,1.496,-.173],1.061,1.061,16);
  desk(g,.209,.674,0,1.051);
  list(g,.266,.674,.046);
}

function salvaged(g){
  for(const s of [-1,1]){
    g.beam(bark,[s*.121,-.231,0],[s*.616,.667,0],.233,.188);
    g.beam(oak,[s*.616,.575,0],[s*.812,1.895,0],.206,.172);
    g.beam(oak,[s*.812,1.876,0],[s*.682,3.32,0],.209,.182);
    for(let j=0;j<4;j++)g.beam(cord,[s*.704,2.864+.056*j,0],[s*.697,2.919+.056*j,0],.273,.256,8);
    g.box(copper,s*.758,1.41,.101,.095,.459,.074);
  }
  g.box(bark,0,3.128,-.123,2.061,.271,.277);
  g.beam(hinge,[0,3.211,0],[0,2.783,0],.146,.116,7);
  g.box(oak,0,.216,.248,1.537,.383,.419);
  for(let k=-1;k<=1;k++)g.box(linen,k*.134,.216,.463,.044,.262,.027);
  list(g,.453,.414,.216);
}

function lightBox(g,x,y,z){
  g.beam(bark,[x,y-.861,z],[x,y+.083,z],.137,.137,7);
  g.loft(hinge,[[y,.246,.246,x,z],[y+.083,.249,.249,x,z],[y+.092,.171,.171,x,z]],8);
  g.loft(copper,[[y+.412,.271,.271,x,z],[y+.588,.046,.046,x,z]],8);
  g.oval(brass,x,y+.608,z,.067,.074,.064);
  for(let k=0;k<6;k++){
    const a=k*TAU/6;
    const u=x+.172*Math.cos(a),v=z+.172*Math.sin(a);
    g.beam(brass,[u,y+.084,v],[u,y+.42,v],.032,.032,5);
  }
}

function lantern(root){
  const n=64,data=new Uint8Array(n*n*4);
  for(let k=0;k<n*n;k++){
    const x=(k%n+.5)/n-.5,y=(Math.floor(k/n)+.5)/n-.5;
    const f=Math.max(0,1-2*Math.sqrt(x*x+y*y));
    data.set([255,197,96,Math.round(255*f**3)],k*4);
  }
  const tex=new T.DataTexture(data,n,n);tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  const mat=new T.SpriteMaterial({map:tex,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false});
  own(root,tex,mat);
  return mat;
}

function westBeam(root,map,mat){
  const tower=map.buildings.find(b=>b.kind==='pharos');
  const arm=new T.Group();
  arm.position.set(tower.x,tower.y+14.12,tower.z);
  const orb=new T.Sprite(mat);
  orb.position.z=.51;orb.scale.set(12,12,1);
  arm.add(orb);
  const fan=new T.ConeGeometry(7.6,122,14,1,true);
  fan.rotateX(-Math.PI/2);fan.translate(0,0,61);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{power:{value:1}},
    vertexShader:`varying float progress;
    void main(){
      progress=position.z/122.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying float progress;uniform float power;
    void main(){
      gl_FragColor=vec4(1.,.79,.418,.239*power*pow(1.-clamp(progress,0.,1.),2.));
      #include <colorspace_fragment>
    }`
  });
  own(arm,material);
  const beam=new T.Mesh(fan,material);
  beam.position.z=1.39;
  arm.name='Westlight · sweep';arm.add(beam);root.add(arm);
  return (time,active,opts)=>{
    arm.visible=active;
    arm.rotation.set(.172,tower.angle+(opts.reduced?0:time*.362),0,'YXZ');
    material.uniforms.power.value=1.078-(opts.lit?.power??1);
  };
}

const clues={roads:customs,light:splice,green:grafts,salt:drum,arch:salvaged};
// The lamp and its additive sprite share one visibility flag. Match the
// cutaway in interior.js at the centre of the lamp's painted housing.
function cutLamp(point,eye,target){
  const x=eye.x-target.x,z=eye.z-target.z,range=Math.max(.001,Math.hypot(x,z));
  const u=point.x-target.x,v=point.z-target.z,depth=(u*x+v*z)/range;
  return point.y>target.y+.063&&depth>.258&&depth<range+1&&Math.abs(v*x-u*z)/range<.574+depth*.71;
}

function station(root,i,map,mat){
  const site=i.id,base=new T.Group(),g=new Form(),head=new Form();
  const light=site==='salt'?[-.566,7.952,-.201]:site==='roads'?[-.674,3.19,-.212]:
    site==='green'?[.776,3.23,0]:[.68,3.334,0];
  const sounder=new T.Group();sounder.name='Sounder';
  base.position.set(i.signal.x,i.h,i.signal.z);base.rotation.y=i.angle;
  base.name='Signal · '+site;
  clues[site](g);lightBox(g,...light);
  if(site==='roads'){
    const crane=map.buildings.find(b=>b.kind==='crane');
    // The signal rope runs above the walk, not through approaching crew.
    const x=crane.x+4.014*crane.s-i.signal.x,z=crane.z+4.014*crane.c-i.signal.z;
    sounder.position.set(x*i.c-z*i.s,crane.y+3.736-i.h,x*i.s+z*i.c);
    g.beam(cord,[-.648,2.982,-.208],sounder.position.toArray(),.032,.032,5);
    g.place(...sounder.position.toArray(),0,()=>g.box(hinge,0,0,0,.203,.081,.148));
    head.place(0,0,0,0,()=>chime(head,1),1.617,1.631,1.617);
  }else if(site==='light'){
    sounder.position.set(0,2.302,0);
    head.beam(iron,[0,.07,0],[.127,-.563,.116],.081,.081,7);
    head.oval(brass,.141,-.602,.137,.123,.149,.126);
  }else if(site==='green'){
    sounder.position.set(0,2.837,.166);
    for(const s of [-1,1]){
      head.beam(cord,[s*.269,.041,0],[s*.249,-.303,.019],.039,.039,5);
      head.box(split,s*.213,-.498,.022,.356,.536,.099);
      head.box(river,s*.213,-.614,.023,.361,.096,.106);
      head.oval(brass,s*.216,-.296,.081,.037,.036,.026);
    }
  }else if(site==='salt'){
    sounder.position.set(.138,1.496,.139);
    head.beam(linen,[0,0,-.017],[0,0,.049],1.017,1.017,16);
    head.oval(0xd5aa6a,0,0,.045,.127,.127,.016,12,4);
  }else{
    head.place(0,0,0,0,()=>chime(head,1),1.552,1.531,1.552);
  }
  coastMesh(base,i.name+' · clues',g,38);
  coastMesh(sounder,i.name+' · instrument',head,47);
  const glass=new Form();
  glass.oval(0xffcb74,0,0,0,.172,.231,.177);
  const lamp=new T.Mesh(glass.geometry(),glow),aura=new T.Sprite(mat);
  lamp.position.set(...light);lamp.position.y+=.243;
  lamp.name='Signal lamp';aura.position.z=.073;lamp.add(aura);
  base.add(sounder,lamp);root.add(base);
  const lampPoint=lamp.getWorldPosition(new T.Vector3());
  let wasActive,started=-8;
  return (time,opts,active,eye)=>{
    if(active&&wasActive===false)started=time;
    wasActive=active;
    lamp.visible=active&&!(opts.cutaway&&cutLamp(lampPoint,eye,opts.cutaway));
    sounder.visible=active||site==='arch';
    if(site==='arch'){
      sounder.position.set(active?0:-.307,active?2.84:1.424,active?0:.118);
    }
    if(!active){sounder.rotation.z=0;return;}
    const age=Math.max(0,time-started),motion=opts.reduced?0:1;
    const swing=Math.exp(-1.46*age)*Math.sin(age*8.3);
    const size=4.66+.354*motion*Math.sin(time*4.461);
    aura.scale.set(size,size,1);
    if(site==='salt')sounder.scale.z=1+motion*.45*swing;
    else sounder.rotation.z=motion*(.424*swing+.037*Math.sin(time*2.77));
  };
}

export function signals(root,map){
  const mat=lantern(root),tower=westBeam(root,map,mat);
  const ports=map.islands.map(i=>station(root,i,map,mat));
  return (time,opts,eye)=>{
    const raised=opts.signals;
    for(let k=0;k<ports.length;k++){
      const id=map.islands[k].id;
      const active=raised instanceof Set?raised.has(id):!!raised?.includes(id);
      ports[k](time,opts,active,eye);
      if(id==='light')tower(time,active,opts);
    }
  };
}
