// A colour set for each chapter, so the parts of the house look different. Only the floor, the blocks and the sky behind the room change.
// The pieces keep their colours everywhere (PIECE), and check.mjs proves that every set keeps its distance from them.
export const PIECE = {
  glow: 0xffe27a, lamp: 0xffc04d, beam: 0xffb347, door: 0xfff0c2, slab: 0xffb84d, ring: 0xc77dff, kid: 0x39d5c9, shade: 0x0d0822, rim: 0xc9a6ff,
  moth: 0xfff3a0, gem: 0x9ff7ff, gate: 0x53e0ff, plate: 0x1f8fb0, mirror: 0xdff6ff, button: 0xff6b3d, paper: 0xfffbe8,
};
// tile: how the floor is made. far: the wall behind the room. trim: small accents. night: the kind of window.
export const LOOKS = [
  { floor: [0x3a4296, 0x4852ad], wall: [0xe8788a, 0xf598a4, 0xd1607a], sky: ['#2d2580', '#0f0b2a'],      // Bedroom: indigo, soft pink
    far: 0x5a4fc0, trim: [0x7fd8c8, 0xffd27a, 0xd9c8ff], tile: 'board', night: 'curtain' },
  { floor: [0x6b2a55, 0x7d3664], wall: [0xf08bb8, 0xde78a8, 0xf7a3c8], sky: ['#5a2350', '#1c0a1c'],      // Hallway: plum
    far: 0x9a4a7c, trim: [0x7cc6d9, 0xffc98a, 0xffdff0], tile: 'carpet', night: 'pane' },
  { floor: [0x4d4d57, 0x5b5b66], wall: [0x9aa79c, 0xa3b0a5, 0x92a094], sky: ['#3c3c48', '#121218'],      // Stairs: stone
    far: 0x67718a, trim: [0xc98a5a, 0xe3c27a, 0xdde6e0], tile: 'stone', night: 'arch', leaf: 0x5f9a6a },
  { floor: [0x7a2626, 0x8c3230], wall: [0xc98a6a, 0xb97b5e, 0xd99c80], sky: ['#612424', '#1d0a0a'],      // Living room: red carpet
    far: 0x9c4d44, trim: [0x6fa8a0, 0xf0c070, 0xffe2c4], tile: 'carpet', night: 'curtain', leaf: 0x6fa05a },
  { floor: [0x1f5a3c, 0x296b49], wall: [0x9ccf7a, 0x84b965, 0x8fc470], sky: ['#17503c', '#06170f'],      // Kitchen: green tiles
    far: 0x3f8a72, trim: [0xff8f6b, 0xffd27a, 0xf2f7dc], tile: 'tile', night: 'pane' },
  { floor: [0x1c4676, 0x265388], wall: [0xa88f78, 0x94795f, 0xb39b84], sky: ['#17406f', '#050f1e'],      // Porch: night sea, wood
    far: 0x35589c, trim: [0xd9705f, 0xe8c98a, 0xe6eef5], tile: 'board', night: 'sky', leaf: 0x5aa07a },
  { floor: [0x4a1a8c, 0x58279e], wall: [0xff8fc4, 0xf27fb6, 0xff9fcd], sky: ['#43258a', '#120828'],      // Mirror hall: violet
    far: 0x6d3fb8, trim: [0x8fd0ff, 0xf5c96a, 0xffe6f4], tile: 'tile', night: 'arch' },
  { floor: [0x4a3826, 0x58442f], wall: [0xa98660, 0x9f7d57, 0xb5916a], sky: ['#463420', '#150e07'],      // Attic: old wood
    far: 0x7a5a3c, trim: [0xb8604c, 0xd9b45a, 0xf0dcb8], tile: 'board', night: 'round' },
];
// How far apart two colours look: the distance in CIE Lab.
export function apart(a, b) {
  const lab = hex => {
    const [r, g, b] = [16, 8, 0].map(s => (hex >> s & 255) / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
    const [x, y, z] = [(.4124 * r + .3576 * g + .1805 * b) / .9505, .2126 * r + .7152 * g + .0722 * b, (.0193 * r + .1192 * g + .9505 * b) / 1.089].map(v => (v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
