import * as THREE from '../../../kitchen/vendor/r187/three.module.js';
import { paint, distanceDetail } from './forms.js';

// Joint positions are bind-space coordinates, the same frame as Form. Each
// actor has an independent skeleton. Materials and the brush map are shared.
const motions = new WeakMap();
export function motion(group, data) {
  if (data) motions.set(group, data);
  return motions.get(group);
}

export function rig() {
  const joints = [], ids = {}, bones = {}, rest = [];
  function add(key, parent, x, y, z) {
    const b = new THREE.Bone();
    b.name = key;
    b.rotation.order = 'YXZ';
    const at = new THREE.Vector3(x, y, z);
    b.position.copy(at);
    if (parent) {
      b.position.sub(rest[ids[parent]]);
      bones[parent].add(b);
    }
    bones[key] = b;
    ids[key] = joints.length;
    joints.push(b);
    rest.push(at);
  }
  function bind(group, form, centre, radius, scale = 1) {
    const mesh = new THREE.SkinnedMesh(form.geometry(scale), paint);
    mesh.name = group.name + ' · skin';
    mesh.castShadow = mesh.receiveShadow = true;
    distanceDetail(mesh,17);
    mesh.add(joints[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(joints));
    // Covers the complete family of poses, including a horizontal fall and
    // lifted equipment. Never reuse the first rendered pose as a bound.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(...centre), radius);
    group.add(mesh);
    return mesh;
  }
  return { add, bind, ids, bones, joints };
}

export function animate(group, state = {}) {
  const data = motions.get(group);
  if (data) data.update(data, state);
}

// Static painter materials are shared. A few scenes also have private
// shaders or light buffers, which must be retired with their owner.
const owned = new WeakMap();
export function own(group, ...resources) {
  const list = owned.get(group);
  if (list) list.push(...resources);
  else owned.set(group, resources);
}

export function dispose(group) {
  group.traverse(child => {
    if (child.isSkinnedMesh) child.skeleton.dispose();
    if (child.isMesh || child.isPoints) child.geometry.dispose();
    const list = owned.get(child);
    if (list) {
      for (const resource of list) resource.dispose();
      owned.delete(child);
    }
    motions.delete(child);
  });
  group.removeFromParent();
}
