// Snow loads the upper surfaces of real branches. Blossoms and ripe fruit hang
// from the lower ones. Sampling the same models also preserves the difference
// between the three broadleaf crowns and the two high-country firs.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { wildModel } from '../wild.js';
import { sightline, partBranches } from './sightline.js';
import { Form, mix, paint, random, TAU, tint } from './forms.js';

const firs=3;
export const treeKind=n=>n.z< -78||n.y>19?firs+n.variant%2:n.variant;
function leaves(kind,bare){
  const model=wildModel('tree'+kind+(bare?'W':'')),{position:p,color:c}=model.attributes;
  const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),e=new T.Vector3(),f=new T.Vector3();
  const facets=[],index=model.index.array;
  const vertices=[],lobe=new Uint16Array(p.count),n=model.attributes.normal;
  const vertex=i=>vertices[i]??={id:i,x:p.getX(i),y:p.getY(i),z:p.getZ(i),
    u:n.getX(i),v:n.getY(i),w:n.getZ(i)};
  let next=0;
  for(let j=0;j<index.length;j+=3){
    const i=index[j];
    if(model.attributes.uv.getX(i)>=0||p.getY(i)<.73||!bare&&(c.getY(i)<.85*c.getX(i)||c.getY(i)<c.getZ(i)))continue;
    const b0=index[j+1],d0=index[j+2];
    const patch=lobe[i]||lobe[b0]||lobe[d0]||++next;
    lobe[i]=lobe[b0]=lobe[d0]=patch;
    a.fromBufferAttribute(p,i);
    b.fromBufferAttribute(p,index[j+1]);d.fromBufferAttribute(p,index[j+2]);
    e.subVectors(b,a).cross(f.subVectors(d,a));
    const area=e.length();
    if(area<.002)continue;
    e.multiplyScalar(1/area);
    const x=(a.x+b.x+d.x)/3,y=(a.y+b.y+d.y)/3,z=(a.z+b.z+d.z)/3;
    // Small interior lobes are hidden beneath the outer leaves.
    if(kind<firs&&x*x+z*z<1.53&&y<5.36)continue;
    facets.push({x,y,z,up:e.y,patch,area:area*.5,pts:[vertex(i),vertex(b0),vertex(d0)]});
  }
  model.dispose();
  return facets;
}

function cluster(g,f,r,c,fruit) {
  const {x,y,z}=f;
  const a=Math.atan2(x,z),s=Math.sin(a),t=Math.cos(a);
  const radius=fruit?.071:.101;
  for(let j=0;j<(fruit?3:5);j++){
    const h=j*2.399,d=(j?1.48+r()*.47:.18)*radius;
    const side=Math.cos(h)*d;
    const u=x+t*side+s*.094,v=z-s*side+t*.094;
    const lift=fruit?-.13-r()*.095:Math.sin(h)*d;
    const col=tint(c,.76+.4*r());
    if(fruit){
      g.oval(col,u,y+lift,v,radius,radius*1.1,radius,4,2);
      g.face(0x675130,[[x-.015,y,z],[x+.014,y,z],[u,y+lift,v]]);
    }
    else{
      // Each spray has a dark fold underneath, visible from the road.
      const w=radius*(.71+.55*r()),yy=y+lift;
      const k=g.v(u,yy+.044,v,col,1.04);
      for(let n=0;n<6;n++){
        const h=n*TAU/6+j,dx=Math.cos(h)*w;
        g.v(u+t*dx+s*w*.51,yy+Math.sin(h)*w*(n%2?.66:.94),v-s*dx+t*w*.51,col,n%2?.72:1.08);
        g.tri(k,k+1+n,k+1+(n+1)%6);
      }
    }
  }
}
const rime=0xcadae6,snow=0xf2f6fa,cream=0xffefd6;
function sprig(facets,kind,season){
  const g=new Form(),r=random(kind+' canopy '+season);
  const winter=season==='winter',autumn=season==='autumn',fruit=season==='summer';
  const col=winter?rime:autumn?[0xcf6738,0xec9e39,0xc94a2a][kind]:
    fruit?[0xe39836,0xb83626,0xb95921][kind]:[cream,0xffc9c1,0xe0da8a][kind];
  const colors=[],paints=[],vertices=[];
  function grow(p,c){
    const bare=winter&&kind<firs,k=bare?.014:winter?.064:.044;
    return vertices[p.id]??=g.v(p.x+p.u*k,p.y+p.v*k+(bare?.017:winter?.039:0),p.z+p.w*k,
      c,.891+.172*p.v+.061*Math.cos(p.id*6.71));
  }
  for(const f of facets){
    if(fruit){
      if(f.y<5.69&&f.up<.12&&r()<f.area*.174)cluster(g,f,r,col,true);
      continue;
    }
    // A branch changes colour as a unit. Use the existing smooth normals
    // at the exposed edge to turn the snow down over the needles.
    const chance=colors[f.patch]??=r();
    if(winter){
      if(f.up<(kind>=firs?.195:.37))continue;
    }else if(autumn){
      if(chance>.679)continue;
    }else{
      // Leave visible foliage between blossoms. Coating a whole branch
      // with blossom colour made it look like a floating rock.
      if(chance<=[.162,.268,.094][kind]&&r()<f.area*.936)cluster(g,f,r,col,false);
      continue;
    }
    const shade=paints[f.patch]??=winter?mix(0xbfd2e6,snow,.43+.44*chance):mix(col,0xbb3721,.212+chance*.51);
    const a=grow(f.pts[0],shade),b=grow(f.pts[1],shade),d=grow(f.pts[2],shade);
    g.tri(a,b,d);
    if(winter&&f.up<.45&&r()<.208){
      const tip=f.pts.reduce((a,b)=>a.y<b.y?a:b);
      const x=tip.x+tip.u*.092,y=tip.y+tip.v*.088+.045,z=tip.z+tip.w*.092;
      const h=(kind>=firs?.31:.156)*(.31+r()*.83);
      g.face(0xb8d5e8,[[x-.083,y+.06,z+.071],[x,y-h,z,1.22],[x+.073,y+.042,z-.076]]);
    }else if(autumn&&f.up<.31&&r()<f.area*.38){
      const {x,y,z}=f,a=Math.atan2(x,z),u=.186*Math.sin(a),v=.186*Math.cos(a);
      for(const s of [-1,1]){
        g.face(tint(shade,1.28),[[x,y,z],[x+u-s*v*.54,y+.093,z+v+s*u*.54],
        [x+u*1.55-s*v*.73,y-.12,z+v*1.55+s*u*.73],[x+u*.83,y-.177,z+v*.83]]);
      }
    }
  }
  const geometry=g.geometry(1,false);
  // Only compact arrays survive. All instances share one dynamic draw.
  const {position,normal,color}=geometry.attributes;
  const result={p:position.array,n:normal.array,c:color.array,index:geometry.index.array};
  geometry.dispose();
  return result;
}

