// The gardens, by hand. sim.js build() turns each into a playable garden and applies the difficulty gradient
// (patch width, spare seeds, wind strength, bird pace) from the garden's place in this list.
//   soil  [x, y, w]            a patch to bloom
//   pods  [x, y, w, ring]      a patch that, once bloomed, blooms every open patch within `ring` of its centre
//   rock, water, thorn, lily   [x, y, w]   stone bounces, water and thorns take the seed, a lily holds one over water
//   walls [x, y, h, twig]      a wall seeds bounce off; a twig fence (twig = 1) breaks for an acorn
//   bees  [x, y, vx, vy]       a bee carries a seed along its arrow
//   birds [x0, x1, y, phase]   a bird flying back and forth that eats dandelions and puffs
//   thistle [x, y, reach]      the rival: after each of your throws it slings to the nearest open patch within reach
//   wind  1 or -1              gusts, starting toward the right (1) or the left (-1)
//   a, p, more                 acorns and puffs in the pouch, and dandelions beyond par + the gradient's spare;  par: fewest throws known (bots.mjs --search checks it)
//   idea                       the new thing this garden shows, named in the page's words table
export const RAW = [
  { k: 'first', idea: 'pull', soil: [[130, 386, 215], [40, 270, 110]], par: 2 },
  { k: 'step', idea: 'step', soil: [[185, 400, 120], [40, 285, 115], [220, 170, 100]], par: 3 },
  { k: 'burst', idea: 'pod', pods: [[145, 345, 80, 135]], soil: [[50, 275, 80], [235, 270, 80], [240, 430, 85], [150, 150, 80]], par: 2 },
  { k: 'pick', idea: 'pick', soil: [[200, 410, 100], [45, 300, 95], [235, 205, 95], [280, 485, 70]], water: [[120, 535, 240]], par: 4 },
  { k: 'stone', idea: 'hazard', rock: [[139, 464, 58]], water: [[120, 530, 240]], thorn: [[150, 330, 60]], soil: [[220, 394, 98], [45, 275, 92], [225, 160, 92]], par: 3 },
  { k: 'wall', idea: 'wall', walls: [[185, 0, 350]], soil: [[30, 330, 90], [230, 440, 90], [240, 300, 90], [30, 190, 90], [245, 160, 85]], par: 5 },
  { k: 'wind', idea: 'wind', wind: 1, water: [[120, 535, 240]], soil: [[200, 400, 100], [40, 290, 95], [220, 180, 95]], par: 3 },
  { k: 'chain', idea: 'chain', wind: 1, pods: [[140, 420, 70, 135], [70, 330, 70, 135]], soil: [[265, 385, 70], [40, 215, 70], [250, 230, 70], [130, 225, 60]], par: 2 },
  { k: 'acorn', idea: 'acorn', a: 1, walls: [[180, 0, 560, 1]], soil: [[30, 380, 90], [220, 430, 90], [240, 300, 90], [230, 170, 90]], par: 4 },
  { k: 'bird', idea: 'bird', birds: [[60, 300, 330]], soil: [[210, 410, 95], [40, 290, 90], [220, 180, 90], [60, 140, 80]], par: 4 },
  { k: 'lily', idea: 'lily', water: [[100, 480, 260]], lily: [[170, 300, 60]], soil: [[30, 360, 85], [265, 400, 80], [250, 178, 80]], par: 4 },
  { k: 'puff', idea: 'puff', p: 2, more: 1, soil: [[200, 410, 100], [40, 150, 90], [250, 185, 80]], par: 3 },
  { k: 'exam', idea: '', birds: [[60, 300, 250]], lily: [[160, 420, 50]], pods: [[150, 300, 70, 155]], soil: [[40, 400, 85], [250, 400, 85], [40, 210, 80], [255, 210, 80], [150, 150, 70]], par: 2 },
  { k: 'thistle', idea: 'thistle', a: 2, more: 1, thistle: [300, 420, 150], soil: [[190, 400, 90], [40, 300, 90], [230, 270, 90], [60, 170, 90]], par: 4 },
  { k: 'bee', idea: 'bee', bees: [[170, 330, 90, -330]], soil: [[210, 430, 90], [230, 150, 90], [40, 200, 90]], par: 3 },
  { k: 'race', idea: 'race', a: 1, thistle: [300, 250, 150], soil: [[215, 300, 80], [225, 150, 80], [100, 210, 75], [40, 330, 80], [150, 420, 90]], par: 6 },
  { k: 'fence', idea: '', a: 1, start: [250, 510, 95], walls: [[150, 200, 360, 1]], thistle: [320, 150, 120], pods: [[40, 430, 70, 130]], soil: [[45, 320, 70], [50, 520, 70], [230, 380, 80], [250, 250, 80]], par: 3 },
  { k: 'gust', idea: '', p: 1, wind: -1, water: [[120, 535, 240]], pods: [[125, 230, 72, 165]], soil: [[200, 420, 90], [40, 330, 80], [250, 140, 80], [40, 120, 70]], par: 2 },
  { k: 'flock', idea: '', birds: [[40, 320, 360], [320, 40, 215, 150]], walls: [[180, 250, 130]], pods: [[60, 290, 60, 120], [240, 290, 60, 120]], soil: [[150, 430, 80], [40, 180, 70], [250, 180, 70], [30, 400, 60], [280, 400, 60], [150, 110, 60]], par: 4 },
  { k: 'siege', idea: '', a: 1, thistle: [180, 300, 135], pods: [[40, 420, 60, 150]], soil: [[230, 400, 80], [60, 250, 75], [250, 220, 75], [150, 160, 70], [150, 440, 60]], par: 6 },
  { k: 'hive', idea: '', bees: [[110, 360, -40, -330], [250, 250, 60, -330]], water: [[110, 535, 250]], pods: [[150, 90, 60, 140]], soil: [[230, 430, 80], [40, 190, 70], [260, 110, 70], [50, 60, 60], [150, 200, 60]], par: 3 },
  { k: 'cross', idea: '', wind: 1.3, water: [[100, 530, 260], [0, 300, 60]], lily: [[150, 380, 46]], thorn: [[160, 250, 50]], soil: [[250, 440, 70], [60, 290, 70], [240, 300, 70], [130, 170, 70], [270, 150, 60]], par: 5 },
  { k: 'thicket', idea: '', a: 2, birds: [[40, 320, 330]], walls: [[200, 0, 260, 1]], thistle: [310, 130, 130], pods: [[240, 420, 60, 130]], soil: [[40, 400, 70], [60, 270, 70], [240, 280, 70], [250, 200, 60], [80, 140, 70], [150, 340, 60]], par: 6 },
  { k: 'full', idea: '', a: 1, p: 1, more: 1, wind: -1, birds: [[60, 300, 205]], thistle: [320, 330, 125], water: [[110, 535, 250]], pods: [[150, 400, 60, 125], [60, 270, 60, 125], [200, 150, 60, 125]], soil: [[250, 440, 70], [40, 400, 60], [250, 290, 70], [150, 250, 50], [60, 140, 60], [290, 110, 60], [140, 60, 60]], par: 5 },
];
