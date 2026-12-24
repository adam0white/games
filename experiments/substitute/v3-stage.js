import * as T from '../kitchen/vendor/r187/three.module.js';

// The pitch for version 3: 4 columns, 5 rows, one figure a square, seen from behind our goal. Simple shapes, no files.
// It knows no rules. show(view) puts a position on it, play(film) acts out what happened, and both are plain data.
//
// view { figures, arrows, ghosts, marks, numbers, rings, team, trim, restart }   restart: they walk to these places, after a goal
//   figures { id, side:'us'|'them', square (or null and bench:0|1), look:0..4 for ours, job:'press'|'mark'|'keep'|'guard'|'mid' for theirs,
//             legs, max, hearts, tired, ball, chosen }
//   arrows  { from, to, style:'theirs1'|'theirs2'|'theirs3'|'run'|'order'|'refused'|'will'|'pass'|'shot', dash, bend, shut }
//   ghosts  { id, square, tone:'order'|'will'|'them' }
//   marks   { square, kind:'place'|'no'|'danger'|'take'|'covered'|'will'|'near', hot }
//   numbers { at, n:1..3, on, shut }      rings { at, color, size, pulse }
//   A place (from, to, at) is a square 0..19, a figure's id, 'theirgoal:column', 'ourgoal:column' or [x, z].
// film [ { do, id, ... } ] in order; quick on a shot: it follows the pass or run of the same play, and the film may last longer. via on a move: the square between, for a run of two squares. Neighbours that move together are found here, `with` forces it either way.
//   move { id, to }   stuck { id, to }   pass { id, to, over }   cut { id, to, by, at }
//   tackle { id, on, back, stay } and stolen (the same): id has the ball and stands in the other's square; the other goes to `back`,
//     by default the square id came from. stay: `on` ran into id, and both keep their squares
//   shot { id } then goal { id }, save { by, at } or block { by, at }.   at: the square where he meets the ball, if he walks there
//   shake { id }   shield { id, from }   change { off, on }   cheer { ids | side }   fresh { id }: before the shot of one who has just come on; the goal after it is a bigger one
const GX = 2, GZ = 2.35, COLS = 4, ROWS = 5, EX = COLS * GX / 2, EZ = ROWS * GZ / 2;
const POST = 3.2, BAR = 1.3, DEEP = 1.05, TAU = Math.PI * 2;
export const HAIR = ['#ff5a4e','#8b5bff','#1d2438','#ff9a1f','#12b886'];
export const US = '#ffd23f', THEM = '#ff4356', FREE = '#ffffff', WILL = '#b58cff';
const SKIN = ['#f1c7a3','#c98d64','#e8b48c','#8d5a3b','#f6d7bd'], NUMBER = [9,10,5,7,8];
const TRIM = ['#ffffff','#1c2340','#ff9d3c','#c7d0e6','#5fd4e8','#ffd9a0'];      // shorts of the six opponents
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t), part = (u, a, b) => clamp((u - a) / (b - a), 0, 1), out = t => 1 - (1 - t) ** 3;
const centre = q => [(q % COLS - 1.5) * GX, (2 - Math.floor(q / COLS)) * GZ];
const near = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

// ----- poses: a flat list of joint angles, forward and bend are positive -----
const J = ['y','lean','roll','turn','sx','sy','sz','hx','hy','hz','aL','oL','tL','eL','aR','oR','tR','eR','lL','wL','kL','lR','wR','kR','brow','smile'];
const N = Object.fromEntries(J.map((k, i) => [k, i]));
const REST = { oL:.17, oR:.17, eL:.35, eR:.35, kL:.14, kR:.14, lL:.07, lR:.07, wL:.07, wR:.07 };
const both = (o, a, t, e) => ({ oL:o, oR:o, aL:a, aR:a, tL:t, tR:t, eL:e, eR:e });
const legs = (w, l, k) => ({ wL:w, wR:w, lL:l, lR:l, kL:k, kR:k });
const pose = o => { const p = new Float32Array(J.length); for (const [k, v] of Object.entries({ ...REST, ...o })) p[N[k]] = v; return p; };
const STANCE = [
  pose({ ...both(.8, -.3, 1.25, 1.55), sx:-.1, hx:-.1, ...legs(.16, .05, .1) }),                                              // Efe: chest out, hands on hips
  pose({ roll:.07, sz:-.12, hz:.12, oL:.75, aL:-.25, tL:1.25, eL:1.5, oR:.12, wL:.02, wR:.2, lR:.28, kR:.5 }),                // Nil: weight on one leg
  pose({ ...both(.5, .1, .5, .75), ...legs(.27, .3, .5), sx:.12 }),                                                           // Umut: wide and low
  pose({ ...both(2.35, .1, .3, 2.3), sx:-.16, hx:.1, ...legs(.1, .02, .05), lL:.3, kL:.35 }),                                 // Kaan: hands behind his head
  pose({ ...both(.2, .15, .3, 1.5), sx:.05 }),                                                                               // Ela: never stands still
];
const JOB = {
  press:pose({ ...both(.3, .35, .4, 1.5), sx:.32, lean:.08, hx:-.25, lL:.75, kL:.85, lR:-.12, kR:.55, wL:.12, wR:.12 }),
  mark:pose({ ...both(.95, .25, -.1, .45), ...legs(.27, .38, .62), sx:.15 }),
  keep:pose({ ...both(.72, .75, .2, .75), ...legs(.32, .5, .85), sx:.24, hx:-.15 }),
};
const TIRED = pose({ ...both(.1, .98, .1, .18), ...legs(.18, .42, .62), sx:.72, lean:.2, hx:-.3, brow:-.6, smile:-.4 });
const LOW = pose({ sx:.16, hx:.38, ...both(.1, .12, .2, .3), brow:-1, smile:-1 });
const HEAR = pose({ ...both(.22, -.12, .3, .5), sx:-.04, hx:-.18, smile:.7, brow:.4, ...legs(.13, .05, .1) });
const SIT = pose({ ...both(.12, .55, .3, .7), ...legs(.12, 1.5, 1.5), sx:.14 });
const COACH = pose({ oL:.45, aL:.45, tL:1.5, eL:1.75, oR:.42, aR:.5, tR:1.5, eR:1.8, ...legs(.16, .04, .08), sx:-.03 });
const BACK = pose({ lR:-1.05, kR:1.5, lL:.12, kL:.3, aL:1, oL:.7, aR:-.7, oR:.5, sx:.1, sy:.35 });
const HIT = pose({ lR:1.35, kR:.12, lL:-.12, kL:.18, aL:-.7, oL:.8, aR:.8, oR:.7, sx:-.12, sy:-.35 });
const SLIDE = pose({ lean:-1.02, lL:.5, kL:.05, lR:.05, kR:1.5, wL:.05, sx:.45, hx:.35, oL:1.1, aL:-.7, oR:.8, aR:.5, eL:.3, eR:.4, brow:-.8 });
const RECOIL = pose({ ...both(1.2, .75, .3, .5), sx:-.42, hx:.25, lean:-.22, lL:.75, kL:.35, lR:.1, kR:.55, brow:1, smile:-1 });
const TRIP = pose({ y:.1, lean:.55, sx:.35, lL:.7, kL:1.2, lR:-.7, kR:.9, oL:1.4, oR:1.5, aL:.8, aR:.6, eL:.2, eR:.2, brow:.9, smile:-1 });
const LUNGE = pose({ lean:.1, lL:1.05, kL:.35, wL:.25, lR:-.65, kR:.35, oL:.8, oR:.8, sx:.12, brow:-.7 });
const WALL = pose({ y:.16, sx:-.2, ...both(.45, -.15, .2, .3), lL:.75, kL:1.3, lR:-.1, kR:.5, brow:-.8 });
const CATCH = pose({ ...both(.12, 1.25, .5, .75), ...legs(.22, .65, 1.05), sx:.5, hx:.1, smile:.6 });
const REACH = pose({ ...both(.12, 2.95, 0, .1), lL:.1, kL:.2, lR:-.2, kR:.8, sx:-.1 });
const GUARD = pose({ ...both(1.05, -.1, .2, .6), ...legs(.42, .5, .85), sx:.28, lean:.06, brow:-.9 });
const NO = pose({ ...both(.5, .55, 1.35, 1.7), sx:-.08, brow:-1, smile:-1, ...legs(.13, .05, .1) });
const GRIEF = pose({ ...both(1.9, .4, .5, 2.35), sx:.18, hx:.3, smile:-1, brow:1 });
const JOY = [
  pose({ ...both(1.5, 0, 0, .05), sx:.1, smile:1, brow:.6 }), pose({ aL:2.95, oL:.1, eL:.05, oR:.7, tR:1.2, eR:1.5, smile:1, brow:.6, kR:1.2, lR:.6 }),
  pose({ ...both(1.45, .15, -1.55, 1.85), smile:1, ...legs(.25, .25, .4) }), pose({ ...both(.35, 2.7, 0, .2), sx:-.25, hx:-.3, smile:1 }),
  pose({ ...both(.75, 2.6, 0, .05), ...legs(.4, .1, .15), smile:1, brow:.8 }),
];

