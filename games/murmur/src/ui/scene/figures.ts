/** The four people, drawn from jointed parts so posture can change. Each joint is a group with `data-j`; the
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
};

const HIP = 78;
const THIGH = 39;
const SHIN = 39;
const SHOULDER = 52;
const UPPER = 29;
const FORE = 26;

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
