// The garden look (2026-12-15): what grew back after the burn. A second set of shaders for game/gl.js, plus plants drawn
// once into a small atlas. The ideas (faceted ground, enamel team colours, a mound with a coloured rim, plants that stand
// up) come from Hillfall (archive/experiments/hillfall/); the code is Cinderhill's own. Page only: the sim reads nothing here.
// Rule of the look: orange is yours, blue is the rival's, gold and crimson are food, and nothing else on the ground is.

// The two mounds. uEntrance[0] is always the player's own. A point on a mound is lifted by moundH, and so is an ant on it.
// The most food piles the ground draws, nearest the view first. The Hunt starts with 19 and its beast leaves one more.
export const PILES_DRAWN = 24;
export const MOUND = `
uniform vec4 uEntrance[2];
float moundR(float r) { return 1.75 * (1.0 - smoothstep(1.7, 5.0, r)) - 1.75 * (1.0 - smoothstep(0.75, 1.7, r)); }
float moundH(vec2 w) { float h = 0.0; for (int e = 0; e < 2; e++) if (uEntrance[e].w > 0.0) h = max(h, moundR(length(w - uEntrance[e].xy))); return h; }
`;

export const groundFS = (COMMON, CAM) => `#version 300 es
precision highp float; precision highp int;
in vec2 vUv; out vec4 outColor;
uniform sampler2D uCov; uniform vec2 uSize; uniform float uDist; uniform float uTime;
uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uNight; uniform float uFrost;
uniform vec4 uPile[${PILES_DRAWN}]; uniform vec4 uAlarm; uniform vec4 uBeacon;
uniform vec4 uClash[4];          // x, y, heat 0..1, 0: where ants are biting each other now
${COMMON}
${CAM}
${MOUND}
vec2 cov(vec2 w) { if (w.x < -0.5 || w.y < -0.5 || w.x > uSize.x + 0.5 || w.y > uSize.y + 0.5) return vec2(0.0); return texture(uCov, w / uSize).rg; }
float stone(vec2 w) { float c = cov(w).r; if (c < 0.004) return 0.0; if (c > 0.996) return 1.0; return c + (noise(w * 1.9) - 0.5) * 0.3; }
float water(vec2 w) { float c = cov(w).g; if (c < 0.004) return 0.0; if (c > 0.996) return 1.0; return c + (noise(w * 1.2 + 5.0) - 0.5) * 0.45; }
// A lattice of triangles: xy a random pair for the triangle, z the distance to its nearest edge (0..0.33).
vec3 tri(vec2 p) {
  vec2 q = vec2(p.x - p.y * 0.57735, p.y * 1.1547); vec2 i = floor(q), f = fract(q);
  float up = step(f.x + f.y, 1.0); vec2 id = i * 2.0 + up;
  vec3 b = up > 0.5 ? vec3(f, 1.0 - f.x - f.y) : vec3(1.0 - f.x, 1.0 - f.y, f.x + f.y - 1.0);
  return vec3(hash(id + 0.5), hash(id * 1.7 + 11.5), min(b.x, min(b.y, b.z)));
}
const float STONE_H = 1.7;
vec3 air() { return mix(mix(vec3(0.95, 0.76, 0.52), vec3(0.36, 0.20, 0.26), uNight), vec3(0.80, 0.86, 0.92), uFrost * 0.7); }
vec3 skyCol(vec3 rd) {
  float el = rd.z / max(length(rd.xy), 1e-4);
  vec3 c = mix(air(), mix(vec3(0.42, 0.62, 0.72), vec3(0.08, 0.07, 0.18), uNight), ss(0.0, 0.8, el));
  float a = atan(rd.x, -rd.y);
  float r1 = 0.10 + 0.10 * noise(vec2(a * 5.0, 1.0)), r2 = 0.04 + 0.07 * noise(vec2(a * 9.0, 8.0));
  c = mix(c, mix(air(), vec3(0.24, 0.34, 0.34), 0.45), ss(0.004, -0.004, el - r1));
  return mix(c, mix(air(), vec3(0.14, 0.26, 0.22), 0.75), ss(0.004, -0.004, el - r2));
}
void main() {
  vec2 px = vec2(vUv.x * uView.x, (1.0 - vUv.y) * uView.y);
  vec3 rd = camRay(px); vec2 vg = vUv - 0.5; float vign = 1.0 - 0.30 * dot(vg, vg) * 1.6;
  if (rd.z > -0.012) { outColor = vec4(min(skyCol(rd) * vign, vec3(1.0)), 1.0); return; }
  float tG = -uEye.z / rd.z; vec2 w = uEye.xy + rd.xy * tG;
#define AT(h) (uEye.xy + rd.xy * ((h) - uEye.z) / rd.z)
  vec3 n = vec3(0.0, 0.0, 1.0); float spec = 0.0, shade = 0.0; bool onGround = true; vec3 emis = vec3(0.0);
  // Ground: moss in broad patches, flat-shaded in triangles, and charred earth with embers still in its cracks.
  float big = fbm(w * 0.055 + 2.0), fine = fbm(w * 0.23 + 8.0);
  vec3 t1 = tri(w * 0.36);
  vec3 col = mix(vec3(0.130, 0.330, 0.270), vec3(0.310, 0.490, 0.205), ss(0.34, 0.66, big));
  col = mix(col, vec3(0.560, 0.640, 0.250), ss(0.50, 0.76, fine) * 0.7);
  float ash = ss(0.63, 0.72, fbm(w * 0.085 + 21.0) + 0.05 * (t1.x - 0.5));
  // Trodden earth round each door, and a little of its owner's light on the ground about it.
  for (int e = 0; e < 2; e++) { vec4 ent = uEntrance[e]; if (ent.w <= 0.0) continue; float r = length(w - ent.xy);
    col = mix(col, vec3(0.60, 0.42, 0.25), ss(11.5, 5.0, r + 5.0 * (fine - 0.5)) * 0.9);
    ash *= ss(6.0, 11.0, r);
    col = mix(col, e == 0 ? vec3(0.62, 0.36, 0.12) : vec3(0.12, 0.28, 0.50), ss(30.0, 6.0, r) * 0.20); }
  col = mix(col, vec3(0.255, 0.215, 0.225), ash * 0.8);
  col *= 0.90 + 0.20 * t1.x; n = normalize(vec3((t1.xy - 0.5) * 0.22, 1.0));
  float crack = ss(0.055, 0.0, t1.z) * ash * ss(0.45, 0.8, noise(w * 0.5 + 40.0));
  emis += vec3(1.0, 0.25, 0.05) * crack * (0.22 + 0.55 * uNight) * (0.7 + 0.3 * sin(uTime * 1.3 + w.x));
  col = mix(col, mix(vec3(0.34, 0.42, 0.54), vec3(0.50, 0.58, 0.68), t1.x), uFrost * (0.62 + 0.28 * ss(0.3, 0.6, fine)));
  // The creek: flat teal, slow light on it, a pale bank.
  float wt = water(w);
  if (wt > 0.02) {
    col = mix(col, vec3(0.56, 0.50, 0.31), ss(0.12, 0.42, wt) * 0.75);
    if (wt > 0.5) {
      vec3 t2 = tri(w * 0.55 + vec2(0.0, uTime * 0.10)); float r = sin(w.y * 1.1 - uTime * 1.2 + 3.0 * noise(w * 0.5)) * 0.5 + 0.5;
      col = mix(vec3(0.055, 0.30, 0.38), vec3(0.12, 0.47, 0.52), t2.x * 0.6 + r * 0.4);
      col = mix(col, vec3(0.72, 0.92, 0.88), ss(0.62, 0.52, wt) * 0.75 + step(0.94, r) * step(0.6, t2.y) * 0.35);
      col = mix(col, vec3(0.70, 0.84, 0.92), uFrost * 0.7); n = vec3(0.0, 0.0, 1.0); emis = vec3(0.0); spec = 0.2;
    }
  }
  // Stones: cinder blocks in facets, a lit top and a dark side.
  vec2 ws = AT(STONE_H); float top = stone(ws), side = 0.0;
  if (top <= 0.5) for (int j = 1; j < 8; j++) side = max(side, stone(AT(STONE_H * float(j) / 8.0)));
  if (top > 0.5) {
    vec3 t3 = tri(ws * 0.8 + 5.0); col = mix(vec3(0.40, 0.39, 0.47), vec3(0.60, 0.57, 0.62), t3.x); n = normalize(vec3((t3.xy - 0.5) * 0.9, 1.0));
    col = mix(col, vec3(0.80, 0.77, 0.78), ss(0.66, 0.52, top) * 0.5); col = mix(col, vec3(0.62, 0.68, 0.76), uFrost * 0.6); onGround = false; emis = vec3(0.0); spec = 0.0;
  } else if (side > 0.5) { col = vec3(0.26, 0.24, 0.32) * (0.85 + 0.3 * noise(w * vec2(2.0, 0.3))); n = normalize(vec3(0.0, 0.8, 0.6)); onGround = false; emis = vec3(0.0); spec = 0.0; }
  vec2 sdir = normalize(uSun.xy + 1e-4);
  if (onGround) { float len = STONE_H * clamp(sqrt(max(0.0, 1.0 - uSun.z * uSun.z)) / max(uSun.z, 0.3), 0.3, 2.2);
    for (int j = 1; j <= 4; j++) shade = max(shade, ss(0.40, 0.58, stone(w + sdir * len * float(j) / 4.0)) * 0.75); }
  // The mounds: a real slope, found by walking down the ray. Its rim is set with enamel in its owner's colour.
  for (int e = 0; e < 2; e++) {
    vec4 ent = uEntrance[e]; if (ent.w <= 0.0) continue;
    vec2 hi = AT(1.8) - ent.xy, lo = w - ent.xy, ab = lo - hi; vec2 nr = hi + ab * clamp(-dot(hi, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0);
    if (dot(nr, nr) > 25.0) { if (onGround) shade = max(shade, ss(6.8, 4.6, length(lo + sdir * 1.8)) * 0.5); continue; }
    if (onGround) shade = max(shade, ss(6.4, 4.4, length(lo + sdir * 1.8)) * 0.5);
    float z0 = 1.8, z1 = 0.0; bool hit = false;
    for (int j = 1; j <= 18; j++) { float z = 1.8 - 0.1 * float(j); if (moundR(length(AT(z) - ent.xy)) >= z) { hit = true; z1 = z; z0 = z + 0.1; break; } }
    if (!hit) continue;
    for (int j = 0; j < 4; j++) { float z = 0.5 * (z0 + z1); if (moundR(length(AT(z) - ent.xy)) >= z) z1 = z; else z0 = z; }
    if (z1 < 0.03) continue;
    vec2 d = AT(z1) - ent.xy; float r = length(d), an = atan(d.y, d.x), g = (moundR(r + 0.05) - moundR(r - 0.05)) / 0.1;
    vec3 team = e == 0 ? vec3(1.0, 0.46, 0.07) : vec3(0.16, 0.47, 1.0);
    vec3 t4 = tri(d * 1.1 + 3.0);
    n = normalize(vec3(-d / max(r, 0.01) * g * 0.8 + (t4.xy - 0.5) * 0.5, 1.0));
    col = mix(vec3(0.47, 0.28, 0.16), vec3(0.74, 0.50, 0.29), t4.x); col = mix(col, vec3(0.88, 0.92, 0.96), uFrost * 0.6 * ss(1.9, 3.0, r));
    float seat = fract(an * 1.9099 + 0.5), stud = ss(0.06, 0.12, seat) * ss(0.94, 0.88, seat) * ss(1.62, 1.72, r) * ss(2.45, 2.35, r);
    col = mix(col, team * (0.85 + 0.3 * hash(vec2(floor(an * 1.9099 + 0.5), 2.0))), stud); spec = 0.5 * stud;
    float mouth = ss(1.5, 1.05, r); col = mix(col, vec3(0.05, 0.02, 0.03), mouth);
    emis = team * ss(0.55, 1.35, r) * ss(1.65, 1.35, r) * (0.55 + 0.6 * uNight) * (0.88 + 0.12 * sin(uTime * 2.0)) + stud * team * 0.18;
    shade = 0.35 * ss(2.0, 1.2, r); onGround = false;
  }
  // Food: solid heaps. Gold seeds in a cluster, or a crimson beetle with a split back, each in a soft ring of its colour.
  for (int k = 0; k < ${PILES_DRAWN}; k++) {
    vec4 p = uPile[k]; if (p.w < 0.5) break; if (p.z <= 0.0) continue;  // the list has no gaps: the first empty place ends it
    float r = 0.95 + 1.65 * sqrt(p.z / 120.0), hz = r * 0.85; vec2 c = p.xy + 0.5; bool seed = p.w < 1.5;
    vec3 tint = seed ? vec3(1.0, 0.80, 0.22) : vec3(1.0, 0.16, 0.22);
    float gd = length(w - c);
    if (onGround) { shade = max(shade, ss(r * 1.25, r * 0.75, length(w - c + sdir * r * 0.55)) * 0.6);
      float ring = ss(0.22, 0.0, abs(gd - r * 1.55 - 0.12 * sin(uTime * 2.2)) ); col = mix(col, tint, ring * 0.55 + ss(r * 1.55, r, gd) * 0.22); }
    vec3 sc = vec3(1.0 / r, 1.0 / r, 1.0 / hz), o = (uEye - vec3(c, 0.0)) * sc, dv = rd * sc;
    float A = dot(dv, dv), B = dot(o, dv), C = dot(o, o) - 1.0, D = B * B - A * C; if (D <= 0.0) continue;
    float t = (-B - sqrt(D)) / A; vec3 q = o + dv * t; if (q.z < -0.04) continue;
    float edge = sqrt(D / A) ;                                        // 0 at the outline
    n = normalize(q * vec3(1.0, 1.0, 1.15));
    if (seed) { vec2 s = vec2(atan(q.y, q.x) * 2.2, q.z * 3.2) * 1.25; s.x += floor(s.y) * 0.5; vec2 si = floor(s), sf = fract(s) - 0.5; float sd = length(sf * vec2(1.0, 0.8));
      col = mix(vec3(0.60, 0.33, 0.06), mix(vec3(1.0, 0.72, 0.16), vec3(1.0, 0.88, 0.48), hash(si)), ss(0.52, 0.30, sd)); n = normalize(n + vec3(sf * 0.7, 0.0)); spec = 0.35; }
    else { float seam = ss(0.07, 0.02, abs(q.x)) * step(-0.45, q.y) + ss(0.06, 0.02, abs(q.y + 0.45)); vec2 sp = abs(q.xy - vec2(0.0, 0.25)) - vec2(0.45, 0.0);
      col = mix(vec3(0.78, 0.05, 0.13), vec3(0.98, 0.20, 0.22), n.z); col = mix(col, vec3(0.22, 0.02, 0.07), clamp(seam + ss(0.17, 0.13, length(sp)), 0.0, 1.0)); if (q.y < -0.45) col = mix(col, vec3(0.26, 0.04, 0.10), 0.85); spec = 0.9; }
    col = mix(vec3(0.13, 0.04, 0.05), col, ss(0.10, 0.22, edge));
    emis = col * 0.22; shade = 0.0; onGround = false;
  }
  // Light: one warm sun, flat bright shade, so a colour keeps its meaning from morning to dusk.
  float diff = max(dot(n, uSun), 0.0) * 0.75 + max(n.z, 0.0) * 0.25;
  vec3 light = uAmb + uSunCol * diff * (1.0 - shade);
  col = col * light + emis + uSunCol * spec * pow(max(dot(n, normalize(uSun + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);
  // A fight: the ground under it burns, and a ring beats outward.
  for (int k = 0; k < 4; k++) { vec4 c = uClash[k]; if (c.z <= 0.0) continue; float d = length(w - c.xy), rr = fract(uTime * 1.1 + float(k) * 0.3);
    col += vec3(1.0, 0.20, 0.05) * ss(6.5, 0.5, d) * 0.30 * c.z; col = mix(col, vec3(1.0, 0.93, 0.80), ss(0.45, 0.0, abs(d - 2.0 - rr * 5.5)) * (1.0 - rr) * 0.75 * c.z); }
  if (uAlarm.w > 0.0) { float d = length(w - uAlarm.xy), q = fract(uTime * 0.8), rr = 1.5 + q * 8.0; col = mix(col, vec3(1.0, 0.25, 0.14), ss(0.5, 0.0, abs(d - rr)) * (1.0 - q) * 0.9); }
  if (uBeacon.w > 0.0) { float d = length(w - uBeacon.xy - 0.5), q = fract(uBeacon.z * 0.7), rr = 1.0 + q * 7.0; col += vec3(1.0, 0.9, 0.5) * ss(0.6, 0.0, abs(d - rr)) * (1.0 - q) * 0.8; }
  float rim = min(min(w.x, w.y), min(uSize.x - w.x, uSize.y - w.y)); col *= 0.34 + 0.66 * ss(-7.0, 0.5, rim);   // past the map: the hedge's shade
  col = mix(col, air(), 1.0 - exp(-max(0.0, tG - uDist * 1.7) / (uDist * 3.2)));
  outColor = vec4(min(col * vign, vec3(1.0)), 1.0);
}`;

