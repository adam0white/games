/** Halil's save: the list of taps, under its own key. It never touches Dilan's notebook. */
import { type Input, isInput, replay, type Story } from './view.ts';

export const HALIL_SAVE = 'murmur-halil-v1';
export const FORMAT = 'murmur-halil/1';
/** The rules these taps were made under. A save with other rules cannot be played by this code. */
export const RULES = 'h1';

export interface HalilSave {
  format: typeof FORMAT;
  rules: string;
  inputs: Input[];
  /** When it was written, for the player's own reference. Nothing reads it back. */
  at: string;
}

export type Loaded =
  | { kind: 'none' }
  | { kind: 'ok'; inputs: Input[]; story: Story }
  /** Written under rules this code does not have, or damaged. The raw text is kept so it can be downloaded. */
  | { kind: 'foreign'; raw: string };

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function encode(inputs: readonly Input[], now = new Date()): string {
  const save: HalilSave = { format: FORMAT, rules: RULES, inputs: [...inputs], at: now.toISOString() };
  return JSON.stringify(save);
}

export function decode(raw: string | null): Loaded {
  if (raw === null) return { kind: 'none' };
  try {
    const parsed = JSON.parse(raw) as Partial<HalilSave> | null;
    if (
      !parsed ||
      parsed.format !== FORMAT ||
      parsed.rules !== RULES ||
      !Array.isArray(parsed.inputs) ||
      !parsed.inputs.every(isInput)
    )
      return { kind: 'foreign', raw };
    return { kind: 'ok', inputs: parsed.inputs, story: replay(parsed.inputs) };
  } catch {
    return { kind: 'foreign', raw };
  }
}

export function load(store: Store): Loaded {
  try {
    return decode(store.getItem(HALIL_SAVE));
  } catch {
    return { kind: 'none' };
  }
}
/** Returns false when the browser would not store it. */
export function store(to: Store, inputs: readonly Input[]): boolean {
  try {
    to.setItem(HALIL_SAVE, encode(inputs));
    return true;
  } catch {
    return false;
  }
}
export function clear(from: Store): void {
  try {
    from.removeItem(HALIL_SAVE);
  } catch {}
}
