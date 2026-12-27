import * as THREE from '../../../kitchen/vendor/r187/three.module.js';
import { hand } from './gear.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const offset = new THREE.Euler(0,0,0,'YXZ');

// Place a free prop joint at a wrist, relative to the pelvis. This avoids
// scene-space inverses, works before the actor is added and lets gear move
// to a belt without changing the hierarchy of the skin.
export function grip(b, item, side, pitch=0, yaw=0, roll=0) {
  const at=item.position, q=item.quaternion;
  at.set(0,hand[1]-.884,hand[2]-.013);
  q.setFromEuler(offset.set(pitch,yaw,roll));
  for(let joint=b['hand'+side];joint!==b.root;joint=joint.parent) {
    at.applyQuaternion(joint.quaternion).add(joint.position);
    q.premultiply(joint.quaternion);
  }
}

export function arms(b,s,x,elbow,z=.12,yaw=0,wrist=0,across=0) {
  b['arm'+s].rotation.set(x,yaw,s*z);
  b['elbow'+s].rotation.set(elbow,0,-s*across);
  b['hand'+s].rotation.set(wrist,0,0);
}


// Two-bone inverse kinematics. The target and elbow pole are pelvis-local.
// Solve both arm segments before placing a prop between the hands.
const shoulder=new THREE.Vector3(), aim=new THREE.Vector3(), jointDir=new THREE.Vector3();
const foreDir=new THREE.Vector3(), bind=new THREE.Vector3(), poleDir=new THREE.Vector3();
const torso=new THREE.Quaternion(), upper=new THREE.Quaternion(), lower=new THREE.Quaternion();
export function reach(b,side,x,y,z,px,py,pz) {
  const arm=b['arm'+side], elbow=b['elbow'+side], wrist=b['hand'+side];
  const chest=b.chest, spine=b.spine;
  torso.copy(spine.quaternion).multiply(chest.quaternion);
  shoulder.copy(arm.position).applyQuaternion(chest.quaternion).add(chest.position)
    .applyQuaternion(spine.quaternion).add(spine.position);
  aim.set(x,y,z).sub(shoulder);
  const len=clamp(aim.length(),.058,.615);
  aim.normalize();
  poleDir.set(px,py,pz);
  poleDir.addScaledVector(aim,-poleDir.dot(aim)).normalize();
  const a=.2881, c=.3284;
  const mid=(a*a-c*c+len*len)/(2*len);
  jointDir.copy(aim).multiplyScalar(mid).addScaledVector(poleDir,Math.sqrt(Math.max(0,a*a-mid*mid)));
  foreDir.copy(aim).multiplyScalar(len).sub(jointDir).normalize();
  upper.setFromUnitVectors(bind.copy(elbow.position).normalize(),jointDir.normalize());
  lower.setFromUnitVectors(bind.copy(wrist.position).add(shoulder.set(0,hand[1]-.884,hand[2]-.013)).normalize(),foreDir);
  arm.quaternion.copy(torso.invert()).multiply(upper);
  elbow.quaternion.copy(upper.invert()).multiply(lower);
  wrist.quaternion.identity();
}

export function legs(b,s,thigh,knee,toe,open=0,bend=0) {
  b['hip'+s].rotation.set(thigh,-s*.032,s*open);
  b['knee'+s].rotation.set(knee,0,-s*bend);
  b['foot'+s].rotation.set(toe,0,0);
}
