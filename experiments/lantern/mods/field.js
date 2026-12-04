// Force field (round eighteen-A). The shop's Long field stat as a knob: a force field from a pickup lasts 4 s, 5.5 s with b1 and 7 s
// with b2 (sim.js FIELD + 1.5 × level), shown as ×1.38 and ×1.75. It is only an easy side: the default is the plain field. startRun (index.js) sets s.st.barrier, so
// a save that bought Long field steps exactly as before (grant).
import { FIELD } from '../sim.js?v=27';
export default {
  id: 'field', bit: 13, group: 'boat', conflicts: [],
  name: { en: 'Force field', tr: 'Kalkan' },
  rule: { en: 'How long a force field from a pickup lasts.', tr: 'Toplanan bir kalkanın ne kadar sürdüğü.' },
  steps: [['b2', 2], ['b1', 1], ['x1', 0]], def: 'x1', legacy: 'b1',
  grant: code => (code === 'b1' || code === 'b2' ? ['barrier', Number(code[1])] : null),
  label: code => (code === 'x1' ? '×1' : `×${Math.round(100 * (FIELD + 1.5 * Number(code[1])) / FIELD) / 100}`),
  k: () => ({}),
  nums: (s, v) => [['ncField', `×${Math.round(100 * (FIELD + 1.5 * v) / FIELD) / 100}`]],
};
