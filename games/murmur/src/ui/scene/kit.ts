/** Drawing helpers shared by every place. Everything returns SVG markup strings; the two looks style the same
 * shapes through the classes in scene.css and add their own layers (washes and hatching, or pools of light). */
import type { Light } from './data.ts';
import { clamp, mixHex } from './data.ts';
import type { Pose, Stance } from './pose.ts';
import type { Mood, Person } from './types.ts';

/** Scene units. Every place is drawn in a 1600 x 300 world with the action around x = 800. */
export const WORLD_W = 1600;
export const WORLD_H = 300;
export const FLOOR = 250;
export const FOCUS = 800;

export type DrawnLook = 'ink' | 'lamp';

export interface Spot {
  x: number;
  y: number;
  rx: number;
  ry: number;
  color: string;
  /** 0..1 after the time of day is applied. */
  power: number;
  /** How much of its own colour it adds (1 for a lamp, less for plain daylight). */
  glow: number;
}

export interface FigureSpec {
  who: Person;
  x: number;
  /** Feet. Defaults to the floor. */
  y?: number;
  /** -1 faces left. */
  flip?: 1 | -1;
  stance?: Stance;
  /** Hip height lowered when sitting or in bed. */
  seat?: number;
  mood?: Mood;
  /** Changes to the resting pose for this place. */
  pose?: Partial<Pose>;
  hold?:
    | 'phone'
    | 'phone-lit'
    | 'phone-ear'
    | 'scanner'
    | 'tea'
    | 'spoon'
    | 'sheet'
    | 'ball'
    | 'pen'
    | 'pide'
    | 'plate'
    | 'cloth'
    | 'jacket'
    | 'tray'
    | 'radio'
    | 'envelope'
    | 'bag';
  /** A small repeating movement of the front forearm. */
  loop?: 'sip' | 'stir' | 'scroll' | 'wave';
  bag?: boolean;
  /** Drawn smaller and paler, as someone further back in the room. */
  far?: boolean;
}

export interface Palette {
  wallTop: string;
  wallLow: string;
  floor: string;
}

export interface PlaceOut {
  palette: Palette;
  /** Markup per plane, back to front. `liveA` sits behind the room, `liveB` behind the people, `liveC` in front. */
  back: string;
  liveA?: string;
  mid: string;
  liveB?: string;
  figures: FigureSpec[];
  front?: string;
  liveC?: string;
  /** Where the other voice writes: a path across something in the room. */
  pencil: string;
  /** Near, dark shapes at the left and right edges of the view, drawn from x = 0 at that edge. */
  fgLeft?: string;
  fgRight?: string;
  /** Extra clip paths, gradients or masks the place needs. */
  defs?: string;
  /** 1 when the main light is to the right of the people, -1 when to the left: the side their edges catch. */
  rim: 1 | -1;
  /** The x the view centres on. */
  focus: number;
  /** Where the person the acts belong to stands (for the "you" mark). */
  you: { x: number; y: number };
}

const n = (v: number) => (Math.round(v * 10) / 10).toString();

/** The lit part of the moon, as seen from the north: the right side while it grows, the left while it shrinks. */
export function moonPath(x: number, y: number, r: number, phase: number): string {
  const growing = phase < 0.5;
  const edge = Math.cos(phase * 2 * Math.PI);
  const limb = growing ? 1 : 0;
  // The inner edge bends with the limb in a crescent and against it when more than half is lit.
  const inner = edge > 0 === growing ? 0 : 1;
  return `M${n(x)},${n(y - r)}A${n(r)},${n(r)} 0 0 ${limb} ${n(x)},${n(y + r)}A${n(Math.abs(edge) * r)},${n(r)} 0 0 ${inner} ${n(x)},${n(y - r)}z`;
}

export class Kit {
  readonly spots: Spot[] = [];
  /** Ink washes, drawn together under the line work with soft, bled edges. */
  washes = '';
  /** Lamp cones of light, drawn in the glow plane. */
  cones = '';
  private count = 0;
  constructor(
    readonly look: DrawnLook,
    readonly uid: string,
    readonly light: Light,
  ) {}

