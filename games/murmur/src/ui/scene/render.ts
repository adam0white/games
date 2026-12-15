/** Turns a resolved scene into stacked SVG planes. Static planes are painted once (so the ink wobble filter
 * costs nothing afterwards); moving details live in their own small planes; the light is two blended planes. */
import type { Light } from './data.ts';
import { lightAt, lunarLight, mixHex } from './data.ts';
import { figureSvg } from './figures.ts';
import type { DrawnLook, FigureSpec, PlaceOut } from './kit.ts';
import { Kit, num as n, WORLD_H, WORLD_W } from './kit.ts';
import { PLACE_DRAW } from './places.ts';
import type { Mood, Person, Place, Props } from './types.ts';

export interface Resolved {
  place: Place;
  minute: number;
  day: number;
  lead: Person;
  people: Person[];
  mood: Mood;
  props: Props;
}

export interface View {
  html: string;
  figures: FigureSpec[];
  focus: number;
  light: Light;
}

const svg = (plane: string, inner: string, extra = '') =>
  inner
    ? `<svg class="pl pl-${plane}" viewBox="0 0 ${WORLD_W} ${WORLD_H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"${extra}><g class="cam">${inner}</g></svg>`
    : '';

function fgPlane(left = '', right = ''): string {
  if (!left && !right) return '';
  return `<svg class="pl pl-fg" viewBox="0 0 ${WORLD_W} ${WORLD_H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"><g class="fg fg-l">${left}</g><g class="fg fg-r">${right}</g></svg>`;
}

