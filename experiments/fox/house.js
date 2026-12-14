import { portrait } from './auditorium.js';
import { windowFaces } from './kitchen.js';
import { lightView, surface } from './cast/light3d.js';
import * as cast from './cast/index.js';
import { flame, clamp } from './jobs/moon/lesson.js';
const { oval, line, star, cut } = cast;
const gold = '#e6a552',
  ink = '#1b101a';
function wash(c, h, colors) {
  const g = c.createLinearGradient(0, 0, 0, h);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function wings(c, w, h, lit) {
  // Work in a 1000 × 700 proscenium. Keep the cast in CSS pixels.
  c.save();
  c.scale(w / 1000, h / 700);
  for (const mirrored of [false, true]) {
    c.save();
    if (mirrored) {
      c.translate(1000, 0);
      c.scale(-1, 1);
    }
    const dark = lit ? '#19162d' : '#3c1020',
      scarlet = lit ? '#244162' : '#841e2a';
    cut(c, 'M-5 -5 L523 -6 Q392 161 123 113 Q121 211 50 297 L117 518 -10 534Z', dark, ink, 6);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(-18 * i, -8 * i);
      cut(c, 'M-5 -5 L164 -5 Q163 157 47 279 Q77 376 84 479 L49 497 27 476 -22 499Z', i % 2 ? dark : scarlet);
      cut(c, 'M126 42 Q107 231 45 270 L62 246 Q107 157 126 42', lit ? '#528595' : '#bc4039');
      c.restore();
    }
    cut(c, 'M0 265 L57 279 50 298 0 286Z', gold);
    cut(c, 'M0 0 L530 0 Q409 133 253 83 Q152 167 -8 69Z', scarlet, dark, 5);
    cut(c, 'M0 68 Q154 174 252 87 Q408 139 526 0', null, gold, 2.6);
    for (let i = 0; i < 7; i++) star(c, 33 + i * 31, 69 + 25 * Math.sin(i * 0.42), i === 3 ? 10 : 5, gold);
    c.restore();
  }
  c.restore();
}
function trunk(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  cut(c, 'M-103 -38 Q-96 -73 -70 -72 L77 -72 Q101 -71 103 -39 L102 52 -100 54Z', '#81342a', '#301523', 9);
  for (const u of [-66, 66]) line(c, u, -73, u, 53, gold, 13);
  line(c, -98, -17, 101, -17, ink, 5);
  c.fillStyle = gold;
  c.fillRect(-11, -29, 22, 27);
  star(c, 0, 20, 16, '#e8b064');
  c.restore();
}
// Dots rise from the seats in three waves. The last one lands on
// the same counter that receives the banked points in the rules.
function answer(c, w, h, r, age, still) {
  for (let i = 0; i < 39; i++) {
    const u = still ? (i + 1) / 40 : clamp((age - i * 0.023) / 1.1);
    if (u <= 0 || u >= 1) continue;
    const flight = u * u * (3 - 2 * u),
      y0 = h * (0.47 - 0.035 * (i % 4));
    const x0 = w * (0.74 + 0.042 * (i % 5)),
      dx = Math.min(98, w * 0.25) - x0;
    const swing = Math.sin(Math.PI * u);
    const x = x0 + dx * flight,
      y = y0 + (27 - y0) * flight - swing * h * (0.085 + 0.021 * (i % 8));
    const d = Math.max(2.5, r * 0.12) * (1 + 0.48 * swing);
    line(c, x + 18 * swing, y + 3 * swing, x, y, '#fff6bba0', 2);
    oval(c, x, y, d * 1.5, d * 1.5, '#cf652477');
    star(c, x, y, d, i % 3 ? '#fff6af' : '#ffbb58', u * 3);
  }
}
function curtainCall(c, w, h, r, age, still, lit) {
  const fade = still ? 0.84 : Math.min(clamp(age * 6), clamp((2.25 - age) * 2.5));
  if (!fade) return;
  c.save();
  c.globalAlpha = fade;
  c.fillStyle = '#170f21ce';
  c.fillRect(0, 0, w, h * 0.62);
  const x = w / 2,
    y = h * 0.51,
    unit = Math.min(w * 0.08, h * 0.061);
  const bend = still ? 0.7 : Math.sin(Math.PI * clamp((age - 0.16) / 1.45));
  const spot = c.createLinearGradient(0, 0, 0, y);
  spot.addColorStop(0, '#f6ab4855');
  spot.addColorStop(1, '#ffea9cea');
  c.fillStyle = spot;
  c.beginPath();
  c.moveTo(x - unit, 0);
  c.lineTo(x + unit, 0);
  c.lineTo(x + unit * 4, y);
  c.lineTo(x - unit * 4, y);
  c.fill();
  oval(c, x, y, 4 * unit, 0.38 * unit, '#ffd17c');
  c.save();
  c.translate(x - unit * 0.98, y);
  c.scale(-1, 1);
  c.rotate(-bend * 0.85);
  c.beginPath();c.ellipse(0,-1.67*unit,1.01*unit,1.88*unit,0,0,Math.PI*2);c.clip();
  line(c, 0, 0, 0, -1.83 * unit, ink, 1.24 * unit);
  cast.nell(c, 0, -2.2 * unit, unit * 0.73, -0.12 * bend, lit);
  c.restore();
  cast.fox(c, x + unit * 0.54, y - unit * (1.48 - 0.37 * bend), unit * 0.62, 0.27 * (1 - bend), lit);
  for (let i = 0; i < 15; i++) {
    const a = still ? 0 : Math.sin(age * 19 + i * 1.8);
    const u = w * (0.08 + i * 0.06),
      v = h * 0.585 + r * (i % 3) * 0.16;
    oval(c, u, v, r * 0.46, r * 0.55, ink);
    if (i % 2)
      for (const side of [-1, 1])
        cast.hand(c, u + side * r * (0.37 + 0.16 * a), v - r * 0.92, r * 0.45, -1.6 - side * 0.38, lit);
  }
  c.restore();
}

