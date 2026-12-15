// Close-up title scene and effects for the honey run. Everything is geometry,
// including the starbursts. All clocks here belong to the view.
import { THREE as T, honeyModel, hillModel } from './models.js';
import { flowerGeometry } from './garden.js';
import { C, HZ } from './sim.js';

const gold = '#ffca39', pearl = '#fff6a2';

export function instances(world, geometry, material, capacity) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.count = 0;
  world.add(mesh);
  return mesh;
}

export function insects(world, source, material, n, shadow) {
  const geo = source.clone();
  for (const name of ['aTint', 'aAnim']) geo.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(n * 3), 3));
  const mesh = instances(world, geo, material, n);
  mesh.castShadow = shadow;
  return mesh;
}

// Soft contact patches ground the ants when shadow mapping is off. The texture
// is generated once per scene and shared by every insect, including fliers.
export function shadows(world, n) {
  const size = 32, alpha = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + 0.5) / 16 - 1, y = (Math.floor(i / size) + 0.5) / 16 - 1;
    alpha[i * 4 + 3] = 180 * Math.max(0, 1 - x * x - y * y) ** 2;
  }
  const map = new T.DataTexture(alpha, size, size);
  map.magFilter = T.LinearFilter; map.needsUpdate = true;
  const mat = new T.MeshBasicMaterial({ color: '#20152c', transparent: true, depthWrite: false, map });
  return instances(world, new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, n);
}

function basic(color, options = {}) { return new T.MeshBasicMaterial({ color, toneMapped: false, ...options }); }
function rings(world, radius, width, color) {
  const ring = new T.Mesh(new T.RingGeometry(radius - width, radius, 64).rotateX(-Math.PI / 2),
    basic(color, { transparent: true, depthWrite: false }));
  world.add(ring);
  return ring;
}

