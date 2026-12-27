// One indexed mesh per rigid assembly or skeleton. Coordinates are in the bind
// pose, in metres. The painter uses sRGB swatches and shades them in linear RGB.
import * as THREE from '../../../kitchen/vendor/r187/three.module.js';

export const TAU = Math.PI * 2;
export const sat = n => Math.min(1, Math.max(0, n));
export const lerp = (a, b, t) => a + (b - a) * t;
export function hash(value) {
  const text = String(value);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function random(seed) {
  let state = hash(seed);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
const swatches = new Map();
function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = swatches.get(c);
  if (!v) {
    v = new THREE.Color(c).toArray();
    if (swatches.size > 1024) swatches.clear();
    swatches.set(c, v);
  }
  return v;
}
export function tint(c, f) {
  const v = rgb(c);
  return [v[0] * f, v[1] * f, v[2] * f];
}
export function mix(a, b, t) {
  const u = rgb(a), v = rgb(b);
  return [lerp(u[0], v[0], t), lerp(u[1], v[1], t), lerp(u[2], v[2], t)];
}

// A seamless dry-brush grain. A small number of darker strokes break up wide
// painted surfaces. Filtering removes the grain before it shimmers at distance.
function grain() {
  const side = 128, pixels = new Uint8Array(side * side * 4), r = random('canvas');
  const grit = new Float32Array(side * side);
  for (let i = 0; i < grit.length; i++) grit[i] = r() * 14;
  for (let i = 0; i < 1450; i++) {
    const x = r() * side | 0, y = r() * side | 0, n = 3 + (r() * 18 | 0), shade = r() * 16 - 4;
    for (let j = 0; j < n; j++) grit[(x + j) % side + ((y + (j >> 3)) % side) * side] += shade * (1 - j / n);
  }
  for (let i = 0; i < grit.length; i++) {
    const v = Math.min(255, Math.max(160, 255 - grit[i]));
    pixels.set([v, v, v, 255], i * 4);
  }
  const tex = new THREE.DataTexture(pixels, side, side);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export const paint = new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide, map: grain()});
export const glow = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide, toneMapped: false});
export const weight = (a, b, t) => [a, b, t];

function unit(x, y, z) {
  const r = Math.hypot(x, y, z) || 1;
  return [x / r, y / r, z / r];
}

// Accumulate triangle area vectors before quantising. Normalising the
// face contributions first would round off the edges of long, narrow beams.
function packedNormals(geo) {
  const p=geo.attributes.position.array,index=geo.index.array;
  const normals=new Float32Array(p.length);
  for(let i=0;i<index.length;i+=3){
    const a=3*index[i],b=3*index[i+1],c=3*index[i+2];
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    normals[a]+=x;normals[a+1]+=y;normals[a+2]+=z;
    normals[b]+=x;normals[b+1]+=y;normals[b+2]+=z;
    normals[c]+=x;normals[c+1]+=y;normals[c+2]+=z;
  }
  const bytes=new Int8Array(p.length);
  for(let i=0;i<normals.length;i+=3){
    const x=normals[i],y=normals[i+1],z=normals[i+2];
    const k=127/(Math.sqrt(x*x+y*y+z*z)||1);
    bytes[i]=Math.round(x*k);bytes[i+1]=Math.round(y*k);bytes[i+2]=Math.round(z*k);
  }
  geo.setAttribute('normal',new THREE.BufferAttribute(bytes,3,true));
}

export class Form {
  constructor(skinned = false, finishes = null) {
    this.xyz = [];
    this.color = [];
    this.index = [];
    this.details = [];
    this.bind = 0;
    this.finishes = finishes;
    if(finishes)this.sheen = [];
    if (skinned) {
      this.bones = [];
      this.weights = [];
    }
  }

  // Optional small parts share the same vertex buffer and material. Keep their
  // triangles after the silhouette so a distant mesh costs one shorter draw.
  detail(fn) {
    const base = this.index;
    this.index = this.details;
    fn();
    this.index = base;
  }

  // Closed, coarse substitutes for portrait details. Far and near ranges
  // share the whole body. Only one version of the head is drawn at a time.
  distant(fn) {
    const base = this.index;
    this.index = this.distantIndex ??= [];
    fn();
    this.index = base;
  }

  // For building the same detail on several facades.
  place(x, y, z, yaw, fn, sx = 1, sy = 1, sz = 1) {
    const first = this.xyz.length, cloth = this.wind?.length || 0;
    fn();
    const c = Math.cos(yaw), s = Math.sin(yaw), a = this.xyz;
    if (this.wind) for (let i = cloth; i < this.wind.length; i++) {
      const region = this.wind[i], dx = region.dx * sx, dz = region.dz * sz;
      region.dx = dx * c + dz * s;
      region.dy *= sy;
      region.dz = dz * c - dx * s;
    }
    for (let j = first; j < a.length; j += 3) {
      const X = a[j] * sx, Z = a[j + 2] * sz;
      a[j] = x + X * c + Z * s;
      a[j + 1] = y + a[j + 1] * sy;
      a[j + 2] = z + Z * c - X * s;
    }
  }