function backdrop(c, w, h, mid, deck, lit, travel) {
  c.fillStyle = wash(
    c,
    h,
    lit ? ['#15142a', '#31546c', '#131123', '#19101b'] : ['#291021', '#77312f', '#2c101d', '#180f19']
  );
  c.fillRect(0, 0, w, h);
  const glow = c.createRadialGradient(mid, deck, 0, mid, deck, w * 0.59);
  glow.addColorStop(0, lit ? '#f9cc7a' : '#ffa537');
  glow.addColorStop(1, '#ed6c3700');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, deck);
  for (let i = -2; i < 22; i++) {
    const x = ((i - travel * 2) * w) / 18,
      y = deck - h * (0.06 + 0.08 * (1 + Math.sin(i * 17)));
    c.fillStyle = lit ? '#17233b99' : '#5a2024a6';
    c.fillRect(x, y, w * 0.054, deck - y);
    c.beginPath();
    c.moveTo(x - w * 0.009, y);
    c.lineTo(x + w * 0.02, y - h * 0.036);
    c.lineTo(x + w * 0.058, y);
    c.fill();
    c.fillStyle = '#ffc977aa';
    c.fillRect(x + w * 0.01, y + h * 0.012, w * 0.011, h * 0.019);
  }
  c.fillStyle = wash(c, h, ['#907348', '#341a21', '#1d1019', '#2a1320']);
  c.fillRect(0, deck, w, h);
  for (let i = 0; i < 9; i++) {
    const y = deck + i * h * 0.054;
    line(c, 0, y, w, y, ink, 2);
    line(c, 0, y + 2, w, y + 2, '#ffd27530', 1);
    for (let j = 0; j < 3; j++)
      line(
        c,
        w * (j * 0.39 + 0.15 * (i % 2)),
        y,
        w * (j * 0.39 + 0.15 * (i % 2)),
        y + h * 0.054,
        '#0c0b1480',
        1.2
      );
  }
}

