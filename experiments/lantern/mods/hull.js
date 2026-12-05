// Hull (round eighteen-B; owner: "tiny or giant boat (visual, and as a separate knob, real)"). The real one: the boat's size in the sim,
// from half to three times its own. Rocks, walls and pickups all meet the bigger or smaller boat (sim.js boat() reads s.hull). It opens
// after night 50 is beaten (unlocks.js, kind 'beyond'). The page's Giant boat look only draws the boat bigger; this knob is the one the
// river feels.
export default {
  id: 'hull', bit: 15, group: 'beyond', conflicts: [],
  name: { en: 'Hull', tr: 'Tekne gövdesi' },
  rule: { en: 'The boat itself is smaller or bigger, for the rocks as well as for you.', tr: 'Teknenin kendisi küçülür ya da büyür; kayalar için de, senin için de.' },
  steps: [['h0.5', 0.5], ['h0.75', 0.75], ['x1', 1], ['h1.5', 1.5], ['h2', 2], ['h3', 3]], def: 'x1', legacy: 'h2',
  label: code => (code === 'x1' ? null : `×${code.slice(1)}`),
  fine: true, grow: 'ratio', bound: [0.2, 4],
  ext: { lo: [['h0.33', 0.33], ['h0.27', 0.27], ['h0.23', 0.23]], hi: [['h3.5', 3.5], ['h3.7', 3.7], ['h3.9', 3.9]] },
  k: () => ({}),
  start(r) { r.s.hull = r.v.hull; },
  nums: (s, v) => [['ncHull', `×${Math.round(v * 100) / 100}`]],
};
