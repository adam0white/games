import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { height } from '../interior.js';
import { Form, TAU, tint } from './forms.js';
import { own } from './rig.js';

function occlusion(root,p) {
  const g=new Form();
  for(const item of p.solids){
    const w=item.r||item.w/2,d=item.r||item.d/2;
    const x=item.x,z=item.z,offset=p.site==='inn'?.013:.036;
    function v(i,k,a) {
      const angle=i*TAU/13;
      const X=x+k*(w+.146)*Math.cos(angle),Z=z+k*(d+.146)*Math.sin(angle);
      return g.v(X,height(p,X,Z)+offset,Z,[a,0,0]);
    }
    const center=v(0,0,.734),edge=[],inner=[];
    for(let i=0;i<13;i++){
      inner.push(v(i,.84,.548));
      edge.push(v(i,1.281,0));
    }
    for(let i=0;i<13;i++){
      const j=(i+1)%13;
      g.tri(center,inner[j],inner[i]);
      g.quad(inner[i],inner[j],edge[j],edge[i]);
    }
  }
  const geometry=g.geometry(),alpha=new Float32Array(g.color.length/3*4);
  for(let i=0;i<g.color.length/3;i++)alpha[i*4+3]=g.color[i*3];
  geometry.setAttribute('color',new T.BufferAttribute(alpha,4));
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    depthWrite:false,opacity:.691});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Ground shade';
  own(mesh,material);
  root.add(mesh);
}

// Warm beams through the house lattice and cool light from the sluice. The
// air fades into the room, leaving only thin streaks between the stone bars.
export function atmosphereDetails(ctx) {
  occlusion(ctx.group,ctx.p);
  const g=new Form();
  ctx.shaft=(x,y,z,yaw,color)=>{
    g.place(x,y,z,yaw,()=>{
      const inn=ctx.p.site==='inn';
      const t=inn?2.866:2.754;
      const depth=inn?3.874:4.628;
      const r=inn?.045:.092;
      for(let i=-3;i<=3;i++){
        const start=i*.192,end=i*.243+.614;
        const h=t-.158*Math.sin(i*7.152);
        const f=i%2?1:.816;
        g.face(tint(color,f),[[start-r,h,.232],[start+r,h,.232],[end+r,.047,depth,0],[end-r,.047,depth,0]]);
        if(inn)g.face(tint(color,.226),[[end-r,.045,depth],[end+r,.045,depth],
          [end-.341+r,.045,depth-1.471],[end-.341-r,.045,depth-1.471]]);
      }
    });
  };
  return ()=>{
    if(!g.xyz.length)return;
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
      depthWrite:false,opacity:.091,blending:T.AdditiveBlending});
    const mesh=new T.Mesh(g.geometry(),material);
    mesh.name='Rain light';
    mesh.renderOrder=1;
    own(mesh,material);
    ctx.group.add(mesh);
  };
}
