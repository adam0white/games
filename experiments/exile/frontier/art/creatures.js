import * as THREE from '../../../kitchen/vendor/r187/three.module.js';
import { waterlife } from './waterlife.js';
import { quadruped } from './herd.js';

export function animal(kind,opts={}) {
  const group=new THREE.Group();
  group.name='Exile · '+kind;
  if(kind==='bird'||kind==='heron'||kind==='fish')waterlife(group,kind,opts);
  else quadruped(group,kind,opts);
  return group;
}
