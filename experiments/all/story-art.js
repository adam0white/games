// Pictures for the story games whose play is mostly words (previews/NOTES.md, 2026-12-15). They are drawn, not play, in
// the games' own paper, ink and red. recipes-story.mjs opens this file in a blank page and films it; the site does not
// load it. storyArt(canvas, name, t) draws one moment of a loop, t from 0 to 1, in a space 640 wide and 800 high. On a
// phone the Trailer shows a strip of the picture about 415 high, and the name covers its last 115, so each idea sits
// between about y 130 and y 450.
(() => {
  const PAPER = '#f3ecdd', PAPER2 = '#e4d8c0', INK = '#23201b', SOFT = '#8b8172', RED = '#c2412d', SKY = '#3d5a73', AMBER = '#eeb04e';
  const TAU = Math.PI * 2, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  let c;
  const fill = (color, pts) => { c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
  // An ink line with a hand's wobble, the same on every frame.
  function ink(pts, { w = 5, color = INK, key = 1, amp = 1.6 } = {}) {
    c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath();
    pts.forEach((p, i) => {
      if (!i) { c.moveTo(p[0], p[1]); return; }
      const a = pts[i - 1], n = Math.max(1, Math.round(Math.hypot(p[0] - a[0], p[1] - a[1]) / 34));
      for (let j = 1; j <= n; j++) { const k = j / n, e = j === n ? 0 : amp; c.lineTo(lerp(a[0], p[0], k) + (rnd(key * 31 + i * 7 + j) - .5) * 2 * e, lerp(a[1], p[1], k) + (rnd(key * 57 + i * 11 + j) - .5) * 2 * e); }
    });
    c.stroke();
  }
  const box = (x, y, w, h, color, o) => { const p = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; if (color) fill(color, p); if (o !== null) ink([...p, p[0]], o); };
  function hatch(x, y, w, h, color, gap = 11, lw = 1.6) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = color; c.lineWidth = lw; c.beginPath();
    for (let i = -h; i < w; i += gap) { c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); } c.stroke(); c.restore();
  }
  function glow(x, y, r, color, a = 1) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, color + '00'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; }
  const dot = (x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };

  // A person in silhouette with a paper edge. (x, y): between the feet. h: height. look: 1 faces right, -1 left.
  // arms: each [elbow dx, dy, hand dx, dy] from the shoulder, as parts of h. step: the walk, -1 to 1. Returns the hands.
  function person(x, y, h, { look = 1, lean = 0, arms = [[-.08, .16, -.06, .32], [.08, .16, .08, .32]], step = .25, color = INK, edge = PAPER, hair, hat, skirt, pack, folded } = {}) {
    const u = h, hip = [x - lean * u * .2, y - u * .46], neck = [x + lean * u * .5, hip[1] - u * .33], head = [neck[0] + look * u * .02 + lean * u * .12, neck[1] - u * .12];
    const feet = [[x + step * u * .2, y], [x - step * u * .2, y]];
    const knees = feet.map(f => [(f[0] + hip[0]) / 2 + look * u * .035, (f[1] + hip[1]) / 2]);
    const sh = [neck[0], neck[1] + u * .05], hands = arms.map(a => [sh[0] + a[2] * u * look, sh[1] + a[3] * u]);
    const pass = (extra, col) => {
      c.strokeStyle = c.fillStyle = col; c.lineCap = c.lineJoin = 'round';
      const limb = (pts, w) => { c.lineWidth = w * u + extra; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); };
      feet.forEach((f, i) => limb([hip, knees[i], f, [f[0] + look * u * .05, f[1]]], .075));
      limb([[neck[0], neck[1] + u * .06], hip], .17);
      if (skirt) { c.beginPath(); c.moveTo(neck[0] - u * .08, neck[1] + u * .1); c.lineTo(neck[0] + u * .08, neck[1] + u * .1); c.lineTo(hip[0] + u * .16, y - u * .16); c.lineTo(hip[0] - u * .16, y - u * .16); c.closePath(); c.fill(); if (extra) { c.lineWidth = extra; c.stroke(); } }
      if (pack) { c.beginPath(); c.roundRect(sh[0] - look * u * .24 - (look > 0 ? 0 : u * .16), sh[1] - u * .03, u * .16, u * .27, u * .05); c.fill(); if (extra) { c.lineWidth = extra; c.stroke(); } }
      limb([neck, head], .07);
      arms.forEach((a, i) => limb([sh, [sh[0] + a[0] * u * look, sh[1] + a[1] * u], hands[i]], .06));
      c.beginPath(); c.arc(head[0], head[1], u * .088 + extra / 2, 0, TAU); c.fill();
      if (hair) { c.beginPath(); c.arc(head[0] - look * u * .075, head[1] - u * .06, u * .05 + extra / 2, 0, TAU); c.fill(); }
      if (hat === 'cap') { c.lineWidth = u * .05 + extra; c.beginPath(); c.moveTo(head[0] - u * .07, head[1] - u * .06); c.lineTo(head[0] + look * u * .16, head[1] - u * .05); c.stroke(); }
    };
    if (edge) pass(h * .035 + 3, edge);
    pass(0, color);
    // Folded arms lie across the body, so they need their own edge to show.
    if (folded) for (const [w, col] of [[.085, edge], [.055, color]]) { c.strokeStyle = col; c.lineWidth = w * u; c.beginPath(); for (const a of arms) { c.moveTo(sh[0] + a[0] * u * look, sh[1] + a[1] * u); c.lineTo(sh[0] + a[2] * u * look, sh[1] + a[3] * u); } c.stroke(); }
    if (hat === 'cook') { const [a, b] = head; for (const [e, col] of [[h * .03 + 2, INK], [0, '#fffaf0']]) { c.fillStyle = c.strokeStyle = col; c.lineWidth = e; c.beginPath(); c.roundRect(a - u * .08, b - u * .17, u * .16, u * .12, 3); c.roundRect(a - u * .115, b - u * .25, u * .23, u * .11, u * .05); c.fill(); if (e) c.stroke(); } }
    return { head, hands, hip, sh };
  }
  const ARM = { up: [.12, .06, .2, -.12], crossed: [[-.1, .2, .12, .13], [.12, .2, -.09, .14]], hold: [.1, .16, .26, .12], down: [.03, .17, .05, .33], hip: [-.14, .12, -.03, .24] };
  const paper = (top = PAPER, low = PAPER2) => { const g = c.createLinearGradient(0, 0, 0, 800); g.addColorStop(0, top); g.addColorStop(1, low); c.fillStyle = g; c.fillRect(0, 0, 640, 800); };
  const steam = (x, y, t, key, color = SOFT, h = 80) => { for (let i = 0; i < 2; i++) { const pts = []; for (let k = 0; k <= 12; k++) pts.push([x + i * 22 - 11 + Math.sin(k * .8 + t * TAU * 2 + key + i) * (3 + k * .7), y - k * h / 12]); c.globalAlpha = .75; ink(pts, { w: 3.5, color, amp: 0 }); c.globalAlpha = 1; } };
  const loaf = (x, y, r = 1) => { c.save(); c.translate(x, y); c.rotate(-.9); c.fillStyle = AMBER; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.roundRect(-30 * r, -9 * r, 60 * r, 18 * r, 9 * r); c.fill(); c.stroke(); c.beginPath(); for (const k of [-14, 0, 14]) { c.moveTo((k - 3) * r, 5 * r); c.lineTo((k + 3) * r, -5 * r); } c.stroke(); c.restore(); };

  // ---------- The Stairwell: the building cut open, as on the game's own map, and the caretaker taking bread upstairs.
  function building(t) {
    paper('#ded7cb', '#cfc4b0');
    const L = 70, R = 606, F = [664, 520, 376, 232, 88];
    box(L, F[4], R - L, 720 - F[4], PAPER, { w: 8, key: 3 });
    // Where he is, in floors: from the first to the third, with a stop at the door of the second, where the loop starts
    // (so the still has him in the middle of the picture). A door opens as he reaches it.
    const u = (t + .46) % 1, at = u < .42 ? 1 + ease(u / .42) : u < .5 ? 2 : u < .92 ? 2 + ease((u - .5) / .42) : 3;
    for (let f = 0; f < 4; f++) {
      const y = F[f], top = F[f + 1], open = clamp(1 - Math.abs(at - f) * 5, 0, 1);
      fill('#f7dfae', [[296, top], [R, top], [R, y], [296, y]]);
      ink([[L, y], [R, y]], { w: 7, key: f + 5 });
      ink([[296, top], [296, top + 30]], { w: 6, key: f }); // the wall above the door
      // The stairs to the next floor.
      if (f < 3) { const pts = []; for (let i = 0; i <= 8; i++) { const x = f % 2 ? 232 - i * 15 : 112 + i * 15, yy = y - i * 18; pts.push([x, yy], [x, yy - 18]); } pts.pop(); ink(pts, { w: 5, key: 20 + f, amp: .6 }); }
      box(290, top + 30, 12, y - top - 30, open > .5 ? AMBER : RED, { w: 4, key: f + 40, amp: .6 });
    }
    // The people in the flats.
    person(400, F[0], 104, { look: -1, skirt: true, hair: true, arms: [ARM.hip, ARM.down] }); box(470, F[0] - 46, 84, 46, '#b8604a', { w: 4, key: 60 });
    person(350, F[1], 106, { look: -1, arms: [ARM.up, ARM.down], lean: .05 }); person(470, F[1], 100, { look: -1, skirt: true, hair: true, arms: [ARM.hold, ARM.down] });
    ink([[540, F[1] - 92], [540, F[1]]], { w: 4, key: 70 }); fill(AMBER, [[522, F[1] - 92], [558, F[1] - 92], [550, F[1] - 122], [530, F[1] - 122]]);
    person(372, F[2], 98, { look: -1, skirt: true, hair: true, lean: .08, arms: [ARM.hold, ARM.hip] }); box(480, F[2] - 60, 70, 8, INK, { w: 3, key: 62 }); ink([[490, F[2] - 54], [490, F[2]], [490, F[2] - 54], [540, F[2] - 54], [540, F[2]]], { w: 4, key: 63 }); steam(514, F[2] - 84, t, 2, SOFT, 34); box(503, F[2] - 80, 20, 18, RED, { w: 3, key: 64 });
    person(440, F[3], 104, { look: 1, arms: [ARM.up, ARM.down] }); ink([[540, F[3] - 110], [540, F[3] - 60], [500, F[3] - 60], [500, F[3] - 110], [540, F[3] - 110]], { w: 4, key: 66 }); 
    // The caretaker on the stairs, one floor and then the next.
    const f = Math.min(2, Math.floor(at)), k = at - f, going = k > .01 && k < .99;
    // Each floor: from the door to the foot of the stairs, up them, and along to the next door.
    const [foot, head] = f % 2 ? [232, 112] : [112, 232];
    const x = k < .18 ? lerp(250, foot, k / .18) : k < .82 ? lerp(foot, head, (k - .18) / .64) : lerp(head, 250, (k - .82) / .18);
    const y = F[f] - 144 * clamp((k - .18) / .64, 0, 1), look = !going || k > .82 ? 1 : k < .18 ? -1 : Math.sign(head - foot);
    const p = person(x, y, 118, { look, step: going ? Math.sin(at * 26) : .3, lean: .12, arms: [[.1, .14, .2, .05], ARM.down], color: RED, hat: 'cap' });
    loaf(p.hands[0][0], p.hands[0][1] - 10, .95);
    fill('#b9ac95', [[0, 724], [640, 724], [640, 800], [0, 800]]); ink([[0, 722], [640, 722]], { w: 7, key: 90 });
    fill(INK, [[46, 92], [630, 92], [596, 56], [80, 56]]);
  }
  // Close up: a landing, the caretaker at one door, and a neighbour with an ear to the next.
  function landing(t) {
    paper('#e9dfcb', '#d2c5ad');
    fill('#f7dfae', [[386, 0], [640, 0], [640, 560], [386, 560]]);
    ink([[0, 560], [640, 560]], { w: 9, key: 2 });
    box(372, 0, 20, 560, PAPER2, { w: 6, key: 4 });
    const pts = []; for (let i = 0; i < 9; i++) pts.push([-20 + i * 24, 560 - i * 32], [-20 + i * 24, 528 - i * 32]); ink(pts, { w: 6, key: 6 });
    const knock = Math.abs(Math.sin(t * TAU * 3)) * (t < .4 ? 1 : 0);
    const p = person(290, 560, 330, { look: 1, color: RED, hat: 'cap', lean: .05, arms: [[.1, .02, .18 + knock * .03, -.08], [.03, .17, -.04, .3]], step: .4 });
    loaf(p.hands[1][0] - 6, p.hands[1][1] + 4, 2);
    person(468, 560, 300, { look: -1, skirt: true, hair: true, lean: .18 + Math.sin(t * TAU) * .02, arms: [[.1, .02, .2, -.1], ARM.hip] });
    fill('#b9ac95', [[0, 566], [640, 566], [640, 800], [0, 800]]);
  }

  // ---------- The Pass: the counter between the kitchen and the room.
  const ticket = (x, y, w, h, t, key, late) => { c.save(); c.translate(x, y); c.rotate(Math.sin(t * TAU + key) * .035); box(-w / 2, 0, w, h, late ? '#f6cdbb' : '#fffaf0', { w: 4, key, amp: .8 }); for (let i = 0; i < 4; i++) ink([[-w / 2 + 13, 26 + i * 19], [w / 2 - (i % 2 ? 30 : 13), 26 + i * 19]], { w: 4, color: late && !i ? RED : SOFT, key: key + i, amp: .6 }); c.restore(); };
  function plate(x, y, r, kind) {
    c.lineWidth = 4; c.strokeStyle = INK; c.fillStyle = '#fffaf0'; c.beginPath(); c.ellipse(x, y, r, r * .24, 0, 0, TAU); c.fill(); c.stroke();
    const k = r / 70;
    if (kind === 0) { c.strokeStyle = INK; c.lineWidth = 3; for (const [dx, col] of [[-30, '#8f4a2b'], [0, '#a85631'], [30, '#8f4a2b']]) { c.fillStyle = col; c.beginPath(); c.roundRect(x + (dx - 17) * k, y - 24 * k, 34 * k, 22 * k, 9 * k); c.fill(); c.stroke(); } ink([[x - 56 * k, y - 13 * k], [x + 56 * k, y - 13 * k]], { w: 4 * k, amp: 0 }); }
    if (kind === 1) { for (const [dx, dy, col] of [[-26, -10, '#5d7a3f'], [0, -18, RED], [24, -10, '#78954f'], [4, -7, AMBER]]) { dot(x + dx * k, y + dy * k, 18 * k, INK); dot(x + dx * k, y + dy * k, 15 * k, col); } }
    if (kind === 2) { c.fillStyle = AMBER; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.ellipse(x, y - 8 * k, 48 * k, 15 * k, 0, 0, TAU); c.fill(); c.stroke(); for (const d of [-22, 0, 22]) dot(x + d * k, y - 9 * k, 5 * k, '#a85631'); }
  }
  const flame = (x, y, h, t, key) => { for (const [s, col] of [[1, RED], [.55, AMBER]]) { const q = h * s * (1 + .16 * Math.sin(t * TAU * 5 + key)), sway = Math.sin(t * TAU * 3 + key) * 7 * s; c.fillStyle = col; c.beginPath(); c.moveTo(x - 17 * s, y); c.quadraticCurveTo(x - 24 * s, y - q * .5, x + sway, y - q); c.quadraticCurveTo(x + 24 * s, y - q * .5, x + 17 * s, y); c.fill(); } };
  const lamp = (x, y, r) => { ink([[x, -10], [x, y]], { w: 5, key: 9 }); const g = c.createLinearGradient(0, y, 0, y + 300); g.addColorStop(0, '#f6c766aa'); g.addColorStop(1, '#f6c76600'); fill(g, [[x - r, y + 34], [x + r, y + 34], [x + r * 2.3, y + 300], [x - r * 2.3, y + 300]]); fill(RED, [[x - r * .4, y], [x + r * .4, y], [x + r, y + 36], [x - r, y + 36]]); ink([[x - r * .4, y], [x + r * .4, y], [x + r, y + 36], [x - r, y + 36], [x - r * .4, y]], { w: 4, key: 12 }); };
  function pass(t) {
    paper('#eadfc9', '#d8cbb2');
    // The wall of tiles, the rail of orders, the fire.
    c.strokeStyle = '#d3c5aa'; c.lineWidth = 2; c.beginPath(); for (let y = 150; y < 470; y += 40) { c.moveTo(0, y); c.lineTo(640, y); } for (let x = 20; x < 640; x += 52) { c.moveTo(x, 150); c.lineTo(x, 470); } c.stroke();
    ink([[0, 132], [640, 132]], { w: 9, key: 1 });
    [[70, 0], [172, 1], [274, 0], [376, 0]].forEach(([x, late], i) => ticket(x, 130, 82, 108, t, i * 2 + 3, late));
    const drop = ease((t - .55) / .12) - ease((t - .96) / .04); if (drop > .01) { c.globalAlpha = clamp(drop * 2, 0, 1); ticket(478, 130 - (1 - drop) * 60, 82, 108, t, 14, true); c.globalAlpha = 1; }
    box(440, 408, 180, 110, INK, { w: 5, key: 33 }); for (let i = 0; i < 5; i++) flame(466 + i * 32, 410, 50 + rnd(i) * 22, t, i * 1.7); ink([[436, 406], [626, 406]], { w: 8, key: 35 });
    // One cook at the fire, one with folded arms: either may say no.
    const toss = Math.sin(t * TAU * 2) * .02;
    const a = person(380, 620, 350, { look: 1, hat: 'cook', lean: .05, arms: [[.1, .15, .27, .13 + toss], ARM.down] }); ink([a.hands[0], [a.hands[0][0] + 74, a.hands[0][1] + 6]], { w: 10, key: 41, amp: 0 });
    const no = t > .62 && t < .9 ? Math.sin((t - .62) / .28 * TAU * 2) : 0;
    person(170 + no * 2, 620, 362, { look: no < -.3 ? -1 : 1, hat: 'cook', arms: ARM.crossed, folded: true });
    // The counter.
    box(-10, 512, 660, 34, '#b98a56', { w: 7, key: 50 }); fill('#8d6238', [[0, 550], [640, 550], [640, 800], [0, 800]]); for (let x = 60; x < 640; x += 110) ink([[x, 552], [x, 800]], { w: 4, key: x, color: '#6e4b29' });
    plate(120, 500, 72, 1); plate(318, 500, 72, 0); steam(318, 462, t, 1, '#fffaf0', 90); plate(520, 500, 72, 2); steam(520, 470, t, 3, '#fffaf0', 60);
  }
  // Close up: two heat lamps, the orders, and a cook's hands setting a plate down.
  function hatchway(t) {
    paper('#4a3a30', '#2f251f');
    glow(320, 380, 420, '#e8a24c', .5);
    ink([[0, 60], [640, 60]], { w: 10, key: 1, color: '#c9b899' });
    [[90, 1], [208, 0], [326, 0], [444, 1], [562, 0]].forEach(([x, late], i) => ticket(x, 58, 92, 116, t, i * 2 + 3, late));
    lamp(190, 196, 60); lamp(450, 196, 60);
    const k = ease(t / .3) - ease((t - .85) / .15), y = lerp(400, 474, k);
    c.strokeStyle = '#fffaf0'; c.lineCap = 'round'; for (const s of [-1, 1]) { c.lineWidth = 62; c.strokeStyle = INK; c.beginPath(); c.moveTo(320 + s * 190, 230); c.lineTo(320 + s * 128, y - 14); c.stroke(); c.lineWidth = 52; c.strokeStyle = '#fffaf0'; c.beginPath(); c.moveTo(320 + s * 190, 230); c.lineTo(320 + s * 140, y - 46); c.stroke(); dot(320 + s * 122, y - 8, 25, INK); }
    plate(320, y, 130, 0); steam(320, y - 60, t, 1, '#f3ecdd', 110);
    box(-10, 500, 660, 36, '#b98a56', { w: 7, key: 50 }); fill('#6e4b29', [[0, 540], [640, 540], [640, 800], [0, 800]]);
  }

  // ---------- Glance: the dam at night. Lightning is the only moment the true level is seen.
  function rain(t, color, a, n = 80) { c.strokeStyle = color; c.globalAlpha = a; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < n; i++) { const y = (rnd(i + 9) + t * (3 + Math.floor(rnd(i) * 3))) % 1 * 860 - 30, x = rnd(i * 3 + 1) * 720 - y * .16 + 40; c.moveTo(x, y); c.lineTo(x - 6, y + 34); } c.stroke(); c.globalAlpha = 1; }
  function dam(t) {
    const bright = .8 * ease((t - .72) / .05) * (1 - ease((t - .8) / .17)), flash = bright < .1 ? 0 : bright; // one soft flash in five seconds, never a flicker; it ends with the loop, so the encoder's traces of it go with the first frame
    const night = (a, b) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], flash))).join(',')})`; };
    paper(night('#16202d', '#dfe6ea'), night('#2b4053', '#b8c8d2'));
    fill(night('#111925', '#93a5b1'), [[0, 250], [90, 170], [190, 235], [330, 130], [450, 220], [560, 160], [640, 215], [640, 800], [0, 800]]);
    if (flash > .5) ink([[500, -10], [462, 70], [496, 84], [440, 178], [470, 188], [432, 262]], { w: 9, color: '#fffbe6', key: 3, amp: 4 });
    // The water, almost at the top.
    const wl = 306, wave = []; for (let x = -10; x <= 330; x += 14) wave.push([x, wl + Math.sin(x * .05 + t * TAU * 2) * 5]);
    fill(night('#35597a', '#5f8fb3'), [...wave, [330, 800], [-10, 800]]); ink(wave, { w: 6, color: '#cfe0ea', amp: 0 });
    for (let i = 1; i < 9; i++) ink([[10 + (i % 3) * 40, wl + i * 44], [150 + (i % 4) * 34, wl + i * 44]], { w: 3, color: night('#54799a', '#86aecb'), key: i });
    // The wall in section, its gauge, the path over the top.
    const wall = [[306, 270], [384, 270], [500, 800], [306, 800]]; fill(PAPER, wall); c.save(); c.beginPath(); wall.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.clip(); hatch(306, 270, 200, 530, '#c8bb9f', 15, 2.5); c.restore(); ink([...wall, wall[0]], { w: 7, key: 8 });
    for (let i = 0; i < 9; i++) ink([[308, 288 + i * 30], [i % 2 ? 324 : 338, 288 + i * 30]], { w: 5, color: i < 2 ? RED : INK, key: i, amp: 0 });
    // The town below.
    [[470, 560, 60], [536, 530, 52], [592, 566, 60]].forEach(([x, y, w], i) => { box(x, y, w, 250, night('#1b2735', '#5c6f7c'), { w: 4, key: i + 70, color: '#0d131b' }); fill('#0d131b', [[x - 8, y], [x + w + 8, y], [x + w / 2, y - 36]]); fill(AMBER, [[x + 16, y + 18], [x + 36, y + 18], [x + 36, y + 42], [x + 16, y + 42]]); });
    // The keeper with his lamp, leaning over to read it.
    const sway = Math.sin(t * TAU) * .02, edge = flash > .5 ? null : '#f0cf8a';
    glow(322, 214, 190, '#f2b553', .75 * (1 - flash * .7));
    const p = person(352, 268, 138, { look: -1, lean: .16 + sway, hat: 'cap', edge, arms: [[.14, .08, .27, .1], ARM.down] });
    box(p.hands[0][0] - 10, p.hands[0][1], 20, 27, '#ffe9ae', { w: 4, key: 80, amp: 0 });
    rain(t, night('#8fa9bd', '#5d7686'), .6);
  }
  // At the desk: the dial, and the telephone that brings the report.
  function desk(t) {
    paper('#22303f', '#18222d');
    box(40, 60, 560, 330, '#2f4a61', { w: 12, key: 1, color: '#0f161d' }); c.save(); c.beginPath(); c.rect(46, 66, 548, 318); c.clip(); fill('#192836', [[40, 330], [180, 200], [300, 300], [430, 170], [600, 320], [600, 400], [40, 400]]); rain(t, '#a9c1d2', .6); c.restore(); ink([[320, 64], [320, 386]], { w: 9, key: 4, color: '#0f161d' });
    dot(205, 330, 152, INK); dot(205, 330, 141, PAPER);
    for (let i = 0; i <= 10; i++) { const a = Math.PI * (.85 + i * .13); ink([[205 + Math.cos(a) * 128, 330 + Math.sin(a) * 128], [205 + Math.cos(a) * (i % 5 ? 112 : 100), 330 + Math.sin(a) * (i % 5 ? 112 : 100)]], { w: 6, amp: 0, color: i > 7 ? RED : INK }); }
    const a = Math.PI * (.85 + 8.4 * .13 + Math.sin(t * TAU) * .05 + Math.sin(t * TAU * 5) * .012); ink([[205, 330], [205 + Math.cos(a) * 112, 330 + Math.sin(a) * 112]], { w: 10, color: RED, amp: 0 }); dot(205, 330, 14, INK);
    const ring = t > .3 && t < .7 ? Math.sin(t * TAU * 22) * 4 : 0;
    fill(RED, [[410, 478], [566, 478], [540, 392], [436, 392]]); ink([[410, 478], [566, 478], [540, 392], [436, 392], [410, 478]], { w: 6, key: 20 }); dot(488, 438, 29, PAPER); dot(488, 438, 12, INK);
    c.save(); c.translate(488 + ring, 372 + ring / 2); c.strokeStyle = INK; c.lineCap = 'round'; c.lineWidth = 30; c.beginPath(); c.moveTo(-70, 8); c.quadraticCurveTo(0, -26, 70, 8); c.stroke(); c.restore();
    fill('#7a5433', [[0, 480], [640, 480], [640, 800], [0, 800]]); ink([[0, 480], [640, 480]], { w: 8, key: 30 });
  }

  // ---------- The Rope: five people and the one who leads, on one line.
  const sag = (a, b, d, w = 6) => { const pts = []; for (let i = 0; i <= 14; i++) { const k = i / 14; pts.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k) + Math.sin(k * Math.PI) * d]); } ink(pts, { w: w + 5, color: PAPER, amp: 0 }); ink(pts, { w, color: RED, amp: 0 }); };
  const snow = (t, n = 46) => { for (let i = 0; i < n; i++) { const s = 1 + Math.floor(rnd(i) * 2); dot(((rnd(i + 50) + t * s) % 1) * 700 - 30, ((rnd(i + 90) + t * s * .5) % 1) * 820 - 10, 2.5 + rnd(i + 7) * 3, '#fffdf6'); } };
  const peak = (x, y, w, h, color, snowy) => { fill(color, [[x - w, y], [x - w * .42, y - h * .5], [x - w * .24, y - h * .56], [x, y - h], [x + w * .2, y - h * .62], [x + w * .5, y - h * .45], [x + w, y]]); if (snowy) fill('#fbf7ec', [[x - w * .17, y - h * .7], [x, y - h], [x + w * .155, y - h * .7], [x + w * .05, y - h * .74], [x - w * .04, y - h * .66]]); };
  function ridge(t) {
    paper('#6f8ea6', '#e7dcc6');
    peak(470, 560, 420, 500, '#a9bac4', true); peak(120, 560, 300, 330, '#93a8b5', true);
    // The slope, climbing to the right. It slides under them, so they climb without leaving the picture.
    const line = x => 505 - x * .43 + Math.sin(x * .021) * 13;
    const top = []; for (let x = -20; x <= 660; x += 20) top.push([x, line(x)]);
    fill('#fbf7ec', [...top, [660, 800], [-20, 800]]); ink(top, { w: 8, key: 4 });
    c.save(); c.beginPath(); [...top, [660, 800], [-20, 800]].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.clip();
    for (let i = 0; i < 22; i++) { const x = ((rnd(i + 3) - t * 1) % 1 + 1) % 1 * 800 - 80, y = line(x) + 38 + rnd(i + 20) * 300, l = 24 + rnd(i) * 46; ink([[x, y], [x + l, y - l * .42], [x + l * 1.2, y - l * .15]], { w: 4, color: '#b4aa98', key: i, amp: .5 }); } c.restore();
    const slow = t > .45 && t < .85 ? ease((t - .45) / .12) * (1 - ease((t - .73) / .12)) : 0;
    const xs = [76 - slow * 24, 172, 268, 364, 460, 560], who = xs.map((x, i) => {
      const s = i === 0 && slow > .4, walk = s ? .25 : Math.sin(t * TAU * 4 + i * 1.9);
      return person(x, line(x) + 3, i === 5 ? 148 : 128 + (i % 2) * 8, { look: i === 5 && slow > .4 ? -1 : 1, lean: s ? -.12 : .22, step: walk, pack: true, color: i === 5 ? RED : INK, edge: '#fbf7ec', arms: i === 5 && slow > .4 ? [[.12, .02, .24, -.12], ARM.down] : [[.1, .12, .2, .1], [-.04, .15, .05, .26]], hair: i === 2 });
    });
    for (let i = 0; i < 5; i++) sag(who[i].hip, who[i + 1].hip, i === 0 ? 24 - slow * 24 : 20, 6);
    snow(t);
  }
  // Closer: the leader braced on a ledge, and one person hanging below on the rope.
  function hold(t) {
    paper('#6f8ea6', '#dcd3c0'); peak(440, 620, 420, 440, '#a3b5c0', true);
    const cliff = [[-20, 262], [268, 262], [284, 330], [256, 420], [292, 520], [262, 640], [290, 800], [-20, 800]]; fill('#e4d8c0', cliff); ink(cliff.slice(0, 7), { w: 9, key: 3 }); hatch(0, 290, 240, 510, '#c3b69d', 22, 3); fill('#fbf7ec', [[-20, 262], [268, 262], [276, 286], [180, 280], [90, 292], [-20, 280]]);
    const s = Math.sin(t * TAU) * 14, pull = Math.sin(t * TAU * 2) * .02;
    const a = person(206, 262, 190, { look: 1, lean: -.42 + pull, step: 1.2, color: RED, pack: true, arms: [[.14, .1, .3, .12], [.1, .14, .24, .16]] }); person(70, 262, 176, { look: 1, lean: -.3 + pull, step: 1, pack: true, arms: [[.14, .1, .3, .12], [.1, .14, .24, .16]] });
    const b = [430 + s, 420]; sag([100, 184], a.hands[0], 0, 7); sag(a.hands[0], [300, 250], 0, 7); sag([300, 250], b, 0, 7);
    person(430 + s * 1.2, 560, 190, { look: -1, lean: .05, step: .7, pack: true, edge: '#fbf7ec', arms: [[.05, -.1, .0, -.27], [.08, -.06, .02, -.2]] });
    snow(t);
  }

  const ART = { stairwell: building, stairwellB: landing, pass, passB: hatchway, glance: dam, glanceB: desk, rope: ridge, ropeB: hold };
  window.storyArt = (canvas, name, t) => { c = canvas.getContext('2d'); const k = canvas.width / 640; c.setTransform(k, 0, 0, k, 0, 0); ART[name](t); };
})();
