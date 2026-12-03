// Body Defence: the sites of the campaign, as data. Pure (no window): sim.js, the bots and the page all read it.
// A site is a map (paths from gaps to the vessel, spots for pools, tissue cells), a list of waves, the kinds of pool
// offered there, an optional rule, and its third mark. Every site is drawn in the same 360 x 600 world.
//
// A wave is a list of groups: [kind, count, lane, gap in seconds, start offset in seconds, health factor (default 1)].
// lane is a path number, or 'a' for "alternate over the gaps open in this wave" (`open`, default every gap).
// `floor` (0.3.3): by wave about to begin (0 = the first), the least tissue from which the place's plan (the `sensible`
// bot, its own board) still holds on half of 20 seeds. A second chance that would begin below it is not offered
// (sim.hopeless). Measured, not chosen: check.mjs holds two points of each against the sim.

// The round 2 gut waves, kept exactly: a run saved under defence:run:v1 continues on these (opts.classic).
export const CLASSIC_WAVES = [
  [['bac', 6, 0, 2.6, 0, 0.4]],
  [['bac', 10, 'a', 1.8, 0]],
  [['vir', 6, 1, 1.6, 0], ['bac', 5, 0, 2.4, 2]],
  [['bac', 16, 'a', 1.1, 0], ['bac', 5, 'a', 3, 6, 1.7]],
  [['vir', 12, 'a', 1.0, 0], ['bac', 8, 'a', 1.8, 3]],
  [['bac', 24, 'a', 0.75, 0], ['vir', 6, 'a', 1.5, 6]],
  [['fun', 1, 0, 1, 2], ['bac', 12, 'a', 1.1, 0], ['vir', 8, 1, 1.2, 8]],
  [['fun', 2, 'a', 9, 0], ['bac', 22, 'a', 0.85, 1], ['vir', 12, 'a', 1.0, 5]],
];