function litHouse({ set, w, h, hud }, g, scene, pose) {
  const {
    r,
    t,
    deck,
    mid,
    top,
    height,
    rw,
    light,
    lamp, nell,
    reach,
    lean,
    py,
    pulse,
    power,
    n,
    bow,
    build,
    travel,
  } = pose;
  const left = mid - rw / 2;
  set.begin(w, h, t);
  const scale = Math.min(1.5, hud);
  if (!set.layers.size) {
    // Load every seat count and wick before the first purchase.
    for (let i = 0; i < 4; i++) {
      set.card('wick' + i, 0, 0, 1, 1, 0,
        () => surface(200, 200, c => cast.lamp(c, 100, 100, 35, 0, 0, true)),
        { transparent: true, lit: false, art:'wick' });
      for (let people = 1; people <= 4; people++)
        set.card('row' + i + '-' + people, 0, 0, 1, 1, 0,
          () => surface(336, 200, c => cast.crowd(c, 56, 65, 50, people)), { transparent:true, lit: false, art:'row'+people });
    }
    set.begin(w, h, t);
  }
  set.card('town', -0.012 * w - (travel * w) / 9, -0.01 * h, 1.15 * w, 1.02 * h, -0.18, () =>
    surface(w * 1.15 * scale, h * 1.02 * scale, (c) => {
      c.scale(scale, scale);
      backdrop(c, w * 1.15, h * 1.02, mid, deck + 0.01 * h, false, 0);
    })
  );
  set.cloth(
    left,
    top,
    rw,
    height,
    () =>
      surface(640, 384, (c) => {
        c.fillStyle = wash(c, 384, ['#d3844c', '#ffedbb', '#ffcf77']);
        c.fillRect(0, 0, 640, 384);
        for (let i = 0; i < 640; i += 3) line(c, i, 0, i + 2, 384, '#713d2630', 1);
        for (let i = 0; i < 384; i += 3) line(c, 0, i, 640, i, '#fff7b650', 1);
      }),
    0.24 + 0.5 * pulse('cloth'),
    t
  );
  for (const side of [-1, 1]) {
    const x = mid + (side * rw) / 2,
      y = side < 0 ? top : deck;
    set.bar('cord' + side, x, 0, x, deck, 2.4, 0.032, 0x9d6634);
    set.bar('roller' + side, left - 0.3 * r, y, left + rw + 0.3 * r, y, 0.23 * r, 0.058, 0x854020);
    set.bar(
      'brass' + side,
      left - 0.34 * r,
      y - 0.05 * r,
      left + rw + 0.34 * r,
      y - 0.05 * r,
      2,
      0.08,
      0xffce75
    );
  }
  set.candle(lamp, py, r * (0.86 + 0.14 * light + 0.22 * pulse('wicks')), lean, t, 0.78 + 0.46 * light);
  set.cone(mid, deck - 0.155 * h, reach);
  for (let i = 0; i < Math.min(4, power('wicks')); i++) {
    const x = lamp + (i % 2 ? 1 : -1) * r * (0.52 + 0.21 * i);
    set.card(
      'wick' + i,
      x - 1.25 * r,
      deck - 2.15 * r,
      2.5 * r,
      2.5 * r,
      1.04 + 0.01 * i,
      () => surface(200, 200, (c) => cast.lamp(c, 100, 100, 35, 0, 0, true)),
      { transparent: true, lit: false, art:'wick' }
    ).material.opacity=clamp(power('wicks')-i);
  }
  // Keep the job's miniature in sync with its spool, including guest jobs.
  // Refresh only its small transparent sheet, never the full canvas.
  if (build > 0.12) {
    const card = set.film(
      'take',
      left,
      top,
      rw,
      height,
      0.074,
      [w * 0.46 * scale, h * 0.36 * scale],
      (b) => scene.thumb(b, { x: 0, y: 0, w: rw, h: height, lit: false }, g, cast),
      true, scene.thumb===scene.invite?scene.invite:scene.ghostAge
    );
    card.material.opacity = build;
  }
  const size = Math.min(w * (scene.plan ? .021 : .032), h * 0.022);
  for (let i = 0; i < 4; i++) {
    const y = deck - (0.042 * i + 0.011) * h + r * 0.17 * pulse('seats') * (i % 2 ? 1 : -1);
    const depth = 0.56 - 0.089 * i;
    set.bar('bench' + i, w * (scene.plan ? .79 : .714), y, w * 0.924, y, 7, depth, 0xbe6238, false, false);
    const count= Math.min(4, n - 4 * i);
    for(let people=Math.max(1,Math.floor(count));people<=Math.ceil(count);people++){
      set.card(
        'row' + i + '-' + people,
        w * (scene.plan ? .825 : .75) - 1.12 * size,
        y - size * (3 + 0.09 * Math.sin(2 * t + i)),
        6.72 * size,
        4 * size,
        depth - 0.035,
        () => surface(336, 200, (c) => cast.crowd(c, 56, 65, 50, people)),
        { transparent:true, lit: false, art:'row'+people }
      ).material.opacity=1-Math.abs(count-people);
    }
  }
  set.paper('nell', 'nell', nell, deck - 2 * r, r * 0.56, 0.34, 0.72 * bow, {
    flip: -1,
    lock: false,
    ay: 200 / 0.56,
  });
  set.card('curtains', -0.014 * w, -0.008 * h, 1.028 * w, h, 0.77, () =>
    surface(w * scale, h * 0.78 * scale, (b) => wings(b, w * scale, h * scale * 0.78, false))
  );
}