export function windMaterial(clock,gust,canopy=false){
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.customProgramCacheKey=()=>canopy?'seasonal canopy':'flower stems';
  material.onBeforeCompile=shader=>{
    shader.uniforms.stirTime=clock;shader.uniforms.stirGust=gust;
    if(canopy){
      partBranches(shader,canopy);
      shader.uniforms.fleck={value:paint.map};
      shader.fragmentShader='uniform sampler2D fleck; varying vec2 crownUV;\n'+shader.fragmentShader
        .replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb *= .62 + .47 * texture2D(fleck, crownUV).r;');
    }
    const start='uniform float stirTime; uniform float stirGust;\n'+(canopy?'attribute vec4 branch; varying vec2 crownUV;\n':'');
    const motion=canopy?`
      crownUV=vec2(position.x+position.z*.71,position.y-position.z*.413)*.436;
      float a=stirTime*1.61+branch.z;
      float b=stirTime*3.3+branch.w;
      transformed.xz+=branch.xy*stirGust*(.24+sin(a)*.8+.3*sin(b));`:`
      float a=stirTime*1.61+instanceMatrix[3].x*.49+instanceMatrix[3].z*.28;
      float b=stirTime*3.3+position.z*4.;
      transformed.x+=max(position.y-.084,0.)*stirGust*(sin(a)*.8+.3*sin(b))*.115;`;
    shader.vertexShader=start+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+motion);
  };
  return material;
}

function stream(array,n,normalize=false){
  return new T.BufferAttribute(array,n,normalize).setUsage(T.DynamicDrawUsage);
}
function upload(attr,n){
  attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true;
}

export function canopy(scene,clock,gust) {
  const faces=[],cache=[],max=20224,line=sightline();
  const geo=new T.BufferGeometry();
  const position=stream(new Float32Array(max*3),3);
  const normal=stream(new Int8Array(max*3),3,true),color=stream(new Uint8Array(max*3),3,true);
  const branch=stream(new Float32Array(max*4),4);
  const index=stream(new Uint16Array(max*3),1);
  geo.setAttribute('position',position);geo.setAttribute('normal',normal);
  geo.setAttribute('color',color);geo.setAttribute('branch',branch);geo.setIndex(index);
  const mesh=new T.Mesh(geo,windMaterial(clock,gust,line));
  mesh.name='Seasonal crowns';mesh.frustumCulled=false;mesh.visible=false;
  mesh.receiveShadow=true;scene.add(mesh);
  let size=0,count=0,season='';
  function begin(next){
    if(next!==season){cache.length=0;season=next;}
    size=count=0;
  }
  function add(n){
    const k=treeKind(n);
    if(k>=firs&&season!=='winter')return;
    const bare=k<firs&&season==='winter',key=bare?k+5:k;
    const item=cache[k]??=sprig(faces[key]??=leaves(k,bare),k,season);
    const {p,c,n:v,index:ix}=item;
    if(size+p.length/3>max||count+ix.length>index.count)return;
    const s=Math.sin(n.angle),t=Math.cos(n.angle),a=n.x*.49+n.z*.28;
    const shade=.854+(n.key*17%13)*.02;
    for(let i=0;i<ix.length;i++)index.setX(count++,size+ix[i]);
    for(let i=0;i<p.length;i+=3){
      const h=p[i+1],u=(h-.05)*n.scale*.009;
      position.setXYZ(size,n.x+(p[i]*t+p[i+2]*s)*n.scale,n.y+h*n.scale,n.z+(p[i+2]*t-p[i]*s)*n.scale);
      normal.setXYZ(size,v[i]*t+v[i+2]*s,v[i+1],v[i+2]*t-v[i]*s);
      color.setXYZ(size,Math.min(1,c[i]*shade),Math.min(1,c[i+1]*shade),Math.min(1,c[i+2]*shade));
      branch.setXYZW(size,u,-.23*u,a,p[i+2]*4);
      size++;
    }
  }
  function end(){
    geo.setDrawRange(0,count);mesh.visible=count>0;
    if(!count)return;
    upload(position,size);upload(normal,size);upload(color,size);upload(branch,size);upload(index,count);
  }
  return {begin,add,end,aim:line.update,dispose(){geo.dispose();mesh.material.dispose();mesh.removeFromParent();}};
}
