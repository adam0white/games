// Distances are millimetres in the unscaled head. The identity follows
// the person. Inheriting the same workshop does not copy the last face.
import { random } from './forms.js';

const originals={
  // High left brow with a break, long nose and an off-centre smile.
  mara:{ridge:3.2,turn:-2.1,wing:1.1,chin:1.6,angle:-.43,malar:2.5,
    arch:2.6,slope:-1.3,brow:.93,mouth:1.10,cupid:.78,slant:1.56,mark:'brow',iris:0x466d61},
  // A high cheek line and a short, upturned tip.
  ivo:{ridge:-1.7,turn:2.8,wing:-1,chin:-1,angle:.34,malar:1.8,
    arch:-1.2,slope:-1.8,brow:1.24,mouth:.92,cupid:1.44,slant:-1.1,mark:'cheek',iris:0x587b7a},
  nell:{ridge:-2.1,turn:3.4,wing:.42,chin:1.1,angle:-.84,malar:3.1,
    arch:3.4,slope:1.9,brow:.71,mouth:.89,cupid:1.26,slant:.51,mark:'mole',iris:0x697133},
  // A flattened bridge, wider alae and straight, heavy brows.
  tam:{ridge:1.1,turn:-.7,wing:2.7,chin:2.9,angle:.94,malar:-1.1,
    arch:-1.4,slope:-2.4,brow:1.38,mouth:1.12,cupid:.34,slant:-.81,mark:'brow',iris:0x507a88},
  sefa:{ridge:1.8,turn:-2.7,wing:-.91,chin:-1.4,angle:-.26,malar:1.2,
    arch:1.76,slope:.4,brow:1.16,mouth:1.03,cupid:.71,slant:-1.52,mark:'lip',iris:0x77411c},
  varric:{ridge:4.4,turn:-3.3,wing:1.3,chin:3.3,angle:.82,malar:-1.7,
    arch:-.4,slope:2.3,brow:1.19,mouth:.94,cupid:.49,slant:.7,mark:'cleft',iris:0x566979},
  oda:{ridge:3.8,turn:-3.7,wing:.4,chin:3.8,angle:-.58,malar:-3.2,
    arch:1.76,slope:-2.9,brow:.91,mouth:1.12,cupid:.41,slant:-.58,mark:'mole',iris:0x655427},
  ren:{ridge:-1.6,turn:1.5,wing:2,chin:-1.3,angle:-.64,malar:1.4,
    arch:.23,slope:.77,brow:.74,mouth:1.03,cupid:1.21,slant:1.3,mark:'cleft',iris:0x704b24}
};

export function likeness(p){
  const id=p.identity??p.seed;
  const rand=random(id+'/likeness');
  const shape=Object.hasOwn(originals,id)&&p.role!=='hero'?originals[id]:{
    ridge:rand()*6-2.1,turn:rand()*5.4-2.9,wing:rand()*3-1.42,chin:rand()*4.4-2.2,
    angle:rand()*1.46-.77,malar:rand()*4.3-1.9,arch:rand()*4.6-1.37,slope:rand()*4.1-2,
    brow:.73+rand()*.46,mouth:.921+rand()*.167,cupid:.61+rand()*.69,slant:rand()*1.83-.96,
    mark:['','', 'mole','cleft','lip','cheek','',''][Math.floor(rand()*8)],iris:p.iris
  };
  p.likeness=shape;
  p.iris=shape.iris;
  p.lipWidth*=shape.mouth;
}
