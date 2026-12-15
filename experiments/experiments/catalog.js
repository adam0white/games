// The all-games page (the site root, files in experiments/all/) shows MAIN. The small games have their own list
// (experiments/small/catalog.js). EXPERIMENTS, TRIALS and UNLISTED track pages by category. The old index at /experiments/ redirects to /.
// One entry per game: [address, title, one line]. scripts/lab-catalog.test.mjs fails when a folder in experiments/
// is on none of these lists and not in SMALL (by its href), or on two, so a new game cannot be left off.
// When a game is archived or folded, take its line out. When an experiment graduates to the small games, move it
// to experiments/small/catalog.js (its href can stay a top-level address, as the ten of 2026-11-29 did).

// The bigger games, linked straight from the all-games page, in the order it shows them (lines and order chosen
// 2026-11-29 by blind judging; experiments/all/NOTES.md). An optional fourth item holds facts for that page:
// players, how the game is played, in the words experiments/small/catalog.js uses: 'solo' (one player), 'same-phone'
// (two on one phone), 'friend-link' (a friend by link or room code), 'online' (strangers matched online). List every
// way the game offers; the page shows them on the card and filters by them: Solo ('solo'), With a friend ('same-phone'
// or 'friend-link') and Online ('online'). trTitle: the game's own Turkish title, only where the game itself shows one
// (its words.js), so the all-games page and /today/ call it what the game calls it.
export const MAIN = [
  ['/lantern/', 'Lantern', 'Steer a little boat down a dark river and keep its flame lit until dawn.', { players: ['solo', 'same-phone', 'friend-link', 'online'], trTitle: 'Fener' }], // Duet: two thumbs on one phone; Race: a quick race or a room code; Pass the Flame: a relay handed on by link
  ['/ant-promotion/', 'Ant Promotion', 'Start as an ant, eat weaker animals, and pick what you become next.', { players: ['solo'], trTitle: 'Karınca Terfisi' }],
  ['/kitchen/', 'Sky Kitchen', 'Catch falling food on a tray and cook it to fill guests’ orders.', { players: ['solo'] }],
  ['/haul/', 'Haul', 'Split 20 ants between pulling a cracker home and gathering sugar.', { players: ['solo', 'friend-link', 'online'] }], // Practice against a bot, Invite a friend, Find a rival and Ranked
  ['/cinderhill/', 'Cinderhill', 'Dig a nest, draw scent trails to food, and outlast a rival ant colony.', { players: ['solo', 'friend-link'] }],
  ['/exile/', 'Exile', 'Build a forest camp, fend off a raid, then march on your brother’s keep.', { players: ['solo'] }],
  ['/crumbwar/', 'Crumbwar', 'Lead a colony in a busy room: carry food home, bite rivals, grow.', { players: ['online'] }], // bots fill an empty room
  ['/defence/', 'Body Defense', 'Hold five places in one small body with immune cells you open, grow and signal.', { players: ['solo'], trTitle: 'Vücut Savunması' }],
  ['/fox/', 'The Fox Ate the Moon', 'Tell one tale with a paper moon, teach it to a friend, and grow a theatre around your own hands.', { players: ['solo'] }],
];

// The Story filter has its own order and never adds to the main filters. Lines are shortened from
// games/<slug>/index.html.
export const STORY = [
  ['/murmur/', 'The Two Voices', 'Spend six days as one of the voices in Dilan’s head.', 'Altı gün boyunca Dilan’ın zihnindeki seslerden biri ol.'],
  ['/stairwell/', 'The Stairwell', 'Look after seven flats and listen to what the residents tell you.', 'Yedi daireli bir apartmana göz kulak ol, sakinlerini dinle.'],
  ['/watch/', 'The Night Watch', 'Assign watchers at dusk, then carry the lantern through a walled village.', 'Gün batımında nöbetçileri görevlendir, sonra surlarla çevrili köyde feneri taşı.'],
  ['/pass/', 'The Pass', 'Run six dinner services in your late aunt’s restaurant.', 'Teyzenden kalan restoranda altı akşam servisini yönet.'],
  ['/glance/', 'Glance', 'Work the night desk through a stormy week and read what the keepers saw.', 'Fırtınalı bir hafta boyunca gece nöbeti tut ve görevlilerin gördüklerini oku.'],
  ['/rope/', 'The Rope', 'Lead five people up a mountain and back.', 'Beş kişiye dağa çıkarken ve dönerken liderlik et.'],
];

// Stand-alone experiments, each waiting for a play and a decision: fold into a bigger game, move to small games, or drop.
// Empty since 2026-11-29: the owner moved all ten into the small games ("Other experiments can be moved into small
// games"); they keep their addresses and are listed in experiments/small/catalog.js. Two Advisors, Body Defence, Know
// Each Other and Intern to CEO were added here later and moved the same way on 2026-12-02 ("All 3 experiments are nice
// and should be graduated"). How to move one: docs/runbooks/small-games.md.
export const EXPERIMENTS = [
  ['/hillfall/', 'Hillfall', 'A quick 3D ant war: feed the hill, take the stumps, bring the rival hill down.', { players: ['solo'] }], // the big-leap proof build, 2026-12-15 (docs/big-leap.md)
];

// Trial pages for a bigger game (notes in experiments/all/NOTES.md). Fourth item: the game it is for.
export const TRIALS = [
];

// Pages reachable by address or redirect that are absent from the public game lists.
export const UNLISTED = [
  ['/saves/', 'Archived game saves', 'Export the saves from games that have closed.'],
];

// The all-games page's address, and the other pages it links to as one card each.
export const ALL_HOME = '/';
export const SMALL_HOME = '/small/';
export const STORY_HOME = '/?who=story';
