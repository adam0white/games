// The one list of what the all-games page (the site root, files in experiments/all/) and the experiments page (/experiments/) show. Small games have their
// own list (experiments/small/catalog.js); the story games are listed on the Human Framework site.
// One entry per game: [address, title, one line]. scripts/lab-catalog.test.mjs fails when a folder in experiments/
// is on none of these lists and not in SMALL (by its href), or on two, so a new game cannot be left off. That page was /lab/ until 2026-11-28, and the trials were /lab/<name>/.
// When a game is archived or folded, take its line out. When an experiment graduates to the small games, move it
// to experiments/small/catalog.js (its href can stay a top-level address, as the ten of 2026-11-29 did).

// The bigger games, linked straight from the all-games page.
export const MAIN = [
  ['/lantern/', 'Lantern', 'Carry the light down the river to dawn. Spark, Tide, Duet and Race modes, and Pass the Flame, a relay by link.'],
  ['/ant-promotion/', 'Ant Promotion', 'Start as an ant, eat what is weaker than you, and pick what you become next.'],
  ['/kitchen/', 'Sky Kitchen', 'Catch falling ingredients, cook them, serve guests and grow a food cart into a restaurant.'],
  ['/cinderhill/', 'Cinderhill', 'Ant colony strategy: dig a nest, raise castes, hold trails and outlast a rival colony. Missions, a tree to grow, rooms with a friend.'],
  ['/exile/', 'Exile', 'A banished heir founds his own kingdom in a forest camp. Third person, made in Unity, best on a computer.'],
  ['/haul/', 'Haul', 'Split twenty ants between hauling a cracker and banking sugar to outscore your rival.'],
  ['/crumbwar/', 'Crumbwar', 'Join a room of ant colonies in Classic, Feast or Rush.'],
];

// Stand-alone experiments, each waiting for a play and a decision: fold into a bigger game, move to small games, or drop.
// Empty since 2026-11-29: the owner moved all ten into the small games ("Other experiments can be moved into small
// games"); they keep their addresses and are listed in experiments/small/catalog.js.
export const EXPERIMENTS = [];

// Trial pages for a bigger game (notes in experiments/all/NOTES.md). Fourth item: the game it is for.
export const TRIALS = [
];

// The all-games page's address, and the other pages it links to as one card each.
export const ALL_HOME = '/';
export const SMALL_HOME = '/small/';
export const EXPERIMENTS_HOME = '/experiments/';
export const STORY_HOME = 'https://human.adamwhite.work/games/';