export const antVS = CAM => `#version 300 es
precision highp float;
in vec2 aCorner; in vec4 aPos; in vec4 aInfo;   // as ANT_VS in gl.js; a kind of 32 or more: she is in a fight
uniform float uAlpha; uniform float uRun; uniform float uShadow; uniform vec3 uSun; uniform float uBig; uniform float uTime;
${CAM}
${MOUND}
out vec2 vLocal; flat out vec4 vInfo; out float vPx; flat out float vMove;
void main() {
  vec2 p = mix(aPos.xy, aPos.zw, uAlpha);
  float k = mod(aInfo.y, 32.0), c = cos(aInfo.x), s = sin(aInfo.x);
  if (aInfo.y > 31.5 && uRun > 0.5) p += vec2(c, s) * 0.32 * max(0.0, sin(uTime * 17.0 + aInfo.w * 40.0));   // she lunges
  float scale = uF / max(toCam(vec3(p, 0.0)).z, 0.05);
  float major = mod(k, 16.0) > 7.5 ? 1.45 : 1.0;
  float door = min(length(p - uEntrance[0].xy) / 1.5 + (1.0 - uEntrance[0].w) * 9.0, length(p - uEntrance[1].xy) / 1.5 + (1.0 - uEntrance[1].w) * 9.0);
  float half_ = max(0.98 * major * uBig, 5.0 / scale) * mix(0.45, 1.0, clamp(door, 0.0, 1.0));              // she shrinks into the dark of the door
  vec2 o = aCorner * half_, r = vec2(o.x * c - o.y * s, o.x * s + o.y * c);
  float lift = 0.12 * half_ + max(0.0, moundH(p)) * step(0.7, door);
  float lean = uPitch.x > 0.01 ? (max(uPitch.y, 0.66) - uPitch.y) / uPitch.x : 0.0;
  if (uShadow < 0.5) lift -= r.y * lean; else { p -= normalize(uSun.xy + 1e-4) * half_ * 0.22; lift -= 0.12 * half_; }
  gl_Position = toClip(toCam(vec3(p + r, lift)));
  vLocal = aCorner; vInfo = vec4(aInfo.x, k, aInfo.zw); vPx = half_ * scale;
  vMove = uRun > 0.5 && length(aPos.zw - aPos.xy) > 0.004 ? 1.0 : 0.0;
}`;

