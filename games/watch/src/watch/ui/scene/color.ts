/** Small colour helpers: palettes are keyed by time of day and blended by the scene's tone. */
import type { Tone } from './model.ts';

export type RGB = readonly [number, number, number];

export function hex(h: string): RGB {
  const n = Number.parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function css(c: RGB, alpha = 1): string {
  return alpha >= 1
    ? `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`
    : `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, alpha).toFixed(3)})`;
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export type Keyed<K extends string> = Record<keyof Tone, Record<K, string>>;

/** One palette from four (dusk, night, dawn, day), weighted by the tone. */
export function blend<K extends string>(keyed: Keyed<K>, tone: Tone): Record<K, RGB> {
  const out = {} as Record<K, RGB>;
  const total = tone.dusk + tone.night + tone.dawn + tone.day || 1;
  for (const key of Object.keys(keyed.night) as K[]) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (const time of ['dusk', 'night', 'dawn', 'day'] as const) {
      const w = tone[time] / total;
      if (w <= 0) continue;
      const c = hex(keyed[time][key]);
      r += c[0] * w;
      g += c[1] * w;
      b += c[2] * w;
    }
    out[key] = [r, g, b];
  }
  return out;
}
