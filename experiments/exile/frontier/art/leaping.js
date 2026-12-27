// An expanding set of broken rings marks a stocked pool. Keep all pools in
// the same draw and use the river clock, which stops under reduced motion.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { TAU } from './forms.js';

export function dimples(){
  const p=[],uv=[],index=[];
  for(let j=0;j<3;j++)for(let i=0;i<=22;i++){
    const a=i*TAU/27+j*2.086,s=Math.sin(a),c=Math.cos(a),k=p.length/3;
    const taper=Math.min(1,i/3,(22-i)/4)*(.84+.162*Math.cos(7*a));
    for(const side of [-1,1]){
      p.push(s,0,c);
      uv.push(j/3,side*taper);
    }
    if(i)index.push(k-2,k-1,k,k,k-1,k+1);
  }
  // A fleck of spray gives away the centre of the rings for a moment.
  for(let j=0;j<6;j++){
    const a=j*2.397,s=Math.sin(a),c=Math.cos(a),k=p.length/3;
    for(const d of [-1,1,0]){
      p.push(s+.127*d*c,d?0:1,c-.127*d*s);uv.push(1+j*.12,d);
    }
    index.push(k,k+1,k+2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  return g;
}

export function ripples(clock){
  return new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      uniform float clock;
      varying float alpha;
      void main(){
        vec3 centre=instanceMatrix[3].xyz;
        float offset=centre.x*.382+centre.z*.617;
        float t=clock*.393+offset;
        vec3 point=position;
        if(uv.x<1.){
          float age=clock==0.?uv.x+.149:fract(t+uv.x);
          float fret=sin(position.x*9.+position.z*6.-clock*3.4);
          float d=.123+.706*age+.024*uv.y+.017*fret;
          point.xz*=d;
          point.z*=1.073;
          alpha=(.71+.213*fret)*smoothstep(.0,.083,age)*(1.-smoothstep(.617,1.,age));
        }else{
          float age=clock>0.?min(1.,fract(t)*6.19):1.;
          point.xz*=.072+.186*age;
          point.y=(position.y*.076+age*(1.-age)*.351)*uv.x;
          alpha=1.-age;
        }
        vec4 here=instanceMatrix*vec4(point,1.);
        gl_Position=projectionMatrix*modelViewMatrix*here;
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        gl_FragColor=vec4(.736,.912,.901,alpha);
        #include <colorspace_fragment>
      }`
  });
}