// ----- building one skinned body: every part is in one geometry, coloured by vertex -----
const BONES = ['hips','spine','head','armL','foreL','armR','foreR','legL','shinL','legR','shinR','tail','brows','mouth','eyes'];
const ID = Object.fromEntries(BONES.map((b, i) => [b, i])), col = new T.Color(), m4 = new T.Matrix4(), v3 = new T.Vector3();
class Mould {                       // collects shapes into one buffer
  constructor(skin) { this.p = []; this.n = []; this.c = []; this.i = []; this.b = []; this.w = []; this.skin = skin; }
  add(geo, color, bone = 0, { at = [0,0,0], turn = [0,0,0], size = [1,1,1], glow = 1 } = {}) {
    m4.compose(v3.set(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(...size)); geo.applyMatrix4(m4);
    const base = this.p.length / 3, p = geo.attributes.position, n = geo.attributes.normal, idx = geo.index;
    col.set(color).multiplyScalar(glow);
    for (let k = 0; k < p.count; k++) {
      this.p.push(p.getX(k), p.getY(k), p.getZ(k)); this.n.push(n.getX(k), n.getY(k), n.getZ(k)); this.c.push(col.r, col.g, col.b);
      if (this.skin) { const [a, b, w] = typeof bone === 'function' ? bone(p.getY(k)) : [bone, 0, 0]; this.b.push(a, b, 0, 0); this.w.push(1 - w, w, 0, 0); }
    }
    for (let k = 0; k < (idx ? idx.count : p.count); k++) this.i.push(base + (idx ? idx.getX(k) : k));
    geo.dispose(); return this;
  }
  ball(at, size, color, bone, seg = 10) { return this.add(new T.SphereGeometry(1, seg, Math.max(4, Math.round(seg * .6))), color, bone, { at, size:Array.isArray(size) ? size : [size, size, size] }); }
  box(at, size, color, bone, turn) { return this.add(new T.BoxGeometry(1, 1, 1), color, bone, { at, size, turn }); }
  tube(rings, color, bone, at = [0,0,0], size, turn, seg = 8) { return this.add(new T.LatheGeometry(rings.map(([y, r]) => new T.Vector2(r, y)), seg), color, bone, { at, size, turn }); }
  done() {
    const g = new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); g.setIndex(this.i);
    if (this.skin) { g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.b, 4)); f('skinWeight', this.w, 4); }
    return g;
  }
}
const DIGIT = { 5:'111100111001111', 7:'111001010010010', 8:'111101111101111', 9:'111101111001111', 10:'10111101011010110111' };
// Build: leg length, width, chest, head size. Hair, stance and build differ, so nobody is known by colour alone.
const BUILD = [{ leg:1, wide:1, tall:1, head:1 }, { leg:1.05, wide:.84, tall:.96, head:.97 }, { leg:.92, wide:1.32, tall:1.03, head:1.02 }, { leg:1.2, wide:.86, tall:1.08, head:.95 }, { leg:.84, wide:.88, tall:.88, head:1.04 }];
const BUILDS = { press:{ leg:1.02, wide:.95, tall:.98, head:.97 }, mark:{ leg:1.08, wide:1.1, tall:1.04, head:.96 }, keep:{ leg:1.08, wide:1.24, tall:1.06, head:.98 } };
// The jobs that stay at their goal wear gloves and a cap; each job has its own badge. An unknown job looks like a marker.
const roleOf = job => job === 'keep' || job === 'guard' || job === 'mid' ? 'keep' : job === 'press' ? 'press' : 'mark';
function body({ us, look, job, skin, trim, coach }) {
  const role = roleOf(job);
  const B = coach ? { leg:1.05, wide:1.12, tall:1.05, head:1 } : us ? BUILD[look] : BUILDS[role], M = new Mould(true), W = B.wide, R = .29 * B.head;
  const knee = .42 * B.leg, hip = .8 * B.leg, waist = hip + .1, sho = waist + .36 * B.tall, neck = sho + .1, hy = neck + R * .86, ax = .27 * W + .045, el = sho - .27 * B.tall, lx = .135 * Math.sqrt(W), fat = Math.sqrt(W);
  const shirt = coach ? '#24345f' : us ? US : role === 'keep' ? '#9c1a3a' : '#ff4356', shorts = coach ? '#1b2340' : us ? '#2447a8' : role === 'keep' ? '#4a1024' : trim, sleeve = shirt;
  const boot = coach ? '#2b2b35' : us ? ['#ff5a4e','#f4f7ff','#22293d','#38d6ff','#ff7ad1'][look] : '#1a1220', ink = '#1b2443';
  const limb = (a, b, y) => h => [a, b, ease(clamp((y + .07 - h) / .14, 0, 1))];
  for (const s of [-1, 1]) {
    const L = s < 0 ? 'L' : 'R', leg = limb(ID['leg' + L], ID['shin' + L], knee), arm = limb(ID['arm' + L], ID['fore' + L], el), x = s * lx;
    if (coach) M.tube([[.1,.075],[knee,.1],[hip,.135]], shorts, leg, [x,0,0], [fat,1,fat]);
    else {
      M.tube([[.1,.06],[.24,.088],[knee - .05,.084],[knee - .02,.07]], us ? '#fff3c4' : '#ff4356', leg, [x,0,0], [fat,1,fat]);
      M.tube([[knee - .05,.074],[knee + .02,.082],[knee + .16,.098]], skin, leg, [x,0,0], [fat,1,fat]);
      M.tube([[knee + .09,.02],[knee + .09,.135],[hip - .06,.142],[hip + .05,.1]], shorts, leg, [x,0,0], [fat,1,fat]);
    }
    M.ball([x,.085,.06], [.092 * fat,.085,.175], boot, ID['shin' + L], 10); M.box([x,.025,.06], [.15,.05,.3], us && look !== 1 ? '#ffffff' : '#0e1326', ID['shin' + L]);
    const y0 = el - .24 * B.tall, X = s * ax;
    M.tube([[y0,.045],[el,.058],[sho - .1,.066]], coach ? shirt : skin, arm, [X,0,0], [fat,1,fat]);
    M.tube([[el + .03,.02],[el + .03,.088],[sho - .06,.1],[sho + .02,.082],[sho + .06,.01]], sleeve, arm, [X,0,0], [fat,1,fat]);
    if (role === 'keep') { M.ball([X,y0 - .04,.02], [.115,.13,.085], '#eafff4', ID['fore' + L]); M.ball([X - s * .09,y0 - .01,.05], .05, '#eafff4', ID['fore' + L], 8); M.tube([[y0 + .04,.075],[y0 + .1,.075]], '#22d3a0', ID['fore' + L], [X,0,0]); }
    else M.ball([X,y0 - .03,0], .066, skin, ID['fore' + L], 8);
  }
  M.tube([[hip - .09,.02],[hip - .09,.2],[hip + .02,.22],[waist + .01,.2]], shorts, ID.hips, [0,0,0], [W,1,.76 * fat], undefined, 14);
  M.tube([[waist - .03,.2],[waist + .02,.215],[sho - .12,.285],[sho - .01,.265],[sho + .06,.17],[sho + .1,.07]], shirt, h => [ID.hips, ID.spine, ease(clamp((h - waist + .03) / .12, 0, 1))], [0,0,0], [W,1,.68 * fat], undefined, 16);
  if (!us && !coach) M.tube([[waist + .035,.224],[waist + .075,.236]], trim, ID.spine, [0,0,0], [W,1,.68 * fat], undefined, 16);
  M.tube([[sho + .05,.085],[neck + .06,.085]], skin, ID.spine, [0,0,0], [fat,1,fat]);
  // Back number for ours, a job badge on chest and back for theirs. Pressing: a bolt. Marking: a target. At their goal: a hand, a shield or two arrows between lines.
  const zc = .285 * .68 * fat;
  if (us) {
    const d = DIGIT[NUMBER[look]], w = d.length / 5, c = .056;
    [...d].forEach((on, k) => { if (on === '1') M.box([-((k % w) - (w - 1) / 2) * c, sho - .1 - Math.floor(k / w) * c, -zc - .005], [c, c, .05], ink, ID.spine); });
  } else if (!coach) for (const s of [1, -1]) {
    const y = sho - .16, z = s * (zc + .012), t = [s < 0 ? Math.PI : 0, 0, 0], turn = [0, s < 0 ? Math.PI : 0, 0], big = 1.12, put = (geo, c, up, x = 0, dy = 0) => M.add(geo, c, ID.spine, { at:[s * x * big, y + dy * big + up * 1.2, z + s * (up * 2 + .02)], turn:[s * -.3, turn[1], 0], size:[big, big, 1], glow:1.7 });
    put(new T.CircleGeometry(.185, 20), '#ffffff', 0);
    if (job === 'press') { const h = new T.Shape(); [[.03,.15],[-.1,-.03],[-.015,-.03],[-.04,-.15],[.1,.04],[.015,.04],[.08,.15]].forEach(([a, b], k) => k ? h.lineTo(a, b) : h.moveTo(a, b)); put(new T.ShapeGeometry(h), '#c4102a', .006); }
    else if (job === 'mark') { put(new T.RingGeometry(.095, .14, 20), '#c4102a', .006); put(new T.CircleGeometry(.045, 12), '#c4102a', .006); }
    else if (job === 'guard') { const h = new T.Shape(); h.moveTo(-.11, .12); h.lineTo(.11, .12); h.lineTo(.11, -.01); h.quadraticCurveTo(.1, -.11, 0, -.16); h.quadraticCurveTo(-.1, -.11, -.11, -.01); put(new T.ShapeGeometry(h, 5), '#c4102a', .006); }
    else if (job === 'mid') { for (const q of [-1, 1]) { put(new T.PlaneGeometry(.03, .22), '#c4102a', .006, q * .1); put(new T.CircleGeometry(.05, 3, q > 0 ? Math.PI : 0), '#c4102a', .006, q * .04); } }
    else { put(new T.PlaneGeometry(.15, .12), '#c4102a', .006, 0, -.05); for (let f = 0; f < 4; f++) put(new T.PlaneGeometry(.03, .12), '#c4102a', .006, -.06 + f * .04, .06 + (f === 1 || f === 2 ? .02 : 0)); put(new T.PlaneGeometry(.05, .04), '#c4102a', .006, .095, -.03); }
    void t;
  }
  // Head, face, hair.
  M.ball([0,hy,0], [R * .96,R,R * .96], skin, ID.head, 16);
  for (const s of [-1, 1]) {
    M.ball([s * R * .96,hy - .02,0], [.05,.07,.05], skin, ID.head, 8);
    M.ball([s * R * .36,hy + .005,R * .87], [.04,.058,.03], '#141a2e', ID.eyes, 8); M.ball([s * R * .36 + .012,hy + .025,R * .87 + .025], .013, '#ffffff', ID.eyes, 6);
    M.box([s * R * .37,hy + R * .37,R * .87], [.1,.026,.04], coach ? '#5a5f70' : us ? HAIR[look] : '#231a26', ID.brows, [0,0,-s * .12]);
  }
  M.ball([0,hy - R * .18,R * .97], [.036,.03,.035], skin, ID.head, 8);
  M.add(new T.TorusGeometry(.065, .015, 5, 9, Math.PI), '#6d2030', ID.mouth, { at:[0,hy - R * .4,R * .87], turn:[.35,0,Math.PI] });
  const cap = (k, c, back = .5, reach = 1.7, y = .02) => M.add(new T.SphereGeometry(1, 16, 9, 0, TAU, 0, reach), c, ID.head, { at:[0,hy + y,-.012], turn:[-back,0,0], size:[R * k,R * k,R * k] });
  const spike = (x, y, z, h, r, tx, tz, c) => M.add(new T.ConeGeometry(r, h, 6), c, ID.head, { at:[x,hy + y,z], turn:[tx,0,tz] });
  if (coach) { cap(1.05, '#8a92a6', .45, 1.5); M.add(new T.SphereGeometry(1, 14, 6, 0, TAU, 0, 1.5), US, ID.head, { at:[0,hy + .05,-.01], turn:[-.14,0,0], size:[R * 1.13,R * 1.1,R * 1.15] }); M.box([0,hy + .09,.31], [.34,.03,.2], US, ID.head, [.1,0,0]); }
  else if (us && look === 0) { const c = HAIR[0]; cap(1.07, c, .5, 1.6); for (let k = 0; k < 7; k++) { const a = (k - 3) / 3; spike(a * .19, .3 - Math.abs(a) * .07, .13, .34, .1, .6, -a * .55, c); } for (let k = 0; k < 5; k++) spike((k - 2) * .115, .32 - Math.abs(k - 2) * .04, -.06, .32, .105, -.15, -(k - 2) * .3, c); }
  else if (us && look === 1) {
    const c = HAIR[1]; cap(1.1, c, .5, 1.72); M.ball([.09,hy + .17,.2], [.17,.075,.1], c, ID.head); M.ball([-.13,hy + .15,.19], [.1,.075,.1], c, ID.head);
    M.ball([0,hy + .17,-.29], .07, '#ffffff', ID.tail, 8); for (let k = 0; k < 5; k++) M.ball([0,hy + .14 - k * .115,-.37 - Math.sin(k * .8) * .05], [.115 - k * .014,.105,.105 - k * .013], c, ID.tail, 9);
  } else if (us && look === 2) { const c = HAIR[2]; cap(1.035, c, .3, 1.12); M.add(new T.SphereGeometry(1, 16, 8, 0, TAU, 1.75, 1.4), c, ID.head, { at:[0,hy,.012], size:[R * 1.04,R * 1.07,R * 1.03] }); M.add(new T.TorusGeometry(.085, .022, 5, 10, Math.PI), c, ID.head, { at:[0,hy - R * .33,R * .9], size:[1,.6,1] }); }
  else if (us && look === 3) { const c = HAIR[3]; cap(1.1, c, .5, 1.7); for (let k = 0; k < 15; k++) { const a = k * 2.4, h = 1 - k / 15 * 1.05, r = Math.sqrt(Math.max(0, 1 - h * h)), z = Math.sin(a) * r; if (z > .75 && h < .4) continue; M.ball([Math.cos(a) * r * .29,hy + .1 + h * .27,z * .27 - .05], .145, c, ID.head, 7); } }
  else if (us) { const c = HAIR[4]; cap(1.09, c, .45, 1.78); for (const s of [-1, 1]) { M.ball([s * .25,hy - .04,-.03], [.095,.19,.17], c, ID.head); M.ball([s * .22,hy + .29,-.06], .155, c, ID.head); } M.add(new T.TorusGeometry(R * 1.08, .032, 6, 22), '#ffffff', ID.head, { at:[0,hy + .11,-.01], turn:[Math.PI / 2 - .2,0,0] }); }
  else if (role === 'press') { cap(1.03, '#3a2b30', .4, 1.4); for (let k = 0; k < 6; k++) { const a = -.75 + k * .42; M.box([0,hy + Math.cos(a) * .33,-Math.sin(a) * .3], [.085,.19,.13], '#1b1420', ID.head, [-a,0,0]); } }
  else if (role === 'mark') { const c = '#1b1420'; cap(1.09, c, .5, 1.75); for (const [x, y, z, r] of [[0,.2,.13,.15],[-.15,.2,.02,.14],[.15,.2,.02,.14],[0,.27,-.06,.17],[0,.12,-.24,.16]]) M.ball([x,hy + y,z], [r,r * .8,r], c, ID.head, 8); M.add(new T.TorusGeometry(R * 1.09, .03, 6, 20), '#ffffff', ID.head, { at:[0,hy + .1,-.01], turn:[Math.PI / 2 - .2,0,0] }); }
  else if (role === 'keep') { cap(1.05, '#1b1420', .45, 1.7); M.add(new T.SphereGeometry(1, 14, 6, 0, TAU, 0, 1.5), '#f03a50', ID.head, { at:[0,hy + .05,-.01], turn:[-.14,0,0], size:[R * 1.13,R * 1.1,R * 1.15] }); M.box([0,hy + .09,.33], [.32,.03,.22], '#ffffff', ID.head, [.12,0,0]); }
  const rest = { hips:[0,hip,0], spine:[0,waist,0], head:[0,neck - .02,0], armL:[-ax,sho,0], foreL:[-ax,el,0], armR:[ax,sho,0], foreR:[ax,el,0], legL:[-lx,hip,0], shinL:[-lx,knee,0], legR:[lx,hip,0], shinR:[lx,knee,0],
    tail:[0,hy + .16,-.28], brows:[0,hy + R * .37,0], mouth:[0,hy - R * .42,0], eyes:[0,hy,0] };
  return { geo:M.done(), rest, thigh:hip - knee, shin:knee, hip, tall:hy + R, hy, R, wide:.27 * W + .1 };
}
const PARENT = { hips:'', spine:'hips', head:'spine', armL:'spine', foreL:'armL', armR:'spine', foreR:'armR', legL:'hips', shinL:'legL', legR:'hips', shinR:'legR', tail:'head', brows:'head', mouth:'head', eyes:'head' };