  get ink(): boolean {
    return this.look === 'ink';
  }
  id(name: string): string {
    return `${this.uid}-${name}`;
  }
  next(name: string): string {
    this.count += 1;
    return `${this.uid}-${name}${this.count}`;
  }

  rect(x: number, y: number, w: number, h: number, cls: string, rx = 0, extra = ''): string {
    return `<rect class="${cls}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${rx ? ` rx="${n(rx)}"` : ''}${extra}/>`;
  }
  path(d: string, cls: string, extra = ''): string {
    return `<path class="${cls}" d="${d}"${extra}/>`;
  }
  line(x1: number, y1: number, x2: number, y2: number, cls = 'ln'): string {
    return `<path class="${cls}" d="M${n(x1)},${n(y1)}L${n(x2)},${n(y2)}"/>`;
  }
  circ(cx: number, cy: number, r: number, cls: string, extra = ''): string {
    return `<circle class="${cls}" cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${extra}/>`;
  }
  ell(cx: number, cy: number, rx: number, ry: number, cls: string, extra = ''): string {
    return `<ellipse class="${cls}" cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"${extra}/>`;
  }
  g(cls: string, inner: string, extra = ''): string {
    return `<g class="${cls}"${extra}>${inner}</g>`;
  }
  at(x: number, y: number, inner: string, cls = ''): string {
    return `<g${cls ? ` class="${cls}"` : ''} transform="translate(${n(x)},${n(y)})">${inner}</g>`;
  }

  /** A source of light. `lamp` follows the evening lamps, `day` follows daylight, `on` is always lit. */
  spot(
    kind: 'lamp' | 'day' | 'on',
    x: number,
    y: number,
    rx: number,
    ry: number,
    color: string,
    power = 1,
    glow = 1,
  ): void {
    const scale = kind === 'lamp' ? this.light.lamp : kind === 'day' ? this.light.daylight : 1;
    const p = clamp(power * scale, 0, 1);
    if (p > 0.02) this.spots.push({ x, y, rx, ry, color, power: p, glow });
  }

  halo(cx: number, cy: number, r: number): string {
    return `<circle class="halo" cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="url(#${this.id('halo')})"/>`;
  }