export const ANT_FS = `#version 300 es
precision highp float;
in vec2 vLocal; flat in vec4 vInfo; in float vPx; flat in float vMove; out vec4 outColor;
uniform float uTime; uniform float uShadow; uniform float uNight;
float ss(float a, float b, float x) { return a < b ? smoothstep(a, b, x) : 1.0 - smoothstep(b, a, x); }
float ell(vec2 p, vec2 c, vec2 r) { vec2 q = (p - c) / r; return (length(q) - 1.0) * min(r.x, r.y); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
// One enamel part: flat facets round a dome, a lit side, a dark side and one hard glint. L: the light in the ant's own frame.
vec3 enamel(vec3 base, vec2 p, vec2 c, vec2 r, vec2 L) {
  vec2 q = (p - c) / r; float a = floor(atan(q.y, q.x) * 1.2732 + 0.5) / 1.2732, rim = step(0.52, length(q));
  float l = rim * dot(vec2(cos(a), sin(a)), L);
  vec3 col = base * (0.98 + 0.34 * l) + vec3(0.20, 0.16, 0.10) * max(l, 0.0);
  return mix(col, vec3(1.0, 0.97, 0.88), ss(0.24, 0.16, length(q - L * 0.42)) * 0.85);
}
void main() {
  vec2 p = vLocal; float aa = 1.4 / max(vPx, 1.0);
  bool foe = vInfo.y > 15.5; float m = mod(vInfo.y, 16.0); bool major = m > 7.5; float kind = mod(m, 8.0); bool spit = kind > 0.5 && kind < 1.5, warden = kind > 2.5;
  vec3 team = foe ? vec3(0.13, 0.46, 1.0) : vec3(1.0, 0.45, 0.04), team2 = foe ? vec3(0.07, 0.29, 0.82) : vec3(0.90, 0.27, 0.02), ink = foe ? vec3(0.02, 0.03, 0.13) : vec3(0.13, 0.03, 0.04);
  if (uShadow > 0.5) {                                          // a contact shadow, and a faint pool of her colony's colour
    float d = length(p * vec2(0.95, 1.25)), a = ss(1.0, 0.35, d) * 0.52; if (a < 0.01) discard;
    outColor = vec4(mix(team * 0.55, vec3(0.02, 0.02, 0.03), ss(0.95, 0.55, d)), a); return;
  }
  vec3 load = vInfo.z > 1.5 ? vec3(1.0, 0.16, 0.22) : vec3(1.0, 0.84, 0.32);
  if (vPx < 8.0) {                                              // far away: a bead in her colony's colour, outlined
    float d = ell(p, vec2(-0.05, 0.0), vec2(0.78, 0.50)), a = ss(aa, -aa, d - 0.12); vec3 col = mix(team * (major ? 1.15 : 1.0), ink, ss(-aa, aa, d + 0.02));
    if (vInfo.z > 0.5) { float f = length(p - vec2(0.62, 0.0)) - 0.36; a = max(a, ss(aa, -aa, f)); col = mix(col, load, ss(aa, -aa, f)); }
    if (a < 0.02) discard; outColor = vec4(col, a); return;
  }
  float c = cos(vInfo.x), s = sin(vInfo.x); vec2 L = normalize(vec2(-0.6 * c - 0.8 * s, 0.6 * s - 0.8 * c));
  float step_ = vMove > 0.5 ? 0.5 + 0.5 * sin(uTime * 30.0 + vInfo.w * 40.0) : 0.5, tw = vMove > 0.5 ? 0.0 : 0.05 * sin(uTime * 2.3 + vInfo.w * 40.0);
  vec2 hc = vec2(major ? 0.47 : 0.50, 0.0), hr = major ? vec2(0.25, 0.27) : vec2(0.20, 0.20), tc = vec2(0.14, 0.0), tr = vec2(0.22, warden ? 0.25 : 0.17), gc = vec2(-0.40, 0.0), gr = spit ? vec2(0.42, 0.38) : warden ? vec2(0.42, 0.36) : vec2(0.42, 0.31);
  float dh = ell(p, hc, hr), dt = ell(p, tc, tr), dg = ell(p, gc, gr), d = min(dh, min(dt, dg)), legs = 1e3;
  for (int k = 0; k < 3; k++) {
    float x = 0.28 - 0.15 * float(k), sw = (mod(float(k), 2.0) < 0.5 ? step_ : 1.0 - step_) * 0.22 - 0.11, f = float(1 - k);
    vec2 a1 = vec2(x + 0.10 * f + sw * 0.5, 0.42), a2 = vec2(x + 0.10 * f - sw * 0.5, -0.42);
    legs = min(legs, min(seg(p, vec2(x, 0.0), a1), seg(p, a1, a1 + vec2(0.14 * f + sw * 0.5 - 0.03, 0.24))));
    legs = min(legs, min(seg(p, vec2(x, 0.0), a2), seg(p, a2, a2 + vec2(0.14 * f - sw * 0.5 - 0.03, -0.24))));
  }
  legs = min(legs, min(seg(p, vec2(0.60, 0.08), vec2(0.90, 0.30 + tw)), seg(p, vec2(0.60, -0.08), vec2(0.90, -0.30 + tw))));
  float lw = max(0.042, 0.95 / vPx), ol = max(0.055, 1.5 / vPx);
  float jaw = major && !warden ? min(seg(p, vec2(0.66, 0.16), vec2(0.90, 0.11)), seg(p, vec2(0.66, -0.16), vec2(0.90, -0.11))) - 0.055 : 1e3;
  float all_ = min(d, jaw), a = max(ss(ol + aa, ol - aa, all_), ss(lw + aa, lw - aa, legs));
  vec3 col = ink;
  if (jaw < 0.0) col = mix(ink, vec3(1.0, 0.90, 0.68), ss(aa, -aa, jaw + 0.01));
  if (dg < 0.0) { vec3 b = spit ? vec3(0.58, 0.92, 0.16) : team; if (major && abs(p.x + 0.42) < 0.065) b = warden ? vec3(0.85, 0.88, 0.94) : vec3(1.0, 0.93, 0.78); col = mix(ink, enamel(b, p, gc, gr, L), ss(aa, -aa, dg)); }
  if (dt < 0.0) col = mix(ink, enamel(warden ? vec3(0.80, 0.84, 0.92) : team2, p, tc, tr, L), ss(aa, -aa, dt));
  if (dh < 0.0) { col = mix(ink, enamel(major ? team : mix(team2, ink, 0.45), p, hc, hr, L), ss(aa, -aa, dh));
    float ey = length(vec2(p.x - hc.x - 0.06, abs(p.y) - hr.y * 0.56)); col = mix(col, vec3(1.0, 0.96, 0.84), ss(0.075 + aa, 0.075 - aa, ey)); col = mix(col, ink, ss(0.038 + aa, 0.038 - aa, length(vec2(p.x - hc.x - 0.085, abs(p.y) - hr.y * 0.56)))); }
  if (vInfo.z > 0.5) { float f = ell(p, vec2(0.80, 0.0), vec2(0.19, 0.22)); float fa = ss(ol + aa, ol - aa, f); col = mix(col, mix(ink, load, ss(aa, -aa, f)), fa); col = mix(col, vec3(1.0), ss(0.07, 0.04, length(p - vec2(0.80, 0.0) - L * 0.09)) * 0.8); a = max(a, fa); }
  col *= 1.0 - 0.10 * uNight; if (a < 0.02) discard; outColor = vec4(col, a);
}`;