export function stage(canvas, { still = false, trim = 0, seed = 1, cue = () => {} } = {}) {
  // cue(name, side) is called at the moment a film touches the ball or a man: 'run', 'pass', 'shot', 'tackle', 'cut', 'shield', 'save', 'net', 'no'. A film cut short stays silent.
  let mute = false, hoot = 0; const tell = (name, side) => { if (mute) return; if (side === 'us' && ['tackle','cut','shield'].includes(name)) hoot = .9; cue(name, side); };      // hoot: seconds left of the crowd's joy at a ball won or kept
  const gl = canvas.getContext('webgl2', { antialias:true, alpha:false, powerPreference:'high-performance' });
  if (!gl || gl.isContextLost()) return null;      // a lost one can be handed out, too
  const R = new T.WebGLRenderer({ canvas, context:gl, antialias:true }), scene = new T.Scene(), cam = new T.PerspectiveCamera(17, 1, 5, 90);
  let ratio = Math.min(2, globalThis.devicePixelRatio || 1);
  R.setPixelRatio(ratio); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.info.autoReset = true;
  const bin = new Set(), keep = x => { bin.add(x); return x; }, drop = x => { bin.delete(x); x.dispose(); };
  scene.background = new T.Color('#0c1430');
  scene.add(new T.HemisphereLight(0xdfe9ff, 0x2c6a52, 1.75));
  const sun = keep(new T.DirectionalLight(0xfff3d6, 2.5));
  sun.position.set(-6, 12, 3.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.intensity = .6; sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 2.5;
  Object.assign(sun.shadow.camera, { left:-8.5, right:6.5, top:8.5, bottom:-8.5, near:1, far:28 });
  scene.add(sun);
  const clock = { value:0 };
  // Lambert light plus a cool edge, as if lamps stood behind the far goal: it lifts the figures off the grass.
  const cloth = keep(new T.MeshLambertMaterial({ vertexColors:true }));
  cloth.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.6) * smoothstep(-.3, .9, normal.y); outgoingLight += edge * vec3(.42, .55, .8);\n#include <opaque_fragment>'); };
  const solid = keep(new T.MeshLambertMaterial({ vertexColors:true }));
  const add = (geo, mat, shade = false) => { const o = new T.Mesh(keep(geo), mat); o.receiveShadow = shade; scene.add(o); return o; };

  // ----- what never moves -----
  const paint = document.createElement('canvas'), PX = 110, FX = 4.65, FZ = 6.95;
  paint.width = FX * 2 * PX; paint.height = FZ * 2 * PX;
  {
    const g = paint.getContext('2d'), X = x => (x + FX) * PX, Y = z => (z + FZ) * PX;
    let n = seed * 7919 + 13; const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    g.fillStyle = '#23874f'; g.fillRect(0, 0, paint.width, paint.height);
    for (let q = 0; q < COLS * ROWS; q++) { const [x, z] = centre(q), r = Math.floor(q / COLS), odd = (r + q) % 2, far = r > 2 || r < 2; g.fillStyle = far ? odd ? '#47bd70' : '#30a058' : odd ? '#3aab62' : '#279050'; g.fillRect(X(x - GX / 2), Y(z - GZ / 2), GX * PX, GZ * PX); }
    for (let k = 0; k < 9000; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,190,.075)' : 'rgba(0,40,25,.09)'; g.fillRect(rnd() * paint.width, rnd() * paint.height, 2, 5 + rnd() * 7); }
    for (const [x, z, r] of [[0,EZ - .5,1.7],[0,-EZ + .5,1.7],[0,0,1.2],[-2,2,.8],[2.4,-2,.9]]) { const w = g.createRadialGradient(X(x), Y(z), 0, X(x), Y(z), r * PX); w.addColorStop(0, 'rgba(190,190,90,.16)'); w.addColorStop(1, 'rgba(190,190,90,0)'); g.fillStyle = w; g.fillRect(0, 0, paint.width, paint.height); }
    g.strokeStyle = '#f2fff6'; g.lineWidth = .075 * PX; g.strokeRect(X(-EX), Y(-EZ), EX * 2 * PX, EZ * 2 * PX);
    const line = (a, b, c, d) => { g.beginPath(); g.moveTo(X(a), Y(b)); g.lineTo(X(c), Y(d)); g.stroke(); };
    line(-EX, 0, EX, 0); g.beginPath(); g.arc(X(0), Y(0), .82 * PX, 0, TAU); g.stroke(); g.fillStyle = '#f2fff6'; g.beginPath(); g.arc(X(0), Y(0), .1 * PX, 0, TAU); g.fill();
    g.lineWidth = .06 * PX; for (const s of [-1, 1]) { line(-EX, s * GZ / 2, EX, s * GZ / 2); for (const c of [-1, 1]) { g.beginPath(); g.arc(X(c * EX), Y(s * EZ), .32 * PX, 0, TAU); g.save(); g.clip(); g.beginPath(); g.arc(X(c * EX), Y(s * EZ), .3 * PX, c > 0 ? s > 0 ? Math.PI : Math.PI / 2 : s > 0 ? Math.PI * 1.5 : 0, c > 0 ? s > 0 ? Math.PI * 1.5 : Math.PI : s > 0 ? TAU : Math.PI / 2); g.stroke(); g.restore(); } }
    const lamp = g.createRadialGradient(X(-.6), Y(-.8), PX, X(0), Y(0), 7.6 * PX); lamp.addColorStop(0, 'rgba(255,250,205,.13)'); lamp.addColorStop(.55, 'rgba(255,250,205,0)'); lamp.addColorStop(1, 'rgba(6,16,46,.5)'); g.fillStyle = lamp; g.fillRect(0, 0, paint.width, paint.height);
  }
  const grass = keep(new T.CanvasTexture(paint)); grass.colorSpace = T.SRGBColorSpace; grass.anisotropy = 4;
  const field = add(new T.PlaneGeometry(FX * 2, FZ * 2).rotateX(-Math.PI / 2), keep(new T.MeshLambertMaterial({ map:grass })), true);
  field.matrixAutoUpdate = false;
  const S = new Mould(false);
  S.box([0,-.25,0], [40,.4,46], '#16234a');
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) S.box([s * (EX + .52),.17,-EZ + .84 + k * 1.68], [.12,.4,1.62], ['#f4b63f','#eef3ff','#2f62d8'][k % 3]);
  for (let k = 0; k < 6; k++) S.box([-3.75 + k * 1.5,.24,-EZ - 1.5], [1.45,.5,.12], ['#2f62d8','#f4b63f','#eef3ff'][k % 3]);
  for (let k = 0; k < 9; k++) S.box([0,k * .2 - .1,-EZ - 2.1 - k * .8], [15,.4 + k * .4,.8], k % 2 ? '#22325f' : '#1c2a53');
  for (const e of [-1, 1]) {
    const z = e * (EZ + .06), t = e < 0 ? .075 : .055;
    for (const x of [-POST, POST]) S.tube([[0,t],[BAR,t]], '#ffffff', 0, [x,0,z]);
    S.tube([[-POST - t,t],[POST + t,t]], '#ffffff', 0, [0,BAR,z], undefined, [0,0,Math.PI / 2]);
    for (const x of [-POST, POST]) S.box([x,.03,z + e * DEEP / 2], [.05,.05,DEEP], '#cfd8ee');
    S.box([0,.03,z + e * DEEP], [POST * 2,.05,.05], '#cfd8ee');
  }
  for (const s of [-1, 1]) { S.tube([[0,.07],[1.5,.05]], '#8ea3d8', 0, [s * 4.02,0,-EZ - 1.28]); S.box([s * 4.02,1.6,-EZ - 1.28], [.86,.5,.1], '#3d4f86', 0, [-.35,0,0]); }
  const rock = add(S.done(), solid, true); rock.matrixAutoUpdate = false;
  // The dugout is its own mesh: it is there only when the canvas has the height for it.
  const D = new Mould(false), DZ = EZ + 1.95;
  D.box([-2.75,.3,DZ], [2.3,.09,.5], '#eef3ff'); D.box([-2.75,.15,DZ + .16], [2.2,.3,.08], '#2f62d8'); for (const x of [-3.75, -1.75]) D.box([x,.15,DZ], [.08,.3,.44], '#8ea3d8');
  D.box([0,-.035,DZ + .1], [12,.08,2], '#22356d'); D.tube([[0,.13],[.3,.15],[.31,.02]], '#38d6ff', 0, [-1.15,0,DZ]); D.ball([1.2,.16,DZ + .1], .16, '#ffffff'); D.ball([1.5,.16,DZ - .1], .16, '#ffffff'); D.ball([1.36,.42,DZ], .16, '#ffffff');
  const dugout = add(D.done(), solid, true);
  // Lamps: bright panels and a soft halo.
  {
    const p = [], c = [], tri = (a, b, d, ca, cb, cd) => { p.push(...a, ...b, ...d); c.push(...ca, ...cb, ...cd); };
    for (const s of [-1, 1]) {
      const x = s * 4.02, y = 1.62, z = -EZ - 1.16;
      for (let k = 0; k < 28; k++) { const a = k / 28 * TAU, b = (k + 1) / 28 * TAU, r = 1.5; tri([x,y,z], [x + Math.cos(a) * r,y + Math.sin(a) * r,z], [x + Math.cos(b) * r,y + Math.sin(b) * r,z], [.8,.88,1,.5], [.8,.88,1,0], [.8,.88,1,0]); }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, b = (k + 1) / 10 * TAU, r = .085, X = x - .3 + i * .2, Yy = y - .11 + j * .22; tri([X,Yy,z + .1], [X + Math.cos(a) * r,Yy + Math.sin(a) * r,z + .1], [X + Math.cos(b) * r,Yy + Math.sin(b) * r,z + .1], [1,1,1,1], [1,1,.9,1], [1,1,.9,1]); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 4));
    add(g, keep(new T.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending }))).renderOrder = 6;
  }
  // Nets: a sheet with the mesh drawn by the shader; the bulge is a push at the point the ball hit.
  const nets = [-1, 1].map(e => {
    const p = [], uv = [], idx = [], prof = [[BAR,0],[BAR * .97,.2],[BAR * .92,.42],[BAR * .72,.62],[BAR * .45,.8],[BAR * .2,.95],[0,DEEP]], NX = 40;
    prof.forEach(([y, d], j) => { for (let i = 0; i <= NX; i++) { p.push(-POST + POST * 2 * i / NX, y, d); uv.push(i / NX * POST * 2, j * .27); } });
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; idx.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); }
    for (const s of [-1, 1]) { const b = p.length / 3; for (const [y, d] of prof) { p.push(s * POST, y, d, s * POST, y, 0); uv.push(d, y, 0, y); } for (let j = 0; j < prof.length - 1; j++) idx.push(b + j * 2, b + j * 2 + 1, b + j * 2 + 2, b + j * 2 + 1, b + j * 2 + 3, b + j * 2 + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = keep(new T.ShaderMaterial({ transparent:true, depthWrite:false, side:T.DoubleSide, uniforms:{ hit:{ value:new T.Vector3() }, push:{ value:0 }, dim:{ value:e < 0 ? .85 : .3 }, end:{ value:e } },
      vertexShader:'uniform vec3 hit; uniform float push, end; varying vec2 q; varying float b; void main(){ q = uv; vec3 p = position; float d = length((p - hit) * vec3(1., 1.2, .6)); float far = smoothstep(0., .5, p.z) * smoothstep(-.05, .3, p.y + .25); b = push * exp(-d * d * 1.5) * far; p.z += b; p.y += b * .18; p.z *= end; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
      fragmentShader:'uniform float dim; varying vec2 q; varying float b; void main(){ vec2 c = q / .16, w = fwidth(c), a = abs(fract(c - .5) - .5) / w; float l = 1. - clamp(min(a.x, a.y) - .35, 0., 1.); l *= min(1., .22 / max(w.x, w.y)) ; gl_FragColor = vec4(vec3(.93, .97, 1.), (l * .95 + .05 + abs(b) * .12) * dim); }' }));
    const o = add(g, m); o.position.z = e * (EZ + .06); o.renderOrder = 5; o.frustumCulled = false; return m.uniforms;
  });
  // The crowd is one instanced draw: the shader turns everyone to the ball, bobs them and throws arms up.
  const crowd = (() => {
    const M = new Mould(false), tag = [];
    const mark = (n, k) => { while (tag.length < M.p.length / 3) tag.push(k); void n; };
    M.tube([[0,.24],[.3,.25],[.48,.17],[.52,.02]], '#fff', 0, [0,0,0], [1,1,.75], undefined, 8); mark(0, 0);
    M.ball([0,.68,0], .19, '#fff', 0, 8); mark(0, 1); M.add(new T.SphereGeometry(1, 8, 4, 0, TAU, 0, 1.6), '#fff', 0, { at:[0,.7,-.015], turn:[-.45,0,0], size:[.205,.205,.205] }); mark(0, 2);
    for (const s of [-1, 1]) { M.box([s * .27,.27,.03], [.09,.36,.1], '#fff'); mark(0, 3); M.ball([s * .27,.07,.03], .06, '#fff', 0, 6); mark(0, 4); }
    const g = M.done(); g.deleteAttribute('color'); g.setAttribute('tag', new T.Float32BufferAttribute(tag, 1));
    const a = [], shirt = [], skin = [], top = [], ph = []; let n = seed * 31 + 5; const rnd = () => (n = n * 48271 % 2147483647) / 2147483647, put = (arr, c) => { col.set(c); arr.push(col.r, col.g, col.b); };
    for (let k = 0; k < 9; k++) for (let i = 0; i < 19; i++) {
      const x = -6.1 + i * .68 + (k % 2) * .34 + (rnd() - .5) * .12; if (rnd() < .06) continue;
      const away = x > 2.6; a.push(x, .1 + k * .4, -EZ - 2.1 - k * .8 + (rnd() - .5) * .15);
      put(shirt, away ? ['#e23b50','#b51f3a','#f4f7ff','#e23b50'][Math.floor(rnd() * 4)] : ['#ffd23f','#ffd23f','#f4f7ff','#6fc7f5','#ffb52e','#8a78e8'][Math.floor(rnd() * 6)]);
      put(skin, SKIN[Math.floor(rnd() * 5)]); put(top, ['#1b1420','#4a2f22','#b0793a','#1b1420','#8b8b96','#c23b2e'][Math.floor(rnd() * 6)]); ph.push(rnd() * 6.28, away ? 1 : 0, .9 + rnd() * .22);
    }
    const G = new T.InstancedBufferGeometry(); G.index = g.index; for (const k in g.attributes) G.setAttribute(k, g.attributes[k]);
    G.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(a), 3)); G.setAttribute('shirt', new T.InstancedBufferAttribute(new Float32Array(shirt), 3)); G.setAttribute('skin', new T.InstancedBufferAttribute(new Float32Array(skin), 3));
    G.setAttribute('top', new T.InstancedBufferAttribute(new Float32Array(top), 3)); G.setAttribute('ph', new T.InstancedBufferAttribute(new Float32Array(ph), 3)); G.instanceCount = a.length / 3;
    const m = keep(new T.ShaderMaterial({ uniforms:{ time:clock, joy:{ value:new T.Vector2() }, ball:{ value:new T.Vector2() }, tense:{ value:0 } },
      vertexShader:`attribute vec3 at, shirt, skin, top, ph; attribute float tag; uniform float time, tense; uniform vec2 joy, ball; varying vec3 c;
        void main(){ float j = mix(joy.x, joy.y, ph.y); vec3 p = position * ph.z, n = normal;
        if (tag > 2.5) { float up = max(j, tense * step(4.6, ph.x)); float a = up * (2.75 + .3 * sin(time * 9. + ph.x)); float s = sign(p.x); vec2 o = vec2(s * .24, .44); vec2 d = p.xy - o; float k = -s * -a; d = mat2(cos(k), sin(k), -sin(k), cos(k)) * d; p.xy = o + d; }
        float y = atan(ball.x - at.x, ball.y - at.z) * .8; mat2 r = mat2(cos(y), -sin(y), sin(y), cos(y)); p.xz = r * p.xz; n.xz = r * n.xz;
        p.x += sin(time * 1.3 + ph.x) * .025 * p.y; p.y += abs(sin(time * 7.5 + ph.x)) * .42 * j + sin(time * 1.7 + ph.x) * .012 + tense * .07; p += at;
        c = tag < .5 ? shirt : tag < 1.5 || tag > 3.5 ? skin : tag < 2.5 ? top : shirt; float l = .5 + .5 * max(0., dot(n, normalize(vec3(-.4, .75, .6)))); c *= l * mix(1., .5, clamp((-at.z - 8.) / 8., 0., 1.)) + j * .1;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader:'varying vec3 c; void main(){ gl_FragColor = vec4(c, 1.); \n#include <colorspace_fragment>\n }' }));
    const o = add(G, m); o.frustumCulled = false; return m.uniforms;
  })();

  // ----- ball, its trail, dust and paper -----
  const ball = (() => {
    const g = new T.IcosahedronGeometry(.19, 3), p = g.attributes.position, c = [], ico = new T.IcosahedronGeometry(1, 0).attributes.position, a = new T.Vector3(), b = new T.Vector3();
    for (let k = 0; k < p.count; k += 3) { a.set(0, 0, 0); for (let j = 0; j < 3; j++) a.add(b.fromBufferAttribute(p, k + j)); a.normalize(); let d = 0; for (let j = 0; j < ico.count; j++) d = Math.max(d, b.fromBufferAttribute(ico, j).dot(a)); for (let j = 0; j < 3; j++) c.push(...(d > .935 ? [.02,.03,.08] : [1,1,1])); }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    const o = add(g, keep(new T.MeshLambertMaterial({ vertexColors:true, emissive:'#5b6070' }))); o.castShadow = true;
    return { o, x:0, y:0, z:0, owner:null, free:false, spin:new T.Vector3(1, 0, 0) };
  })();
  const TR = 18, trail = (() => {
    const g = new T.BufferGeometry(), idx = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(TR * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(TR * 8), 4).setUsage(T.DynamicDrawUsage));
    for (let k = 0; k < TR - 1; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(idx);
    const o = add(g, keep(new T.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide }))); o.frustumCulled = false; o.visible = false; o.renderOrder = 4;
    return { o, pts:[], tint:new T.Color(US), heat:0 };
  })();
  const dummy = new T.Object3D();
  const bits = (geo, n, mat) => { const o = new T.InstancedMesh(keep(geo), keep(mat), n); keep(o); o.frustumCulled = false; o.visible = false; o.setColorAt(0, col.set('#fff')); scene.add(o); return { o, n, list:[] }; };
  const dust = bits(new T.IcosahedronGeometry(1, 1), 40, new T.MeshLambertMaterial({ transparent:true, opacity:.75, depthWrite:false })), paper = bits(new T.PlaneGeometry(.13, .2), 290, new T.MeshBasicMaterial({ side:T.DoubleSide }));
  const discs = (() => { const o = new T.InstancedMesh(keep(new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2)), keep(new T.MeshBasicMaterial({ color:'#06321d', transparent:true, opacity:.34, depthWrite:false })), 24); keep(o); o.frustumCulled = false; o.renderOrder = 1; scene.add(o); return o; })();
  const puff = (x, z, n, dx = 0, dz = 0, c = '#d9efc0') => { if (still) return; for (let k = 0; k < n && dust.list.length < dust.n; k++) { const a = Math.random() * TAU, s = .4 + Math.random() * 1.1; dust.list.push({ x:x + Math.cos(a) * .12, y:.08, z:z + Math.sin(a) * .12, vx:Math.cos(a) * s + dx, vy:.7 + Math.random() * 1.3, vz:Math.sin(a) * s + dz, r:.05 + Math.random() * .08, t:0, life:.35 + Math.random() * .3, c:k % 4 ? c : '#3a9a58' }); } };
  const confetti = (x, z, n) => { if (still) return; for (let k = 0; k < n && paper.list.length < paper.n; k++) { const s = k % 2 ? 1 : -1; paper.list.push({ x:x + s * (2.2 + Math.random()), y:.6, z:z + Math.random() * .8, vx:-s * (1 + Math.random() * 3.4), vy:5 + Math.random() * 4, vz:.8 + Math.random() * 3.4, r:1, t:0, life:1.6 + Math.random() * .8, a:Math.random() * 6, c:['#ffd23f','#ffffff','#ffb52e','#7fd6ff'][k % 4] }); } };
  function drift(set, dt, g, drag) {
    let k = 0;
    set.list = set.list.filter(b => (b.t += dt) < b.life);
    for (const b of set.list) {
      b.vy -= g * dt; b.vx *= 1 - drag * dt; b.vz *= 1 - drag * dt; if (drag > 1) b.vy = Math.max(b.vy, -1.6);
      b.x += b.vx * dt; b.y = Math.max(.03, b.y + b.vy * dt); b.z += b.vz * dt;
      const q = b.t / b.life; dummy.position.set(b.x, b.y, b.z);
      if (set === dust) { dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(b.r * (.6 + q * 1.5) * (q > .6 ? (1 - q) / .4 : 1)); } else { dummy.rotation.set(b.a + b.t * 9, b.a * 2 + b.t * 6, b.t * 4); dummy.scale.setScalar(q > .8 ? (1 - q) / .2 : 1); }
      dummy.updateMatrix(); set.o.setMatrixAt(k, dummy.matrix); set.o.setColorAt(k++, col.set(b.c));
    }
    set.o.count = k; set.o.visible = k > 0; if (k) { set.o.instanceMatrix.needsUpdate = true; set.o.instanceColor.needsUpdate = true; }
  }

  // ----- marks on the grass: one mesh, rebuilt only by show() -----
  const ink = (() => {
    const m = keep(new T.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }));
    m.onBeforeCompile = s => { s.uniforms.time = clock; s.vertexShader = 'attribute vec2 fx; varying vec2 vFx;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = fx;');
      s.fragmentShader = 'uniform float time; varying vec2 vFx;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'if (vFx.x > 1.5) { float w = fract(vFx.y * .45 - time * .9); outgoingLight = mix(outgoingLight, vec3(1.), .55 * smoothstep(.72, .95, w) * (1. - smoothstep(.95, 1., w))); } else if (vFx.x > .5) diffuseColor.a *= .78 + .22 * sin(time * 4.2 + vFx.y);\n#include <opaque_fragment>'); };
    const o = new T.Mesh(new T.BufferGeometry(), m); o.position.y = .022; o.renderOrder = 2; o.frustumCulled = false; scene.add(o); keep(o.geometry);
    // Where a figure stands in front of one of their arrows, a pass or a shot, the arrow shows through him, weaker: an order needs to see where it goes.
    const m2 = keep(m.clone()); m2.onBeforeCompile = m.onBeforeCompile; m2.depthFunc = T.GreaterDepth; m2.opacity = .85; m2.polygonOffset = false; const top = new T.Mesh(new T.BufferGeometry(), m2); top.position.y = .022; top.renderOrder = 7; top.frustumCulled = false; scene.add(top); keep(top.geometry);
    let P = [], C = [], F = [], through = [];
    const shape = (pts, c, a, fx = 0, s = null) => { col.set(c); pts.forEach(([x, z], k) => { P.push(x, 0, z); C.push(col.r, col.g, col.b, a); F.push(fx, s ? s[k] : 0); }); };
    const rect = (x0, z0, x1, z1, c, a, fx) => shape([[x0,z0],[x1,z0],[x1,z1],[x0,z0],[x1,z1],[x0,z1]], c, a, fx);
    const round = (x, z, a, b, r) => { const q = []; for (const [cx, cz, s] of [[a - r,-b + r,-Math.PI / 2],[a - r,b - r,0],[-a + r,b - r,Math.PI / 2],[-a + r,-b + r,Math.PI]]) for (let k = 0; k <= 5; k++) { const t = s + k / 5 * Math.PI / 2; q.push([x + cx + Math.cos(t) * r, z + cz + Math.sin(t) * r]); } return q; };
    const fill = (q, x, z, c, a, fx) => shape(q.flatMap((p, k) => [[x, z], p, q[(k + 1) % q.length]]), c, a, fx);
    const band = (q, r, c, a, fx) => shape(q.flatMap((p, k) => { const n = (k + 1) % q.length; return [p, q[n], r[n], p, r[n], r[k]]; }), c, a, fx);
    return {
      begin() { P = []; C = []; F = []; through = []; },
      end() {
        const put = (o, P, C, F) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 4)); g.setAttribute('fx', new T.Float32BufferAttribute(F, 2)); drop(o.geometry); o.geometry = keep(g); o.visible = P.length > 0; };
        put(o, P, C, F); const cut = (A, n) => through.flatMap(([a, b]) => A.slice(a * n, b * n)); put(top, cut(P, 3), cut(C, 4), cut(F, 2));
      },
      // What draw() draws is seen through the figures too.
      over(draw) { const a = P.length / 3; draw(); through.push([a, P.length / 3]); },
      tile(q, c, a, { edge = 0, hot = false, fx = 0, edgeAlpha = 1 } = {}) { const [x, z] = centre(q), A = GX / 2 - .09, B = GZ / 2 - .09, o = round(x, z, A, B, .26); fill(o, x, z, c, a, fx); if (edge) band(o, round(x, z, A - edge, B - edge, .2), c, edgeAlpha, fx); void hot; },
      hatch(q, c, a, gap = .42, wide = .17) {
        const [x, z] = centre(q), A = GX / 2 - .13, B = GZ / 2 - .13;
        for (let s = -A - B; s < A + B; s += gap) {   // stripes along x - z = s, cut to the square
          const cut = t => { const lo = Math.max(-A, t - B), hi = Math.min(A, t + B); return hi > lo ? [[lo, lo - t], [hi, hi - t]] : null; }, a0 = cut(s), a1 = cut(s + wide * 1.41);
          if (a0 && a1) shape([[x + a0[0][0],z + a0[0][1]],[x + a0[1][0],z + a0[1][1]],[x + a1[1][0],z + a1[1][1]],[x + a0[0][0],z + a0[0][1]],[x + a1[1][0],z + a1[1][1]],[x + a1[0][0],z + a1[0][1]]], c, a);
        }
      },
      ring(x, z, r, w, c, a, fx = 0, from = 0, to = TAU) { const n = Math.max(5, Math.round((to - from) * 7)); for (let k = 0; k < n; k++) { const t = mix(from, to, k / n), u = mix(from, to, (k + 1) / n), p = (h, g) => [x + Math.cos(h) * g, z + Math.sin(h) * g]; shape([p(t, r), p(u, r), p(u, r - w), p(t, r), p(u, r - w), p(t, r - w)], c, a, fx); } },
      disc(x, z, r, c, a) { for (let k = 0; k < 16; k++) shape([[x, z], [x + Math.cos(k / 16 * TAU) * r, z + Math.sin(k / 16 * TAU) * r], [x + Math.cos((k + 1) / 16 * TAU) * r, z + Math.sin((k + 1) / 16 * TAU) * r]], c, a); },
      cross(x, z, r, c, a) { for (const s of [-1, 1]) { const w = .07; shape([[x - r - w * s, z - r * s + w],[x - r + w * s, z - r * s - w],[x + r + w * s, z + r * s - w],[x - r - w * s, z - r * s + w],[x + r + w * s, z + r * s - w],[x + r - w * s, z + r * s + w]], c, a); } },
      arrow([x0, z0], [x1, z1], c, { w = .18, dash = false, bend = 0, from = .5, stop = .3, a = 1, flow = false, rim = '#0b2a1c' } = {}) {
        const len = Math.hypot(x1 - x0, z1 - z0); if (len < from + stop + .2) { from = .2; stop = .1; } if (len < .4) return;
        const ux = (x1 - x0) / len, uz = (z1 - z0) / len, mx = (x0 + x1) / 2 - uz * bend, mz = (z0 + z1) / 2 + ux * bend, at = t => [(1-t)*(1-t)*x0 + 2*(1-t)*t*mx + t*t*x1, (1-t)*(1-t)*z0 + 2*(1-t)*t*mz + t*t*z1];
        const dir = t => { const p = at(t - .01), q = at(t + .01), l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
        const s = from / len, e = 1 - stop / len, hl = Math.min(.55, .3 + w), h = Math.max(s + .02, e - hl / len), n = Math.max(4, Math.round((h - s) * len / .09));
        const run = (k, extra, color, alpha, fx) => {
          for (let i = 0; i < n; i++) { if (dash && i % 5 > 2) continue; const t = mix(s, h, i / n), u = mix(s, h, (i + 1) / n), [ax, az] = at(t), [bx, bz] = at(u), [dx, dz] = dir(t), [ex, ez] = dir(u);
            shape([[ax-dz*k,az+dx*k],[bx-ez*k,bz+ex*k],[bx+ez*k,bz-ex*k],[ax-dz*k,az+dx*k],[bx+ez*k,bz-ex*k],[ax+dz*k,az-dx*k]], color, alpha, fx, fx ? [t,u,u,t,u,t].map(v => v * len) : null); }
          const [hx, hz] = at(h), [tx, tz] = at(e), [dx, dz] = dir(h), hw = w * .75 + .13 + extra; shape([[hx-dz*hw-dx*extra,hz+dx*hw-dz*extra],[tx+dx*extra*1.8,tz+dz*extra*1.8],[hx+dz*hw-dx*extra,hz-dx*hw-dz*extra]], color, alpha);
        };
        if (rim) run(w / 2 + .05, .06, rim, a * .55, 0); run(w / 2, 0, c, a, flow ? 2 : 0);
      },
    };
  })();
  // The letters of their arrows (his first and second choice) are cells of one drawn sheet.
  const sheet = document.createElement('canvas'); sheet.width = 1024; sheet.height = 512;
  const sg = sheet.getContext('2d'), sheetMap = keep(new T.CanvasTexture(sheet)); sheetMap.colorSpace = T.SRGBColorSpace; sheetMap.anisotropy = 4; let written = false;
  const signs = (() => { const o = new T.Mesh(keep(new T.BufferGeometry()), keep(new T.MeshBasicMaterial({ map:sheetMap, transparent:true, depthWrite:false, depthTest:false, side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-3 }))); o.renderOrder = 8; o.frustumCulled = false; o.visible = false; scene.add(o); return o; })();
  function letters() {
    if (written) return; written = true;
    sg.clearRect(0, 0, 1024, 512); sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.lineJoin = 'round';
    for (let n = 0; n < 3; n++) for (let s = 0; s < 3; s++) {       // rows of the sheet: he will do it, second choice, covered
      const x = 56 + (n * 3 + s) * 112, y = 60, on = s === 0;
      sg.beginPath(); sg.arc(x, y, 50, 0, TAU); sg.fillStyle = s === 2 ? '#6b7690' : on ? '#ff3349' : '#7d1428'; sg.fill(); sg.lineWidth = 8; sg.strokeStyle = s === 2 ? '#c6cede' : '#ffffff'; sg.globalAlpha = on ? 1 : .85; sg.stroke(); sg.globalAlpha = 1;
      sg.font = '900 68px system-ui, sans-serif'; sg.fillStyle = s === 2 ? '#d5dbe8' : '#ffffff'; sg.fillText('ABC'[n], x, y + 4);
      if (s === 2) { sg.beginPath(); sg.moveTo(x - 34, y + 34); sg.lineTo(x + 34, y - 34); sg.lineWidth = 12; sg.strokeStyle = '#ffffff'; sg.stroke(); }
    }
    sheetMap.needsUpdate = true;
  }
  const quads = (o, list) => { const p = [], uv = [], idx = []; for (const { c, u, v, x0, y0, x1, y1 } of list) { const b = p.length / 3; for (const [s, t] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { p.push(c[0] + u[0] * s + v[0] * t, c[1] + u[1] * s + v[1] * t, c[2] + u[2] * s + v[2] * t); uv.push((s < 0 ? x0 : x1) / 1024, 1 - (t < 0 ? y1 : y0) / 512); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); drop(o.geometry); o.geometry = keep(g); o.visible = list.length > 0; };

  // ----- people -----
  const bodies = new Map(), people = new Map(), ghosts = new Map();
  const bodyOf = spec => { const key = JSON.stringify(spec); if (!bodies.has(key)) { const b = body(spec); b.key = key; keep(b.geo); bodies.set(key, b); } return bodies.get(key); };
  function rig(b, mats) {
    const g = new T.Group(), bones = BONES.map(() => new T.Bone()), inv = [];
    BONES.forEach((n, i) => { const p = PARENT[n], r = b.rest[n], q = p ? b.rest[p] : [0,0,0]; bones[i].position.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]); if (p) bones[ID[p]].add(bones[i]); inv.push(new T.Matrix4().makeTranslation(-r[0], -r[1], -r[2])); });
    for (const n of ['armL','armR']) bones[ID[n]].rotation.order = 'XZY';
    const sk = keep(new T.Skeleton(bones, inv)), meshes = mats.map(m => { const o = new T.SkinnedMesh(b.geo, m); o.frustumCulled = false; o.bind(sk, new T.Matrix4()); g.add(o); return o; });
    g.add(bones[0]); scene.add(g);
    return { g, bones, sk, meshes, b, cur:pose({}), aim:pose({}) };
  }
  const unrig = f => { scene.remove(f.g); drop(f.sk); };
  function person(id, spec, side) {
    const b = bodyOf(spec); let f = people.get(id);
    if (f && f.b === b) return f;
    const old = f; if (f) unrig(f);
    f = rig(b, [cloth]); f.meshes[0].castShadow = true;
    Object.assign(f, { id, side, look:spec.look, role:roleOf(spec.job), x:0, z:0, yaw:side === 'us' ? Math.PI : 0, face:0, ph:0, run:0, seat:-1, fresh:!old, t:people.size * 1.7, blink:2, snap:true });
    if (old) Object.assign(f, { x:old.x, z:old.z, yaw:old.yaw });
    people.set(id, f); return f;
  }
  const bend = (f, p) => {        // write a pose into the bones; the hips sink until the lower foot is on the grass
    const b = f.bones, r = (n, x, y, z) => b[ID[n]].rotation.set(x, y, z), g = k => p[N[k]];
    const reach = (l, k) => f.b.thigh * Math.cos(l - g('lean')) + f.b.shin * Math.cos(l - g('lean') - k), lie = Math.cos(g('roll'));
    b[0].position.y = Math.max(.17, Math.max(reach(g('lL'), g('kL')), reach(g('lR'), g('kR'))) * lie + .16 * (1 - lie)) + g('y');
    r('hips', g('lean'), g('turn'), g('roll')); r('spine', g('sx'), g('sy'), g('sz')); r('head', g('hx'), g('hy'), g('hz'));
    r('armL', -g('aL'), g('tL'), -g('oL')); r('armR', -g('aR'), -g('tR'), g('oR')); r('foreL', -g('eL'), 0, 0); r('foreR', -g('eR'), 0, 0);
    r('legL', -g('lL'), 0, -g('wL')); r('legR', -g('lR'), 0, g('wR')); r('shinL', g('kL'), 0, g('wL') * .5); r('shinR', g('kR'), 0, -g('wR') * .5);
    b[ID.brows].position.y = f.b.rest.brows[1] - f.b.rest.head[1] + g('brow') * .018; b[ID.brows].scale.set(1, 1, 1); b[ID.brows].rotation.z = 0;
    b[ID.mouth].scale.set(1, clamp(g('smile'), -1, 1) || .1, 1); b[ID.eyes].scale.y = f.shut ? .12 : 1;
    b[ID.tail].rotation.set(clamp((f.run || 0) * .9 + Math.sin(f.t * 2) * .06 - g('hx'), -1, 1.3), 0, Math.sin(f.ph) * .35 * (f.run || 0));
  };
  const act = (f, p, w = 1) => { for (let k = 0; k < p.length; k++) f.aim[k] = mix(f.aim[k], p[k], w); f.hard = Math.max(f.hard, w); };
  const keys = (f, u, list) => { let k = 0; while (k < list.length - 2 && u > list[k + 1][0]) k++; const [a, p] = list[k], [b, q] = list[k + 1], t = ease(part(u, a, b)); for (let i = 0; i < f.aim.length; i++) f.aim[i] = mix(p ? p[i] : f.base[i], q ? q[i] : f.base[i], t); f.hard = 1; };
  const calm = f => {
    if (f.seat >= 0) return SIT; if (f.coach) return COACH; if (f.tired) return TIRED; if (f.chosen) return HEAR;
    return f.side === 'us' ? f.hearts === 0 ? LOW : STANCE[f.look] : JOB[f.role];
  };
  function live(f, dt) {           // breathing, looking at the ball, running
    f.t += dt; const base = f.base, t = still ? 0 : f.t, src = calm(f); base.set(src);
    const slow = Math.sin(t * (f.tired ? 4.4 : 2) + f.ph0), deep = f.tired ? .07 : .018; base[N.sx] += slow * deep; base[N.oL] += slow * deep * .6; base[N.oR] += slow * deep * .6;
    if (f.side === 'us' && f.look === 4 && !f.tired && f.seat < 0 && f.hearts !== 0 && !f.chosen) { const s = Math.sin(t * 8.5); base[N.lL] = .3 + s * .38; base[N.kL] = .45 + s * .5; base[N.lR] = .3 - s * .38; base[N.kR] = .45 - s * .5; base[N.aL] = .2 - s * .45; base[N.aR] = .2 + s * .45; base[N.y] = Math.abs(Math.cos(t * 8.5)) * .05; }
    else if (f.role === 'press' && f.seat < 0) base[N.y] += Math.max(0, Math.sin(t * 5.2 + f.ph0)) * .045;
    if (f.has && !f.run && f.seat < 0 && !f.tired && !f.chosen) { const s = f.side === 'us' ? 'R' : 'L'; base[N['l' + s]] = .75; base[N['k' + s]] = 1.0; base[N['w' + s]] = .3; }
    if (!f.chosen || f.seat >= 0) { const a = near(0, Math.atan2(ball.x - f.x, ball.z - f.z) - f.yaw), k = clamp(a, -1.5, 1.5); base[N.hy] += k * .72; base[N.sy] += k * .2; }
    if (f.run > .02) {
      const s = Math.sin(f.ph), c = Math.cos(f.ph), r = Math.min(1, f.run), P = RUN; P.set(src === TIRED ? RUNBASE : RUNBASE);
      P[N.lL] = .22 + s * .92; P[N.lR] = .22 - s * .92; P[N.kL] = .22 + 1.25 * Math.max(0, c); P[N.kR] = .22 + 1.25 * Math.max(0, -c); P[N.aL] = -s * 1.05; P[N.aR] = s * 1.05; P[N.sy] = s * .22; P[N.y] = Math.abs(c) * .07; P[N.brow] = -.4; P[N.hy] = base[N.hy] * .5;
      for (let k = 0; k < base.length; k++) base[k] = mix(base[k], P[k], r);
    }
    f.aim.set(base); f.hard = 0;
  }
  const RUNBASE = pose({ ...both(.22, 0, .25, 1.45), sx:.2, lean:.1, hx:-.12, wL:.02, wR:.02 }), RUN = pose({});
  function settle(f, dt) {
    const k = f.snap || still ? 1 : 1 - Math.exp(-dt * (f.hard > .5 ? 34 : f.run > .1 ? 24 : 11)); f.snap = false;
    for (let i = 0; i < f.cur.length; i++) f.cur[i] += (f.aim[i] - f.cur[i]) * k;
    const home = f.seat >= 0 ? f.seatYaw : f.coach ? Math.PI * .86 : f.chosen || f.bow ? 0 : f.side === 'us' ? Math.PI * (f.tired ? .42 : .8) : 0, want = f.dir ?? home; f.yaw = near(want, f.yaw); f.yaw += (want - f.yaw) * (still ? 1 : 1 - Math.exp(-dt * 13));
    f.shut = !still && (f.blink -= dt) < .11; if (f.blink < 0) f.blink = 1.6 + (f.t * 7.3 % 1) * 3.5;
    f.g.position.set(f.x, 0, f.z); f.g.rotation.y = f.yaw; bend(f, f.cur);
  }

  // ----- places -----
  let W = 1, H = 1, view = {}, base = { e:.8, d:40, cx:0, cz:0 }, bench = false;
  const seat = k => [-3.2 + k * .95, DZ - .02], bySquare = q => [...people.values()].find(f => f.sq === q);
  function where(p, feet = true) {
    if (Array.isArray(p)) return p; if (typeof p === 'number' && !people.has(p)) return centre(p);
    if (people.has(p)) { const f = people.get(p); return feet ? [f.x, f.z] : f.sq === null ? [f.x, f.z] : centre(f.sq); }
    const [g, c] = String(p).split(':'), x = clamp(((c ?? 1.5) - 1.5) * GX, -POST + .3, POST - .3); return [x, g === 'theirgoal' ? -EZ - .25 : EZ + .25];
  }
  const foot = f => { const s = f.side === 'us' ? 1 : -1; if (f.run > .15 && f.dir != null) { const q = .34 + .12 * Math.sin(f.ph * 2); return [f.x + Math.sin(f.dir) * q + Math.cos(f.dir) * .1, f.z + Math.cos(f.dir) * q]; } return f.side === 'us' ? [f.x + .34 * s, f.z - .16] : [f.x + .2, f.z + .4]; };

  // ----- camera -----
  function aim(zoom = 1, fx = 0, fz = 0, k = 0) {
    const x = mix(base.cx, fx, k), z = mix(base.cz, fz, k); cam.zoom = zoom; cam.position.set(x, base.d * Math.sin(base.e), z + base.d * Math.cos(base.e)); cam.lookAt(x, 0, z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  const ndc = (x, y, z) => v3.set(x, y, z).project(cam);
  // Fit: width decides the distance, height decides the tilt; height left over goes to the dugout and the crowd.
  function fit() {
    const t = Math.tan(cam.fov * Math.PI / 360), roof = Math.max(52, H * .105) / H * 2, tight = .165; let top = tight;
    const far = (e, zb) => {      // width fills at our goal line, the point zb sits on the lower edge; answers where their bar lands
      const s = Math.sin(e), c = Math.cos(e), k = .985 * t / (s + .985 * t * c), near = (EX + .16) / (t * W / H);
      let d = 40; for (let j = 0; j < 30; j++) d = near + (EZ - zb + k * d) * c;
      Object.assign(base, { e, d, cz:zb - k * d }); return high();
    }, high = () => { const s = Math.sin(base.e), c = Math.cos(base.e), z = -EZ - base.cz; return (BAR * c - z * s) / ((base.d - BAR * s - z * c) * t); };
    const choose = zb => { let e = .98; while (e > .72 && far(e, zb) > 1 - top) e -= .01; return e; }, small = EZ + .8, large = EZ + 2.75;
    let e = choose(large), zb = large; bench = e >= .79 && H >= 500; if (!bench) { top = roof; e = choose(zb = small); }
    far(e = Math.min(e, .9), zb);
    while (high() > 1 - top) { const s = Math.sin(e), c = Math.cos(e); base.d *= 1.01; base.cz = zb - .985 * t * base.d / (s + .985 * t * c); }
    dugout.visible = bench;
  }
  function resize(w = canvas.clientWidth, h = canvas.clientHeight) { if (!w || !h) return; W = w; H = h; R.setPixelRatio(ratio); R.setSize(w, h, false); cam.aspect = w / h; base.cz = 0; fit(); seats(); wake(); if (still || manual) draw(0); }

  // ----- show -----
  let coach = null;
  function seats() {
    // For everybody, also those on the pitch: a player who sat out where there is no room for the bench must be drawn again.
    for (const f of people.values()) f.g.visible = !(f.coach || f.seat >= 0 || f.sq === null) || bench || Boolean(f.dir != null && cut);
  }
  function show(next) {
    finish(); view = next; const seen = new Set(), t = next.trim ?? next.team ?? trim;
    if (!coach) { coach = person('coach', { coach:true, skin:SKIN[1] }, 'us'); Object.assign(coach, { coach:true, sq:null, x:2.6, z:DZ - .55, base:pose({}), ph0:0 }); }
    for (const [n, s] of (next.figures || []).entries()) {
      const us = s.side === 'us', f = person(s.id, us ? { us, look:s.look, skin:SKIN[s.look] } : { us, job:s.job || 'mark', skin:SKIN[(n + 2) % 5], trim:TRIM[t % 6] }, s.side); seen.add(s.id);
      f.base ??= pose({}); f.ph0 ??= n * 2.1;
      const was = f.seat, off = s.square == null; f.sq = off ? null : s.square; f.seat = off ? s.bench ?? 0 : -1; f.seatYaw = Math.PI * (.72 + .3 * (s.bench ?? 0)); f.dir = null; f.run = 0; f.bow = null;
      const [x, z] = off ? seat(f.seat) : centre(s.square);
      if (f.fresh || still || (was >= 0) !== off) { f.x = x; f.z = z; f.snap = true; f.fresh = false; f.go = null; } else f.go = Math.hypot(f.x - x, f.z - z) > .05 ? { x, z, x0:f.x, z0:f.z, t:0, d:clamp(Math.hypot(f.x - x, f.z - z) / (next.restart ? 5 : 9), .22, next.restart ? 1.1 : .75) } : null;
      f.tired = Boolean(s.tired); f.hearts = s.hearts; f.chosen = Boolean(s.chosen); f.has = Boolean(s.ball); if (s.ball) ball.owner = s.id;
    }
    for (const [id, f] of people) if (id !== 'coach' && !seen.has(id)) { unrig(f); people.delete(id); }
    if (!(next.figures || []).some(f => f.ball)) ball.owner = null;
    ball.free = false; ball.rest = null; marks(); seats(); wake(); if (still || manual) draw(0);
  }
  const ARROW = { theirs1:{ c:THEM, w:.26, flow:true }, theirs2:{ c:'#c93b52', w:.12, a:.75 }, theirs3:{ c:'#9c3a50', w:.12, a:.9 }, theirshot:{ c:'#ff8a1f', w:.32, flow:true, from:.3, stop:.05 }, theirshot2:{ c:'#ff8a1f', w:.13, a:.8, from:.3, stop:.05 }, run:{ c:'#ff9aa5', w:.11, a:.7, from:.42 }, order:{ c:US, w:.24, from:.42 }, refused:{ c:'#cfd6e6', w:.13, dash:true, a:.85 }, will:{ c:WILL, w:.24, from:.42 }, pass:{ c:FREE, w:.18, dash:true, bend:.35, stop:.5, flow:true }, shot:{ c:FREE, w:.26, flow:true, stop:.05 } };
  // How far an arrow bends to pass near the square v, when a run goes round a corner.
  const corner = (p, q, v) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return 1.5 * ((v[0] - (p[0] + q[0]) / 2) * -(q[1] - p[1]) + (v[1] - (p[1] + q[1]) / 2) * (q[0] - p[0])) / l; };
  function marks() {
    const spot = p => { const f = people.get(p); return f?.go ? [f.go.x, f.go.z] : where(p); };
    ink.begin();
    for (const m of view.marks || []) {
      const q = people.get(m.square)?.sq ?? m.square, k = m.kind;
      if (typeof q !== 'number') { const [x, z] = where(q), c = k === 'will' ? WILL : k === 'danger' ? '#ff2f49' : FREE; if (m.hot) ink.disc(x, z, .5, c, .75); else ink.disc(x, z, .16, c, 1); ink.ring(x, z, .62, .11, c, 1, 1); continue; }
      if (k === 'danger') { ink.tile(q, '#ff1f3a', .26, { edge:.12 }); ink.hatch(q, '#ff2f49', .62); } else if (k === 'aim') ink.tile(q, '#ff4b5c', .1, { edge:.12, fx:1 });
      else if (k === 'safe') ink.tile(q, '#5ff0c0', .12, { edge:.12 }); else if (k === 'near') ink.tile(q, '#5ff0c0', .2, { edge:.05, edgeAlpha:.75 }); else if (k === 'lane') ink.tile(q, FREE, .42); else if (k === 'theirlane') ink.tile(q, '#ff4058', .5); else if (k === 'covered') { ink.tile(q, '#1c2b45', .22); ink.hatch(q, '#aab6cc', .5, .5, .1); }
      else if (k === 'take') { ink.tile(q, US, m.hot ? .5 : .2, { edge:m.hot ? .17 : .1, fx:1 }); const [x, z] = centre(q); ink.ring(x, z, .8, .1, US, 1, 1); }
      else if (k === 'no') { ink.tile(q, '#7f8aa3', m.hot ? .5 : .3, { edge:.06, edgeAlpha:.8 }); const [x, z] = centre(q); ink.cross(x, z, .26, '#dfe5f2', .9); }
      else { const c = k === 'will' ? WILL : FREE; ink.tile(q, k === 'will' ? '#8a4dff' : c, m.hot ? k === 'will' ? .62 : .5 : .2, { edge:m.hot ? .17 : .085, fx:m.hot ? 0 : 1 }); if (!m.hot) { const [x, z] = centre(q); ink.disc(x, z, .13, c, .85); } }
    }
    for (const s of view.figures || []) {
      if (s.square == null) continue; const [x, z] = centre(s.square);
      if (s.ball) { ink.ring(x, z + .02, .78, .1, FREE, 1); ink.ring(x, z + .02, .68, .05, '#0b2a1c', .4); }
      if (s.max) for (let k = 0; k < s.max; k++) { const span = Math.min(.5, 2 / s.max), a = Math.PI / 2 + (s.max / 2 - k - 1) * span + .05; ink.ring(x, z + .02, .64, .17, k < (s.legs ?? 0) ? US : '#0d2b3a', k < (s.legs ?? 0) ? 1 : .75, 0, a, a + span - .1); }
    }
    for (const r of view.rings || []) { const [x, z] = spot(r.at); ink.ring(x, z + .02, r.size || .88, .13, r.color || US, 1, r.pulse === false ? 0 : 1); }
    for (const a of view.arrows || []) { const { c, ...o } = ARROW[a.style] || ARROW.order, one = () => { const p = spot(a.from), q = spot(a.to); ink.arrow(p, q, a.shut ? '#a3aec3' : c, { ...o, ...(a.shut ? { w:.12, flow:false, a:.8 } : {}), ...(a.dash === undefined ? {} : { dash:a.dash }), ...(a.bend === undefined ? {} : { bend:a.bend }), ...(a.via === undefined ? {} : { bend:corner(p, q, centre(a.via)) }), ...(people.has(a.to) && !o.stop ? { stop:.62 } : {}) }); }; /^(theirs|pass|shot)/.test(a.style) ? ink.over(one) : one(); }
    ink.end();
    letters();
    const se = Math.sin(base.e), ce = Math.cos(base.e);
    quads(signs, (view.numbers || []).map(n => { const [x, z] = typeof n.at === 'number' ? centre(n.at) : spot(n.at), s = n.shut ? 2 : n.on ? 0 : 1, r = n.on && !n.shut ? .36 : .28, k = ((n.n - 1) * 3 + s) * 112, px = typeof n.at === 'number' ? GX / 2 - .42 : 0, pz = typeof n.at === 'number' ? -GZ / 2 + .48 : 0; return { c:[x + px, .1, z + pz], u:[r, 0, 0], v:[0, r * ce, -r * se], x0:k, x1:k + 112, y0:4, y1:116 }; }));
    // Ghosts: a pale copy of the same person, drawn in two passes so that it stays one flat shape.
    const want = new Set();
    for (const g of view.ghosts || []) {
      const f = people.get(g.id); if (!f) continue; const key = g.id + '/' + f.b.key + '/' + (g.tone || 'order'); want.add(key);
      let o = ghosts.get(key); if (!o) { o = rig(f.b, [veil, tone[g.tone] || tone.order]); o.meshes[0].renderOrder = 2.8; o.meshes[1].renderOrder = 2.9; o.t = 0; o.ph = 0; ghosts.set(key, o); }
      const [x, z] = centre(g.square); o.g.position.set(x, 0, z); o.g.rotation.y = f.side === 'us' ? Math.PI * .8 : 0; bend(o, f.side === 'us' ? STANCE[f.look] : JOB[f.role]);
    }
    for (const [k, o] of ghosts) if (!want.has(k)) { unrig(o); ghosts.delete(k); }
  }
  const veil = keep(new T.MeshBasicMaterial({ colorWrite:false })), tint = (c, o) => { const m = keep(new T.MeshLambertMaterial({ color:c, emissive:c, emissiveIntensity:.45, transparent:true, opacity:o, depthWrite:false })); return m; };
  const tone = { order:tint('#ffc414', .78), will:tint('#a574ff', .74), them:tint('#ff4860', .72) };

  // ----- film: each step becomes a clip, a function of its own progress 0..1 -----
  let film = null, T0 = 0, cut = null, crowdJoy = [0, 0], tense = 0, kick = 0, netT = null, shake = 0, freeze = 0, fresh = null, lens = { zoom:1, x:0, z:0, k:0 };
  const travel = (f, a, b, u, dt, face = true, e = ease(u)) => { const x = mix(a[0], b[0], e), z = mix(a[1], b[1], e), d = Math.hypot(x - f.x, z - f.z); f.x = x; f.z = z; f.ph += d * 4.1; f.run = Math.max(f.run, Math.min(1, 5.2 * u * (1 - u) + (u < 1 && u > 0 ? .15 : 0))); if (face) f.dir = Math.atan2(b[0] - a[0], b[1] - a[1]); if (f.run > .7 && Math.random() < dt * 14) puff(f.x, f.z, 1); };
  const fly = (a, b, u, high) => { ball.free = true; ball.x = mix(a[0], b[0], u); ball.z = mix(a[1], b[1], u); ball.y = mix(a[2] || 0, b[2] || 0, u) + 4 * high * u * (1 - u); };
  const own = id => { for (const f of people.values()) f.has = f.id === id; ball.owner = id; ball.free = false; };
  const spotOf = (f, xz) => { const x = f.x, z = f.z; if (xz) { f.x = xz[0]; f.z = xz[1]; } const p = foot(f); f.x = x; f.z = z; return p; };
  const team = side => [...people.values()].filter(f => f.side === side && f.sq != null && !f.coach);
  const stand = (f, g, a, b) => {      // he runs into a man who waits for him: both keep their squares, the ball changes hands
    const dx = b[0] - a[0], dz = b[1] - a[1], from = spotOf(g, b), to = spotOf(f, a); let hit = false;
    return { d:.8, start() { ball.owner = g.id; }, tick(u, dt) {
      const k = u < .45 ? .5 * ease(part(u, 0, .45)) : .5 * (1 - out(part(u, .45, 1))), q = Math.sin(part(u, .25, .75) * Math.PI) * .2; g.x = b[0] - dx * k; g.z = b[1] - dz * k; f.x = a[0] + dx * q; f.z = a[1] + dz * q; f.dir = Math.atan2(dx, dz); g.dir = Math.atan2(-dx, -dz);
      if (u < .42) { g.run = .9; g.ph += dt * 15; } else keys(g, u, [[.42, null], [.55, TRIP], [.75, TRIP], [1, null]]); keys(f, u, [[0, null], [.42, LUNGE], [.6, LUNGE], [1, null]]);
      if (u > .45) { if (!hit) { hit = true; tell('tackle', f.side); strike(b[0] - dx * .5, b[1] - dz * .5, f.side); own(f.id); } fly([from[0] - dx * .5, from[1] - dz * .5, 0], [...to, 0], out(part(u, .45, .85)), .5); }
    }, end() { f.dir = g.dir = null; own(f.id); } };
  };
  // The moment of a tackle, a blocked pass or a block: everything stops for a blink, and the grass flies. Bigger when it is ours.
  const strike = (x, z, side) => { const us = side === 'us'; puff(x, z, us ? 12 : 6); if (us) puff(x, z, 5, 0, 0, '#ffe58a'); if (!mute && !still) { freeze = us ? .09 : .05; shake = Math.max(shake, us ? .4 : .2); } };
  const CLIP = {
    move(s) { const f = people.get(s.id), a = centre(f.sq), b = centre(s.to), v = s.via === undefined ? null : centre(s.via); f.sq = s.to; return { d:.56 + (v || Math.hypot(a[0] - b[0], a[1] - b[1]) > 3 ? .2 : 0), start() { tell('run', f.side); }, tick(u, dt) { const e = ease(u) * 2; v ? e < 1 ? travel(f, a, v, u, dt, true, e) : travel(f, v, b, u, dt, true, e - 1) : travel(f, a, b, u, dt); }, end() { f.dir = null; } }; },
    stuck(s) { const f = people.get(s.id), a = centre(f.sq), b = centre(s.to), m = [mix(a[0], b[0], .3), mix(a[1], b[1], .3)]; return { d:.5, tick(u, dt) { u < .5 ? travel(f, a, m, u * 2, dt) : (f.x = mix(m[0], a[0], out(u * 2 - 1)), f.z = mix(m[1], a[1], out(u * 2 - 1)), f.dir = null); if (u > .45) act(f, NO, .8 * (1 - part(u, .85, 1))); }, end() { f.dir = null; } }; },
    tackle(s) {
      const f = people.get(s.id), g = people.get(s.on), a = centre(f.sq), b = centre(g.sq), c0 = s.back === undefined ? a : centre(s.back), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, from = spotOf(g, b), to = spotOf(f, b); { const q = f.sq; if (!s.stay) { f.sq = g.sq; g.sq = s.back ?? q; } }
      if (s.stay) return stand(f, g, a, b);
      let hit = false;
      return { d:.92, start() { ball.owner = s.on; }, tick(u, dt) {
        const run = part(u, 0, .34), sl = part(u, .3, .68), up = part(u, .68, 1), p = run * run * .5 + out(sl) * .5; f.dir = Math.atan2(dx, dz); const x = f.x, z = f.z; f.x = a[0] + dx * p + nx * .3 * Math.sin(p * Math.PI); f.z = a[1] + dz * p + nz * .3 * Math.sin(p * Math.PI); f.ph += Math.hypot(f.x - x, f.z - z) * 4.1;
        if (u < .3) f.run = Math.min(1, run * 3); else keys(f, u, [[.3, null], [.4, SLIDE], [.66, SLIDE], [.9, null], [1, null]]);
        if (u > .3 && u < .66 && !still && Math.random() < dt * 60) puff(f.x + dx / L * .5, f.z + dz / L * .5, 2, dx / L * 1.2, dz / L * 1.2);
        const q = part(u, .44, .98), e = ease(q); g.x = mix(b[0], c0[0], e) - nx * .62 * Math.sin(e * Math.PI); g.z = mix(b[1], c0[1], e) - nz * .62 * Math.sin(e * Math.PI); if (u > .42) keys(g, u, [[.42, null], [.54, TRIP], [.76, TRIP], [1, null]]);
        if (u >= .44) { if (!hit) { hit = true; tell('tackle', f.side); strike(from[0], from[1], f.side); own(s.id); } fly([...from, 0], [...to, 0], out(part(u, .44, .86)), .75); }
      }, end() { f.dir = null; own(s.id); } };
    },
    pass(s) {
      const f = people.get(s.id), g = people.get(s.to), a = centre(f.sq), b = centre(g.sq), from = spotOf(f, a), to = spotOf(g, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]), high = s.over ? .55 + L * .16 : .12 + L * .075;
      return { d:.42 + L * .045, start() { trail.tint.set(f.side === 'us' ? '#fff2b0' : '#ffb3bb'); }, tick(u) {
        f.dir = Math.atan2(b[0] - a[0], b[1] - a[1]); keys(f, u, [[0, null], [.2, BACK], [.36, HIT], [.55, HIT], [.9, null], [1, null]]); g.dir = Math.atan2(a[0] - b[0], a[1] - b[1]);
        if (u > .28) { const k = part(u, .28, .94); fly([...from, 0], [...to, 0], k, high); trail.on = k < 1; if (k > .7) act(g, LUNGE, ease(part(k, .7, .95)) * .6 * (1 - part(u, .95, 1))); if (!f.kicked) { f.kicked = true; tell('pass', f.side); puff(from[0], from[1], 3); } } else ball.owner = s.id;
      }, end() { f.dir = g.dir = null; f.kicked = false; own(s.to); } };
    },
    cut(s) {
      const f = people.get(s.id), g = people.get(s.by), to = people.get(s.to), a = centre(f.sq), b0 = centre(g.sq), b = centre(g.sq = s.at ?? g.sq), aimAt = to ? centre(to.sq) : b, from = spotOf(f, a), end = spotOf(g, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]); let hit = false;
      return { d:.62 + L * .03, start() { trail.tint.set(f.side === 'us' ? '#fff2b0' : '#ffb3bb'); }, tick(u, dt) {
        f.dir = Math.atan2(aimAt[0] - a[0], aimAt[1] - a[1]); keys(f, u, [[0, null], [.18, BACK], [.32, HIT], [.5, HIT], [.8, null], [1, null]]); if (u > .26 && !f.kicked) { f.kicked = true; tell('pass', f.side); } g.dir = Math.atan2(a[0] - b[0], a[1] - b[1]);
        if (s.at !== undefined && b0 !== b && u < .62) travel(g, b0, b, part(u, .05, .58), dt, false); if (u > .4) { g.x = mix(b0[0], b[0], ease(part(u, .05, .58))); g.z = mix(b0[1], b[1], ease(part(u, .05, .58))); keys(g, u, [[.4, null], [.56, LUNGE], [.74, LUNGE], [1, null]]); }
        const mid = [b[0] + Math.sin(g.dir) * .55, b[1] + Math.cos(g.dir) * .55]; if (u > .26) { const k = part(u, .26, .6), r = part(u, .6, 1); trail.on = k < 1; k < 1 ? fly([...from, 0], [...mid, .1], k, .1 + L * .05) : fly([...mid, .1], [...end, 0], out(r), .5); if (k >= 1 && !hit) { hit = true; tell('cut', g.side); strike(...mid, g.side); own(g.id); } } else ball.owner = s.id;
      }, end() { f.dir = g.dir = null; f.kicked = false; own(s.by); } };
    },
    shot(s, i, list) {
      const f = people.get(s.id), then = list[i + 1] || {}, us = f.side === 'us', a = centre(f.sq), e = us ? -1 : 1, from = spotOf(f, a), by = people.get(then.by), b0 = by && centre(by.sq), b = by ? centre(by.sq = then.at ?? by.sq) : [clamp(a[0], -2.75, 2.75) + (a[0] > 0 ? -.1 : .1), e * (EZ + .92)];
      const saver = !by && team(us ? 'them' : 'us').find(g => g.role === 'keep'), end = by ? [b[0], b[1] - e * .5, by.role === 'keep' ? .75 : .5] : [...b, .62], L = Math.abs(end[1] - from[1]), curl = by ? 0 : a[0] < 0 ? -.35 : .35;
      Object.assign(s, { end, from });
      return { d:.42 + L * .036, start() { trail.tint.set(us ? '#ffe14a' : '#ff6a78'); trail.heat = 1; }, tick(u) {
        f.dir = us ? Math.PI : 0; keys(f, u, [[0, null], [.26, BACK], [.4, HIT], [.8, HIT], [1, null]]); tense = 1; lens.want = [1.24, end[0] * .55, mix(from[1], end[1], .62)];
        if (u > .34) { const k = part(u, .34, 1); fly([...from, 0], end, k, .16 + L * .03); ball.x += Math.sin(k * Math.PI) * curl; trail.on = true; if (!f.kicked) { f.kicked = true; tell('shot', f.side); puff(from[0], from[1], 7, 0, -e * 1.5); }
          if (saver) { const side = Math.sign(b[0] - centre(saver.sq)[0]) || 1, q = ease(part(k, .35, 1)); keys(saver, q, [[0, null], [1, REACH]]); saver.aim[N.roll] = -side * 1.25 * q; saver.aim[N.y] = .35 * Math.sin(q * Math.PI * .8); saver.x = centre(saver.sq)[0] + side * q * Math.min(.7, Math.abs(b[0] - centre(saver.sq)[0]) || .4); }
          if (by) { const q = ease(part(k, .4, 1)), w = ease(part(k, 0, .7)); by.x = mix(b0[0], b[0], w); by.z = mix(b0[1], b[1], w); keys(by, q, [[0, null], [1, by.role === 'keep' ? CATCH : WALL]]); }
        } else ball.owner = s.id;
      }, end() { f.dir = null; f.kicked = false; trail.heat = 0; } };
    },
    goal(s, i, list) {
      const us = s.side ? s.side === 'us' : people.get(s.id).side === 'us', f = people.get(s.id), e = us ? -1 : 1, shot = list[i - 1]?.do === 'shot' ? list[i - 1] : null, end = shot?.end || [clamp(centre(f.sq)[0], -2.7, 2.7), e * (EZ + .92), .6], home = centre(f.sq);
      const mates = team(f.side).filter(g => g !== f), sad = team(us ? 'them' : 'us'), wing = home[0] > 0 ? -1 : 1, spot = [clamp(home[0] + wing * 1.1, -3, 3), clamp(home[1] - e * .3 + (us ? .9 : -.4), -4.6, 4.6)], saver = sad.find(g => g.role === 'keep');
      return { d:2.05, start() { own(null); tell('net', f.side); netT = { e, t:0, x:end[0], y:end[2], big:1 }; shake = 1; crowdJoy = us ? [1, 0] : [0, 1]; if (us) confetti(0, -EZ - .6, fresh === s.id ? 220 : 110); if (us && fresh === s.id) confetti(end[0], -EZ + 2.4, 60); puff(end[0], end[1], 4, 0, 0, '#ffffff'); }, tick(u, dt) {
        tense = 0; const t = u * 2.05, d = part(t, 0, .22), fall = part(t, .16, .62); ball.free = true; ball.x = end[0]; ball.z = end[1] + e * .42 * Math.sin(Math.min(1, d) * Math.PI / 2) * (1 - fall) - e * fall * .1; ball.y = fall < 1 ? end[2] * (1 - fall * fall) : Math.abs(Math.sin((t - .62) * 9)) * .22 * Math.exp(-(t - .62) * 4);
        lens.want = t < .42 ? [1.24, end[0] * .55, end[1] * .62] : [1.34, spot[0] * .55, mix(spot[1], end[1], us ? .3 : .12)];
        const r = part(t, .3, .92); if (r > 0) { travel(f, home, spot, r, dt); if (r < 1 && f.look === 0) act(f, JOY[0], .9); if (r >= 1) { f.dir = us ? near(0, Math.atan2(-spot[0] * .2, 1)) : 0; f.run = 0; } } if (r >= 1) { act(f, us ? JOY[f.look] : JOY[4]); f.aim[N.y] = Math.abs(Math.sin((t - .92) * 8)) * .42; }
        mates.forEach((g, k) => { const h = centre(g.sq), q = part(t, .42 + k * .08, 1.12 + k * .08), side = k % 2 ? 1 : -1, goTo = [clamp(spot[0] + side * .95, -3.5, 3.5), spot[1] + .35 + (k > 1 ? .9 : 0)], far = Math.hypot(h[0] - spot[0], h[1] - spot[1]) > 5.5, to = far ? [mix(h[0], goTo[0], .6), mix(h[1], goTo[1], .6)] : goTo; if (g.tired) { if (q > .3) act(g, JOY[3], .7); return; } travel(g, h, to, q, dt); if (q >= 1) { g.run = 0; g.dir = 0; act(g, us ? JOY[g.look] : JOY[2]); g.aim[N.y] = Math.abs(Math.sin(t * 7.4 + k * 1.4)) * .34; } });
        // Who made room for the scorer jumps up on the bench, and so do the others there.
        if (us) for (const g of people.values()) if (g.seat >= 0 && !g.coach) { act(g, JOY[g.look] ?? JOY[2], Math.min(1, t * 3)); g.aim[N.y] = Math.abs(Math.sin(t * 7 + g.seat)) * (fresh === s.id ? .45 : .25); }
        sad.forEach((g, k) => { if (g === saver && shot) { const side = Math.sign(g.x - centre(g.sq)[0]) || 1; keys(g, u, [[0, REACH], [.35, REACH], [.6, LOW], [1, LOW]]); g.aim[N.roll] = -side * 1.35 * (1 - ease(part(u, .4, .6))); g.aim[N.y] = 0; } else act(g, k % 2 ? GRIEF : LOW, ease(part(u, .1, .25))); });
      }, end() { for (const g of people.values()) g.dir = null; f.bow = true; crowdJoy = [0, 0]; } };
    },
    // The one from the bench has the ball at his feet: the camera goes to him, he looks up, everybody holds their breath.
    fresh(s) {
      const f = people.get(s.id), a = centre(f.sq); fresh = s.id;
      return { d:.62, start() { ball.owner = s.id; tell('fresh', f.side); }, tick(u) {
        tense = 1; lens.want = [1.34, a[0] * .7, a[1] * .62]; f.dir = u < .55 ? .25 : Math.PI; const w = Math.min(1, u * 6, (1 - u) * 5); f.aim[N.aL] = mix(f.aim[N.aL], 2.6, w * .9); f.aim[N.eL] = mix(f.aim[N.eL], .1, w * .9); f.aim[N.y] = Math.abs(Math.sin(u * Math.PI * 2)) * .16;
      }, end() { f.dir = null; } };
    },
    save(s, i, list) { return this.block(s, i, list); },
    block(s, i, list) {
      const g = people.get(s.by), shot = list[i - 1]?.do === 'shot' ? list[i - 1] : null, b = centre(g.sq), keeper = g.role === 'keep', at = shot?.end || [b[0], b[1] + .4, .5], end = spotOf(g, b);
      return { d:.58, start() { puff(at[0], at[1], 5, 0, 0, '#ffffff'); own(s.by); tell('save', g.side); shake = .35; }, tick(u) {
        if (keeper) { keys(g, u, [[0, CATCH], [.55, CATCH], [1, null]]); const y = u < .55 ? .62 : .62 * (1 - part(u, .55, .9) ** 2); fly([at[0], at[1], at[2]], [mix(b[0], end[0], part(u, .5, .9)), mix(b[1] + .42, end[1], part(u, .5, .9)), y], out(part(u, 0, .3)), 0); }
        else { keys(g, u, [[0, WALL], [.3, WALL], [.7, null], [1, null]]); fly(at, [...end, 0], out(part(u, 0, .95)), 1.05); }
        lens.want = [1.24, at[0] * .55, at[1] * .7]; tense = 1 - u;
      }, end() { own(s.by); tense = 0; } };
    },
    shake(s) { const f = people.get(s.id); return { d:.7, start() { tell('no', f.side); }, tick(u) { const w = Math.min(1, u * 5, (1 - u) * 5); act(f, NO, w); f.aim[N.hy] = Math.sin(u * TAU * 2.5) * .6 * w; f.dir = f.side === 'us' ? .25 : null; }, end() { f.dir = null; } }; },
    shield(s) {
      const f = people.get(s.id), g = people.get(s.from), a = centre(f.sq), b = g ? centre(g.sq) : [a[0], a[1] - 1], dx = a[0] - b[0], dz = a[1] - b[1]; let hit = false;
      return { d:.72, tick(u, dt) {
        keys(f, u, [[0, null], [.25, GUARD], [.75, GUARD], [1, null]]); f.dir = Math.atan2(dx, dz); f.x = a[0] + dx * .06 * Math.sin(part(u, .35, .8) * Math.PI); f.z = a[1] + dz * .06 * Math.sin(part(u, .35, .8) * Math.PI);
        if (g) { const k = u < .4 ? .55 * ease(part(u, 0, .4)) : .55 * (1 - out(part(u, .4, .9))); g.x = b[0] + dx * k; g.z = b[1] + dz * k; g.dir = Math.atan2(dx, dz); if (u < .36) { g.run = .8; g.ph += dt * 14; } else keys(g, u, [[.36, null], [.46, RECOIL], [.68, RECOIL], [1, null]]); if (u > .38 && !hit) { hit = true; tell('shield', f.side); puff(b[0] + dx * .6, b[1] + dz * .6, 7); } }
      }, end() { f.dir = null; if (g) g.dir = null; } };
    },
    change(s) {
      const f = people.get(s.off), g = people.get(s.on), q = f.sq, a = centre(q), k = Math.max(0, g?.seat ?? 0), door = bench ? seat(k) : [-4.9, EZ + 1.2], had = f.has; f.sq = null; if (g) { g.sq = q; g.seat = -1; }
      return { d:1.05, start() { f.g.visible = true; if (g) { g.g.visible = true; g.x = door[0]; g.z = door[1]; } if (had) { own(null); ball.free = true; } }, tick(u, dt) {
        if (g) travel(g, door, a, part(u, .12, 1), dt); travel(f, a, door, part(u, 0, .9), dt); if (had) { ball.free = true; [ball.x, ball.z] = spotOf(g, a); ball.y = 0; } if (u > .35 && u < .6) for (const h of [f, g]) if (h) { h.aim[N.aL] = 2.5; h.aim[N.oL] = .5; h.aim[N.eL] = .1; }
      }, end() { f.dir = null; f.seat = k; f.seatYaw = Math.PI * (.72 + .3 * k); if (g) g.dir = null; if (had && g) own(s.on); seats(); } };
    },
    cheer(s) { const who = s.ids ? s.ids.map(i => people.get(i)).filter(Boolean) : team(s.side || 'us'), us = who[0]?.side === 'us'; return { d:1, start() { crowdJoy = us ? [1, 0] : [0, 1]; }, tick(u) { const w = Math.min(1, u * 6, (1 - u) * 6); who.forEach((f, k) => { act(f, us ? JOY[f.look] : JOY[4], w); f.aim[N.y] = Math.abs(Math.sin(u * 11 + k)) * .32 * w; f.dir = 0; }); }, end() { for (const f of who) f.dir = null; crowdJoy = [0, 0]; } }; },
  };
  CLIP.stolen = CLIP.tackle;
  const TOGETHER = new Set(['move','stuck','shake','tackle','stolen']), names = s => [s.id, s.on, s.by, s.off, s.from].filter(x => x !== undefined);
  function play(list, pace = 1) {
    if (!list.length) { finish(); return Promise.resolve(); }
    finish(); freeze = 0; fresh = null; marksOff(); for (const f of people.values()) { if (f.go) { f.x = f.go.x; f.z = f.go.z; f.go = null; } f.chosen = false; }
    let t = 0, from = 0, group = [], last = null; const clips = [], steps = list.map(s => ({ ...s }));
    for (const [i, s] of steps.entries()) {
      if (!CLIP[s.do]) throw Error('No such step: ' + s.do);
      const side = people.get(s.id ?? s.by ?? s.off)?.side, joined = s.with ?? (last && TOGETHER.has(s.do) && TOGETHER.has(last.do) && last.side === side && !names(s).some(n => group.includes(n)));
      if (!joined) { from = Math.max(0, t - (last && !['goal','save','block'].includes(s.do) ? .07 : 0)); group = []; } else if (last?.do !== 'change') from += .035;
      const c = CLIP[s.do](s, i, steps); clips.push(Object.assign(c, { at:from, on:false, over:false })); t = Math.max(t, from + c.d); group.push(...names(s)); last = { do:s.do, side };
    }
    const cap = (steps.some(s => s.do === 'goal') ? 3.2 : 1.6) + (steps.some(s => s.do === 'fresh' || s.quick) ? .6 : 0) + (steps.some(s => s.do === 'change') ? .8 : 0);
    let done; const promise = new Promise(r => done = r); T0 = 0; cut = { clips, total:t, rate:Math.max(1, t / cap) * pace, done, hold:0 }; film = promise; seats(); wake();
    if (still) { const c = cut; for (const x of clips) run(x, 1, 0); cut = { ...c, clips:[], hold:.3, total:0, rate:1 }; ball.free = steps.some(s => s.do === 'goal') || ball.free; draw(0); if (!manual) setTimeout(() => { if (cut?.done === done) finish(); }, 300); }
    return promise;
  }
  const run = (c, u, dt) => { if (c.over) return; if (!c.on) { c.on = true; c.start?.(); } c.tick(u, dt); if (u >= 1) { c.over = true; c.end?.(); } };
  const marksOff = () => { ink.begin(); ink.end(); signs.visible = false; for (const o of ghosts.values()) unrig(o); ghosts.clear(); };
  function finish() {
    if (!cut) return; const c = cut; for (const f of people.values()) { f.aim ??= pose({}); }
    mute = true; for (const x of c.clips) run(x, 1, 0); mute = false; cut = null; tense = 0; crowdJoy = [0, 0]; trail.on = false; trail.pts.length = 0; netT = null; freeze = 0; fresh = null; nets[0].push.value = nets[1].push.value = 0; dust.list = []; paper.list = []; shake = 0; lens = { zoom:1, x:0, z:0, k:0 };
    for (const f of people.values()) { f.run = 0; f.dir = null; f.kicked = false; f.snap = true; } if (!ball.owner && ball.free) ball.rest = [ball.x, ball.z];
    c.done(); wake(); if (still || manual) draw(0);
  }

  // ----- one frame -----
  let prev = 0, id = 0, dead = false, halted = false, awake = 2, slow = 0, frames = 0; const manual = Boolean(globalThis.STAGE_CLOCK), joy = [0, 0];
  const wake = () => { awake = 1.2; if (!id && !dead && !halted && !manual) { prev = performance.now(); id = requestAnimationFrame(tick); } };
  function draw(dt) {
    if (halted) return;
    clock.value += dt; awake -= dt;
    for (const f of people.values()) { f.run = 0; f.base ??= pose({}); if (f.go) { const g = f.go; g.t += dt; const u = Math.min(1, g.t / g.d); travel(f, [g.x0, g.z0], [g.x, g.z], u, dt); if (u >= 1) { f.go = null; f.dir = null; } } }
    lens.want = null; trail.on = false;
    if (cut && cut.clips.length) {
      const slowed = freeze > 0 ? .08 : 1; freeze = Math.max(0, freeze - dt); T0 += dt * cut.rate * slowed; const go = [];
      for (const c of cut.clips) if (!c.over && T0 >= c.at) go.push([c, Math.min(1, (T0 - c.at) / c.d)]);
      for (const f of people.values()) f.base && live(f, dt);
      for (const [c, u] of go) { const was = [...people.values()].map(f => f.run); run(c, u, dt * cut.rate); [...people.values()].forEach((f, k) => { if (f.run > .02 && !was[k] && !f.hard) { const keepAim = f.run; live(f, 0); f.run = keepAim; } }); }
    } else for (const f of people.values()) live(f, dt);
    for (const f of people.values()) settle(f, dt);
    // Ball.
    const o = people.get(ball.owner), bx = ball.x, bz = ball.z;
    if (o && !ball.free) { const [x, z] = foot(o), k = still || !cut && Math.hypot(x - ball.x, z - ball.z) > 3 ? 1 : 1 - Math.exp(-dt * 26); ball.x = mix(ball.x, x, k || (dt ? 0 : 1)); ball.z = mix(ball.z, z, k || (dt ? 0 : 1)); ball.y = 0; }
    const dx = ball.x - bx, dz = ball.z - bz, l = Math.hypot(dx, dz); if (l > .0005) { ball.spin.set(dz / l, 0, -dx / l); ball.o.rotateOnWorldAxis(ball.spin, Math.min(1.1, l / .19 * .55)); }
    ball.o.position.set(ball.x, .19 + ball.y, ball.z); ball.o.visible = Boolean(o || ball.free || ball.rest);
    // Trail.
    if (trail.on && !still) { trail.pts.unshift([ball.x, .19 + ball.y, ball.z]); if (trail.pts.length > TR) trail.pts.pop(); } else if (trail.pts.length) trail.pts.length = Math.max(0, trail.pts.length - 2);
    trail.o.visible = trail.pts.length > 2;
    if (trail.o.visible) { const p = trail.o.geometry.attributes.position, c = trail.o.geometry.attributes.color, n = trail.pts.length; for (let k = 0; k < TR; k++) { const a = trail.pts[Math.min(k, n - 1)], b = trail.pts[Math.min(k + 1, n - 1)], z = trail.pts[Math.max(0, Math.min(k, n - 1) - 1)], tx = z[0] - b[0], tz = (z[2] - b[2]) - (z[1] - b[1]), q = Math.hypot(tx, tz) || 1, w = (k < n ? 1 - k / n : 0) * (.15 + trail.heat * .08); p.setXYZ(k * 2, a[0] - tz / q * w, a[1], a[2] + tx / q * w); p.setXYZ(k * 2 + 1, a[0] + tz / q * w, a[1], a[2] - tx / q * w); const al = k < n ? (1 - k / n) ** 1.3 * .75 : 0; for (const j of [0, 1]) c.setXYZW(k * 2 + j, trail.tint.r, trail.tint.g, trail.tint.b, al); } p.needsUpdate = c.needsUpdate = true; }
    drift(dust, dt, 3.4, .8); drift(paper, dt, 7, 1.3);
    if (netT) { netT.t += dt; const u = nets[netT.e < 0 ? 0 : 1]; u.hit.value.set(netT.x, netT.y, .75); u.push.value = .85 * Math.exp(-netT.t * 3.2) * Math.cos(netT.t * 11 - .5) + .1 * Math.exp(-netT.t * .8); }
    let n = 0; for (const f of people.values()) if (f.g.visible) { const h = f.seat >= 0 ? 0 : 1 - clamp(f.cur[N.y], 0, .5); dummy.position.set(f.x, .012, f.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(.42 * h, 1, .32 * h); dummy.updateMatrix(); discs.setMatrixAt(n++, dummy.matrix); }
    if (ball.o.visible) { const s = .2 / (1 + ball.y); dummy.position.set(ball.x, .014, ball.z); dummy.scale.set(s, 1, s); dummy.updateMatrix(); discs.setMatrixAt(n++, dummy.matrix); } discs.count = n; discs.instanceMatrix.needsUpdate = true;
    hoot = Math.max(0, hoot - dt); const glad = [Math.max(crowdJoy[0], hoot ? .7 : 0), crowdJoy[1]];
    for (const k of [0, 1]) { joy[k] += (glad[k] - joy[k]) * (still ? 1 : 1 - Math.exp(-dt * (glad[k] ? 9 : 3))); } crowd.joy.value.set(...joy); crowd.ball.value.set(ball.x, ball.z); crowd.tense.value += (tense - crowd.tense.value) * (1 - Math.exp(-dt * 8));
    // The camera moves on a shot and nowhere else.
    if (!still) { const w = lens.want, k = 1 - Math.exp(-dt * (w ? 5.2 : 6.5)); lens.zoom += ((w ? w[0] : 1) - lens.zoom) * k; lens.x += ((w ? w[1] : 0) - lens.x) * k; lens.z += ((w ? w[2] : base.cz) - lens.z) * k; lens.k += ((w ? 1 : 0) - lens.k) * k; if (!w && lens.zoom < 1.002) lens = { zoom:1, x:0, z:base.cz, k:0 }; shake = Math.max(0, shake - dt * 2.6); }
    const z = still ? 1 : lens.zoom, pull = still ? 0 : Math.min(1, (1 - 1 / z) * 2.6); aim(z, lens.x + Math.sin(clock.value * 71) * .09 * shake / Math.max(.2, pull), lens.z, pull);
    R.render(scene, cam);
    if (manual && still && cut && !cut.clips.length && (cut.hold -= dt) <= 0) finish();
    if (cut && cut.clips.length && cut.clips.every(c => c.over)) { const c = cut; cut = null; tense = 0; for (const f of people.values()) f.dir = null; if (!ball.owner) ball.rest = [ball.x, ball.z]; c.done(); }
  }
  function tick(now) {
    id = 0; if (dead || halted) return; const dt = Math.min(.05, (now - prev) / 1000);
    // At rest people only breathe: 30 frames a second is enough and saves the battery.
    if (!cut && awake < 0 && now - prev < 30) { id = requestAnimationFrame(tick); return; }
    if (cut && now - prev < 100) { frames++; slow += now - prev; if (frames === 90) { if (slow / frames > 21 && ratio > 1.25) { ratio = Math.max(1.25, ratio - .4); R.setPixelRatio(ratio); R.setSize(W, H, false); } frames = slow = 0; } }
    prev = now; draw(dt); if (!still || cut) id = requestAnimationFrame(tick);
  }

  // ----- the page's questions -----
  // Both answer for the resting camera: after a shot it is still on its way back while the page already draws its labels.
  const flat = new T.Plane(new T.Vector3(0, 1, 0), 0), ray = new T.Raycaster(), p2 = new T.Vector2(), hit = new T.Vector3();
  const css = (x, y, z) => { const p = ndc(x, y, z); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };
  function project(what, up = 0) { aim(); const f = people.get(what), [x, z] = f?.go ? [f.go.x, f.go.z] : where(what); return css(x, up === 'head' ? (f ? f.b.tall + .1 : 1.9) : up, z); }
  function pick(x, y) {
    aim();
    let who = null, best = 1e9;
    // A ghost of ours can be touched too. It wins only where it is nearer than every figure.
    let ghost = null; const far = (f, g, k) => { const [ax, ay] = css(g.x, .1, g.z), [bx, by] = css(g.x, f.b.tall * k, g.z), t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); return Math.hypot(x - mix(ax, bx, t), y - mix(ay, by, t)); };
    for (const f of people.values()) { if (f.coach || !f.g.visible) continue; const d = far(f, f, f.seat >= 0 ? .75 : 1); if (d < best && d < Math.max(22, W * .062)) { best = d; who = f; } }
    for (const g of view.ghosts || []) { const f = people.get(g.id); if (f?.side !== 'us') continue; const [gx, gz] = centre(g.square), d = far(f, { x:gx, z:gz }, 1); if (d < best && d < Math.max(22, W * .062)) { best = d; ghost = f; } }
    // Where a head or a body is really drawn under the point, the nearest of them is meant, however close the middle of somebody behind may be. Somebody who still walks to his square counts as there already, as his name does.
    const covers = (b, gx, gz) => { const [hx, hy] = css(gx, b.hy + .05, gz), [sx, sy] = css(gx + b.R * 1.15, b.hy + .05, gz), [fx, fy] = css(gx, 0, gz), [nx, ny] = css(gx, b.hy - b.R, gz), [ex] = css(gx + b.wide, b.hip, gz), [mx] = css(gx, b.hip, gz); if (Math.hypot(x - hx, y - hy) < Math.hypot(sx - hx, sy - hy)) return true; const k = (y - fy) / (ny - fy); return k > 0 && k < 1 && Math.abs(x - mix(fx, nx, k)) < Math.abs(ex - mx); };
    const drawn = [...[...people.values()].filter(f => !f.coach && f.g.visible && !(f.seat >= 0)).map(f => ({ f, x:f.go ? f.go.x : f.x, z:f.go ? f.go.z : f.z })), ...(view.ghosts || []).filter(g => people.get(g.id)?.side === 'us').map(g => { const [gx, gz] = centre(g.square); return { f:people.get(g.id), x:gx, z:gz - .01, pale:true }; })].sort((a, b) => b.z - a.z).find(o => covers(o.f.b, o.x, o.z));
    if (drawn) { who = drawn.f; ghost = drawn.pale ? drawn.f : null; }
    ray.setFromCamera(p2.set(x / W * 2 - 1, 1 - y / H * 2), cam); let ground = null, goal = null;
    if (ray.ray.intersectPlane(flat, hit)) { const c = Math.floor(hit.x / GX + 2), r = Math.floor(2.5 - hit.z / GZ), inside = c >= 0 && c < COLS; if (inside && r >= 0 && r < ROWS) ground = r * COLS + c; else if (Math.abs(hit.x) < EX && hit.z < -EZ && hit.z > -EZ - 3.4) goal = 'theirgoal'; else if (Math.abs(hit.x) < EX && hit.z > EZ && hit.z < EZ + 1.2) goal = 'ourgoal'; }
    if (ghost) who = null; return { square:who ? who.sq : ground, sure:Boolean(drawn && who), person:who ? who.id : null, side:who ? who.side : null, ghost:ghost?.id ?? null, ground, goal };
  }
  // What is really drawn of every figure, for checks: read from the scene and the camera in use, not from the plan. Feet and head in page points.
  function seen() {
    scene.updateMatrixWorld(); cam.updateMatrixWorld(); const out = {}, at = new T.Vector3(), size = new T.Vector3();
    for (const f of people.values()) {
      if (f.coach) continue; let shown = f.meshes[0].visible && f.meshes[0].material.visible, top = f.g; for (let o = f.g; o; o = o.parent) { shown &&= o.visible; top = o; }
      const foot = css(...f.g.getWorldPosition(at)), head = css(...f.bones[ID.head].getWorldPosition(at)); f.g.getWorldScale(size);
      out[f.id] = { sq:f.sq, shown:shown && top === scene, foot, head, scale:Math.min(size.x, size.y, size.z) };
    }
    return out;
  }
  const stats = () => ({ calls:R.info.render.calls, triangles:R.info.render.triangles, geometries:R.info.memory.geometries, textures:R.info.memory.textures, ratio, tilt:+base.e.toFixed(2), bench });
  function dispose() {
    if (dead) return; finish(); dead = true; if (id) cancelAnimationFrame(id); id = 0;
    for (const x of bin) x.dispose(); bin.clear(); people.clear(); ghosts.clear(); bodies.clear(); scene.clear(); R.renderLists.dispose(); R.dispose();
    return { geometries:R.info.memory.geometries, textures:R.info.memory.textures };
  }
  // While the pitch is not shown: no frames, and nothing of it stays on the graphics card. three.js sends the pitch again at the next frame; the figures are built again by show().
  function stop() {
    if (dead || halted) return; finish(); marksOff(); halted = true; if (id) cancelAnimationFrame(id); id = 0;
    for (const f of people.values()) unrig(f); for (const b of bodies.values()) drop(b.geo); people.clear(); bodies.clear(); coach = null; view = {}; ball.owner = null; ball.rest = null; ball.free = false;
    for (const x of bin) if (x.isBufferGeometry || x.isTexture) x.dispose(); R.renderLists.dispose();
  }
  function go() { if (dead || !halted) return; halted = false; wake(); }
  resize();
  return { stop, go, resize, show, play, finish, calm(on) { if (on && !still) finish(); still = on; wake(); }, project, pick, dispose, stats, step:draw,
    busy:() => Boolean(cut), seen, where:() => Object.fromEntries([['ball', ball.owner], ...[...people.values()].filter(f => !f.coach).map(f => { const [x, z] = f.sq == null ? [f.x, f.z] : centre(f.sq); return [f.id, { sq:f.sq, off:Math.hypot(f.x - x, f.z - z) }]; })]) };
}