export function honeyEffect(view, colors) {
  const { world, sim, geos, unitMat } = view;
  const jewel = honeyModel(), focus = new T.Group();
  focus.add(jewel); world.add(focus);
  const circle = rings(focus, C.pickup, 0.14, gold);
  const timer = rings(focus, C.pickup + 0.32, 0.24, pearl);
  timer.geometry.rotateY(Math.PI / 2);
  const sparks = instances(focus, new T.OctahedronGeometry(0.11), basic(pearl), 12);
  // The flight from hill to hill follows the simulation clock exactly.
  const swarm = insects(world, geos.wasp, unitMat, 13, false);
  const matrix = new T.Object3D(), tint = new T.Color();
  const pollen = instances(world, new T.IcosahedronGeometry(0.12), basic(gold), 48);
  const track = new T.Vector3();
  const trail = [];
  let sampled = -1;
  function frame(time) {
    const d = sim.honey, left = (d.ready - sim.tick) / HZ;
    const u = sim.byId.get(d.carrier), p = u && view.pos.get(u.id);
    focus.position.set(p?.x ?? d.x, 0, p?.y ?? d.y);
    const waiting = left > 0;
    const h = u ? (u.fly ? 1.4 : u.kind === 'beetle' ? 1.6 : 1.1) : 0.6;
    const suspension = waiting ? Math.min(1, left / 0.65) : 0;
    jewel.scale.setScalar((u ? 0.54 : 0.81) * (1 - suspension * 0.45));
    jewel.rotation.y = time * 0.9;
    jewel.position.y = h + 3.3 * suspension * (2 - suspension) + Math.sin(time * 3.4) * 0.14;
    circle.position.y = 0.52;
    circle.material.color.set(u ? colors[u.team] : gold);
    circle.material.opacity = 0.85 + 0.15 * Math.sin(time * 5);
    timer.position.y = 0.54;
    const frac = waiting ? 1 - left / (d.lastTeam >= 0 ? 0.5 : d.round ? C.respawn : 6) : u ? u.hp / u.maxHp : 1;
    timer.geometry.setDrawRange(0, 6 * Math.ceil(64 * Math.max(0, frac)));
    timer.material.color.set(u ? pearl : '#fffad4');
    timer.material.opacity = waiting ? 0.9 : 0.65;
    sparks.count = 12;
    for (let i = 0; i < sparks.count; i++) {
      const a = time * 1.3 + i * 2.4, f = (time * 0.68 + i / 12) % 1;
      matrix.position.set(Math.cos(a) * 1.65, jewel.position.y + f * 3, Math.sin(a) * 1.65);
      matrix.rotation.set(0, a, 0); matrix.scale.set(1, 2.8, 1).multiplyScalar(Math.sin(f * Math.PI));
      matrix.updateMatrix(); sparks.setMatrixAt(i, matrix.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
    swarm.count = pollen.count = 0;
    // A fading line of amber behind a courier makes its direction legible
    // even when other ants cross the carrier or the camera moves with it.
    if (sim.tick !== sampled) {
      sampled = sim.tick;
      if (u) trail.push({ x: d.x, z: d.y, tick: sampled, y: h + 0.5 });
      while (trail.length && sampled - trail[0].tick >= HZ) trail.shift();
    }
    if (!d.strike) {
      for (const q of trail) {
        const age = (sampled - q.tick) / HZ;
        matrix.position.set(q.x, q.y + age * 1.3, q.z);
        matrix.scale.setScalar((1 - age) * 1.4); matrix.updateMatrix();
        pollen.setMatrixAt(pollen.count++, matrix.matrix);
      }
      pollen.instanceMatrix.needsUpdate = true;
      return;
    }
    const { team, at } = d.strike, start = sim.hills[team], end = sim.hills[1 - team];
    const f = 1 - (at - sim.tick) / (HZ * C.swarmFlight);
    const dx = end.x - start.x, dz = end.y - start.y;
    const point = k => track.set(start.x + dx * k, 3.5 + 7 * Math.sin(Math.PI * k), start.y + dz * k);
    tint.set(colors[team]);
    for (let i = 0; i < 13; i++) {
      const k = Math.max(0, f - i * 0.005), spread = Math.sin(Math.PI * k) * Math.sqrt(i);
      matrix.position.copy(point(k));
      matrix.position.x += Math.cos(i * 2.4 + time * 4) * spread;
      matrix.position.y += Math.sin(i * 2.4 + time * 4) * spread * 0.7;
      matrix.rotation.set(0, Math.atan2(dx, dz), Math.sin(time * 8 + i) * 0.3);
      matrix.scale.setScalar(i ? 0.68 : 1.45); matrix.updateMatrix();
      swarm.setMatrixAt(swarm.count++, matrix.matrix);
      swarm.geometry.attributes.aTint.setXYZ(i, tint.r, tint.g, tint.b);
      swarm.geometry.attributes.aAnim.setXYZ(i, 0, i * 2.4, 0.18);
    }
    for (let i = 0; i < 48; i++) {
      matrix.position.copy(point(Math.max(0, f - i / 210)));
      matrix.position.x += Math.sin(i * 7) * 1.8;
      matrix.scale.setScalar(1.6 - i / 32); matrix.updateMatrix();
      pollen.setMatrixAt(pollen.count++, matrix.matrix);
    }
    swarm.instanceMatrix.needsUpdate = pollen.instanceMatrix.needsUpdate = true;
    swarm.geometry.attributes.aTint.needsUpdate = swarm.geometry.attributes.aAnim.needsUpdate = true;
  }
  return frame;
}

// The title is a small, separately lit patch of the same garden. The models
// face each other on a leaf, with the red hill just visible across the grass.
export function titleScene(view, colors) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 0.1, 100);
  scene.background = new T.Color('#ffefb9');
  scene.fog = new T.Fog('#ffdea6', 14, 33);
  const sun = new T.DirectionalLight('#fff0ba', 3.1);
  sun.position.set(-5, 9, 6);
  const rim = new T.DirectionalLight('#ffce92', 2.8);
  rim.position.set(3, 4, -5);
  scene.add(sun, rim, new T.HemisphereLight('#fff5df', '#d0ad98', 1.7));
  const random = i => ((Math.sin(i * 123.456) * 784) % 1 + 1) % 1;
  const matrix = new T.Object3D(), paint = new T.Color();
  const leaf = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.8 });
  const leaves = instances(scene, new T.IcosahedronGeometry(1, 1), leaf, 110);
  function place(mesh, x, y, z, sx, sy, sz, rx, ry, rz, color) {
    matrix.position.set(x, y, z); matrix.scale.set(sx, sy, sz); matrix.rotation.set(rx, ry, rz); matrix.updateMatrix();
    mesh.setMatrixAt(mesh.count, matrix.matrix);
    mesh.setColorAt(mesh.count++, paint.set(color));
  }
  for (let i = 0; i < 96; i++) {
    const x = random(i + 31) * 32 - 16, z = -3 - random(i + 4) * 15;
    const sy = 1.5 + random(103 + i) * 4;
    place(leaves, x, -0.45, z, 1.2, sy, 0.44, 0.42, 1.2 * random(i), (random(i + 2) - 0.5) * 1.7,
      ['#00625a', '#4aac54', '#84bf4b', '#187765'][i % 4]);
  }
  const daisies = instances(scene, flowerGeometry(), new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }), 18);
  for (let i = 0; i < 18; i++) {
    const size = 2.8 + random(i + 4) * 3;
    place(daisies, (i % 2 ? 1 : -1) * (3.6 + random(i + 13) * 10), -0.3, -1 - random(i) * 8,
      size, size, size, 0.4, i * 2.4, Math.sin(i) * 0.4, i % 3 ? '#fffbef' : '#ff9399');
  }
  const rival = hillModel(colors[1]);
  rival.position.set(2.8, 0, -7); scene.add(rival);
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#448853' }));
  floor.position.y = -0.51; scene.add(floor);
  place(leaves, 0, -0.66, 0, 6, 0.75, 3.75, 0, 0.15, 0, '#95bf39');
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    place(leaves, side * (2.15 + i * 0.85), -0.6, 3.45 - i * 0.32, 1.25, 0.23, 2.7,
      -0.28, side * 0.78, side * 0.18, ['#246f51', '#39a55a', '#91b932'][i % 3]);
  }
  const honey = honeyModel();
  honey.scale.setScalar(0.56); honey.position.set(0, 0.08, 0.64); scene.add(honey);
  const shade = shadows(scene, 4);
  const actors = [['soldier', 0, -1.95, 0.5, 0.75, 1.45], ['worker', 0, -2.5, -1.35, 0.42, 1.14],
    ['beetle', 1, 2.07, -0.07, -0.78, 1.16], ['wasp', 1, 1.24, -1.1, -1.2, 0.82]].map(([kind, team, x, z, yaw, size], i) => {
    const mesh = insects(scene, view.geos[kind], view.unitMat, 1, false);
    mesh.count = 1; mesh.geometry.attributes.aTint.setXYZ(0, ...paint.set(colors[team]).toArray());
    mesh.geometry.attributes.aAnim.setXYZ(0, 0, i, 0);
    place(shade, x, 0.125, z, size, 1, size * 1.3, 0, yaw, 0, '#ffffff');
    return { mesh, x, z, yaw, size, i };
  });
  const pollen = instances(scene, new T.OctahedronGeometry(1), basic('#fffbb5'), 56);
  return (time, aspect) => {
    const distance = Math.max(10.1, 13.6 / aspect);
    camera.aspect = aspect; camera.updateProjectionMatrix();
    camera.position.set(Math.sin(time * 0.3) * 0.68, 1.4 + distance * 0.31, distance);
    camera.lookAt(0, 1.34, 0);
    honey.rotation.y = time * 0.6;
    for (const { mesh, x, z, yaw, size, i } of actors) {
      const beat = time * 2.7 + i;
      matrix.position.set(x, i === 3 ? 2.6 + 0.23 * Math.sin(beat) : 0.095, z);
      matrix.rotation.set(0.035 * Math.sin(beat), yaw + 0.1 * Math.sin(beat * 0.4), 0);
      matrix.scale.set(size, size * (1 + 0.035 * Math.sin(beat)), size);
      matrix.updateMatrix(); mesh.setMatrixAt(0, matrix.matrix); mesh.instanceMatrix.needsUpdate = true;
    }
    pollen.count = 0;
    for (let i = 0; i < 56; i++) {
      const r = 0.022 + 0.02 * Math.sin(i + time * 2);
      place(pollen, Math.sin(i * 3.6 + time * 0.06) * 7, (i * 2.34 + time * 0.35) % 7,
        2 - random(i) * 9, r, r, r, time, i, 0, pearl);
    }
    pollen.instanceMatrix.needsUpdate = true;
    view.renderer.render(scene, camera);
  };
}
