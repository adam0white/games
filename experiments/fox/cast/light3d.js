// A camera at the seat and another at the wick. Both frame the same rectangle
// on z=0. Units are CSS pixels on that plane, +z towards the viewer.
import { sprite } from './paper.js';
import { mark as startCost, end as endCost } from '../profile.js';
import { wax } from './room.js';

let T;
export async function init() {
  T ??= await import('../../kitchen/vendor/r187/three.module.js');
}

function aim(camera, w, h, eye) {
  camera.position.copy(eye);
  camera.fov = (360 / Math.PI) * Math.atan(h / (2 * eye.z));
  camera.near = eye.z * 0.03;
  camera.far = eye.z * 2;
  camera.setViewOffset(w, h, -eye.x, eye.y, w, h);
  camera.updateMatrixWorld();
}

// Render only the cutouts from the wick. A finite flame has a footprint
// proportional to gap / (light height - gap). Take five alpha samples in
// that footprint, in the caster, never filter the image seen by the player.
function silhouette(map) {
  return new T.ShaderMaterial({
    uniforms: { sheet: { value: map }, strength: { value: 1 }, pixel: { value: 1 } },
    defines: map ? { SHEET: 1 } : {},
    vertexShader: `
      varying vec2 paperUV;
      varying float spread;
      void main() {
        vec4 local = vec4(position, 1.);
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
        #endif
        vec4 world = modelMatrix * local;
        paperUV = uv;
        spread = min(1.7, 5. * max(0., world.z) / max(1., cameraPosition.z - world.z));
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D sheet;
      uniform float strength, pixel;
      varying vec2 paperUV;
      varying float spread;
      void main() {
        float a = 1.;
        #ifdef SHEET
          vec2 dx = dFdx(paperUV) * spread * pixel;
          vec2 dy = dFdy(paperUV) * spread * pixel;
          a = texture2D(sheet, paperUV).a * .4 + .15 * (
            texture2D(sheet, paperUV + dx).a + texture2D(sheet, paperUV - dx).a +
            texture2D(sheet, paperUV + dy).a + texture2D(sheet, paperUV - dy).a);
          if (a < .02) discard;
        #endif
        gl_FragColor = vec4(a * strength, 0., 0., 1.);
      }`,
  });
}

function linen(map, mask, projection) {
  const material = new T.MeshLambertMaterial({ map });
  material.onBeforeCompile = (s) => {
    s.uniforms.fromFlame = { value: projection };
    s.uniforms.occlusion = { value: mask };
    s.vertexShader =
      'uniform mat4 fromFlame; varying vec4 lightClip;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        lightClip = fromFlame * modelMatrix * vec4(transformed, 1.);
      `
      );
    s.fragmentShader =
      'uniform sampler2D occlusion; varying vec4 lightClip;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 q = 0.5 + 0.5 * lightClip.xy / lightClip.w;
        float shade = texture2D(occlusion, q).r;
        outgoingLight *= mix(vec3(1.), vec3(.16, .12, .22), shade);
        #include <opaque_fragment>
      `
      );
  };
  return material;
}

