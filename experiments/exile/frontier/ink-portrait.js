// Draw the same skinned traveller on machines without WebGL 2. Pose and
// shade in object space once, then rotate the pose for each turntable angle.
import { BufferAttribute, BufferGeometry, Color, Vector3 } from '../../kitchen/vendor/r187/three.module.js';
import { person, animate, dispose } from './art/index.js';

function pose(profile,mood,tie,sleeping){
  const actor=person(profile);
  try{
    animate(actor,{action:sleeping?'doze':mood?'talk':'idle',dialogue:!sleeping&&!!mood,mood,tie,time:.6,reduced:true,fitting:profile.role==='hero'?'body':null});
    actor.updateMatrixWorld(true);
    const mesh=actor.children[0];
    mesh.skeleton.update();
    const {attributes:{position,color},index,drawRange:{start,count}}=mesh.geometry;
    const xyz=new Float32Array(position.count*3),pigment=new Float32Array(xyz.length);
    const v=new Vector3(),ink=new Color();
    for(let i=0;i<position.count;i++){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).toArray(xyz,3*i);
      ink.fromBufferAttribute(color,i).toArray(pigment,3*i);
    }
    // The wearer has one skin. The distant face shares its index buffer.
    // Include only the near range or the actor grows a second mouth.
    const geo=new BufferGeometry();
    geo.setAttribute('position',new BufferAttribute(xyz,3));
    geo.setIndex(new BufferAttribute(index.array.slice(start,start+count),1));
    geo.computeVertexNormals();
    const eye=actor.getObjectByName('socket').getWorldPosition(v);
    return {xyz,pigment,sleeping,ids:geo.index.array,normal:geo.attributes.normal.array,eye:eye.y,x:eye.x,z:eye.z,
      screen:new Float32Array(xyz.length),lit:new Uint8Array(xyz.length)};
  }finally{dispose(actor);}
}

// Look up display values once per vertex. The linear colour range above
// white clips on an ordinary display, just as it does in the WebGL view.
let levels;
function display(linear){
  return levels[Math.min(4095,Math.max(0,Math.round(linear*4095)))];
}
function project(model,yaw,n,face){
  const {xyz,pigment,normal,screen,lit}=model;
  const bust=face==='bust';
  // Frame the seated figure, including a lowered hat brim, even in close view.
  const high=model.sleeping?(face?394:309):bust?n/.405:309+459*face;
  const centre=model.sleeping?.53:bust?model.eye-.028:.92+(model.eye-1.104)*face;
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  const offset=bust?model.x*cos+model.z*sin:0;
  if(!levels)levels=Uint8Array.from({length:4096},(_,i)=>{
    const v=i/4095;
    return Math.round((v<.0031308?v*12.92:1.055*v**(1/2.4)-.055)*255);
  });
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i],z=xyz[i+2];
    screen[i]=n*.5+(x*cos+z*sin-offset)*high;
    screen[i+1]=n*.5-(xyz[i+1]-centre)*high;
    screen[i+2]=(z*cos-x*sin)*high;
    const nx=normal[i]*cos+normal[i+2]*sin,nz=normal[i+2]*cos-normal[i]*sin;
    const light=Math.max(0,(nz<0?-1:1)*(.61*nz-.49*nx+.62*normal[i+1]));
    const shade=.595+.798*light;
    lit[i]=display(shade*pigment[i]);
    lit[i+1]=display(shade*pigment[i+1]);
    lit[i+2]=display(shade*pigment[i+2]);
  }
}

function raster(model,image,depth){
  const {width:n,data}=image;
  const {ids,screen,lit}=model;
  depth.fill(-Infinity);data.fill(0);
  for(let i=0;i<ids.length;i+=3){
    const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2];
    const x=screen[a],y=screen[a+1],z=screen[a+2];
    const bx=screen[b]-x,by=screen[b+1]-y,bz=screen[b+2]-z;
    const cx=screen[c]-x,cy=screen[c+1]-y,cz=screen[c+2]-z;
    const area=bx*cy-by*cx;
    if(Math.abs(area)<.001)continue;
    const x0=Math.max(0,Math.floor(x+Math.min(0,bx,cx))),x1=Math.min(n-1,Math.ceil(x+Math.max(0,bx,cx)));
    const y0=Math.max(0,Math.floor(y+Math.min(0,by,cy))),y1=Math.min(n-1,Math.ceil(y+Math.max(0,by,cy)));
    if(x0>x1||y0>y1)continue;
    const inv=1/area;
    for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){
      const u=((ix+.5-x)*cy-(iy+.5-y)*cx)*inv;
      const k=((iy+.5-y)*bx-(ix+.5-x)*by)*inv;
      if(u<0||k<0||u+k>1)continue;
      const at=iy*n+ix,d=z+u*bz+k*cz;
      if(d<=depth[at])continue;
      depth[at]=d;
      const f=1-u-k;
      data[4*at]=f*lit[a]+u*lit[b]+k*lit[c];
      data[4*at+1]=f*lit[a+1]+u*lit[b+1]+k*lit[c+1];
      data[4*at+2]=f*lit[a+2]+u*lit[b+2]+k*lit[c+2];
      data[4*at+3]=255;
    }
  }
}

export function paintedPortrait(size=640){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  let model,key,last,image,depth;
  function draw(ctx,profile,angle,face,x,y,size,mood,tie,sleeping=false){
    const next=JSON.stringify([profile,mood,tie,sleeping]);
    if(next!==key){model=pose(profile,mood,tie,sleeping);key=next;last=null;}
    const yaw=Math.round((.22+angle)*60)/60;
    if(!last||yaw!==last.yaw||face!==last.face){
      const target=canvas.getContext('2d');
      image??=target.createImageData(canvas.width,canvas.height);
      depth??=new Float32Array(canvas.width*canvas.height);
      project(model,yaw,canvas.width,face);
      raster(model,image,depth);
      target.putImageData(image,0,0);
      last={yaw,face};
    }
    ctx.drawImage(canvas,x-size/2,y-size/2,size,size);
  }
  return {draw,dispose(){model=image=depth=null;canvas.width=canvas.height=1;}};
}