  v(x, y, z, c, shade = 1, bone = this.bind) {
    const id = this.xyz.length / 3;
    this.xyz.push(x, y, z);
    const col = rgb(c);
    if (this.finishes) this.sheen.push(this.finishes.get(c) ?? 0);
    this.color.push(col[0] * shade, col[1] * shade, col[2] * shade);
    if (this.bones) {
      if (typeof bone === 'number') {
        this.bones.push(bone, 0, 0, 0);
        this.weights.push(255, 0, 0, 0);
      } else {
        this.bones.push(bone[0], bone[1], 0, 0);
        // Quantise the pair together. Independent rounding can make a
        // half-weight vertex heavier than one and move the surface.
        const second = Math.round(sat(bone[2]) * 255);
        this.weights.push(255 - second, second, 0, 0);
      }
    }
    return id;
  }

  tri(a, b, d) { this.index.push(a, b, d); }
  quad(a, b, d, e) { this.index.push(a, b, d, a, d, e); }

  // Convex face. Optional fourth and fifth coordinates are value and joint.
  face(c, points) {
    const first = this.xyz.length / 3;
    for (const p of points) this.v(p[0], p[1], p[2], c, p[3], p[4]);
    for (let i = 2; i < points.length; i++) this.tri(first, first + i - 1, first + i);
  }

  // Stitch two equal, closed cross sections. Optional duplicated rim caps
  // keep the light on a flat end separate from that on a curved side.
  stitch(lo, hi, n) {
    for (let q = 0; q < n; q++) {
      const j = (q + 1) % n;
      this.quad(lo + q, lo + j, hi + j, hi + q);
    }
  }

  cap(start, n, top) {
    for (let j = 2; j < n; j++) {
      if (top) this.tri(start, start + j - 1, start + j);
      else this.tri(start, start + j, start + j - 1);
    }
  }

  // Each row is [height, radiusX, radiusZ, centreX, centreZ, value, joint].
  // 'shape' can sculpt the outline and tint of each ring before painting.
  loft(c, rows, n = 10, shape, closed = true, angle = 0) {
    let prev;
    for (let i = 0; i < rows.length; i++) {
      const [y, w, d, x = 0, z = 0, shade = 1, bone] = rows[i];
      const base = this.xyz.length / 3;
      for (let j = 0; j < n; j++) {
        const a = j * TAU / n + angle, u = Math.sin(a), v = Math.cos(a);
        if (shape) {
          const p = [x + w * u, y, z + d * v, shade, bone];
          shape(p, i, j, u, v);
          this.v(p[0], p[1], p[2], p[5] ?? c, p[3], p[4]);
        } else this.v(x + w * u, y, z + d * v, c, shade, bone);
      }
      if (i) this.stitch(prev, base, n);
      else if (closed) this.cap(base, n, false);
      prev = base;
    }
    if (closed) this.cap(prev, n, true);
  }

  oval(c, x, y, z, w, h, d, n = 8, m = 5, angle = 0) {
    const save = this.index;
    if (Math.max(w,h,d) < (this.bones ? .026 : .081)) this.index = this.details;
    const start = this.v(x, y - h, z, c, 0.72);
    let prev;
    for (let i = 1; i < m; i++) {
      const a = i * Math.PI / m, r = Math.sin(a), t = -Math.cos(a);
      const base = this.xyz.length / 3;
      for (let j = 0; j < n; j++) {
        const phi = j * TAU / n + angle;
        this.v(x + w * r * Math.sin(phi), y + h * t, z + d * r * Math.cos(phi), c, 0.95 + 0.15 * t);
      }
      if (prev !== undefined) this.stitch(prev, base, n);
      else for (let j = 0; j < n; j++) this.tri(start, base + (j + 1) % n, base + j);
      prev = base;
    }
    const top = this.v(x, y + h, z, c, 1.08);
    for (let j = 0; j < n; j++) this.tri(top, prev + j, prev + (j + 1) % n);
    this.index = save;
  }

  box(c, x, y, z, w, h, d) {
    const save = this.index;
    if (Math.max(w,h,d) < (this.bones ? .036 : .139)) this.index = this.details;
    const l = x - w / 2, r = x + w / 2, a = y - h / 2, b = y + h / 2, f = z + d / 2, k = z - d / 2;
    const s = 1 - Math.min(0.22, h * 0.35);
    const A = [l, a, f, s], B = [r, a, f, s], C = [r, b, f], D = [l, b, f];
    const E = [l, a, k, s], F = [r, a, k, s], G = [r, b, k], H = [l, b, k];
    this.face(c, [A, B, C, D]);
    this.face(c, [F, E, H, G]);
    this.face(c, [B, F, G, C]);
    this.face(c, [E, A, D, H]);
    this.face(c, [D, C, G, H]);
    this.face(c, [E, F, B, A]);
    this.index = save;
  }