export function house(canvas, options = {}) {
  if (options.look === 'c') return lightView(canvas, paintHouse);
  const c = canvas.getContext('2d');
  let w, h, d;
  const frame={c};
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1800000 / (w * h)));
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    Object.assign(frame,{w,h,hud:d,back:null,roof:null,drapes:null});
  }
  resize();
  return {
    resize,
    dispose() {},
    draw(...args) {
      c.setTransform(d, 0, 0, d, 0, 0);
      paintHouse(frame, ...args);
    },
  };
}

// A folded coat and the same round face as the paper pupil buttons.
function pupil(c, x, y, size) {
  c.save();
  c.translate(x, y);
  c.scale(size / 10, size / 10);
  cut(c, 'M-5 -1 L-14 6 -10 9 -6 6 -9 13 9 13 6 6 10 9 14 6 5 -1Z', '#236057', ink, 1.5);
  oval(c, 0, -5, 8, 8, ink);
  oval(c, 0, -4, 6, 5, '#ffcf87');
  for (const dx of [-2, 2]) oval(c, dx, -4, 0.9, 1.4, ink);
  c.restore();
}

// Keep fractional levels on the renderer only. A bulk purchase changes
// the three targets together. Later levels continue from the visible pose.
const props=['wicks','cloth','seats'];
function easeRig(frame,s,time,still){
  const rig=frame.rig??={from:{},to:{},pose:{},at:time};
  let changed=false;
  const t=clamp((time-rig.at)/.4),u=t*t*(3-2*t);
  for(const k of props){
    const target=s.gear[k]+s.lasting[k];
    if(still || rig.to[k]===undefined)rig.to[k]=rig.from[k]=target;
    rig.pose[k]=rig.from[k]+(rig.to[k]-rig.from[k])*u;
    if(rig.to[k]!==target)changed=true;
  }
  if(changed){
    rig.at=time;
    for(const k of props){
      rig.from[k]=rig.pose[k];rig.to[k]=s.gear[k]+s.lasting[k];
    }
  }
  return rig.pose;
}