// Plants: upright cards from the atlas, drawn before the ants so that no leaf ever hides one.
export const plantVS = (CAM) => `#version 300 es
precision highp float;
in vec2 aCorner; in vec4 aP;     // x, y (cells), size (cells), atlas tile + a random part
${CAM}
uniform float uTime; out vec2 vT; out float vFar;
void main() {
  vec2 q = aCorner * 0.5 + vec2(0.0, 0.5); float tile = floor(aP.w), rn = fract(aP.w);
  float sway = sin(uTime * 1.2 + aP.x * 0.7 + aP.y) * 0.05 * q.y * q.y;
  float up = max(uPitch.x, 0.35), back = uPitch.y;                                             // a card that faces the eye: stood up in a tilted view, laid back from above
  vec3 P = vec3(aP.x + (q.x + sway) * aP.z * (rn > 0.5 ? 1.0 : -1.0), aP.y - q.y * aP.z * back, q.y * aP.z * up);
  vec3 c = toCam(P); gl_Position = toClip(c); vFar = c.z;
  vT = (vec2(mod(tile, 4.0), floor(tile / 4.0)) + vec2(q.x + 0.5, 1.0 - q.y) * 0.96 + 0.02) / vec2(4.0, 2.0);
}`;
export const PLANT_FS = `#version 300 es
precision highp float;
in vec2 vT; in float vFar; out vec4 outColor; uniform sampler2D uAtlas; uniform vec3 uAmb; uniform vec3 uSunCol; uniform float uFrost; uniform float uDist; uniform float uNight;
void main() { vec4 t = texture(uAtlas, vT); if (t.a < 0.03) discard; vec3 c = mix(t.rgb, vec3(dot(t.rgb, vec3(0.4))) + 0.45 * t.a, uFrost * 0.75) * (uAmb + uSunCol * 0.55);
  float f = 1.0 - exp(-max(0.0, vFar - uDist * 1.7) / (uDist * 3.2)); vec3 air = mix(vec3(0.95, 0.76, 0.52), vec3(0.36, 0.20, 0.26), uNight);
  outColor = vec4(mix(min(c, vec3(t.a)), air * t.a, f), t.a); }`;

