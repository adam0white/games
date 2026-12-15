/** The people of both campaigns, drawn from jointed parts so posture can change. Each joint is a group with `data-j`; the
 * pose sets its CSS transform (see pose.ts). A figure's origin is between its feet and it faces right. */
import type { FigureSpec } from './kit.ts';
import { FLOOR, num as n } from './kit.ts';
import { basePose, jointTransforms, type Pose } from './pose.ts';
import type { Person } from './types.ts';

interface Body {
  scale: number;
  /** Lamp-look colours: top, second garment, accent, trousers, skin, hair. */
  c: [string, string, string, string, string, string];
  torso: string;
  /** Drawn over the torso (apron, waistcoat, strap). */
  over: string;
  /** Drawn behind the torso (bag, backpack, hood). */
  behind: string;
  head: string;
  arm: number;
  leg: number;
}

const FACE =
  '<ellipse class="fs" cx="2" cy="-17" rx="10.5" ry="12.2"/><path class="fs" d="M11.6,-19.5l3.6,4.2l-3.9,1.5z"/>';

const BODIES: Record<Person, Body> = {
  // Courier jacket to the hip, high ponytail, a red strap and bag.
  dilan: {
    scale: 1,
    c: ['#3f8f8c', '#e9dcc2', '#d8523a', '#2b3552', '#e2a67e', '#2a1d1a'],
    torso: 'M-10,5C-13,-18 -13,-42 -9,-54Q0,-61 9,-54C13,-42 12,-18 10,5Q0,8 -10,5Z',
    over: '<path class="fa" d="M5.5,-56L8.5,-54L-8,-3L-11,-5Z"/>',
    behind: '<rect class="fa" x="-20" y="-13" width="14" height="13" rx="3"/>',
    head:
      '<path class="fh" d="M-7,-25C-20,-30 -26,-14 -20,0C-18,-9 -14,-16 -7,-18Z"/>' +
      FACE +
      '<path class="fh" d="M-9.5,-17C-11,-32 5,-34 12.5,-25C6,-27 0,-25 -3,-19C-5,-13 -7,-10 -9,-9Z"/>',
    arm: 8.5,
    leg: 12,
  },
  // Taller and fuller; hair in a bun; a long apron over a skirt.
  aylin: {
    scale: 1.04,
    c: ['#d39a3a', '#efe4cc', '#a8483e', '#6a3d43', '#dfa27c', '#3a2620'],
    torso: 'M-12,2C-15,-20 -14,-44 -10,-54Q0,-61 10,-54C15,-44 15,-20 13,2L18,36Q1,41 -15,36Z',
    over: '<path class="fb2" d="M1,-46L11,-45C14,-30 14,-10 14,2L18,36Q10,39 3,38Z"/><path class="fcase" style="stroke-width:1.2" d="M-13,-21Q0,-17 14,-21"/>',
    behind: '',
    head:
      '<circle class="fh" cx="-8" cy="-31" r="6.5"/>' +
      FACE +
      '<path class="fh" d="M-9.5,-15C-12,-31 4,-34 12.5,-25C7,-27 2,-26 -1,-22C-4,-18 -6,-12 -9.5,-10Z"/>',
    arm: 9.5,
    leg: 12,
  },
  // Smaller and slight; a bob; a hood and a backpack.
  ece: {
    scale: 0.92,
    c: ['#9a86d6', '#efe4cc', '#e6b24a', '#2f3042', '#e8b08a', '#5a2e22'],
    torso: 'M-9,4C-11,-18 -11,-42 -8,-54Q0,-60 8,-54C11,-42 10,-18 9,4Q0,7 -9,4Z',
    over: '<path class="fcase" style="stroke-width:1.2" d="M-3,-52L-1,-30"/>',
    behind:
      '<path class="fb1" d="M-6,-58C-16,-58 -17,-44 -8,-43Z"/><rect class="fa" x="-23" y="-51" width="15" height="33" rx="5"/>',
    head:
      FACE +
      '<path class="fh" d="M-10,-17C-13,-35 8,-36 13,-23C7,-27 3,-25 1,-19C1,-10 -2,-3 -9,-1C-12,-6 -10.5,-12 -10,-17Z"/>',
    arm: 7.5,
    leg: 10.5,
  },
  // The tallest and broadest; short hair and a beard; a waistcoat.
  murat: {
    scale: 1.09,
    c: ['#5873a8', '#232b3d', '#d8523a', '#3d3833', '#d79a72', '#221a17'],
    torso: 'M-12,5C-16,-18 -17,-44 -12,-55Q0,-62 12,-55C17,-42 18,-16 13,5Q0,9 -12,5Z',
    over: '<path class="fb2" d="M-12,5C-15,-18 -16,-42 -11,-53L2,-55L6,6Q-3,8 -12,5Z"/>',
    behind: '',
    head:
      FACE +
      '<path class="fh" d="M-9.5,-16C-11,-31 6,-33 12.5,-24C6,-26 -2,-25 -4,-18Z"/>' +
      '<path class="fh" d="M-5,-13C0,-9 7,-9 12.5,-12C13,-5 7,-1 1,-3C-3,-5 -5,-9 -5,-13Z"/>',
    arm: 10,
    leg: 13,
  },
  // Halil's town. Halil: broad, a waistcoat over a shirt, grey hair and a moustache; he leans a little.
  halil: {
    scale: 1,
    c: ['#c9bfa6', '#5b4636', '#7d8f6a', '#3b3a3e', '#cf9a74', '#b9b4a8'],
    torso: 'M-13,5C-16,-18 -16,-44 -11,-54Q0,-61 11,-54C16,-42 17,-16 14,5Q0,9 -13,5Z',
    over: '<path class="fb2" d="M-13,5C-16,-18 -16,-42 -10,-53L1,-50L8,-34L9,6Q-2,8 -13,5Z"/><path class="fcase" style="stroke-width:1.2" d="M4,-30v1M5,-20v1M6,-10v1"/>',
    behind: '',
    head:
      FACE +
      '<path class="fgrey" d="M-10,-14C-12,-28 -2,-33 7,-29C1,-28 -3,-25 -4,-20C-4,-15 -7,-12 -10,-14Z"/>' +
      '<path class="fgrey" d="M4.5,-12.500C8,-15 12,-14 14.500,-9.500C10,-8.500 7,-9.500 4.500,-12.500Z"/>',
    arm: 10,
    leg: 13,
  },
  // His daughter: a long coat, hair to the shoulder, a bag strap.
  selin: {
    scale: 0.96,
    c: ['#7a4a5e', '#e9dcc2', '#4f7a9a', '#2e3148', '#dba27e', '#33231d'],
    torso: 'M-11,4C-13,-18 -12,-42 -9,-54Q0,-60 9,-54C12,-42 13,-18 12,4L15,34Q1,38 -13,34Z',
    over: '<path class="fa" d="M-8,-57Q1,-50 10,-57L11,-49Q1,-43 -9,-49Z"/><path class="fcase" style="stroke-width:1.2" d="M3,-44L5,34"/>',
    behind: '',
    head:
      '<path class="fh" d="M-8,-26C-16,-20 -14,-2 -9,4C-4,2 -2,-6 -3,-14Z"/>' +
      FACE +
      '<path class="fh" d="M-10,-15C-12,-32 5,-34 12.5,-24C6,-27 0,-25 -2,-18C-3,-12 -6,-6 -10,-4Z"/>',
    arm: 8,
    leg: 11,
  },
  // A flat cap and a bread apron; thinner than Halil.
  riza: {
    scale: 0.98,
    c: ['#6f7f8c', '#efe6d2', '#8a5a34', '#4a4038', '#c98f68', '#d6d1c6'],
    torso: 'M-10,5C-13,-18 -13,-43 -9,-54Q0,-60 9,-54C12,-42 12,-16 10,5Q0,8 -10,5Z',
    over: '<path class="fb2" d="M0,-40L9,-40C12,-22 12,-8 11,4L13,24Q6,27 -2,25Z"/><path class="fcase" style="stroke-width:1.2" d="M-11,-16Q0,-12 11,-16"/>',
    behind: '',
    head:
      FACE +
      '<path class="fgrey" d="M-9.500,-12C-11,-18 -10,-23 -7,-25L-3,-21C-4,-17 -6,-13 -9.500,-12Z"/>' +
      '<path class="fa" d="M-11,-23C-9,-35 8,-36 13,-25L19,-22.500C19,-20.500 15,-20.500 11,-21.500Q0,-25 -11,-21Z"/>',
    arm: 8.5,
    leg: 12,
  },
  // A headscarf and a long cardigan over a skirt. Short.
  hacer: {
    scale: 0.91,
    c: ['#8c5a6a', '#d9c9a8', '#3f7f86', '#4d3b46', '#dca27c', '#3f7f86'],
    torso: 'M-13,2C-16,-20 -14,-44 -10,-54Q0,-60 10,-54C15,-44 16,-20 15,2L19,44Q1,49 -16,44Z',
    over: '<path class="fb2" d="M5,-50L10,-48C13,-30 14,-10 14,2L18,43Q13,46 8,46Z"/><path class="fcase" style="stroke-width:1.2" d="M-13,-8h9"/>',
    behind: '',
    head:
      FACE +
      '<path class="fa" d="M10,-28C-2,-37 -15,-29 -13.5,-14C-13,-5 -17,3 -18,11C-8,16 6,15 14,9C13,3 11,-2 7,-5C2,-7 -2,-12 -1,-19C0,-24 5,-27 10,-28Z"/><path class="fcase" style="stroke-width:1.6" d="M-8,-24v.5M-9,-14v.5M-8,-3v.5M-12,6v.5M-2,4v.5M6,6v.5M-3,-29v.5"/>',
    arm: 9,
    leg: 11,
  },
  // Heavy, a leather jacket open over a pullover; bald on top, a moustache.
  osman: {
    scale: 1.03,
    c: ['#4a382c', '#b5653f', '#d4a148', '#33343c', '#d39b74', '#2b211c'],
    torso: 'M-14,5C-17,-18 -16,-44 -11,-54Q0,-61 11,-54C17,-42 22,-16 16,5Q0,10 -14,5Z',
    over: '<path class="fb2" d="M4,-55L10,-53C16,-40 20,-16 16,4Q11,7 5,7C9,-12 8,-36 4,-55Z"/>',
    behind: '',
    head:
      FACE +
      '<path class="fh" d="M-10,-10C-13,-18 -11,-24 -7,-25C-6,-20 -5,-15 -6,-9Z"/>' +
      '<path class="fh" d="M4.500,-12.500C8,-15.500 13,-14 15,-9C10,-8 7,-9.500 4.500,-12.500Z"/>',
    arm: 10.5,
    leg: 13.5,
  },
};