// A narrow darker cut face below the surface and amber light transmitted
// through the exposed fibres. Derivatives keep the lip about a pixel wide.
function paperStock(map, pale) {
  const material = new T.MeshLambertMaterial({
    map,
    alphaTest: 0.38,
    alphaToCoverage: !pale,
    transparent: pale,
    depthWrite: !pale,
  });
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec2 along = dFdx(vMapUv), up = dFdy(vMapUv);
      vec4 lip = texture2D(map, vMapUv + 1.4 * up - along);
      float fibres = 1. - min(texture2D(map, vMapUv - along).a,
                               texture2D(map, vMapUv + up).a);
      if (sampledDiffuseColor.a < .38 && lip.a > .5) {
        diffuseColor = vec4(.23, .067, .025, lip.a * opacity);
      } else {
        float heat = clamp(1. - length(pointLights[0].position + vViewPosition) /
          max(1., vViewPosition.z), 0., 1.);
        diffuseColor.a *= 1. - .55 * fibres * heat;
        totalEmissiveRadiance += vec3(.40, .128, .026) * fibres * (.4 + .6 * heat);
      }
    `
    );
  };
  return material;
}

export function surface(w, h, draw) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil(w);
  sheet.height = Math.ceil(h);
  const c = sheet.getContext('2d');
  if (!c) throw Error('Missing paper surface');
  draw(c);
  return sheet;
}

function texture(sheet) {
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function curled({ x, y, w, h }, ax, ay) {
  const geo = new T.PlaneGeometry(w, h, 12, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + x + w / 2 - ax;
    const v = pos.getY(i) - y - h / 2 + ay;
    pos.setXYZ(i, u, v, 0.00019 * u * u + 0.00009 * v * v);
  }
  geo.computeVertexNormals();
  return geo;
}

export function makeSet() {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera();
  const wick = new T.PerspectiveCamera();
  wick.layers.set(1);
  const lamp = new T.PointLight(0xffe0b3);
  scene.add(lamp, new T.AmbientLight(0xfff4ff, 2.08));
  const mask = new T.WebGLRenderTarget(1, 1);
  const projection = new T.Matrix4();
  const layers = new Map(),
    prints = new Map();
  const casters = [], frame = { revision: null };
  let w, h, d, distance;
  const eye = new T.Vector3(), scratch = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const axis = new T.Vector3(), ring = { x: 0, y: 0 }, flame = { bend: 0, length: 1 };

  function begin(width, height, t) {
    w = width;
    h = height;
    const extent = Math.max(w, h);
    d = 1.55 * extent;
    distance = extent * 0.49;
    aim(camera, w, h, eye.set(0.024 * w * Math.sin(0.41 * t), 0.014 * h * Math.sin(0.31 * t), d));
    for (const node of layers.values()) node.visible = false;
    casters.length = 0;
  }
  // Fixed marks use the ray through a CSS pixel. Scenic pieces keep the
  // same world anchor while the eye moves, giving depth-dependent parallax.
  function anchor(x, y, z, lock) {
    const k = 1 - z / d;
    const p = scratch.set((x - w / 2) * k, (h / 2 - y) * k, z);
    if (lock) {
      p.x += (eye.x * z) / d;
      p.y += (eye.y * z) / d;
    }
    return p;
  }
  function mark(x, y, gap) {
    const ndc = anchor(x, y, distance * gap, true).project(camera);
    ring.x = ((ndc.x + 1) * w) / 2;
    ring.y = ((1 - ndc.y) * h) / 2;
    return ring;
  }
  function node(id, geometry, material, casts = false, instances = 0) {
    let mesh = layers.get(id);
    if (!mesh) {
      mesh = instances ? new T.InstancedMesh(geometry(), material(), instances) :
        new T.Mesh(geometry(), material());
      mesh.name = id;
      if (casts) {
        mesh.layers.enable(1);
        mesh.userData.mask = silhouette(mesh.material.map);
      }
      layers.set(id, mesh);
      scene.add(mesh);
    }
    mesh.visible = true;
    if (mesh.userData.mask) casters.push(mesh);
    return mesh;
  }
  function print(name, draw) {
    if (!prints.has(name)) {
      const art = draw ? draw() : sprite(name, name === 'moon' ? 2 : 1.25, 0, true);
      prints.set(name, { ...art, map: texture(art.sheet) });
    }
    return prints.get(name);
  }
  function paper(
    id,
    name,
    x,
    y,
    r,
    gap,
    angle = 0,
    { ax = 0, ay = 0, flip = 1, lock = true, casts = true, pale = false, opacity = 1, draw } = {}
  ) {
    const art = print(name, draw);
    const mesh = node(
      id,
      () => curled(art, ax, ay),
      () => paperStock(art.map, pale),
      casts
    );
    const z = gap * distance;
    const scale = (r * (1 - z / d)) / 100;
    mesh.scale.set(flip * scale, scale, scale);
    mesh.rotation.z = -angle * flip;
    mesh.position.copy(anchor(x + (flip * ax * r) / 100, y + (ay * r) / 100, z, lock));
    const fade = pale || opacity < 1;
    if (mesh.material.transparent !== fade) {
      mesh.material.transparent = fade;
      mesh.material.depthWrite = !fade;
      mesh.material.alphaToCoverage = !fade;
      mesh.material.alphaTest = fade ? 0.01 : 0.38;
      mesh.material.needsUpdate = true;
    }
    mesh.material.opacity = opacity;
    if (pale) {
      mesh.material.emissive.setHex(0xffe5a1);
      mesh.material.emissiveIntensity = 0.39;
      mesh.material.alphaTest = 0.04;
    }
    return mesh;
  }
  // Street and Towns use two legs, each with three jointed rods. Keep
  // all six poses in one draw per fox in both the eye and wick passes.
  const joint = new T.Object3D();
  function bar(id, x, y, u, v, width, gap, color = 0x3b1820, casts = true, lock = true) {
    const group = id.replace(/leg(\d*)[01][123]$/, 'legs$1');
    const batch = group !== id && casts && color === 0x3b1820;
    let rods = batch && layers.get(group);
    if (!rods?.visible) {
      rods = node(
        batch ? group : id,
        () => new T.CylinderGeometry(0.5, 0.5, 1, 8),
        () => new T.MeshLambertMaterial({ color }),
        casts, batch ? 6 : 0
      );
      if (batch) {
        rods.count = 0;
        rods.frustumCulled = false;
      }
    }
    const mesh = batch ? joint : rods;
    const z = gap * distance;
    const k = 1 - z / d;
    mesh.position.copy(anchor((x + u) / 2, (y + v) / 2, z, lock));
    mesh.scale.set(width * k, Math.max(0.01, Math.hypot(u - x, v - y)) * k, width * k);
    mesh.rotation.z = Math.atan2(u - x, v - y);
    if (batch) {
      mesh.updateMatrix();
      rods.setMatrixAt(rods.count++, mesh.matrix);
      rods.instanceMatrix.needsUpdate = true;
    }
    return rods;
  }
  // Static cutouts can share ink while keeping separate transforms.
  const cards=new Map();
  function card(
    id,
    x,
    y,
    width,
    height,
    gap,
    draw,
    { lock = false, transparent = false, lit = true, casts = false, art } = {}
  ) {
    const mesh = node(
      id,
      () => new T.PlaneGeometry(),
      () => {
        const map = (art && cards.get(art)) || texture(draw());
        if(art)cards.set(art,map);
        const Material = lit ? T.MeshLambertMaterial : T.MeshBasicMaterial;
        return new Material({
          map,
          transparent,
          alphaTest: transparent ? 0.001 : 0.38,
          depthWrite: !transparent,
        });
      },
      casts
    );
    const z = gap * distance,
      k = 1 - z / d;
    mesh.position.copy(anchor(x + width / 2, y + height / 2, z, lock));
    mesh.scale.set(width * k, height * k, 1);
    return mesh;
  }
  // Small moving graphics sit on clear film between the paper and cloth.
  function film(id, x, y, width, height, gap, pixels, draw, casts = false, revision = frame.revision) {
    const mesh = card(id, x, y, width, height, gap, () => surface(...pixels, () => {}), {
      lock: true,
      transparent: true,
      casts,
    });
    if (revision != null && mesh.userData.revision === revision) return mesh;
    mesh.userData.revision = revision;
    startCost('film');
    const map = mesh.material.map;
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    const c = map.image.getContext('2d');
    c.save();
    c.setTransform(map.image.width / width, 0, 0, map.image.height / height, 0, 0);
    c.clearRect(0, 0, width, height);
    draw(c);
    c.restore();
    map.needsUpdate = true;
    endCost('film');
    return mesh;
  }
  function cloth(x, y, width, height, draw, breeze, t) {
    const mesh = node(
      'linen',
      () => new T.PlaneGeometry(1, 1, 56, 30),
      () => linen(texture(draw()), mask.texture, projection)
    );
    mesh.position.copy(anchor(x + width / 2, y + height / 2, 0, true));
    mesh.scale.set(width, height, 1);
    const { position, uv, normal } = mesh.geometry.attributes;
    const data = mesh.userData, size = Math.min(width, height);
    if (data.breeze === breeze && data.time === t && data.size === size) return mesh;
    data.breeze = breeze;
    data.time = t;
    data.size = size;
    // Separate the fixed spatial phases from the two travelling waves.
    // The regular grid also gives both tangents without building face normals.
    if (!data.folds) {
      const f = data.folds = new Float32Array(position.count * 5);
      for (let i = 0, j = 0; i < position.count; i++, j += 5) {
        const u = uv.getX(i), v = uv.getY(i), phase = 23 * u + 3 * v;
        const tension = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        f[j] = .003 * tension * Math.sin(45 * u + 2 * v);
        f[j+1] = tension * Math.sin(phase);
        f[j+2] = tension * Math.cos(phase);
        f[j+3] = .32 * tension * Math.sin(2.1 * phase - 4 * v);
        f[j+4] = .32 * tension * Math.cos(2.1 * phase - 4 * v);
      }
    }
    const f = data.folds, a = Math.cos(2.6*t), b = Math.sin(2.6*t);
    const d = Math.cos(4.46*t), e = Math.sin(4.46*t), z = position.array;
    for (let i = 2, j = 0; i < z.length; i += 3, j += 5)
      z[i] = size * (f[j] + .009 * breeze * (f[j+1]*a - f[j+2]*b + f[j+3]*d - f[j+4]*e));
    for (let i = 2; i < z.length; i += 3) {
      const left = i % 171 === 2 ? i : i-3, right = i % 171 === 170 ? i : i+3;
      const above = i < 171 ? i : i-171, below = i+171 >= z.length ? i : i+171;
      const x = (z[left] - z[right]) * (left === i || right === i ? 56 : 28);
      const y = (z[below] - z[above]) * (above === i || below === i ? 30 : 15);
      const scale = 1 / Math.sqrt(1 + x*x + y*y);
      normal.array[i-2] = x * scale;
      normal.array[i-1] = y * scale;
      normal.array[i] = scale;
    }
    position.needsUpdate = normal.needsUpdate = true;
    return mesh;
  }
  function light(x, y, radius, lean, t, power = 1) {
    const flicker = 0.061 * Math.sin(12 * t) + 0.036 * Math.sin(21 * t);
    const bend = lean * 0.96 + flicker * 0.54;
    const length = 1.17 + flicker;
    const z = distance;
    const center = anchor(x + 0.44 * radius * bend, y - radius * length * 0.44, z, false);
    lamp.position.copy(center);
    lamp.intensity = (2.55 + flicker) * z * z * power;
    aim(wick, w, h, center);
    projection.multiplyMatrices(wick.projectionMatrix, wick.matrixWorldInverse);
    flame.bend = bend;
    flame.length = length;
    return flame;
  }
  function candle(x, y, r, lean, t, power = 1) {
    const { bend, length } = light(x, y, r, lean, t, power);
    const z = distance,
      k = 1 - z / d;
    card(
      'saucer',
      x - 1.6 * r,
      y - 0.15 * r,
      3.2 * r,
      2.2 * r,
      0.996,
      () =>
        surface(480, 330, (c) => {
          c.translate(240, 22.5);
          c.scale(1.5, 1.5);
          wax(c);
        }),
      { lit: false }
    );
    const halo = card(
      'aura',
      x - r * 2.9,
      y - r * 3.4,
      r * 5.8,
      r * 5.8,
      1,
      () =>
        surface(192, 192, (c) => {
          const glow = c.createRadialGradient(96, 96, 0, 96, 96, 96);
          glow.addColorStop(0, '#fff490e5');
          glow.addColorStop(0.24, '#ff9b37a8');
          glow.addColorStop(0.57, '#ff64182d');
          glow.addColorStop(1, '#ff480000');
          c.fillStyle = glow;
          c.fillRect(0, 0, 192, 192);
        }),
      { transparent: true, lit: false }
    );
    halo.material.blending = T.AdditiveBlending;
    halo.material.opacity = length * 0.58;
    // Pin the base to the wick. Only the upper rings lean.
    for (const core of [false, true]) {
      const shape = node(
        core ? 'heart' : 'flame',
        () => new T.PlaneGeometry(1, 1, 1, 16),
        () => new T.MeshBasicMaterial({ color: core ? 0xfffee2 : 0xffad27 })
      );
      const { position, uv } = shape.geometry.attributes;
      let profile=shape.userData.profile;
      if(!profile){
        profile=shape.userData.profile=new Float64Array(3*position.count);
        for(let i=0;i<position.count;i++){
          const v=uv.getY(i)*(core?.77:1);
          profile[3*i]=v**1.55;
          profile[3*i+1]=.295*Math.sin(Math.PI*v**.64)*(core?.65:1)*(2*uv.getX(i)-1);
          profile[3*i+2]=v;
        }
      }
      for(let i=0;i<position.count;i++)
        position.setXYZ(i,bend*profile[3*i]+profile[3*i+1],length*profile[3*i+2],0);
      position.needsUpdate = true;
      shape.position.copy(anchor(x, y, z, false));
      shape.position.z += core ? 0.3 : 0;
      shape.scale.setScalar(r * k);
      shape.frustumCulled = false;
    }
  }

  function cone(x, y, radius) {
    const mesh = node(
      'beam',
      () => new T.ConeGeometry(1, 1, 32, 1, true),
      () =>
        new T.MeshBasicMaterial({
          color: 0xffde92,
          transparent: true,
          opacity: 0.23,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
    );
    const end = anchor(x, y, 0, true);
    axis.copy(lamp.position).sub(end);
    mesh.position.copy(end).lerp(lamp.position, 0.5);
    mesh.scale.set(radius, axis.length(), radius);
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
  }
  function render(engine, density) {
    const width = Math.round(w * density),
      height = Math.round(h * density);
    if (width !== mask.width || height !== mask.height) {
      startCost('shadow-resize');
      mask.setSize(width, height);
      endCost('shadow-resize');
    }
    for (const mesh of casters) {
      const mat = mesh.userData.mask;
      mat.uniforms.pixel.value = density;
      mat.uniforms.strength.value = mesh.material.opacity;
      mesh.userData.face = mesh.material;
      mesh.material = mat;
    }
    try {
      engine.setRenderTarget(mask);
      engine.render(scene, wick);
    } finally {
      for (const mesh of casters) mesh.material = mesh.userData.face;
      engine.setRenderTarget(null);
    }
    engine.render(scene, camera);
  }
  function clear() {
    const maps = new Set();
    for (const mesh of layers.values()) {
      if (mesh.isInstancedMesh) mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.userData.mask?.dispose();
      if (mesh.material.map) maps.add(mesh.material.map);
      scene.remove(mesh);
    }
    layers.clear();
    for (const map of maps) map.dispose();
    prints.clear();
    cards.clear();
    casters.length = 0;
  }
  return {
    frame, begin,
    mark,
    camera,
    wick,
    lamp,
    scene,
    mask,
    projection,
    layers,
    paper,
    bar,
    cloth,
    card,
    film,
    candle,
    light,
    cone,
    render,
    clear,
    dispose() {
      clear();
      mask.dispose();
    },
  };
}

// Average frame spacing, including GPU backpressure. Ignore setup,
// duplicate layout draws and background-tab gaps. Leave HUD density alone.
export function frameBudget() {
  let prior,
    total = 0,
    frames = 0,
    fast = 0,
    highRefresh = false,
    tier = 0;
  return {
    sample(now, phone) {
      const delta = now - prior;
      prior = now;
      if (!(delta >= 4 && delta < 1000)) return tier;
      if (delta < 11) fast++;
      total += Math.min(100, delta);
      if (++frames === 45) {
        if (fast >= 12) highRefresh = true;
        fast = 0;
        const limit = tier === 2 ? 34 : highRefresh ? 11.5 : phone ? 19 : 18.5;
        if (total / frames > limit) tier++;
        total = frames = 0;
      }
      return tier;
    },
  };
}

export function reducedPower() {
  return (
    globalThis.navigator?.connection?.saveData === true ||
    globalThis.matchMedia?.('(prefers-reduced-data: reduce), (update: slow)')?.matches === true
  );
}

function webgl(canvas) {
  if (!T || reducedPower()) throw Error('Light unavailable');
  const config = { antialias: true, alpha: false, stencil: false, failIfMajorPerformanceCaveat: true };
  const context = canvas.getContext('webgl2', config);
  if (!context) throw Error('WebGL2 unavailable');
  try {
    return new T.WebGLRenderer({ ...config, canvas, context });
  } catch (error) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    throw error;
  }
}

// The front canvas carries only lettering and play marks. The host owns
// input, the clock, and replacing the whole surface on a failed frame.
export function lightView(canvas, paint, createRenderer = webgl) {
  const engine = createRenderer(canvas);
  const set = makeSet(),
    budget = frameBudget();
  const front = document.createElement('canvas');
  const frame = { set, c: null, w: 0, h: 0, hud: 0, now: 0 };
  let lost = false,
    disposed = false,
    w,
    h,
    hud,
    density,
    shadow,
    tier;
  const failed = () => {
    lost = true;
  };
  engine.debug.onShaderError = failed;
  engine.info.autoReset = false;
  canvas.addEventListener('webglcontextlost', failed);
  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextlost', failed);
    front.remove();
    set.dispose();
    engine.dispose();
    if (!engine.getContext().isContextLost()) engine.forceContextLoss();
  }
  function resize(level = tier || 0, cached=false) {
    if (lost || disposed) return false;
    const width = cached?w:Math.max(1, canvas.clientWidth),
      height = cached?h:Math.max(1, canvas.clientHeight);
    const ratio = cached?hud:Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2200000 / (width * height)));
    if (width === w && height === h && ratio === hud && tier === level) return;
    if (width !== w || height !== h || ratio !== hud) {
      set.clear();
      w = width;
      h = height;
      hud = ratio;
      front.width = Math.round(w * hud);
      front.height = Math.round(h * hud);
    }
    tier = level;
    canvas.dataset.tier = String(tier);
    const max = Math.sqrt([1650000, 1200000, 850000][level] / (w * h));
    density = Math.min(hud, [2, 1.4, 1][level], Math.max(1, max));
    shadow = density * [1, 0.82, 0.65][level];
    engine.setSize(Math.round(w * density), Math.round(h * density), false);
    frame.w = w;
    frame.h = h;
    frame.hud = hud;
  }
  try {
    const c = frame.c = front.getContext('2d');
    if (!c) throw Error('Missing marks');
    front.style.pointerEvents = 'none';
    front.setAttribute('aria-hidden', 'true');
    canvas.after(front);
    resize();
    return {
      resize,
      dispose,
      draw(g, t, slip, options, moment, age, drag, scene) {
        if (lost || disposed || engine.getContext().isContextLost() || c.isContextLost?.()) return false;
        const now = performance.now(),
          next = budget.sample(now, w < 700);
        if (next > 2) return false;
        if (next !== tier) resize(next,true);
        c.setTransform(front.width / w, 0, 0, front.height / h, 0, 0);
        c.clearRect(0, 0, w, h);
        engine.info.reset();
        frame.now = now;
        set.frame.revision = typeof t === 'number' ? Math.floor(t * 60 + 1e-6) : null;
        const show = paint(frame, g, t, slip, options, moment, age, drag, scene);
        if (show !== false) set.render(engine, shadow);
        const draws = engine.info.render?.calls;
        if (draws !== undefined && canvas.dataset.draws !== String(draws))
          canvas.dataset.draws = String(draws);
        return !lost;
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