export function paintHouse(frame, s, g, time, options, moment, age, drag, scene) {
  const { c, w, h, set } = frame;
  const { job, thumb, heard, litRig, available } = scene;
  const lit = options.look === 'b',
    still = options.motion === 'reduced',
    t = still ? 0 : time;
  const r = Math.min(w * 0.052, h * 0.058),
    mid = w * 0.5,
    deck = scene.plan?.deck ?? h * 0.532;
  const pulse = (key) => {
    const dt = time - heard[key];
    return still || !(dt >= 0 && dt < 2) ? 0 : Math.sin(Math.PI * dt * 0.5) * Math.sin(dt * 11);
  };
  const bow = moment === 'encore' && !still ? Math.sin(Math.PI * clamp(age / 1.15)) : 0;
  const nod = bow + pulse('nell') * 0.27;
  const build = moment === 'encore' && !still ? clamp((age - 0.85) / 1.18) : 1;
  const travel = moment === 'tour' && !still ? Math.sin(Math.PI * clamp(age / 2)) : 0;
  const leftHand = options.handed === 'leftHand';
  const lamp = scene.plan ? w*.104 : w * (leftHand ? .292 : .18),
    nell = scene.plan ? w*.213 : w * (leftHand ? .18 : .292),
    levels=easeRig(frame,s,time,still),
    power = (key) => levels[key]+Number(scene.preview===key);
  const light = 1 - Math.exp(-(power('wicks') + (scene.longWick ? .6 : 0)) * 0.42);
  const rw = scene.plan ? w*(.49+.052*(1-Math.exp(-power("cloth")*.45))) : w * (0.303 + (scene.wide ? .045 : 0) + 0.156 * (1 - Math.exp(-power('cloth') * 0.45)));
  const top = (scene.plan?.top ?? (scene.plan ? 98 : h*.175)) + h*.016*pulse('cloth') + (1 - build) * h * 0.33,
    height = Math.max(2, deck - top);
  const lean = (job === 1 ? flame(g.set, g.t) / 2.25 : 0) + pulse('wicks') * 1.5;
  const py = deck - (scene.plan ? 1.65 : 2) * r,
    reach = (0.055 + 0.12 * light) * h;
  const n = scene.crowd===false ? 0 : Math.min(16, (scene.crowd ? 8 : 1) + power('seats') * 3 + s.tours);
  if (set) {
    litHouse(frame, g, scene, {
      r,
      t,
      deck,
      mid,
      top,
      height,
      rw,
      light,
      lamp, nell,
      reach,
      lean,
      py,
      pulse,
      power,
      n,
      bow: nod,
      build,
      travel,
    });
  } else if(!travel && frame.hud){
    if(!frame.back || frame.deck!==deck){
      frame.deck=deck;
      frame.back=surface(w*frame.hud,h*frame.hud,b=>{
        b.scale(frame.hud,frame.hud);backdrop(b,w,h,mid,deck,lit,0);
      });
    }
    c.drawImage(frame.back,0,0,w,h);
  } else backdrop(c, w, h, mid, deck, lit, travel);
  // The take feeds through two spools under the stage. The moving
  // needle reads the same sample as the hand on the cloth.
  if (scene.reels !== false) {
  const spool = Math.min(h * 0.055, w * 0.058),
    track = h * 0.785;
  const strip = lit ? '#56777b' : '#92533a',
    stroke = lit ? '#8ec1b4' : '#eaa762';
  const axle = w < 360 ? 22 : w * 0.105;
  for (const x of [axle, w - axle]) {
    c.save();
    c.translate(x, track);
    c.rotate(still ? 0 : t * 0.54 + pulse('reels') * 1.3);
    oval(c, 0, 0, spool, spool, ink);
    oval(c, 0, 0, spool * 0.9, spool * 0.9, strip);
    for (let j = 0; j < 6; j++) {
      c.rotate(Math.PI / 3);
      oval(c, 0, 0.57 * spool, 0.2 * spool, 0.23 * spool, ink);
    }
    oval(c, 0, 0, spool * 0.2, spool * 0.2, stroke);
    star(c, 0, 0, spool * 0.16, ink);
    c.restore();
  }
  const tape = job === 1 ? g.copy?.path ?? g.path : scene.tape,
    size = tape.length;
  const read =
    job !== 1
      ? Math.min(size - 1, scene.ghostAge)
      : !size ? 0 : g.phase === 'copy'
        ? g.t
        : g.phase === 'handoff'
          ? 0
          : size - 1;
  const center = track - spool * 0.19;
  c.fillStyle = '#150e18aa';
  c.fillRect(w * 0.17, center - spool * 0.72, w * 0.66, spool * 1.44);
  for (const sign of [-1, 1]) {
    line(c, axle, center + sign * spool * 0.72, w - axle, center + sign * spool * 0.72, strip, 1);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.18 + 0.0255 * i);
      line(c, x, center + sign * spool * 0.57, x + spool * 0.15, center + sign * spool * 0.57, strip, 1.25);
    }
  }
  c.strokeStyle = stroke;
  c.lineWidth = 1.3;
  c.beginPath();
  for (let i = 0; i <= 180; i++) {
    const j = Math.floor(((size - 1) * i) / 180);
    const y = center + spool * 0.45 * clamp(job === 1 ? tape[j]?.[3] ?? 0 : tape[j], -1, 1);
    c.lineTo(w * (0.17 + (0.66 * i) / 180), y);
  }
  c.stroke();
  if (job === 1 && scene.original && scene.student) {
    const original = scene.original.path;
    c.strokeStyle = '#ffebaa';
    c.beginPath();
    for (let i=0;i<=180;i++) {
      const y = original[Math.floor((original.length-1)*i/180)][3];
      c.lineTo(w*(.17+.66*i/180),center + spool*.45*clamp(y,-1,1));
    }
    c.stroke();
  }
  const needle = w * (0.17 + (0.66 * read) / Math.max(1, size - 1));
  line(c, needle, center - 0.82 * spool, needle, center + 0.82 * spool, '#ffebaa', 2);
  star(c, needle, center, spool * 0.18, '#fff6bd');
  }
  if (!set) {
    // Linen, rigging and two brass rollers.
    const left = mid - rw / 2;
    c.fillStyle = wash(c, deck, ['#ad4524', '#ffdf98', lit ? '#f6e7ba' : '#ffd679']);
    c.fillRect(left, top, rw, height);
    for (let i = 0; i < rw; i += 3) line(c, left + i, top, left + i + 1, deck, '#af773325', 0.7);
    for (const x of [left, left + rw]) {
      line(c, x, 0, x, deck, '#38171c', 3);
      line(c, x, top, x, deck, gold, 2);
      line(c, x + 5, top, x + 5, deck, '#7535247a', 1);
    }
    for (const y of [top, deck]) {
      line(c, left - r * 0.3, y, left + rw + r * 0.3, y, ink, r * 0.25);
      line(c, left - r * 0.32, y - r * 0.04, left + rw + r * 0.32, y - r * 0.04, gold, 1.4);
      for (const x of [left - r * 0.35, left + rw + r * 0.35]) oval(c, x, y, r * 0.16, r * 0.18, gold);
    }
    // Light travels across the backstage section into the cloth.
    c.fillStyle = lit ? '#fee69866' : '#ffe59e55';
    c.beginPath();
    c.moveTo(lamp, py - r * 0.6);
    c.lineTo(mid, deck - 0.155 * h - reach);
    c.lineTo(mid, deck - 0.155 * h + reach);
    c.fill();
    if (build > 0.12) {
      c.save();
      c.globalAlpha = build;
      thumb(c, { x: left, y: top, w: rw, h: height, lit }, g, cast);
      c.restore();
    }
    cast.lamp(c, lamp, py, r * (0.86 + 0.14 * light + 0.22 * pulse('wicks')), lean, t, still);
    c.save();
    for (let i = 0; i < Math.min(4, power('wicks')); i++){
      c.globalAlpha=clamp(power('wicks')-i);
      cast.lamp(c, lamp + (i % 2 ? 1 : -1) * r * (0.52 + 0.21 * i), deck - r * 0.9, r * 0.44, lean, t, still);
    }
    c.restore();
    for (let row = 0; row < 4; row++) {
      const y = deck - (row * 0.042 + 0.011) * h + r * 0.17 * pulse('seats') * (row % 2 ? 1 : -1);
      line(c, w * (scene.plan ? .79 : .714), y, w * 0.924, y, ink, 6);
      line(c, w * (scene.plan ? .79 : .714), y - 3, w * 0.924, y - 3, '#d88747', 2);
    }
    c.save();
    c.translate(w * (scene.plan ? .825 : .75), deck - r * 0.78);
    for(let people=Math.floor(n);people<=Math.ceil(n);people++){
      c.globalAlpha=1-Math.abs(people-n);
      cast.crowd(c, 0, 0, Math.min(w * (scene.plan ? .021 : .032), h * 0.022), people, t * 1.4);
    }
    c.restore();
    // Nell leans forward for a bow. Paper scraps shower the audience.
    c.save();
    c.translate(nell, deck);
    c.rotate(-nod * 0.72);
    c.scale(-1, 1);
    cast.nell(c, 0, -r * 2, r * 0.56, 0, lit);
    c.restore();
  }
  if(s.jobs[job-1]?.student){
    const y=deck-2*r, head=Math.max(13,.68*r);
    // Moon stores its offset in channel 3. The other tapes are already normalised.
    const sample=job===1?(g.copy?.path??g.path)?.[g.t]?.[3]:scene.tape?.[scene.ghostAge];
    const swing=still?0:clamp(Number(sample)||0,-1,1);
    const x=nell-r*(1.4+swing*.5);
    line(c,nell,y+head,x,y+.25*r,ink,Math.max(3,r*.27));
    line(c,x,y+.25*r,x-r*.32,y-1.25*r,gold,2);
    portrait(c,nell,y,head,job-1,1);
  }
  if (bow || moment === 'open' || moment === 'school')
    for (let i = 0; i < 31; i++) {
      star(
        c,
        w * (0.15 + ((i * 37) % 71) / 100),
        h * (0.12 + 0.4 * ((age * (still ? 0 : 0.52) + i * 0.071) % 1)),
        r * (i % 2 ? 0.1 : 0.16),
        '#ffed9a',
        t + i
      );
    }
  if (travel) trunk(c, w * (0.1 + 0.75 * clamp(age / 2)), deck - r * 0.71, r * 1.3);
  if (scene.sharp) {
    const x=(w-rw)/2;
    for(const edge of [x,x+rw]) line(c,edge,top,edge,deck,'#fff4a2',2.4);
  }
  if (scene.visitors) {
    c.save();
    if (scene.plan) {
      const size=Math.min(14,w*.021,h*.032);
      // Only the little group at the window is still. Cache a tight crop
      // at HUD resolution, separate from the moving arms and stage light.
      const headCount=Math.min(12,scene.visitors), scale=frame.hud||1;
      const sw=12*size, sh=9*size;
      if(!frame.roof || frame.count!==headCount || frame.size!==size || frame.scale!==scale){
        frame.count=headCount;frame.size=size;frame.scale=scale;
        frame.roof=surface(sw*scale,sh*scale,c=>{
          c.scale(scale,scale);c.translate(10*size,7*size);
          for(let i=0;i<headCount;i++){
            const row=Math.floor(i/4),x=-(i%4)*2.23*size-row*.54*size;
            const y=-(4.6-row*1.47+.33*Math.sin(i*5))*size;
            c.save();c.translate(x,y);c.scale(size/10,size/10);
            oval(c,0,9,12,9,['#653149','#25605f','#a43a31','#93522e'][i%4],ink,1);
            oval(c,0,0,10,11,ink);
            if(i%3===1)oval(c,5,-9,6,5,ink);
            oval(c,-3,0,7,8,['#ffbc71','#af6444','#e59155'][i%3]);
            cut(c,'M-10 -5Q-4 -15 5 -7L6 4L0 -4L-3 -1L-4 -5Z',ink);
            oval(c,-7,0,1.5,1.9,ink);oval(c,-7.6,-.6,.6,.6,'#fff2c5');
            line(c,-8,4,-6,5,ink,1);
            c.restore();
          }
        });
      }
      c.drawImage(frame.roof,w*.913-10*size,deck-7*size,frame.roof.width/scale,frame.roof.height/scale);
    } else windowFaces(c,w,h,scene.visitors,scene.glow,still,true);
    c.restore();
  }
  if (!scene.plan && s.encores && available >= 2 && !s.schools) {
    c.save();
    const nudge = (id) =>
      ['rig', 'look'].includes(moment) && litRig === id && !still
        ? Math.sin(age * 19) * Math.exp(-age * 3.5) * r * 0.7
        : 0;
    const y = h * 0.235,
      bird = w * 0.2 + nudge('bird'),
      bite = w * 0.8 + nudge('bite');
    c.globalAlpha = available >= 2 || (moment === 'rig' && litRig === 'bird') ? 1 : 0.54;
    line(c, w * 0.2, 0, bird, y, ink, 2);
    cast.bird(c, bird, y, r * 0.82, -0.2 + 0.25 * Math.sin(t * 4), lit);
    if (s.tours && available >= 3) {
      c.globalAlpha = available >= 3 || (moment === 'rig' && litRig === 'bite') ? 1 : 0.54;
      line(c, w * 0.8, 0, bite, y, ink, 2);
      cast.fox(c, bite - r * 0.65, y, r * 0.5, 0.5, lit);
    }
    c.restore();
  }
  if (!scene.plan && s.apprentices && scene.pupils) {
    for (const [i, key] of ['wicks', 'cloth', 'seats'].entries()) {
      const n = s.places[key];
      for (let j = 0; j < n; j++) {
        const x = w * (0.18 + i * 0.32) + (j - (n - 1) / 2) * Math.min(r * 0.61, (w * 0.2) / n);
        pupil(c, x, deck - r * 0.55, r * 0.46);
      }
    }
  }
  if(!set && frame.hud) {
    frame.drapes??=surface(w*frame.hud,h*frame.hud,b=>{
      b.scale(frame.hud,frame.hud);wings(b,w,h,lit);
    });
    c.drawImage(frame.drapes,0,0,w,h);
  }else if(!set)wings(c,w,h,lit);
  if(scene.preview){
    c.save();c.lineWidth=2.5;c.strokeStyle='#ffd56a';
    c.beginPath();c.ellipse(nell,deck-1.65*r,r*1.25,r*1.89,0,0,Math.PI*2);c.stroke();
    if(scene.preview==='cloth') c.strokeRect(mid-rw/2,top,rw,height);
    else {c.beginPath();c.ellipse(scene.preview==='seats'?.86*w:lamp,deck-r,r*1.46,r*1.55,0,0,Math.PI*2);c.stroke();}
    c.restore();
  }
  if (moment === 'answer') answer(c, w, h, r, age, still);
  if (scene.bow!=null || moment==='encore') {
    const beat=scene.bow!=null ? scene.bow/60 : age;
    const close=still ? .17 : .5*clamp(Math.min(beat*3,(1.22-beat)*2));
    for (const side of [-1,1]) {
      c.save(); c.translate(side===1?w:0,0); c.scale(-side,1);
      c.fillStyle='#6d192b'; c.fillRect(0,0,w*close,h);
      for(let i=1;i<7;i++) line(c,i*w*close/7,0,i*w*close/7,h,'#4d0e2580',w*close/14);
      line(c,w*close,0,w*close,h,gold,3);
      c.restore();
    }
    curtainCall(c,w,h,r,Math.max(0,beat-.26),still,lit);
  }
  if (moment === 'away')
    for (let i = 0; i < 17; i++) {
      const u = (i * 0.071 + age * (still ? 0 : 0.46)) % 1;
      star(c, w * (0.2 + u * 0.6), deck - Math.sin(Math.PI * u) * h * 0.3, 3 + (i % 5), gold);
    }
  if (drag) pupil(c, drag.x, drag.y - 22, 15);
}
