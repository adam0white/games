// The real scene graph and projection math, without GL, a DOM or a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, HZ } from './sim.js';
import { AI } from './ai.js';
import { View } from './render.js';
import { MAP_IDS } from './maps.js';
import { THREE } from './models.js';

function scene(width, height) {
  const canvas = { clientWidth: width, clientHeight: height, getBoundingClientRect: () => ({ width, height, top: 0, left: 0 }) };
  const renderer = {
    shadowMap: {}, setPixelRatio() {}, setSize() {},
    render(world, camera) { world.updateMatrixWorld(true); camera.updateMatrixWorld(true); this.world = world; },
  };
  return new View(canvas, { renderer });
}

for (const [w, h] of [[390, 844], [1280, 800]]) test('escort and picking at ' + w + ' × ' + h, () => {
  const v = scene(w, h), s = new Sim({ map: 'garden', seed: 7 });
  const ais = [new AI(s, 0, 'rusher'), new AI(s, 1, 'skyward')];
  v.setMap(s); v.tracking = true;
  let seen = 0;
  for (let tick = 0; tick < 31 * HZ; tick++) {
    for (const ai of ais) ai.step();
    s.step(); v.handle(s.events); s.events.length = 0;
    v.frame(1 / HZ);
    const d = s.honey;
    if (!d.carrier || s.tick < 7 * HZ) continue;
    const pt = v.screenOf(d.x, d.y);
    assert.ok(!pt.behind && pt.x > 30 && pt.x < w - 30 && pt.y > 180 && pt.y < h - 180);
    const p = v.groundAt(pt.x, pt.y);
    assert.ok(Math.abs(d.x - p.x) + Math.abs(d.y - p.y) < 1e-6);
    seen++;
  }
  assert.ok(seen > HZ);
  assert.ok(s.teams.some(t => t.stats.honey));
  v.panPixels(12, 0);
  assert.equal(v.tracking, false);
  v.dispose();
});

test('title, maps, fast mode and rematch use finite meshes and leave the sim untouched', () => {
  const v = scene(390, 844);
  for (const map of MAP_IDS) {
    const s = new Sim({ map, seed: 27 });
    const before = s.digest();
    v.rich = map !== 'creek';
    v.setMap(s);
    for (const title of [true, false]) {
      v.title = title;
      v.frame(0.04);
      v.renderer.world.traverseVisible(o => {
        if (!o.geometry) return;
        const attrs = o.geometry.attributes;
        for (const a of Object.values(attrs)) assert.ok(a.array.every(Number.isFinite));
        if (o.isInstancedMesh) {
          assert.ok(o.count <= o.instanceMatrix.count);
          assert.ok(o.instanceMatrix.array.every(Number.isFinite));
        }
        if (o.material === v.unitMat) {
          assert.equal(attrs.position.count, attrs.aTeam.count);
          assert.equal(attrs.position.count, attrs.aLeg.count);
          assert.ok(attrs.aAnim.count >= o.count && attrs.aTint.count >= o.count);
        }
      });
    }
    assert.equal(s.digest(), before);
  }
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader };
  v.unitMat.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vColor.rgb = mix/);
  assert.match(shader.vertexShader, /transformed.z \+= sw/);
  v.dispose();
});
