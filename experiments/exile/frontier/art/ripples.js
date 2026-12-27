import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { random, TAU } from './forms.js';

// A periodic field with independent broad ripples, fine capillaries and
// flecks. Its mip chain keeps distant highlights quiet while the camera moves.
export function waves(){
  const n=128,pixels=new Uint8Array(4*n*n),rng=random('skylark');
  for(let j=0;j<3;j++){
    const size=8<<j,layer=new Float32Array(size*size);
    for(let i=0;i<layer.length;i++)layer[i]=rng();
    const at=(x,y)=>layer[(x%size)+size*(y%size)];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x*size/n,v=y*size/n,a=u|0,b=v|0;
      const s=(1-Math.cos((u-a)*TAU*.5))*.5,t=(1-Math.cos((v-b)*TAU*.5))*.5;
      const f=(1-t)*((1-s)*at(a,b)+s*at(a+1,b))+t*((1-s)*at(a,b+1)+s*at(a+1,b+1));
      pixels[4*(x+y*n)+j]=Math.round(f*255);
    }
  }
  for(let j=3;j<pixels.length;j+=4)pixels[j]=rng()*255;
  const texture=new T.DataTexture(pixels,n,n);
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}