export const SITES = {
  // 1. The gut lining: two paths that cross. The teaching site; the map of rounds 1 and 2.
  gut: {
    id: 'gut', n: 1, base: 0, vit: 32, prot: 6, firstAt: 15, calm: 14, signalFrom: 2, ring: 170, feed: 7, col: [2.2, 4, 24], aid: [3, 8],
    kinds: ['eat', 'rush', 'mark'], branches: false, rule: null, third: 'lean', floor: [0, 3, 3, 3, 3, 3, 3, 2],
    foes: ['bac', 'vir', 'fun'],
    lanes: [
      [[90, 30], [90, 150], [42, 222], [58, 320], [150, 378], [122, 470], [104, 610]],
      [[270, 30], [270, 150], [318, 222], [302, 320], [210, 378], [238, 470], [256, 610]],
    ],
    niches: [[152, 176], [208, 176], [112, 292], [248, 292], [180, 322], [180, 430], [52, 446], [308, 446]],
    hosts: [[120, 230, 0], [240, 230, 1], [84, 410, 0], [276, 410, 1]],
    crossing: [4, 5],
    waves: [
      [['bac', 6, 0, 2.6, 0, 0.4]],
      [['bac', 10, 'a', 1.8, 0]],
      [['vir', 4, 1, 2.2, 0], ['bac', 5, 0, 2.4, 2]],
      [['bac', 11, 'a', 1.4, 0], ['bac', 2, 'a', 3.6, 7, 1.5]],
      [['vir', 6, 'a', 1.6, 0], ['bac', 8, 'a', 1.9, 3]],
      [['bac', 16, 'a', 1.0, 0], ['vir', 4, 'a', 1.8, 6]],
      [['fun', 1, 0, 1, 2, 0.7], ['bac', 10, 'a', 1.2, 0], ['vir', 5, 1, 1.5, 8]],
      [['fun', 2, 'a', 9, 0, 0.8], ['bac', 14, 'a', 1.05, 1], ['vir', 6, 'a', 1.4, 5]],
    ],
  },
  // 2. The airway: one long path with three bends. The breath pushes and stalls what walks it; capsules need a mark
  // before anything can hold them; the second growth is a choice of two.
  airway: {
    id: 'airway', n: 2, base: 1, vit: 22, prot: 7, firstAt: 15, calm: 14, signalFrom: 1, pile: true, surge: true, ring: 250, rest: [200, 330], col: [1.4, 3, 20],
    kinds: ['eat', 'rush', 'mark'], branches: true, rule: 'breath', third: 'calm', floor: [0, 4, 4, 4, 2, 2, 2, 2],
    foes: ['bac', 'cap', 'vir', 'fun'],
    lanes: [[[70, 30], [70, 120], [290, 170], [290, 262], [70, 318], [70, 402], [250, 458], [250, 610]]],
    niches: [[150, 84], [242, 218], [150, 250], [118, 360], [190, 392], [306, 500], [190, 486]],
    hosts: [[322, 222, 0], [38, 358, 0], [296, 424, 0]],
    crossing: [4, 6],
    waves: [
      [['bac', 6, 0, 2.6, 0, 0.5]],
      [['cap', 3, 0, 4, 0, 0.8], ['bac', 6, 0, 2.2, 2, 0.8]],
      [['vir', 8, 0, 1.4, 0], ['bac', 6, 0, 2, 3]],
      [['bac', 14, 0, 1.1, 0], ['cap', 6, 0, 2.6, 4]],
      [['cap', 11, 0, 1.7, 0], ['vir', 9, 0, 1.2, 5]],
      // 0.3.2: with the fairer economy (the wide ring, first aid) the last three waves each send one more of each kind
      // 0.3.3: the collector's ring takes in the whole path (250) and there is no first aid here (it lives on the
      // teaching place only), so income is earned, not given, and the screen names what each threat needs. The waves
      // are the 0.3.2 ones: larger last waves were tried (+8%, +15%) and dropped, see NOTES.md.
      [['bac', 25, 0, 0.75, 0], ['cap', 10, 0, 2.1, 6]],
      [['fun', 1, 0, 1, 2], ['cap', 14, 0, 1.45, 0], ['bac', 12, 0, 1.1, 6]],
      [['fun', 1, 0, 1, 0], ['bac', 23, 0, 0.8, 2], ['cap', 14, 0, 1.35, 4], ['vir', 12, 0, 1, 8], ['bac', 8, 0, 0.45, 20]],
    ],
  },
  // 3. Skin, a scraped knee: three gaps. The wound knits from the edges, so the left gap closes after wave 3 and the
  // right one after wave 6. Clusters break into small ones under a rusher's burst; the helper cell arrives.
  skin: {
    id: 'skin', n: 3, base: 1, vit: 24, prot: 9, firstAt: 15, calm: 14, signalFrom: 1, pile: true, ring: 250, col: [1.4, 3, 20],
    kinds: ['eat', 'rush', 'mark', 'help'], branches: true, rule: 'knit', third: 'clean', floor: [0, 8, 8, 7, 7, 3, 3, 2, 2],
    foes: ['bac', 'clu', 'vir', 'cap', 'fun'],
    lanes: [
      [[70, 30], [70, 170], [120, 270], [120, 390], [150, 470], [140, 610]],
      [[180, 30], [180, 150], [120, 270], [120, 390], [150, 470], [140, 610]],
      [[290, 30], [290, 190], [240, 300], [240, 400], [212, 470], [222, 610]],
    ],
    niches: [[125, 104], [236, 108], [48, 246], [180, 318], [62, 356], [300, 316], [182, 418], [92, 490], [272, 490]],
    hosts: [[212, 170, 1], [316, 244, 2], [76, 424, 1], [292, 420, 2]],
    crossing: [3, 6],
    open: [[0, 1, 2], [0, 1, 2], [0, 1, 2], [1, 2], [1, 2], [1, 2], [1], [1], [1]],
    waves: [
      [['bac', 6, 1, 2.6, 0, 0.5]],
      [['clu', 2, 1, 5, 0, 0.7], ['bac', 5, 'a', 2.6, 2, 0.7]],
      [['vir', 6, 2, 1.6, 0], ['clu', 3, 'a', 3.6, 3, 0.8], ['bac', 4, 'a', 2.6, 5, 0.8]],
      [['clu', 5, 'a', 3, 0], ['bac', 7, 'a', 1.8, 4]],
      // 0.3.3: the ring takes in the whole wound (250) and there is no first aid here, so waves 5 to 9 each send one or
      // two more of each kind (about a fifth): with the 0.3.2 waves a newcomer held the knee on 83% and a random player on 8%.
      [['cap', 5, 'a', 2.8, 0], ['vir', 8, 'a', 1.3, 4], ['clu', 4, 'a', 3.2, 6]],
      [['clu', 8, 'a', 2.3, 0], ['bac', 11, 'a', 1.3, 5]],
      [['fun', 1, 1, 1, 2], ['clu', 6, 1, 2.6, 0], ['bac', 9, 1, 1.4, 6]],
      [['cap', 5, 1, 2.2, 0], ['clu', 7, 1, 2.3, 3], ['vir', 9, 1, 1.2, 8]],
      [['fun', 2, 1, 10, 0], ['clu', 10, 1, 2.1, 1], ['bac', 10, 1, 1.2, 5]],
    ],
  },
  // 4. The gum line: one winding path and two patches of film (plaque: bacteria living in a slime they make). What
  // walks under a standing patch cannot be touched. An eater pool whose ring reaches a patch peels it, and it never
  // forms where an eater reaches. The first patch stands from the start; the second forms after wave 3. Calmer than
  // the knee: one new idea.
  gum: {
    id: 'gum', n: 4, base: 1, vit: 24, prot: 9, firstAt: 15, calm: 16, signalFrom: 1, pile: true, ring: 250, col: [1.4, 3, 20],
    kinds: ['eat', 'rush', 'mark', 'help'], branches: true, rule: 'film', third: 'bare', floor: [0, 9, 8, 5, 5, 1, 1, 1],
    foes: ['bac', 'vir', 'cap', 'fun'],
    lanes: [[[290, 30], [290, 150], [90, 210], [90, 330], [270, 390], [270, 470], [150, 520], [150, 610]]],
    films: [{ x: 90, y: 270, r: 100, from: 0 }, { x: 250, y: 440, r: 88, from: 3 }],
    niches: [[226, 96], [130, 150], [150, 256], [34, 270], [190, 318], [212, 440], [326, 430], [92, 500]],
    hosts: [[330, 200, 0], [40, 380, 0], [320, 340, 0]],
    crossing: [2, 5],
    waves: [
      [['bac', 6, 0, 2.6, 0, 0.5]],
      [['bac', 8, 0, 2.2, 0, 0.8], ['vir', 3, 0, 2.4, 4]],
      [['cap', 4, 0, 3.4, 0, 0.8], ['bac', 10, 0, 1.8, 2]],
      [['bac', 12, 0, 1.4, 0], ['vir', 10, 0, 1.3, 4]],
      [['cap', 11, 0, 1.9, 0], ['bac', 10, 0, 1.6, 4]],
      [['vir', 15, 0, 1.05, 0], ['bac', 16, 0, 1.15, 3]],
      [['fun', 1, 0, 1, 2], ['cap', 14, 0, 1.5, 0], ['bac', 14, 0, 1.2, 6]],
      [['fun', 1, 0, 1, 0], ['bac', 18, 0, 0.95, 2], ['cap', 13, 0, 1.45, 4], ['vir', 14, 0, 1.0, 8]],
    ],
  },
  // The tear current carries untagged pathogens from the left approach onto the right route at the shared bend.
  eye: {
    id: 'eye', n: 5, base: 1, vit: 22, prot: 7, firstAt: 15, calm: 14, signalFrom: 1, pile: true, ring: 250, col: [1.4, 3, 20],
    kinds: ['eat', 'rush', 'mark', 'help'], branches: true, rule: 'tears', third: 'clear', floor: [0, 9, 9, 8, 7, 6, 4, 3, 2],
    foes: ['bac', 'vir', 'cap', 'fun'],
    lanes: [
      [[70, 30], [70, 135], [180, 222], [110, 338], [104, 448], [122, 610]],
      [[290, 30], [290, 135], [180, 222], [250, 338], [256, 448], [238, 610]],
    ],
    tear: { x: 180, y: 222, d: 105 + Math.hypot(110, 87) },
    niches: [[128, 213], [247, 139], [180, 285], [62, 347], [298, 347], [135, 420], [225, 420], [180, 492]],
    hosts: [[36, 204, 0], [320, 226, 1], [146, 464, 0], [216, 462, 1]],
    crossing: [2, 6],
    waves: [
      [['bac', 7, 0, 2.55, 0, 0.65]],
      [['bac', 10, 'a', 1.7, 0, 0.5525], ['vir', 4, 0, 2.1, 6, 0.65]],
      [['cap', 5, 0, 2.6, 0, 0.5525], ['bac', 9, 1, 1.55, 3, 0.65]],
      [['bac', 13, 0, 1.15, 0, 0.65], ['vir', 9, 1, 1.35, 4, 0.65]],
      [['cap', 10, 'a', 1.5, 0, 0.65], ['bac', 14, 'a', 1.05, 4, 0.65]],
      [['vir', 12, 'a', 1.2, 0, 0.65], ['bac', 16, 'a', 1.0, 2, 0.65]],
      [['fun', 1, 1, 1, 3, 0.75], ['cap', 10, 0, 1.6, 0, 0.75], ['bac', 14, 'a', 1.1, 5, 0.75]],
      [['bac', 18, 'a', 0.95, 0, 0.75], ['vir', 13, 'a', 1, 4, 0.75], ['cap', 11, 1, 1.3, 8, 0.75]],
      [['fun', 2, 'a', 8, 2, 0.75], ['bac', 22, 'a', 0.85, 0, 0.75], ['cap', 12, 'a', 1.35, 4, 0.75], ['vir', 13, 'a', 1.15, 9, 0.75]],
    ],
  },
};
export const ORDER = ['gut', 'airway', 'skin', 'gum', 'eye'];
// One more tissue site is planned.
export const PLANNED = ['tonsil'];
export const siteOf = id => SITES[id] ?? SITES.gut;

// Challenge data overlays the same maps. Review the first-place teaching wave with the regular wave table.
const changeGroups = (waves, kind, after, change) => waves.map((wave, w) => w < after ? wave :
  wave.map(group => group[0] === kind ? change(group) : group));
export const WILD_SITES = {
  gut: { ...SITES.gut, waves: changeGroups(SITES.gut.waves, 'bac', 1,
    ([k, n, l, gap, ...rest]) => [k, Math.ceil(n * 3.3), l, gap / 3.3, ...rest]) },
  airway: { ...SITES.airway, foeSpeed: 1.7 },
  skin: { ...SITES.skin, waves: changeGroups(SITES.skin.waves, 'clu', 2,
    ([k, n, l, gap, offset, hp = 1]) => [k, n, l, gap, offset, hp * 7]) },
  gum: { ...SITES.gum, films: [...SITES.gum.films, { x: 152, y: 350, r: 130, from: 6 }] },
  eye: { ...SITES.eye, tagTime: 0.25 },
};
