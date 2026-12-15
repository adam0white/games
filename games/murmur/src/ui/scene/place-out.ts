/** The bus home, Aylin's kitchen and the bowling alley. */
import type { FigureSpec, Kit, PlaceOut } from './kit.ts';
import { FLOOR } from './kit.ts';
import { FG, motes } from './place-flat.ts';
import type { Resolved } from './render.ts';

const FG_OUT = {
  seat: '<path class="fg" d="M-30,300V140c0,-14 10,-24 24,-24h30c12,0 20,10 20,22V300z"/>',
  seatR: '<path class="fg" d="M30,300V140c0,-14 -10,-24 -24,-24h-30c-12,0 -20,10 -20,22V300z"/>',
  pans: '<path class="fg" d="M-70,0v40a14,14 0 1 0 4,0v-40zM-34,0v26a11,11 0 1 0 4,0v-26z"/>',
  balls:
    '<path class="fg" d="M-20,300V236H70V300z"/><circle class="fg" cx="6" cy="216" r="22"/><circle class="fg" cx="50" cy="218" r="20"/>',
};

export function drawBus(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const L = k.light;
  const dark = 1 - L.daylight;
  // outside: sky, then the city going by
  const back = k.sky(0, 36, 1600, 150);
  k.wash(800, 110, 760, 60, L.skyLow, 0.25 + 0.25 * dark);
  const clip = k.next('glass');
  let holes = '';
  let frames = '';
  for (let x = 30; x < 1600; x += 224) {
    holes += `M${x + 12},50h178a10,10 0 0 1 10,10v100a10,10 0 0 1 -10,10h-178a10,10 0 0 1 -10,-10v-100a10,10 0 0 1 10,-10z`;
    frames += k.path(`M${x + 30},56L${x + 62},164M${x + 44},56L${x + 70},140`, 'ln faint');
  }
  const posts =
    [120, 520, 930, 1330]
      .map((x) => `<path class="city" d="M${x},186V96h4V186zM${x - 14},96h18v4h-18z"/>`)
      .join('') +
    [300, 700, 1150, 1500]
      .map(
        (x) =>
          `<path class="city" d="M${x},186v-30c-14,-4 -18,-20 -8,-30c-2,-14 16,-20 22,-8c12,-4 20,10 12,20c6,10 0,20 -12,18v30z"/>`,
      )
      .join('');
  const liveA =
    `<clipPath id="${clip}"><path d="${holes}"/></clipPath><g clip-path="url(#${clip})">` +
    `<g class="scroll-far">${k.skyline(0, 1600, 172, 11, 1.25)}${k.skyline(1600, 1600, 172, 11, 1.25)}</g>` +
    `<g class="scroll-near">${posts}<g transform="translate(1600,0)">${posts}</g></g>` +
    (p.rain ? rain() : '') +
    '</g>';
  k.spot('day', 800, 110, 860, 120, '#ffffff', 0.95, 0.5);
  k.spot('day', 800, 262, 760, 34, '#fff3d6', 0.6);
  k.spot('on', 800, 110, 820, 90, L.skyLow, 0.5 * dark);

  // the bus body with its windows cut out
  let mid =
    k.path(
      `M0,0H1600V${FLOOR}H0z${holes}`,
      'wl busbody',
      ` fill-rule="evenodd"${k.ink ? '' : ` fill="url(#${k.id('wall')})"`}`,
    ) +
    k.rect(0, FLOOR, 1600, 50, 'fl') +
    k.line(0, FLOOR, 1600, FLOOR, 'ln skirting');
  mid +=
    frames +
    k.line(0, 180, 1600, 180, 'ln') +
    k.rect(0, 26, 1600, 5, 'gl strip') +
    k.line(0, 38, 1600, 38, 'ln thick rail');
  for (let x = 200; x < 1600; x += 400) k.spot('lamp', x, 110, 260, 150, '#ffe2b0', 0.55);
  // seats, facing right
  const seat = (x: number, cls = 'o3') =>
    k.rect(x, 168, 13, 68, cls, 6) +
    k.rect(x, 212, 50, 13, cls, 6) +
    k.rect(x + 10, 225, 30, 25, 'dk') +
    k.path(`M${x - 2},176c-8,-2 -8,-14 2,-14`, 'ln thick grab');
  const seats = [80, 200, 420, 540, 660, 880, 1000, 1220, 1340, 1460];
  for (const x of seats) mid += seat(x, 'o2');
  if (p.crowd)
    mid +=
      k.bystander(224, 214, 1, 1) +
      k.bystander(564, 214, 0.98, 1) +
      k.bystander(1024, 214, 1.04, 1) +
      k.bystander(1364, 214, 0.96, 1) +
      k.bystander(1244, 214, 1, 1);
  mid += seat(758);
  let liveB = motes(k, 800);
  for (let x = 110; x < 1600; x += 124)
    liveB += `<g transform="translate(${x},38)"><g class="strap" style="animation-delay:${-(x % 7) * 0.3}s"><path class="ln thick" d="M0,0V16"/><path class="ay" d="M-6,16h12l-2,12h-8z"/></g></g>`;
  // poles in front of everyone
  const front =
    k.rect(690, 38, 5, 212, 'ay pole', 2) +
    k.rect(1090, 38, 5, 212, 'ay pole', 2) +
    k.rect(290, 38, 5, 212, 'ay pole', 2) +
    k.rect(1490, 38, 5, 212, 'ay pole', 2);

  const figures: FigureSpec[] = [];
  if (p.standing) {
    figures.push({
      who: 'dilan',
      x: 730,
      mood: s.mood,
      hold: p.phoneLit ? 'phone-lit' : 'phone',
      pose: { sF: 44, eF: 100, sB: 158, eB: 14, head: 14 },
    });
    if (p.phoneLit) k.spot('on', 756, 140, 56, 54, '#bcd4ff', 0.8);
  } else {
    figures.push({
      who: 'dilan',
      x: 790,
      stance: 'sit',
      seat: 36,
      mood: s.mood,
      hold: p.phoneLit ? 'phone-lit' : 'phone',
      loop: 'scroll',
      pose: { sF: 36, eF: 86, head: 16 },
    });
    if (p.phoneLit) k.spot('on', 824, 166, 56, 50, '#bcd4ff', 0.8);
  }

  return {
    palette: { wallTop: '#3f5964', wallLow: '#55605c', floor: '#2d3438' },
    back,
    liveA,
    mid,
    liveB,
    figures,
    front,
    pencil: k.scribble(842, 120, 140, 10),
    you: { x: p.standing ? 748 : 808, y: p.standing ? 60 : 98 },
    focus: 830,
    rim: 1,
    fgLeft: k.ink ? '' : FG_OUT.seat,
    fgRight: k.ink ? '' : FG_OUT.seatR,
  };
}

