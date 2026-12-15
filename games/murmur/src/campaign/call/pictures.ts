/** Where each moment of the call is seen: the depot, or Halil's kitchen. */
import type { Props, SceneSpec } from '../../ui/scene/types.ts';
import { type Call, type CallId, did, ready } from './rules.ts';

const depot = (minuteOfDay: number, people: string[], props: Props = {}): SceneSpec => ({
  place: 'depot',
  minuteOfDay,
  day: 3,
  people,
  props: { boardRed: 0.2, sheet: true, ...props },
});
/** The radio is gone from the kitchen: it is in the box. */
const kitchen = (minuteOfDay: number, phone: number, props: Props = {}): SceneSpec => ({
  place: 'hl-kitchen',
  minuteOfDay,
  day: 31,
  people: [],
  props: { spot: 1, phone, radio: false, chairOut: true, ...props },
});

export function callPicture(call: Call): SceneSpec {
  const { step } = call;
  if (step.kind === 'open') return depot(1010, ['ece']);
  if (step.kind === 'last') return did(call, 'stay') ? kitchen(1120, 1) : kitchen(1260, 1, { dark: true });
  const open = step.kind === 'card';
  const scenes: Record<CallId, () => SceneSpec> = {
    ring: () => depot(1010, open ? ['ece'] : []),
    plain: () => kitchen(1025, 1, { ready: open && ready(call.before, 'plain') }),
    true: () => kitchen(1060, open && ready(call.before, 'true') ? 2 : 1),
    stay: () => depot(1075, [], { van: false, scanner: false }),
  };
  return scenes[step.id]();
}
