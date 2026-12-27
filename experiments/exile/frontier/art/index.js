// Each actor faces local +Z at rest, with feet at y=0 and dimensions in
// metres. Animate the rider first, then supply it as state.rider when
// animating its mount. This places the reins on the posed grip bones.
// Change equipment with setGear and call dispose when removing a subject.
//
// scripts/exile-blender-face.py builds both editable head meshes. It writes
// facial-surface.js for runtime use. sculpture.js decodes the mirrored halves,
// portrait.js and equine.js attach features and weights, then appearance.js
// shapes the whole human head including hair and headwear. The geometry and
// animation checks are in scripts/exile-art.test.mjs.
export { person, setGear } from './people.js';
export { animate, dispose } from './rig.js';
export { skins, hairs } from './cloth.js';
export { sizes } from './sizes.js';
export { prop } from './places.js';
export { animal } from './creatures.js';