function rain(): string {
  let drops = '';
  for (let i = 0; i < 46; i++) {
    const x = (i * 173) % 1600;
    const y = 54 + ((i * 59) % 104);
    drops += `<path class="rain" style="animation-delay:${-((i * 7) % 9) / 10}s" d="M${x},${y}l-3,9"/>`;
  }
  return drops;
}

export function drawAylin(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  let back = k.room(true, '#d2a27c');
  k.wash(800, 280, 780, 16, '#a9805c', 0.24);
  // window with a half curtain
  back +=
    k.window(560, 56, 120, 92, { seed: 12 }) +
    k.line(556, 104, 684, 104, 'ln thick') +
    k.path('M560,104h120v34q-15,8 -30,0t-30,0t-30,0t-30,0z', 'ay');
  // a shelf of jars, the rail of pans, tiles behind the counter
  back += k.line(850, 96, 1000, 96, 'ln thick');
  [860, 880, 902, 926, 950, 972].forEach((x, i) => {
    back += k.rect(
      x,
      76 + (i % 2) * 4,
      14 + (i % 3) * 2,
      20 - (i % 2) * 4,
      ['ay', 'am', 'ar', 'hl', 'ab', 'am'][i] ?? 'hl',
      2,
    );
  });
  let tiles = '';
  for (let x = 846; x <= 1196; x += 22) tiles += `M${x},118V190`;
  back += k.path(`${tiles}M846,118H1196M846,142H1196M846,166H1196`, 'ln tile');
  back +=
    k.line(868, 126, 1000, 126, 'ln thick') +
    k.path('M884,126v12', 'ln') +
    k.circ(884, 150, 12, 'dk') +
    k.path('M914,126v10', 'ln') +
    k.circ(914, 146, 10, 'o3') +
    k.path('M944,126v26', 'ln thick') +
    k.ell(944, 156, 5, 7, 'o3') +
    k.path('M968,126v22M963,148h10l-2,12h-6z', 'ln thick');
  back += k.path('M1012,58h108l14,40h-136z', 'o2') + k.rect(1040, 30, 52, 28, 'o1');
  k.spot('lamp', 1066, 150, 130, 90, '#ffd9a0', 0.8);
  // fridge and a dresser of plates further along
  back +=
    k.rect(1210, 96, 62, 154, 'hl', 4) +
    k.line(1210, 150, 1272, 150) +
    k.line(1218, 110, 1218, 138, 'ln thick') +
    k.line(1218, 160, 1218, 196, 'ln thick') +
    k.rect(1238, 112, 16, 18, 'ay') +
    k.rect(1244, 164, 14, 12, 'ar');
  back +=
    k.rect(1330, 80, 150, 170, 'o1', 2) +
    k.path('M1330,128H1480M1330,176H1480M1405,176V250', 'ln') +
    [1348, 1374, 1400, 1426, 1452].map((x) => k.ell(x, 116, 10, 11, 'hl')).join('') +
    [1350, 1380, 1410, 1440].map((x) => k.rect(x, 152, 18, 24, 'as', 3)).join('');
  back +=
    k.rect(380, 110, 120, 140, 'o1', 2) +
    k.path('M380,160H500M380,206H500', 'ln') +
    k.path('M404,110c-6,-22 8,-34 14,-20c6,-18 22,-8 14,20z', 'am');

  // counter and stove
  let mid =
    k.rect(846, 196, 166, 54, 'o2') +
    k.rect(842, 190, 174, 7, 'hl', 2) +
    k.line(928, 200, 928, 248) +
    k.circ(920, 212, 1.6, 'dk') +
    k.circ(936, 212, 1.6, 'dk');
  mid +=
    k.rect(858, 186, 44, 4, 'ab', 1) +
    k.path('M912,190c0,-10 30,-10 30,0z', 'hl') +
    k.rect(960, 170, 10, 20, 'am', 2) +
    k.rect(974, 176, 8, 14, 'ar', 2);
  mid +=
    k.rect(1012, 190, 104, 60, 'hl', 2) +
    k.rect(1024, 208, 80, 32, 'dk', 3) +
    k.line(1028, 204, 1100, 204, 'ln thick') +
    [1030, 1050, 1078, 1098].map((x) => k.circ(x, 197, 2.4, 'dk')).join('');
  mid +=
    k.rect(1028, 164, 42, 26, 'o3', 4) +
    k.rect(1024, 160, 50, 5, 'o3', 2) +
    k.path('M1022,172h-6M1076,172h6', 'ln thick') +
    k.rect(1082, 176, 24, 14, 'ar', 3) +
    k.line(1106, 180, 1124, 176, 'ln thick');
  let liveB = motes(k, 800);
  if (p.steam) liveB += k.steam(1046, 156, 1.2) + k.steam(1092, 172, 0.8);
  // the table, laid
  mid += k.path('M612,250V182c0,-8 22,-8 22,0V218h34V250M634,218V250', 'ln thick');
  mid += k.line(738, 0, 738, 84, 'ln') + k.lampShade(738, 98, 44, { rx: 170, ry: 130, dy: 70 });
  let front =
    k.hatch('M650,238H830V250H650z') +
    k.path('M640,196H840V224q-17,8 -34,0t-34,0t-34,0t-34,0t-34,0t-30,0z', 'as cloth') +
    k.rect(636, 192, 208, 6, 'hl', 2) +
    k.path('M654,224V250M826,224V250', 'ln thick');
  const setting = (x: number) =>
    k.ell(x, 191, 15, 3, 'hl') +
    k.ell(x, 190.5, 9, 1.8, 'o1') +
    k.path(`M${x - 21},188v6M${x + 21},187v7`, 'ln thick') +
    k.path(`M${x + 28},182c0,3 1,3 1,5s-1,2 -1,5h7c0,-3 -1,-3 -1,-5s1,-2 1,-5z`, 'gls');
  front += setting(676);
  if (p.setting) front += setting(800);
  if (p.cake)
    front +=
      k.path('M718,192h40l-6,-5h-28z', 'hl') +
      k.path('M722,187v-12q16,-6 32,0v12z', 'ay') +
      k.path('M722,179q16,-6 32,0', 'ln') +
      k.path('M746,176l8,11', 'ln thick') +
      k.circ(738, 172, 2, 'ar');
  else front += k.path('M724,192c0,-8 28,-8 28,0z', 'ab') + k.path('M728,186q10,-6 20,0', 'ln');

  const figures: FigureSpec[] = [];
  if (s.people.includes('aylin'))
    figures.push(
      p.spoon
        ? { who: 'aylin', x: 978, flip: -1, hold: 'spoon', pose: { sF: 66, eF: 34, head: -4, lean: 4 } }
        : { who: 'aylin', x: 990, hold: 'spoon', loop: 'stir', pose: { sF: 40, eF: 62, head: 12, lean: 6 } },
    );
  figures.push({
    who: 'dilan',
    x: p.spoon ? 892 : 884,
    flip: p.spoon ? 1 : -1,
    mood: s.mood,
    bag: false,
    pose: p.spoon ? { sF: 30, eF: 50 } : undefined,
  });

  return {
    palette: { wallTop: '#7d5246', wallLow: '#93684a', floor: '#553a2a' },
    back,
    mid,
    liveB,
    figures,
    front,
    pencil: k.scribble(654, 208, 172, 6),
    you: { x: p.spoon ? 908 : 868, y: 62 },
    focus: 850,
    rim: -1,
    fgLeft: k.ink ? '' : FG.chair,
    fgRight: k.ink ? '' : FG_OUT.pans,
  };
}

