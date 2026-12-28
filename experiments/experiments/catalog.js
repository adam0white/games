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
// (its words.js), so the all-games page and /today/ call it what the game calls it. story: a story game (the Story filter).
// The game's slug: the last part of its address. Thankful Garden kept /small/thankful/ when it moved here (2026-12-23), so an
// address may have two parts; nothing else should take an address apart by itself.
export const slugOf = href => href.split('/').filter(Boolean).at(-1) ?? '';

export const MAIN = [
  ['/lantern/', 'Lantern', 'Steer a boat down a dark river and keep its flame lit until dawn.', { players: ['solo', 'same-phone', 'friend-link', 'online'], trTitle: 'Fener' }], // Duet: two thumbs on one phone; Race: a quick race or a room code; Pass the Flame: a relay handed on by link
  ['/ant-promotion/', 'Ant Promotion', 'Start as an ant, eat weaker animals and choose what you become next.', { players: ['solo'], trTitle: 'Karınca Terfisi' }],
  ['/kitchen/', 'Sky Kitchen', 'Catch falling food on a tray and cook it to fill your guests’ orders.', { players: ['solo'] }],
  ['/haul/', 'Haul', 'Split your ants between gathering sugar and pulling the cracker home.', { players: ['solo', 'friend-link', 'online'] }], // Practice against a bot, Invite a friend, Find a rival and Ranked
  ['/cinderhill/', 'Cinderhill', 'Dig a nest and lay trails to food to help your colony outlast a rival.', { players: ['solo', 'friend-link'] }],
  ['/exile/', 'Exile', 'Ride with up to five friends. Rebuild the bridge and decide who rules.', { story: true, players: ['solo', 'friend-link'] }],
  ['/crumbwar/', 'Crumbwar', 'Eat food to grow, then hunt smaller ants and dodge the bigger ones.', { players: ['friend-link', 'online'] }], // Classic, Feast and Rush share room links
  ['/defence/', 'Body Defense', 'Grow immune cells and signal them to defend five sites in the body.', { players: ['solo'], trTitle: 'Vücut Savunması' }],
  ['/fox/', 'The Fox Ate the Moon', 'Tell a tale with a paper moon and use the applause to grow a theatre.', { players: ['solo'] }],
  // The story games (owner, 2026-12-15: "just like how Exile is a main game, these are too, just with extra capabilities").
  // Built from games/<slug>/, not experiments/<slug>/. Lines are shortened from games/<slug>/index.html.
  ['/murmur/', 'The Two Voices', 'Be a voice in Dilan’s or Halil’s head. You suggest and they decide.', { players: ['solo'], story: true }],
  ['/stairwell/', 'The Stairwell', 'Make deliveries and earn the residents’ votes for a caretaker’s bonus.', { players: ['solo'], story: true }],
  ['/watch/', 'The Night Watch', 'Post watchers at dusk and carry the lantern to guard a walled village.', { players: ['solo'], story: true }],
  ['/pass/', 'The Pass', 'Assign jobs in your aunt’s kitchen and earn enough to pay the bank.', { players: ['solo'], story: true }],
  ['/glance/', 'Glance', 'Read the keepers’ reports and decide how much water to let downstream.', { players: ['solo'], story: true }],
  ['/rope/', 'The Rope', 'Lead five people up a mountain and decide when to turn back together.', { players: ['solo'], story: true }],
  // Moved from the small games on 2026-12-23 (owner's pick); their addresses did not move.
  ['/advisors/', 'Two Advisors', 'Hear two advisers and make choices as your village faces winter.', { players: ['solo'], trTitle: 'İki Danışman' }],
  ['/pair/', 'Know Each Other', 'Answer questions about yourself and guess how your friend answers.', { players: ['same-phone', 'friend-link'], trTitle: 'Birbirimizi Tanıyor muyuz?' }],
  ['/small/thankful/', 'Thankful Garden', 'Take a moment for thanks and grow a flower for each one you give.', { players: ['solo'], trTitle: 'Teşekkür Bahçesi' }],
];

// The story games: the main games marked `story`. The people in them are simulated and can say no.
export const STORY = MAIN.filter(([, , , more]) => more?.story);

// Stand-alone experiments, each waiting for a play and a decision: fold into a bigger game, move to small games, or drop.
// Empty since 2026-11-29: the owner moved all ten into the small games ("Other experiments can be moved into small
// games"); they keep their addresses and are listed in experiments/small/catalog.js. Two Advisors, Body Defence, Know
// Each Other and Intern to CEO were added here later and moved the same way on 2026-12-02 ("All 3 experiments are nice
// and should be graduated"). How to move one: docs/runbooks/small-games.md.
export const EXPERIMENTS = [
];

// Trial pages for a bigger game (notes in experiments/all/NOTES.md). Fourth item: the game it is for.
export const TRIALS = [
];

// Pages outside the home tabs. Public standalone games also appear under
// Notes → Experiments. The archive utility stays a footer link. Tester-only
// shortcuts belong to their own games, outside these three lists.
export const UNLISTED = [
  ['/saves/', 'Archived game saves', 'Export the saves from games that have closed.'],
  ['/nighttrain/', 'The Night Train', 'Build a railway by night with four gangs who remember your word.'],
  ['/threecrowns/', 'Three Crowns', 'Lay one supper table across a valley of people who can say no.'],
  ['/shadow/', 'My Shadow Has Plans', 'Puzzle rooms with a shadow who decides for herself.'],
  ['/substitute/', 'The Substitute', 'Coach three-a-side footballers who sometimes ignore your play.'],
];

// The all-games page's address, and the other pages it links to as one card each.
export const ALL_HOME = '/';
export const SMALL_HOME = '/small/';
export const STORY_HOME = '/?who=story';