  /** Ink only: a loose patch of watercolour. */
  wash(x: number, y: number, rx: number, ry: number, color: string, opacity = 0.3): string {
    if (this.ink)
      this.washes += `<ellipse class="wash" cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${color}" opacity="${opacity}"/>`;
    return '';
  }
  /** Ink only: pencil hatching inside a shape, for shade. */
  hatch(d: string, dense = false): string {
    if (!this.ink) return '';
    return `<path class="hatch" d="${d}" fill="url(#${this.id(dense ? 'hatch2' : 'hatch')})"/>`;
  }
  /** Lamp only: a soft shape, for a surface catching light or a shadow on the floor. */
  sheen(d: string, color: string, opacity: number): string {
    if (this.ink) return '';
    return `<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
  }

  /** Wall and floor for an interior. */
  room(floorLine = true, tone = '#b9a98a'): string {
    this.wash(330, 120, 380, 110, tone, 0.2);
    this.wash(1020, 130, 420, 120, tone, 0.17);
    this.wash(1480, 120, 220, 110, tone, 0.2);
    return (
      this.rect(0, 0, WORLD_W, FLOOR, 'wl', 0, this.ink ? '' : ` fill="url(#${this.id('wall')})"`) +
      this.rect(0, FLOOR, WORLD_W, WORLD_H - FLOOR, 'fl') +
      (floorLine ? this.line(0, FLOOR, WORLD_W, FLOOR, 'ln skirting') : '')
    );
  }

  /** The sky, used inside windows and for the open yard. */
  sky(x: number, y: number, w: number, h: number): string {
    const L = this.light;
    const ox = x + w * L.orbX;
    const oy = y + h * (0.08 + L.orbY * 0.8);
    const r = clamp(h * 0.09, 5, 13);
    const orb = L.noMoon
      ? ''
      : L.phaseOfMoon !== undefined
        ? `<path class="orb moon" d="${moonPath(ox, oy, r, L.phaseOfMoon)}"/>`
        : L.moon
          ? `<path class="orb" d="M${n(ox)},${n(oy - r)}a${n(r)},${n(r)} 0 1 0 ${n(r * 0.9)},${n(r * 1.55)}a${n(r * 0.8)},${n(r * 0.8)} 0 1 1 ${n(-r * 0.9)},${n(-r * 1.55)}z"/>`
          : `<circle class="orb" cx="${n(ox)}" cy="${n(oy)}" r="${n(r)}"/>`;
    const stars =
      L.daylight < 0.15
        ? [0.13, 0.31, 0.47, 0.62, 0.78, 0.9, 0.22, 0.7]
            .map(
              (f, i) =>
                `<circle class="star" cx="${n(x + w * f)}" cy="${n(y + h * (0.08 + ((i * 37) % 50) / 100))}" r="${i % 3 ? 0.8 : 1.2}"/>`,
            )
            .join('')
        : '';
    return `<rect class="sky" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="url(#${this.id('sky')})"/>${stars}${orb}`;
  }

  /** A window onto the city, with the light it lets in. */
  window(
    x: number,
    y: number,
    w: number,
    h: number,
    opts: { seed?: number; panes?: number; sill?: boolean; town?: boolean } = {},
  ): string {
    const clip = this.next('win');
    const panes = opts.panes ?? 2;
    const base = y + h;
    let bars = '';
    for (let i = 1; i < panes; i++)
      bars += this.line(x + (w * i) / panes, y, x + (w * i) / panes, base, 'ln frame');
    bars += this.line(x, y + h * 0.42, x + w, y + h * 0.42, 'ln frame');
    this.spot(
      'day',
      x + w / 2,
      y + h / 2,
      w * 1.05,
      h * 1.05,
      mixHex('#ffffff', this.light.skyLow, 0.45),
      0.95,
    );
    this.spot('day', x + w / 2 + 50, FLOOR + 14, w * 1.1, 26, mixHex('#fff3d6', this.light.skyLow, 0.3), 0.7);
    // Before sunrise the window is the palest thing in the room.
    this.spot(
      'on',
      x + w / 2,
      y + h / 2,
      w * 0.8,
      h * 0.85,
      this.light.skyLow,
      0.5 * (1 - this.light.daylight),
    );
    this.spot(
      'on',
      x + w / 2 + 30,
      FLOOR - 20,
      w * 1.2,
      60,
      mixHex(this.light.skyLow, '#9fb4e8', 0.5),
      0.34 * (1 - this.light.daylight),
    );
    return (
      `<clipPath id="${clip}"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/></clipPath>` +
      `<g clip-path="url(#${clip})">${this.sky(x, y, w, h)}${opts.town ? this.town(x - 10, w + 20, base, opts.seed ?? 3, 0.62) : this.skyline(x - 10, w + 20, base, opts.seed ?? 3, 0.62)}</g>` +
      this.rect(x, y, w, h, 'winframe', 1.5) +
      bars +
      (opts.sill === false ? '' : this.rect(x - 6, base, w + 12, 5, 'o2', 1))
    );
  }

  /** Istanbul on the horizon: flats, a mosque with its minarets, the Galata tower. */
  skyline(x: number, w: number, base: number, seed: number, s = 1, cls = 'city'): string {
    let r = seed * 9301 + 49297;
    const rnd = () => {
      r = (r * 9301 + 49297) % 233280;
      return r / 233280;
    };
    let d = `M${n(x)},${n(base)}`;
    let cx = x;
    let extra = '';
    let sinceLandmark = 60 + rnd() * 80;
    let mosque = seed % 2 === 0;
    while (cx < x + w) {
      if (sinceLandmark <= 0) {
        if (mosque) {
          const c = cx + 30 * s;
          d += `L${n(cx)},${n(base - 8 * s)}L${n(c - 22 * s)},${n(base - 8 * s)}v${n(-10 * s)}a${n(22 * s)},${n(20 * s)} 0 0 1 ${n(44 * s)},0v${n(10 * s)}L${n(cx + 60 * s)},${n(base - 8 * s)}`;
          for (const mx of [c - 30 * s, c + 30 * s]) {
            extra += `M${n(mx - 1.6 * s)},${n(base)}v${n(-44 * s)}h${n(-1.2 * s)}v${n(-3 * s)}h${n(1.2 * s)}l${n(1.6 * s)},${n(-11 * s)}l${n(1.6 * s)},${n(11 * s)}h${n(1.2 * s)}v${n(3 * s)}h${n(-1.2 * s)}v${n(44 * s)}z`;
          }
          extra += `M${n(c - 36 * s)},${n(base)}v${n(-9 * s)}a${n(9 * s)},${n(8 * s)} 0 0 1 ${n(18 * s)},0M${n(c + 18 * s)},${n(base - 9 * s)}a${n(9 * s)},${n(8 * s)} 0 0 1 ${n(18 * s)},0v${n(9 * s)}`;
          cx += 60 * s;
        } else {
          const c = cx + 10 * s;
          d += `L${n(c - 8 * s)},${n(base - 12 * s)}v${n(-30 * s)}h${n(-1.6 * s)}v${n(-4 * s)}h${n(1.6 * s)}l${n(8 * s)},${n(-15 * s)}l${n(8 * s)},${n(15 * s)}h${n(1.6 * s)}v${n(4 * s)}h${n(-1.6 * s)}v${n(30 * s)}`;
          cx += 20 * s;
        }
        mosque = !mosque;
        sinceLandmark = 110 + rnd() * 120;
        continue;
      }
      const bw = (12 + rnd() * 20) * s;
      const bh = (8 + rnd() * 24) * s;
      d += `L${n(cx)},${n(base - bh)}L${n(cx + bw)},${n(base - bh)}`;
      cx += bw;
      sinceLandmark -= bw / s;
    }
    d += `L${n(cx)},${n(base)}z`;
    return `<path class="${cls}" d="${d}"/>${extra ? `<path class="${cls}" d="${extra}"/>` : ''}`;
  }

  /** A small inland town on the horizon: low tiled roofs, chimneys, a poplar or two, one minaret. */
  town(x: number, w: number, base: number, seed: number, s = 1, cls = 'city'): string {
    let r = seed * 9301 + 49297;
    const rnd = () => {
      r = (r * 9301 + 49297) % 233280;
      return r / 233280;
    };
    let d = `M${n(x)},${n(base)}`;
    let extra = '';
    let cx = x;
    let toMinaret = 90 + rnd() * 120;
    while (cx < x + w) {
      const bw = (22 + rnd() * 26) * s;
      const bh = (7 + rnd() * 11) * s;
      const roof = (4 + rnd() * 5) * s;
      // a pitched roof, sometimes with a chimney
      d += `L${n(cx)},${n(base - bh)}L${n(cx + bw / 2)},${n(base - bh - roof)}L${n(cx + bw)},${n(base - bh)}`;
      if (rnd() > 0.55)
        extra += `M${n(cx + bw * 0.7)},${n(base - bh)}v${n(-roof - 3 * s)}h${n(3 * s)}v${n(roof + 3 * s)}z`;
      if (rnd() > 0.72) {
        const px = cx + bw + 5 * s;
        extra += `M${n(px)},${n(base)}c${n(-5 * s)},${n(-12 * s)} ${n(-2 * s)},${n(-30 * s)} 0,${n(-36 * s)}c${n(2 * s)},${n(6 * s)} ${n(5 * s)},${n(24 * s)} 0,${n(36 * s)}z`;
        d += `L${n(cx + bw)},${n(base)}L${n(cx + bw + 10 * s)},${n(base)}`;
        cx += 10 * s;
      }
      cx += bw;
      toMinaret -= bw / s;
      if (toMinaret <= 0) {
        const mx = cx + 6 * s;
        extra += `M${n(mx - 1.5 * s)},${n(base)}v${n(-34 * s)}h${n(-1.2 * s)}v${n(-2.5 * s)}h${n(1.2 * s)}l${n(1.5 * s)},${n(-9 * s)}l${n(1.5 * s)},${n(9 * s)}h${n(1.2 * s)}v${n(2.5 * s)}h${n(-1.2 * s)}v${n(34 * s)}z`;
        extra += `M${n(mx + 5 * s)},${n(base)}v${n(-9 * s)}a${n(10 * s)},${n(9 * s)} 0 0 1 ${n(20 * s)},0v${n(9 * s)}z`;
        d += `L${n(cx)},${n(base)}L${n(cx + 32 * s)},${n(base)}`;
        cx += 32 * s;
        toMinaret = 260 + rnd() * 200;
      }
    }
    d += `L${n(cx)},${n(base)}z`;
    return `<path class="${cls}" d="${d}"/>${extra ? `<path class="${cls}" d="${extra}"/>` : ''}`;
  }

  /** Someone in the background, seen from the chest up: no one in particular. */
  bystander(x: number, y: number, s = 1, flip = 1): string {
    return `<g class="cr" transform="translate(${n(x)},${n(y)}) scale(${n(s * flip)},${n(s)})"><path d="M-13,0c-2,-16 2,-30 13,-31c11,1 15,15 13,31z"/><ellipse cx="1.5" cy="-42" rx="9.5" ry="11"/><path class="cr-hair" d="M-9,-42c-2,-13 12,-16 19,-7c-6,-2 -11,-1 -13,3z"/></g>`;
  }

  /** Steam or smoke: three curls that rise and fade. Goes in a live plane. */
  steam(x: number, y: number, s = 1): string {
    let out = '';
    for (let i = 0; i < 3; i++) {
      const dx = (i - 1) * 5 * s;
      out += `<path class="steam" style="animation-delay:${-i * 1.3}s" d="M${n(x + dx)},${n(y)}c${n(-5 * s)},${n(-7 * s)} ${n(5 * s)},${n(-12 * s)} 0,${n(-19 * s)}c${n(-4 * s)},${n(-6 * s)} ${n(3 * s)},${n(-10 * s)} ${n(1 * s)},${n(-15 * s)}"/>`;
    }
    return out;
  }

  /** A line of joined-up handwriting with no letters in it: what the other voice writes. */
  scribble(x: number, y: number, w: number, h = 7): string {
    let d = `M${n(x)},${n(y)}`;
    const loops = Math.max(3, Math.round(w / 13));
    const step = w / loops;
    for (let i = 0; i < loops; i++) {
      const tall = i % 4 === 1 ? 1.9 : i % 3 === 2 ? 0.6 : 1;
      d += `c${n(step * 0.5)},${n(-h * tall)} ${n(step * 0.75)},${n(-h * tall)} ${n(step * 0.45)},${n(-h * 0.1)}c${n(-step * 0.2)},${n(h * 0.6)} ${n(step * 0.3)},${n(h * 0.7)} ${n(step * 0.55)},${n(h * 0.1)}`;
    }
    return d;
  }

  /** A hanging or standing lamp shade with its pool of light. */
  lampShade(
    x: number,
    y: number,
    w = 26,
    pool: { rx: number; ry: number; dy: number } = { rx: 110, ry: 95, dy: 55 },
  ): string {
    this.spot('lamp', x, y + pool.dy, pool.rx, pool.ry, '#ffb561', 1);
    if (!this.ink && this.light.lamp > 0.3) {
      const h = FLOOR - y;
      this.cones += `<path d="M${n(x - w / 2)},${n(y + 4)}L${n(x + w / 2)},${n(y + 4)}L${n(x + w / 2 + h * 0.5)},${n(FLOOR + 6)}L${n(x - w / 2 - h * 0.5)},${n(FLOOR + 6)}z" fill="url(#${this.id('cone')})" opacity="${n(this.light.lamp)}"/>`;
    }
    return (
      this.path(
        `M${n(x - w * 0.32)},${n(y - 14)}L${n(x + w * 0.32)},${n(y - 14)}L${n(x + w / 2)},${n(y + 4)}L${n(x - w / 2)},${n(y + 4)}z`,
        'o3 shade',
      ) + (this.light.lamp > 0.3 ? this.ell(x, y + 4, w * 0.42, 2.2, 'gl') : '')
    );
  }
}

export { n as num };