export function drawBowling(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const pins = Math.round(Number(p.pins));
  let back = k.room(false, '#b99ac2');
  k.wash(380, 250, 380, 22, '#c9a36a', 0.35);
  // wall pattern and neon
  let zig = 'M0,150';
  for (let x = 0; x < 1600; x += 40) zig += `l20,-14l20,14`;
  back += k.path(zig, 'ln faint') + k.path(zig.replace('M0,150', 'M0,166'), 'ln faint');
  if (p.neon) {
    back +=
      `<g class="neon-flick">${k.path('M300,70l10,22l24,3l-18,16l5,24l-21,-12l-21,12l5,-24l-18,-16l24,-3z', 'neon-p')}</g>` +
      k.path(
        'M430,120c0,-30 14,-50 20,-62c6,12 20,32 20,62c0,12 -8,22 -20,22s-20,-10 -20,-22zM438,84h24',
        'neon-c',
      ) +
      k.path(
        'M1090,74c30,-26 70,-26 100,0M1100,96c24,-18 56,-18 80,0M1114,116c16,-10 36,-10 52,0',
        'neon-p',
      ) +
      k.circ(1240, 96, 22, 'neon-c');
    k.spot('on', 370, 100, 230, 120, '#ff5fa2', 0.6);
    k.spot('on', 1160, 100, 230, 120, '#5fd8ff', 0.5);
  }
  // the pin deck at the far left, under its hood
  back +=
    k.rect(0, 40, 196, 150, 'o2', 2) + k.rect(0, 180, 210, 14, 'dk') + k.path('M20,70h150M20,84h110', 'ln');
  k.spot('on', 110, 220, 150, 60, '#fff4d8', 0.9);
  for (let i = 0; i < Math.min(10, pins); i++) {
    const x = 60 + (i % 4) * 30 + Math.floor(i / 4) * 12;
    const y = FLOOR - Math.floor(i / 4) * 2;
    back +=
      k.path(`M${x - 5},${y}c-2,-8 -1,-16 2,-20c-3,-6 -1,-12 3,-12s6,6 3,12c3,4 4,12 2,20z`, 'hl pin') +
      k.line(x - 2.5, y - 22, x + 2.5, y - 22, 'ln ar-line');
  }
  // the lane itself
  back +=
    k.rect(0, FLOOR, 1600, 50, 'fl') +
    k.rect(0, FLOOR, 700, 12, 'ab lane') +
    k.path('M0,262H700M700,250V262', 'ln') +
    k.path('M420,256l14,-3v6zM480,256l14,-3v6zM540,256l14,-3v6z', 'dk') +
    k.line(700, FLOOR, 1600, FLOOR, 'ln skirting');
  back += k.sheen('M40,251H680V261H40z', '#ffe9c4', 0.16);
  // scoreboards
  for (const x of [590, 760]) {
    back +=
      k.line(x + 40, 0, x + 40, 34, 'ln thick') +
      k.rect(x, 34, 80, 48, 'dk', 3) +
      k.rect(x + 4, 38, 72, 40, 'gl gl-screen', 2) +
      k.path(
        `M${x + 10},50h60M${x + 10},60h60M${x + 10},70h60M${x + 28},42v32M${x + 46},42v32M${x + 64},42v32`,
        'ln',
      );
    k.spot('on', x + 40, 70, 90, 70, '#bfdcff', 0.5);
  }
  // ball return
  let mid =
    k.rect(716, 226, 94, 24, 'o3', 5) +
    k.path('M716,226c0,-14 10,-20 22,-20h50c12,0 22,6 22,20z', 'o2') +
    k.circ(742, 208, 11, 'ar') +
    k.circ(766, 206, 11, 'as') +
    k.circ(790, 208, 11, 'ay') +
    k.path('M739,204l2,2M765,202l2,2M789,204l2,2', 'ln');
  // seats and the score table
  mid +=
    k.rect(934, 176, 240, 44, 'o2', 10) +
    k.rect(928, 212, 252, 16, 'o3', 6) +
    k.path('M946,228V250M1164,228V250', 'ln thick') +
    k.lampShade(1010, 60, 40, { rx: 200, ry: 150, dy: 110 }) +
    k.line(1010, 0, 1010, 46, 'ln');
  const front =
    k.rect(888, 198, 70, 6, 'hl', 2) +
    k.path('M922,204V250M906,250H940', 'ln thick') +
    k.rect(898, 192, 26, 6, 'hl', 1) +
    k.path('M934,186c0,4 1,4 1,6s-1,3 -1,6h9c0,-3 -1,-4 -1,-6s1,-2 1,-6z', 'tea');
  const liveB = motes(k, 820);

  const figures: FigureSpec[] = [];
  if (s.people.includes('murat'))
    figures.push({
      who: 'murat',
      x: 984,
      flip: -1,
      stance: 'sit',
      seat: 34,
      hold: 'pen',
      pose: { sF: 50, eF: 60, head: 14, lean: 10 },
    });
  if (s.people.includes('ece'))
    figures.push({
      who: 'ece',
      x: 652,
      flip: -1,
      hold: 'ball',
      pose: { lean: 24, head: -8, sF: -46, eF: 6, sB: 50, eB: 30, hF: 38, kF: 46, hB: -24, kB: 30, py: 8 },
    });
  figures.push({
    who: 'dilan',
    x: 836,
    flip: -1,
    mood: s.mood,
    bag: false,
    pose: { sF: -6, eF: 34, sB: -10, eB: 30 },
  });

  return {
    palette: { wallTop: '#3f2c5c', wallLow: '#55345e', floor: '#4a3328' },
    back,
    mid,
    liveB,
    figures,
    front,
    pencil: k.scribble(240, 257, 190, 5),
    you: { x: 820, y: 62 },
    focus: 820,
    rim: 1,
    fgLeft: k.ink ? '' : FG_OUT.balls,
    fgRight: k.ink ? '' : FG.chair,
  };
}
