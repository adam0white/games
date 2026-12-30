// Exile builds a pose graph from world facts. Only the active renderer draws it.
// This stream contains no save, account, network or simulation state. The Web
// player reads exactly one packet at a time, so the sender can keep immutable
// geometry and textures there and send bone poses and changes on later frames.
import {classify} from './classify.js';

export const FORMAT=0x414c4403;
const OPEN=1,TEXTURE=2,MATERIAL=3,LIGHT=4,OBJECT=5,REMOVE=6,REUSE=7,DEFORM=8;
const KEEP_FRAMES=120,MAX_BYTES=96*1024*1024;
// Two triangles per print. A growing trail fits the first mesh without reallocating.
const TRAIL_VERTICES=64*6;
const white={r:1,g:1,b:1},black={r:0,g:0,b:0};

export function createBridge(T){
  let raw=new ArrayBuffer(128*1024),ints=new Uint32Array(raw),floats=new Float32Array(raw),cursor=0;
  function reserve(words){
    if(cursor+words<=ints.length)return;
    const bytes=Math.max((cursor+words)*4,Math.min(MAX_BYTES,raw.byteLength*2));
    if(bytes>MAX_BYTES)throw Error('Scene exceeds the Unity transfer budget.');
    const next=new ArrayBuffer(bytes);
    new Uint32Array(next).set(ints);
    raw=next;ints=new Uint32Array(raw);floats=new Float32Array(raw);
  }
  const vector=v=>{floats[cursor++]=v.x;floats[cursor++]=v.y;floats[cursor++]=-v.z;};
  const color=c=>{floats[cursor++]=c.r;floats[cursor++]=c.g;floats[cursor++]=c.b;};
  function transform(p,q,s){
    vector(p);
    floats[cursor++]=-q.x;floats[cursor++]=-q.y;floats[cursor++]=q.z;floats[cursor++]=q.w;
    floats[cursor++]=s.x;floats[cursor++]=s.y;floats[cursor++]=s.z;
  }
  function matrix(a){
    for(let i=0;i<16;i++)floats[cursor++]=((i&3)===2)!==((i>>2)===2)?-a[i]:a[i];
  }
  const pos=new T.Vector3(),scale=new T.Vector3(),rot=new T.Quaternion(),m=new T.Matrix4(),tmp=new T.Matrix4();
  const info={kind:0,values:new Float32Array(48),textures:[null,null,null,null]},textureIds=new Uint32Array(4);
  const cache=new Map();
  let serial=0,iteration=0,stats;
  function use(key,op){
    let rec=cache.get(key);
    if(!rec){
      rec={id:++serial,op,seen:0,version:-1};
      cache.set(key,rec);
    }
    rec.seen=iteration;
    return rec;
  }
  function texture(t){
    if(!t)return 0;
    const rec=use(t,TEXTURE);
    if(rec.version===t.version)return rec.id;
    const {width:w,height:h,data}=t.image;
    if(!data||!w||!h)throw Error('Missing texture data.');
    const n=w*h,channels=data.length/n;
    if((channels|0)!==channels||channels<1||channels>4||data.BYTES_PER_ELEMENT!==1)throw Error('Invalid texture.');
    reserve(n+5);
    ints[cursor++]=TEXTURE;ints[cursor++]=rec.id;ints[cursor++]=w;ints[cursor++]=h;
    ints[cursor++]=+t.generateMipmaps|(t.wrapS===T.RepeatWrapping?2:0)|(t.wrapT===T.RepeatWrapping?4:0)|
      (t.magFilter===T.NearestFilter?8:0)|(t.colorSpace===T.SRGBColorSpace?16:0);
    if(channels===4&&!t.flipY){
      new Uint8Array(raw,cursor*4,n*4).set(data);cursor+=n;
    }else{
      for(let y=0;y<h;y++){
        let j=channels*w*(t.flipY?h-1-y:y);
        for(let i=0;i<w;i++,j+=channels)ints[cursor++]=data[j]|(channels>1?data[j+1]<<8:0)|
          (channels>2?data[j+2]<<16:0)|((channels>3?data[j+3]:255)<<24);
      }
    }
    rec.version=t.version;stats.textures++;
    return rec.id;
  }
  function material(o,mat){
    const rec=use(mat,MATERIAL);
    if(rec.done===iteration)return rec.id;
    rec.done=iteration;
    info.kind=0;info.values.fill(0);info.textures.fill(null);
    classify(o,mat,info);
    for(let i=0;i<4;i++)textureIds[i]=texture(info.textures[i]);
    reserve(65);
    const start=cursor;
    ints[cursor++]=MATERIAL;ints[cursor++]=rec.id;ints[cursor++]=info.kind;
    ints[cursor++]=mat.side|(mat.transparent?4:0)|(mat.depthWrite?8:0)|
      (mat.blending===T.AdditiveBlending?16:0)|(mat.depthTest?32:0);
    ints[cursor++]=o.renderOrder;
    color(mat.color??white);floats[cursor++]=mat.opacity??1;
    floats.set(info.values,cursor);cursor+=48;
    ints.set(textureIds,cursor);cursor+=4;
    const words=cursor-start;
    if(!rec.last)rec.last=new Uint32Array(words);
    let equal=true;
    for(let i=0;i<words;i++)if(rec.last[i]!==ints[start+i]){equal=false;rec.last[i]=ints[start+i];}
    if(equal)cursor=start;
    else stats.materials++;
    return rec.id;
  }
  function light(o,shadows){
    if(!o.intensity)return;
    const kind=o.isDirectionalLight?1:o.isHemisphereLight?2:o.isPointLight?3:o.isAmbientLight?4:0;
    if(!kind)return;
    reserve(20);
    ints[cursor++]=LIGHT;ints[cursor++]=kind;
    color(o.color);floats[cursor++]=o.intensity;
    if(kind===2)color(o.groundColor);
    if(kind===3){
      vector(pos.setFromMatrixPosition(o.matrixWorld));
      floats[cursor++]=o.distance||40;floats[cursor++]=o.decay;
    }
    if(kind===1){
      pos.setFromMatrixPosition(o.matrixWorld);vector(pos);
      vector(pos.setFromMatrixPosition(o.target.matrixWorld));ints[cursor++]=+(shadows&&o.castShadow);
    }
  }
  // Packed vertex buffers follow Unity's vertex attribute order. The sole
  // change of handedness is here, before the render thread sees the data.
  function positions(p,n){
    for(let i=0;i<n;i++){
      floats[cursor++]=p.getX(i);floats[cursor++]=p.getY(i);floats[cursor++]=-p.getZ(i);
    }
  }
  function vertices(a,n,points,split){
    const {position:p,normal,uv,channel,branch,coating,portrait,sheen,power,seed,travel,sprite}=a;
    const extra=channel??branch,c=a.color??a.shade;
    if(split)positions(p,n);
    for(let i=0;i<n;i++){
      const begin=cursor;
      if(!split){
        floats[cursor++]=p.getX(i);floats[cursor++]=p.getY(i);floats[cursor++]=-p.getZ(i);
      }
      floats[cursor++]=normal?normal.getX(i):0;
      floats[cursor++]=normal?normal.getY(i):1;
      floats[cursor++]=normal?-normal.getZ(i):0;
      floats[cursor++]=c?c.getX(i):1;floats[cursor++]=c?c.getY(i):1;
      floats[cursor++]=c?c.getZ(i):1;floats[cursor++]=c?.itemSize===4?c.getW(i):1;
      floats[cursor++]=uv?uv.getX(i):0;floats[cursor++]=uv?uv.getY(i):0;
      if(extra){
        floats[cursor++]=extra.getX(i);floats[cursor++]=extra.getY(i);
        floats[cursor++]=extra.getZ(i);floats[cursor++]=extra.getW(i);
      }else if(points){
        floats[cursor++]=sprite?sprite.getX(i):power?.getX(i)??0;
        floats[cursor++]=sprite?sprite.getY(i):seed?.getX(i)??0;
        ints[cursor++]=0;ints[cursor++]=0;
      }else{
        floats[cursor++]=(coating??portrait)?.getX(i)??0;floats[cursor++]=sheen?.getX(i)??0;
        floats[cursor++]=power?.getX(i)??0;floats[cursor++]=seed?.getX(i)??0;
      }
      floats[cursor++]=travel?.getX(i)??0;ints[cursor++]=0;
      if(points){
        for(let j=1;j<4;j++){
          ints.copyWithin(cursor,begin,begin+18);
          floats[cursor+10]=+(j===1||j===2);floats[cursor+11]=+(j>=2);cursor+=18;
        }
      }
    }
  }
  function geometry(o,g,n,bones,split,range){
    const a=g.attributes,index=g.index?.array,points=o.isPoints;
    const size=points?n*4:n,count=points?n*6:range;
    reserve(16+size*18+count+(bones?bones.length*17+2*n:0));
    ints[cursor++]=size;ints[cursor++]=count;ints[cursor++]=bones?.length??0;
    if(!g.boundingSphere)g.computeBoundingSphere();
    const bounds=o.isSkinnedMesh?o.boundingSphere:g.boundingSphere;
    vector(bounds.center);floats[cursor++]=o.frustumCulled?bounds.radius:10000;
    vertices(a,n,points,split);
    if(points){
      for(let j=0;j<size;j+=4){
        ints[cursor++]=j;ints[cursor++]=j+2;ints[cursor++]=j+1;
        ints[cursor++]=j;ints[cursor++]=j+3;ints[cursor++]=j+2;
      }
    }else for(let i=0;i<count;i+=3){
      ints[cursor++]=index?index[i]:i;ints[cursor++]=index?index[i+2]:i+2;ints[cursor++]=index?index[i+1]:i+1;
    }
    if(bones){
      for(let i=0;i<bones.length;i++){
        ints[cursor++]=bones.indexOf(bones[i].parent);
        matrix(tmp.multiplyMatrices(o.skeleton.boneInverses[i],o.bindMatrix).elements);
      }
      for(const attr of [a.skinIndex,a.skinWeight]){
        if(attr.array.length!==n*4||attr.array.BYTES_PER_ELEMENT!==1)throw Error('Invalid skin.');
        new Uint8Array(raw,cursor*4,n*4).set(attr.array);cursor+=n;
      }
    }
    stats.meshes++;stats.vertices+=size;
  }
  function draw(o,scene,camera,renderer){
    if(o.isLight){light(o,renderer.shadowMap.enabled);return;}
    const g=o.geometry,mat=o.material;
    if(!g||!mat?.visible||o.isInstancedMesh&&!o.count)return;
    o.onBeforeRender(renderer,scene,camera,g,mat,null);
    mat.onBeforeRender(renderer,scene,camera,g,o,null);
    const a=g.attributes;
    const first=g.drawRange.start,limit=g.index?.count??a.position.count,count=Math.min(g.drawRange.count,limit-first);
    if(count<=0)return;
    const bones=o.skeleton?.bones,instances=o.isInstancedMesh?o.count:0;
    const split=!bones&&!o.isPoints&&a.position.usage===T.DynamicDrawUsage;
    let n=o.isPoints?first+count:a.position.count,range=limit;
    // Batches such as birds and leaves reserve more room than they draw.
    // Trim a changing index buffer to the vertices its active prefix uses.
    if(split&&first===0&&count<limit&&g.index?.usage===T.DynamicDrawUsage){
      n=0;range=count;
      for(let i=0;i<count;i++)n=Math.max(n,g.index.array[i]+1);
    }
    const id=material(o,mat);
    const rec=use(o,OBJECT);
    // Rain, footprints and projectiles share a non-indexed triangle buffer.
    // Round the active prefix up to keep the same Unity mesh across small changes.
    // Shrink at a quarter full, leaving room for the count to fluctuate.
    if(split&&!g.index&&first===0&&count<limit&&count%3===0&&limit%3===0){
      const keep=rec.geometry===g&&rec.n>=count&&rec.n<=limit&&rec.n<count*4;
      n=range=keep?rec.n:Math.min(limit,Math.max(TRAIL_VERTICES,3*2**Math.ceil(Math.log2(count/3))));
    }
    let version=g.index?.version??0;
    for(const k in a)if(!split||k!=='position')version+=(a[k].version??a[k].data?.version??0);
    const upload=rec.geometry!==g||rec.version!==version||rec.n!==n||rec.range!==range||rec.split!==split;
    // Wind, ropes and streamers can update positions without resending
    // colours, UVs, normal vectors, indices or the mesh allocation.
    if(split&&!upload&&rec.motion!==a.position.version){
      reserve(7+n*3);
      ints[cursor++]=DEFORM;ints[cursor++]=rec.id;ints[cursor++]=n;
      if(!g.boundingSphere)g.computeBoundingSphere();
      vector(g.boundingSphere.center);
      floats[cursor++]=o.frustumCulled?g.boundingSphere.radius:10000;
      positions(a.position,n);
    }
    rec.motion=a.position.version;
    reserve(24);
    const start=cursor;
    ints[cursor++]=OBJECT;ints[cursor++]=rec.id;ints[cursor++]=id;
    ints[cursor++]=+upload|(o.castShadow?2:0)|(o.receiveShadow?4:0)|(instances?8:0)|(split?16:0);
    ints[cursor++]=o.isPoints?first*6:first;ints[cursor++]=o.isPoints?count*6:count;
    ints[cursor++]=instances;
    o.matrixWorld.decompose(pos,rot,scale);
    transform(pos,o.isSprite?camera.quaternion:rot,scale);
    const header=cursor;
    if(upload){
      geometry(o,g,n,bones,split,range);
      rec.range=range;rec.split=split;
      rec.geometry=g;rec.version=version;rec.n=n;
    }
    const tail=cursor;
    if(bones){
      reserve(bones.length*10);
      for(const bone of bones)transform(bone.position,bone.quaternion,bone.scale);
    }
    if(instances){
      reserve(instances*20);
      const c=o.instanceColor;
      for(let i=0;i<instances;i++){
        o.getMatrixAt(i,m);matrix(tmp.multiplyMatrices(o.matrixWorld,m).elements);
        floats[cursor++]=c?c.getX(i):1;floats[cursor++]=c?c.getY(i):1;
        floats[cursor++]=c?c.getZ(i):1;floats[cursor++]=1;
      }
    }
    // Compare the actual Float32 pose, flags and instance tints. A reuse
    // still means visible this frame, including the first frame after hiding.
    // Mesh bytes are sent only on upload and never retained in this copy.
    const fields=header-start-2,words=fields+cursor-tail;
    let same=!upload;
    if(!rec.pose||rec.pose.length!==words){
      rec.pose=new Uint32Array(words);same=false;
    }
    const last=rec.pose;
    for(let i=0;i<fields;i++){
      const value=i===1?ints[start+3]&~1:ints[start+2+i];
      if(last[i]!==value){last[i]=value;same=false;}
    }
    for(let i=tail,j=fields;i<cursor;i++,j++){
      if(last[j]!==ints[i]){last[j]=ints[i];same=false;}
    }
    if(same){ints[start]=REUSE;cursor=start+2;stats.reused++;}
    stats.objects++;stats.instances+=instances;
  }
  function frame(scene,camera,renderer,quality){
    iteration++;
    stats={objects:0,reused:0,meshes:0,vertices:0,materials:0,textures:0,instances:0};
    cursor=0;reserve(60);
    ints[cursor++]=FORMAT;ints[cursor++]=OPEN;ints[cursor++]=iteration;
    ints[cursor++]=quality==='high'?2:quality==='light'?0:1;
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    camera.matrixWorld.decompose(pos,rot,scale);
    transform(pos,rot,scale);
    floats[cursor++]=camera.near;floats[cursor++]=camera.far;
    floats[cursor++]=camera.fov;floats[cursor++]=camera.aspect;
    floats.set(camera.projectionMatrix.elements,cursor);cursor+=16;
    color(scene.background?.isColor?scene.background:black);
    const fog=scene.fog;
    ints[cursor++]=fog?(fog.isFogExp2?2:1):0;
    color(fog?.color??black);floats[cursor++]=fog?.near??0;floats[cursor++]=fog?.far??0;
    floats[cursor++]=fog?.density??0;
    floats[cursor++]=camera.userData.focusDistance??0;
    scene.traverseVisible(o=>draw(o,scene,camera,renderer));
    for(const [key,r] of cache)if(iteration-r.seen>KEEP_FRAMES){
      reserve(3);ints[cursor++]=REMOVE;ints[cursor++]=r.op;ints[cursor++]=r.id;cache.delete(key);
    }
    const packet=new Uint8Array(raw,0,cursor*4);
    // Release startup geometry after a normal frame. Keep one MiB for
    // movement so a busy meadow cannot pin a 64 MiB buffer for the session.
    if(raw.byteLength>4*1024*1024&&packet.byteLength<=1024*1024){
      raw=new ArrayBuffer(1024*1024);ints=new Uint32Array(raw);floats=new Float32Array(raw);
    }
    return packet;
  }
  return {frame,get info(){return stats;}};
}