export const HIP = 78;
const THIGH = 39;
const SHIN = 39;
export const SHOULDER = 52;
export const UPPER = 29;
export const FORE = 26;

function limb(len: number, w: number, cls: string): string {
  return `<path class="fcase" style="stroke-width:${n(w + 2.6)}" d="M0,0V${len}"/><path class="${cls}" style="stroke-width:${n(w)}" d="M0,0V${len}"/>`;
}
function joint(name: string, x: number, y: number, t: Record<string, string>, inner: string): string {
  return `<g transform="translate(${n(x)},${n(y)})"><g data-j="${name}" style="transform:${t[name] ?? ''}">${inner}</g></g>`;
}

function held(hold: FigureSpec['hold'], halo: string): string {
  switch (hold) {
    case 'phone':
      return '<rect class="dk" x="1" y="21" width="5.5" height="10" rx="1.2" transform="rotate(-18 3 26)"/>';
    case 'phone-lit':
      return `<circle class="halo" cx="6" cy="24" r="30" fill="url(#${halo})"/><rect class="dk" x="1" y="21" width="5.5" height="10" rx="1.2" transform="rotate(-18 3 26)"/><rect class="gl gl-phone" x="5" y="20.5" width="1.8" height="9" rx="0.8" transform="rotate(-18 3 26)"/>`;
    case 'phone-ear':
      return '<rect class="dk" x="-1" y="23" width="6" height="19" rx="1.6"/>';
    case 'scanner':
      return '<path class="dk" d="M-3,22h9l4,-7h5v5h-3l-3,9h-9z"/><circle class="gl blink" cx="13.5" cy="17.5" r="1.6"/>';
    case 'tea':
      return '<path class="tea" d="M0,22c0,3 1,4 1,6c0,2 -1,3 -1,5h7c0,-2 -1,-3 -1,-5c0,-2 1,-3 1,-6z"/><path class="ln" d="M-2,33.500h11"/>';
    case 'spoon':
      return '<path class="wood" d="M2,30L7,4" style="stroke-width:2.4"/><ellipse class="wood-f" cx="7.8" cy="1" rx="3.2" ry="4.6" transform="rotate(12 7.8 1)"/>';
    case 'sheet':
      return '<rect class="fb2" x="-1" y="14" width="15" height="20" rx="1" transform="rotate(-24 6 24)"/><path class="ln" d="M6,19l8,-3.500M7.5,23l8,-3.500M9,27l6,-2.6"/>';
    case 'ball':
      return '<circle class="fa" cx="1" cy="35" r="8"/>';
    case 'pen':
      return '<path class="dk" d="M1,29L9,20" style="stroke-width:1.6;stroke-linecap:round"/>';
    // Halil's month. The forearm points along +y, so a level forearm carries these flat: +x is up.
    case 'pide':
      return '<ellipse class="ab" cx="3" cy="31" rx="4.5" ry="17"/><path class="ln" d="M6.500,20v22M3,17v28"/>';
    case 'plate':
      return '<path class="am" d="M5,21c9,1 9,19 0,20z"/><ellipse class="hl" cx="4" cy="31" rx="2.6" ry="15"/>';
    case 'tray':
      return '<path class="ab" d="M7,12c9,0 9,15 0,15zM7,28c9,0 9,15 0,15zM7,44c9,0 9,15 0,15z"/><rect class="o3" x="3" y="6" width="4" height="58" rx="1.500"/>';
    case 'cloth':
      return '<path class="hl" d="M3,25c-8,-1 -15,2 -22,0c2,5 0,9 1,13c8,-2 14,1 21,-2z"/>';
    case 'jacket':
      return '<path class="as" d="M5,4c-14,-2 -28,1 -38,-1c2,8 -1,15 1,23c12,-2 24,1 37,-1c2,-7 2,-14 0,-21z"/><path class="ln" d="M-30,12l30,1"/>';
    case 'radio':
      return '<rect class="ay" x="3" y="16" width="20" height="30" rx="2"/><circle class="dk" cx="13" cy="25" r="5"/><path class="ln" d="M8,34v8M12,34v8M16,34v8M23,40l14,6"/>';
    case 'envelope':
      return '<rect class="hl" x="-4" y="26" width="18" height="11" rx="1"/><path class="ln" d="M-4,26l9,6l9,-6"/>';
    case 'bag':
      return '<path class="as" d="M-7,34h15l2,28h-19z"/><path class="ln" d="M-5,34c1,-7 10,-7 11,0"/>';
    default:
      return '';
  }
}