  // Beam from a to b. Rectangular by default. Set sides >= 3 to make
  // a circular or polygonal rod with diameter w and optional taper.
  beam(c, a, b, w, d = w, sides = 0, end = 1) {
    const save = this.index;
    if (Math.max(w,d) < (this.bones ? .020 : .057)) this.index = this.details;
    const [x, y, z] = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const [ux, uy, uz] = Math.abs(z) < 0.995 ? unit(y, -x, 0) : [1, 0, 0];
    const vx = uy * z - uz * y, vy = uz * x - ux * z, vz = ux * y - uy * x;
    const point = (p, u, v, shade) => [p[0] + ux * u + vx * v, p[1] + uy * u + vy * v,
      p[2] + uz * u + vz * v, shade, p[3]];
    if (!sides) {
      const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
      const lo = corners.map(([i, j]) => point(a, i * w / 2, j * d / 2, 0.91));
      const hi = corners.map(([i, j]) => point(b, i * w / 2 * end, j * d / 2 * end, 1));
      for (let j = 0; j < 4; j++) this.face(c, [lo[j], lo[(j + 1) % 4], hi[(j + 1) % 4], hi[j]]);
      this.face(c, hi);
      this.face(c, lo.reverse());
      this.index = save;
      return;
    }
    const start = this.xyz.length / 3;
    for (const p of [a, b]) {
      const r = p === a ? 0.5 : 0.5 * end;
      for (let j = 0; j < sides; j++) {
        const angle = j * TAU / sides;
        const t = point(p, w * r * Math.sin(angle), d * r * Math.cos(angle), p === a ? 0.89 : 1);
        this.v(t[0], t[1], t[2], c, t[3], t[4]);
      }
    }
    this.stitch(start, start + sides, sides);
    this.cap(start, sides, false);
    this.cap(start + sides, sides, true);
    this.index = save;
  }

  geometry(scale = 1, compact = true) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
    // Weather changes skin colours in place. Static pigments can use half
    // floats, retaining bright highlights outside the normalised byte range.
    if(this.bones||!compact)geo.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    else{
      const c=new THREE.Float16BufferAttribute(this.color.length,3);
      for(let i=0;i<this.color.length;i++)c.array[i]=THREE.DataUtils.toHalfFloat(this.color[i]);
      geo.setAttribute('color',c);
    }
    if(this.distantIndex?.length){
      const n=this.distantIndex.length;
      geo.userData.nearStart=n;
      geo.userData.silhouette=n+this.index.length;
      geo.setIndex(this.distantIndex.concat(this.index,this.details));
      geo.setDrawRange(n,geo.index.count-n);
    } else if (this.details.length) {
      geo.userData.silhouette = this.index.length;
      geo.setIndex(this.index.concat(this.details));
    } else geo.setIndex(this.index);
    if (this.bones) {
      geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.bones, 4));
      geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(this.weights, 4, true));
    }
    if(this.sheen)geo.setAttribute('sheen',new THREE.Uint8BufferAttribute(this.sheen,1,true));
    if(compact)packedNormals(geo);
    else geo.computeVertexNormals();
    // Object-space projection. Cloth grain stays attached through deformation.
    // Shift by whole repeats before packing large world-space structures.
    const n=this.xyz.length/3*2;
    const uv=compact?new THREE.Float16BufferAttribute(n,2):new THREE.BufferAttribute(new Float32Array(n),2);
    const u=compact?Math.round((this.xyz[0]+this.xyz[2]*.74)*scale):0;
    const v=compact?Math.round((this.xyz[1]-this.xyz[2]*.47)*scale):0;
    for (let i = 0, j = 0; i < this.xyz.length; i += 3) {
      uv.setXY(j++, (this.xyz[i] + this.xyz[i + 2] * .74) * scale-u,
        (this.xyz[i+1] - this.xyz[i+2] * .47) * scale-v);
    }
    geo.setAttribute('uv',uv);
    return geo;
  }
}

// The same camera and index range drive the colour and shadow passes. A
// narrower field of view retains extra detail while aiming or taking portraits.
function chooseDetail(renderer,scene,camera) {
  const g=this.geometry;
  let first=g.userData.nearStart??0;
  let count=g.userData.activeCount??g.index.count-first;
  if(camera.isPerspectiveCamera) {
    const a=camera.matrixWorld.elements,b=this.matrixWorld.elements;
    const distance=(a[12]-b[12])**2+(a[13]-b[13])**2+(a[14]-b[14])**2;
    const radius=g.userData.range*camera.projectionMatrix.elements[5];
    if(distance>radius*radius){count=g.userData.silhouette;first=0;}
  }
  if(g.drawRange.count!==count||g.drawRange.start!==first)g.setDrawRange(first,count);
}

export function distanceDetail(mesh,meters) {
  const g=mesh.geometry;
  if(!g.userData.silhouette)return;
  g.userData.range=meters*.543;
  mesh.onBeforeRender=chooseDetail;
  mesh.onBeforeShadow=chooseDetail;
}