/** The atlas: 4 by 2 tiles of 128 px: grass, grass, clover, fireweed, fern, daisies, a charred stem, a broad leaf. Standing on the tile's foot. */
export function plantAtlas() {
  const S = 128, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2; const c = cv.getContext('2d');
  const poly = (col, ...p) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[i], p[i + 1]); c.fill(); };
  // A leaf in two facets, lit on its left.
  const leaf = (x, y, dx, dy, wd, a, b) => { const l = Math.hypot(dx, dy), nx = -dy / l * wd, ny = dx / l * wd, mx = x + dx * 0.45, my = y + dy * 0.45; poly(a, x, y, mx + nx, my + ny, x + dx, y + dy, mx, my); poly(b, x, y, mx - nx, my - ny, x + dx, y + dy, mx, my); };
  const at = (k, f) => { c.save(); c.translate((k % 4) * S, (k >> 2) * S); c.beginPath(); c.rect(1, 1, S - 2, S - 2); c.clip(); c.fillStyle = 'rgba(6, 18, 16, 0.34)'; c.beginPath(); c.ellipse(64, 119, 34, 7, 0, 0, 7); c.fill(); f(); c.restore(); };
  const G = ['#8fbf3c', '#4f8f33', '#b9d552', '#2f7040'];
  at(0, () => { leaf(60, 120, -34, -58, 7, G[0], G[1]); leaf(64, 120, -10, -88, 8, G[2], G[1]); leaf(68, 120, 18, -74, 8, G[0], G[3]); leaf(72, 120, 40, -46, 7, G[0], G[1]); });
  at(1, () => { leaf(58, 120, -22, -44, 9, G[0], G[3]); leaf(66, 120, 4, -62, 10, G[2], G[1]); leaf(72, 120, 28, -38, 9, G[0], G[3]); });
  at(2, () => { for (const [x, y, r] of [[40, 92, 15], [72, 78, 17], [92, 98, 14], [60, 106, 13]]) { c.strokeStyle = G[3]; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 120); c.lineTo(x, y); c.stroke(); for (let k = 0; k < 3; k++) { const a = -1.57 + k * 2.094; leaf(x, y, Math.cos(a) * r, Math.sin(a) * r * 0.8, r * 0.55, '#6fb04a', '#3c8447'); } } });
  // Fireweed: the first flower after a fire, and this hill's own.
  at(3, () => { c.strokeStyle = '#3c6a3a'; c.lineWidth = 4; c.beginPath(); c.moveTo(64, 120); c.quadraticCurveTo(60, 70, 66, 14); c.stroke(); for (let k = 0; k < 4; k++) { leaf(63, 108 - k * 10, k % 2 ? 26 : -26, -12, 5, G[0], G[1]); } for (let k = 0; k < 9; k++) { const y = 68 - k * 6.4, r = 13 - k * 1.1, sd = k % 2 ? 1 : -1; leaf(64, y, sd * r * 1.4, -r * 0.5, r * 0.6, '#ff86cf', '#c93c98'); leaf(64, y, -sd * r, -r * 0.8, r * 0.5, '#e75ab4', '#9a2c80'); } });
  at(4, () => { for (const [dx, top] of [[-36, 52], [0, 22], [36, 48]]) { c.strokeStyle = '#24583e'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 120); c.quadraticCurveTo(64 + dx * 0.3, top + 20, 64 + dx, top); c.stroke(); for (let k = 1; k < 8; k++) { const t = k / 8, x = 64 + dx * t * t * 0.9 + dx * 0.1 * t, y = 120 + (top - 120) * t, r = 19 * (1 - t * 0.75); leaf(x, y, r, -r * 0.45, r * 0.25, '#57994a', '#2d6b45'); leaf(x, y, -r, -r * 0.45, r * 0.25, '#83bb4c', '#3c8047'); } } });
  at(5, () => { for (const [x, y, r] of [[42, 78, 15], [78, 60, 17], [90, 92, 12]]) { c.strokeStyle = G[1]; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 120); c.lineTo(x, y); c.stroke(); for (let k = 0; k < 8; k++) { const a = k * 0.785; leaf(x, y, Math.cos(a) * r, Math.sin(a) * r * 0.72, 4.6, '#fffaf0', '#dcd8e4'); } poly('#c98a1e', x - 5, y, x, y - 4, x + 5, y, x, y + 4); } });
  at(6, () => { poly('#3a3038', 54, 120, 58, 62, 64, 30, 66, 120); poly('#1c171f', 66, 120, 64, 30, 72, 66, 78, 120); poly('#3a3038', 60, 78, 36, 50, 40, 46, 64, 66); c.strokeStyle = '#ff6a24'; c.lineWidth = 2; c.beginPath(); c.moveTo(62, 112); c.lineTo(66, 96); c.lineTo(61, 84); c.stroke(); });
  at(7, () => { leaf(58, 120, -44, -50, 19, '#4f9a52', '#2c6f4b'); leaf(70, 120, 42, -58, 20, '#79b64e', '#34794a'); leaf(64, 120, -4, -84, 20, '#93c655', '#3f8748'); });
  return cv;
}