/** The resting pose for a figure in its place, before any act. */
export function restingPose(f: FigureSpec): Pose {
  const stance = f.stance ?? 'stand';
  return { ...basePose(stance, f.mood ?? { tired: 0, tense: 0 }, f.seat), ...f.pose };
}

export function figureSvg(f: FigureSpec, index: number, halo: string): string {
  const body = BODIES[f.who];
  const pose = restingPose(f);
  const t = jointTransforms(pose);
  const scale = body.scale * (f.far ? 0.9 : 1);
  const [c1, c2, c3, c4, skin, hair] = body.c;
  const mood = f.mood ?? { tired: 0, tense: 0 };
  const breath = (3.4 + mood.tired * 2.2 - mood.tense * 1.2).toFixed(2);
  const arm = (side: 'F' | 'B') =>
    joint(
      `arm${side}`,
      side === 'F' ? 1 : -1,
      -SHOULDER,
      t,
      limb(UPPER, body.arm, side === 'F' ? 'fl1' : 'fl1 bk') +
        joint(
          `elb${side}`,
          0,
          UPPER,
          t,
          `<g class="${side === 'F' && f.loop ? `loop-${f.loop}` : ''}">${limb(FORE, body.arm - 1, side === 'F' ? 'fl1' : 'fl1 bk')}<circle class="fs" cx="0" cy="${FORE + 2}" r="4.3"/>${side === 'F' ? held(f.hold, halo) : ''}</g>`,
        ),
    );
  const leg = (side: 'F' | 'B') =>
    joint(
      `leg${side}`,
      side === 'F' ? 2 : -2,
      -HIP,
      t,
      limb(THIGH, body.leg, side === 'F' ? 'fl4' : 'fl4 bk') +
        joint(
          `knee${side}`,
          0,
          THIGH,
          t,
          `<g class="${side === 'F' && mood.tense > 0.55 && (f.stance ?? 'stand') !== 'bed' ? 'loop-tap' : ''}">${limb(SHIN - 3, body.leg - 1.5, side === 'F' ? 'fl4' : 'fl4 bk')}<path class="fshoe" d="M-5,${SHIN - 6}h11c5,0 8,3 8,7h-19z"/></g>`,
        ),
    );
  const upper = joint(
    'torso',
    0,
    -HIP,
    t,
    `<g class="f-breath" style="animation-duration:${breath}s">${arm('B')}${f.bag === false ? '' : body.behind}<path class="fs" d="M-3.5,-56h7l1,-9h-8z"/><path class="fb1" d="${body.torso}"/>${body.over}${joint('head', 0, -61, t, body.head)}${arm('F')}</g>`,
  );
  const y = f.y ?? FLOOR;
  return (
    `<g class="fig fig-${f.who}${f.far ? ' fig-far' : ''}" data-fig="${index}" transform="translate(${n(f.x)},${n(y)}) scale(${n(scale * (f.flip ?? 1))},${n(scale)})" style="--c1:${c1};--c2:${c2};--c3:${c3};--c4:${c4};--skin:${skin};--hair:${hair}">` +
    (f.stance && f.stance !== 'stand' ? '' : '<ellipse class="shd" cx="0" cy="3" rx="24" ry="4.5"/>') +
    `<g data-j="flip" style="transform:${t.flip}"><g data-j="move" style="transform:${t.move}"><g data-j="pelvis" style="transform:${t.pelvis}">` +
    `${leg('B')}${leg('F')}${upper}</g></g></g></g>`
  );
}