export function renderView(spec: Resolved, look: DrawnLook, uid: string): View {
  const light = spec.place.startsWith('hl-') ? lunarLight(spec.minute, spec.day) : lightAt(spec.minute);
  const k = new Kit(look, uid, light);
  const out: PlaceOut = PLACE_DRAW[spec.place](k, spec);
  const ink = look === 'ink';
  const dark = 1 - light.daylight;
  const pal = out.palette;
  const wall = mixHex(pal.wallTop, pal.wallLow, 0.5);
  const shade = (t: number) => mixHex(wall, '#05060c', t);

  let defs =
    `<linearGradient id="${k.id('sky')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light.skyTop}"/><stop offset="1" stop-color="${light.skyLow}"/></linearGradient>` +
    `<linearGradient id="${k.id('wall')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.wallTop}"/><stop offset="1" stop-color="${pal.wallLow}"/></linearGradient>` +
    `<radialGradient id="${k.id('halo')}"><stop offset="0" stop-color="#cfe0ff" stop-opacity="${ink ? 0.5 : 0.75}"/><stop offset="1" stop-color="#cfe0ff" stop-opacity="0"/></radialGradient>` +
    (out.defs ?? '') +
    `<linearGradient id="${k.id('cone')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf8f" stop-opacity="0.5"/><stop offset="1" stop-color="#ffcf8f" stop-opacity="0"/></linearGradient>`;
  if (ink) {
    defs +=
      `<filter id="${k.id('wob')}" x="-2%" y="-5%" width="104%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="2" seed="${spec.place.length + 3}"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>` +
      `<filter id="${k.id('wash')}" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="34"/><feGaussianBlur stdDeviation="2.2"/></filter>` +
      `<pattern id="${k.id('hatch')}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path class="hatch-line" d="M0,2.5H5"/></pattern>` +
      `<pattern id="${k.id('hatch2')}" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(-52)"><path class="hatch-line" d="M0,1.6H3.2"/></pattern>`;
  }

  // The light. Each spot opens a hole in the darkness and adds its own colour.
  let holes = '';
  let glows = '';
  k.spots.forEach((s, i) => {
    const id = k.id(`sp${i}`);
    defs += `<radialGradient id="${id}h"><stop offset="0" stop-color="#000" stop-opacity="${n(Math.min(1, s.power * 1.15))}"/><stop offset="0.55" stop-color="#000" stop-opacity="${n(s.power * 0.6)}"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`;
    holes += `<ellipse cx="${n(s.x)}" cy="${n(s.y)}" rx="${n(s.rx)}" ry="${n(s.ry)}" fill="url(#${id}h)"/>`;
    if (ink) {
      if (dark > 0.25)
        glows += `<ellipse class="wash" cx="${n(s.x)}" cy="${n(s.y)}" rx="${n(s.rx * 0.62)}" ry="${n(s.ry * 0.62)}" fill="${s.color}" opacity="${n(0.34 * s.power * dark * s.glow)}"/>`;
    } else {
      defs += `<radialGradient id="${id}g"><stop offset="0" stop-color="${s.color}" stop-opacity="${n(0.85 * s.power * s.glow)}"/><stop offset="0.45" stop-color="${s.color}" stop-opacity="${n(0.34 * s.power * s.glow)}"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></radialGradient>`;
      glows += `<ellipse cx="${n(s.x)}" cy="${n(s.y)}" rx="${n(s.rx)}" ry="${n(s.ry)}" fill="url(#${id}g)"/>`;
    }
  });
  defs += `<mask id="${k.id('mask')}" maskUnits="userSpaceOnUse" x="0" y="0" width="${WORLD_W}" height="${WORLD_H}"><rect width="${WORLD_W}" height="${WORLD_H}" fill="#fff"/>${holes}</mask>`;
  const depth = ink ? 0.56 * dark ** 0.9 : 0.44 + 0.36 * dark;
  const night = ink ? mixHex('#2438a0', light.skyTop, 0.22) : mixHex('#1a2460', light.skyTop, 0.25);
  let darkness = '';
  if (depth > 0.03) {
    defs += `<linearGradient id="${k.id('dusk')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night}" stop-opacity="1"/><stop offset="1" stop-color="${night}" stop-opacity="${ink ? 0.7 : 0.92}"/></linearGradient>`;
    darkness = `<g mask="url(#${k.id('mask')})"><rect class="night" x="-40" y="-40" width="${WORLD_W + 80}" height="${WORLD_H + 80}" fill="url(#${k.id('dusk')})" opacity="${n(depth)}"${ink ? ` filter="url(#${k.id('wash')})"` : ''}/></g>`;
  }
  if (!ink)
    defs += `<filter id="${k.id('rim')}" x="-30%" y="-10%" width="160%" height="120%" color-interpolation-filters="sRGB"><feOffset in="SourceAlpha" dx="${n(-2.4 * out.rim)}" dy="1.4" result="o"/><feComposite in="SourceAlpha" in2="o" operator="out" result="edge"/><feFlood flood-color="${mixHex('#ffd9a0', light.skyLow, light.daylight * 0.6)}" flood-opacity="0.7"/><feComposite in2="edge" operator="in" result="rim"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="rim"/></feMerge></filter>`;

  const filt = ink ? ` filter="url(#${k.id('wob')})"` : '';
  const figs = out.figures.map((f, i) => figureSvg(f, i, k.id('halo'))).join('');
  const voice =
    `<path class="pencil-line" pathLength="1" d="${out.pencil}"/><g class="pencil-tip"><path d="M0,0l3,-7l11,-22l5,2.500l-11,22z"/></g>` +
    `<g class="you-mark" transform="translate(${n(out.you.x)},${n(out.you.y)})"><circle class="you-ring" r="15"/><circle class="you-blot" r="5.5"/><path class="you-rays" d="M-13,-12l-7,-7M0,-17v-10M13,-12l7,-7"/></g>`;

  const style = ink
    ? ''
    : `--o1:${shade(0.16)};--o2:${shade(0.36)};--o3:${shade(0.54)};--dk:${shade(0.74)};--hl:${mixHex(wall, '#fff2dc', 0.3)};--ln:${mixHex(wall, '#fff2dc', 0.42)};--flr:${pal.floor};--city:${mixHex(light.skyTop, '#0a0c18', 0.45 + 0.3 * dark)};--orb:${light.moon ? '#f4f1de' : mixHex('#fff7dc', light.skyLow, 0.2)};`;
  const inkStyle = ink
    ? `--skytint:${light.skyLow};--orb:${light.moon ? '#fbf6e2' : '#f6d48a'};--sky-op:${n(0.35 + 0.4 * dark)};`
    : '';

  const html =
    `<div class="scn-view scn--${look} place-${spec.place} phase-${light.phase}" style="${style}${inkStyle}">` +
    svg(
      'back',
      `<defs>${defs}</defs>${k.washes ? `<g filter="url(#${k.id('wash')})">${k.washes}</g>` : ''}<g${filt}>${out.back}</g>`,
    ) +
    svg('liveA', out.liveA ?? '') +
    svg('mid', `<g${filt}>${out.mid}</g>`) +
    svg('liveB', out.liveB ?? '') +
    svg('fig', ink ? figs : `<g filter="url(#${k.id('rim')})">${figs}</g>`) +
    svg('front', out.front ? `<g${filt}>${out.front}</g>` : '') +
    svg('liveC', out.liveC ?? '') +
    svg('dark', darkness) +
    svg('glow', ink && glows ? `<g filter="url(#${k.id('wash')})">${glows}</g>` : glows + k.cones) +
    fgPlane(out.fgLeft, out.fgRight) +
    svg('voice', voice) +
    '</div>';
  return { html, figures: out.figures, focus: out.focus, light };
}