/** Where the plants stand: 4 floats each (PLANT_VS aP), far ones first. Thin on open ground, thick past the edge of the map.
 *  It reads the terrain and the doors only and draws no number from the sim, so it is the same on every page. */
export function plantBed(w, h, mat, { stone = 4, water = 6, doors = [] } = {}) {
  const out = [], rnd = (x, y, k) => { let v = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263) ^ Math.imul(k + 3, 1274126177); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  const M = 16;
  for (let y = -M; y < h + M; y += 2) for (let x = -M; x < w + M; x += 2) {
    const inside = x >= 0 && y >= 0 && x < w && y < h, r = rnd(x, y, 0), px = x + rnd(x, y, 1) * 2, py = y + rnd(x, y, 2) * 2, pick = rnd(x, y, 3), sz = rnd(x, y, 4);
    if (!inside) { const deep = Math.max(-x, -y, x - w, y - h); if (r > 0.34 || deep < 1) continue; out.push([px, py, 3.2 + sz * 3.6, pick < 0.42 ? 4 : pick < 0.74 ? 7 : pick < 0.88 ? 3 : 6]); continue; }
    if (r > 0.115) continue;
    const cx = Math.min(w - 1, Math.floor(px)), cy = Math.min(h - 1, Math.floor(py)), m = mat[cy * w + cx]; if (m === stone || m === water) continue;
    if (doors.some(d => (px - d.x) ** 2 + (py - d.y) ** 2 < 81)) continue;
    const bank = [-2, 2].some(d => mat[cy * w + Math.max(0, Math.min(w - 1, cx + d))] === water);
    out.push([px, py, (bank ? 2.2 : 1.5) + sz * 0.9, bank ? (pick < 0.5 ? 0 : pick < 0.8 ? 4 : 5) : pick < 0.30 ? 0 : pick < 0.58 ? 1 : pick < 0.74 ? 2 : pick < 0.86 ? 3 : pick < 0.95 ? 5 : 6]);
  }
  out.sort((a, b) => a[1] - b[1]);
  const f = new Float32Array(out.length * 4); out.forEach((p, i) => { f[i * 4] = p[0]; f[i * 4 + 1] = p[1]; f[i * 4 + 2] = p[2]; f[i * 4 + 3] = p[3] + 0.1 + 0.8 * rnd(Math.round(p[0] * 9), Math.round(p[1] * 9), 7); });
  return f;
}

/** The day's light for this look: the sun keeps its path, and the shade stays bright enough to tell orange from blue at dusk. */
export function gardenLight(l) {
  const n = l.night, z = Math.max(0.45, l.sun[2]), k = Math.sqrt((1 - z * z) / Math.max(1e-4, l.sun[0] ** 2 + l.sun[1] ** 2)), m = (a, b) => a + (b - a) * n;
  return { sun: [l.sun[0] * k, l.sun[1] * k, z], sunCol: [m(1.12, 0.86), m(0.98, 0.56), m(0.72, 0.42)], amb: [m(0.60, 0.56), m(0.62, 0.50), m(0.66, 0.68)], night: n };
}
