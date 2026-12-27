// Plain data shared by cloudflare.config.ts and the repository checks. It imports nothing, so the checks
// run before dependencies are installed.
export const name = 'games-static';
export const compatibilityDate = '2026-11-05';
// Both are custom domains of this Worker. The first host hands saves to pocketpicnic.party before redirecting.
// See docs/infrastructure.md, "Moving to the second host".
export const playHost = 'play.adamwhite.work';
export const secondHost = 'pocketpicnic.party';
export const siteHosts = [playHost, secondHost];
export const domains = siteHosts;
// The zone of the legacy routes below. Custom domains need no zone.
export const zone = 'adamwhite.work';
// Turned off 2026-12-22 on the owner's assumption, lab-f83 stays open.
// "Let's assume we got the clear and proceed with all the rest of tasks."
// One-line revert for games-static: set this to true to mark Worker and static answers noindex and hide the sitemap.
export const secondHostNoindex = false;
// Paths on the first host awaiting routes or host-keyed protection on the second. Both guards are empty today.
// notesPaths return 404 for files and redirect pages to the first host. playOnlyPaths redirect every request there.
export const notesPaths = [];
export const playOnlyPaths = [];
// Other Workers with routes on both hosts. Haul and Crumbwar retain Arena, carry and health routes on the first host.
export const secondHostRoutes = ['lab-api', 'notes', 'haul', 'crumbwar'];
// The move from play.adamwhite.work to pocketpicnic.party (bead lab-ad73; docs/infrastructure.md "Moving to the second
// host"). Three phases on the first host, by date (ISO, UTC); null means not yet:
//   before handoffFrom: pages as today, plus a short notice that offers to carry the saves over (kit/moved.js), not on
//     the pages in noticeSkip;
//   from handoffFrom: every page address answers with the move page (kit/move-page.js), which reads this origin's own
//     storage, passes it to the second host in top-level navigations and lands on the same path and query there;
//   from redirectFrom: every address gets a 302 to the same path and query on the second host.
// The move page itself, /move/, is served on both hosts in every phase until the first host is removed: after the
// redirect it is the only way left to read the first host's storage.
export const handoffFrom = '2026-12-12T00:00:00Z'; // owner's date; on since 2026-12-12
export const redirectFrom = null; // owner's date: '2027-01-02T00:00:00Z'
export const movePath = 'move';
// Lantern is frozen for the stranger playtest (docs/playtest/lantern-freeze.md): no notice there. The handoff still applies.
export const noticeSkip = ['lantern'];
// Logs, traces and Issues for games-static. cloudflare.config.ts (the cf deploy) reads this; wrangler.jsonc (the
// rollback deploy) repeats it, and scripts/observability.test.mjs keeps the two equal. See workers/OBSERVABILITY.md.
export const observability = {
  enabled: true,
  redactQueryString: true,
  logs: { enabled: true, invocationLogs: true, headSamplingRate: 1 },
  traces: { enabled: true, headSamplingRate: 0.1 },
  issues: { enabled: true },
};
// Top-level paths on play.adamwhite.work that are not games or experiments: /proto/ and /lab/ redirect old
// experiment links (src/worker.mjs), /notes/ and /lab-api/ are other Workers' routes (workers/*/wrangler.jsonc),
// /exile-api/ carries only private Exile room traffic on pocketpicnic.party.
// /account-api/ is the account Worker's route on pocketpicnic.party only (workers/account/wrangler.jsonc), and
// /cdn-cgi/ is Cloudflare's, /r is the visit count (src/visit.mjs). An experiment or game slug may not take one; scripts/experiments.mjs checks.
export const reservedPaths = ['proto', 'lab', 'notes', 'lab-api', 'cdn-cgi', 'crumbwar', 'haul', 'r', 'move', 'exile-api', 'account-api'];
// Legacy per-game origins that still route to this Worker. scripts/check-redirects.mjs verifies this list
// against games.json before every build and deploy.
export const legacyRoutes = [];
// An archived game's old host can still lead to its save export.
export const archivedSavePages = { 'repair.adamwhite.work': '/saves/smallworks/' };
// validateRegistry keeps these hosts apart from games.json's enabled legacy origins.
export const archivedHosts = Object.keys(archivedSavePages);
export const archivedRoutes = archivedHosts.map(host => `${host}/*`);
// /lab/ was retired on 2026-11-28: its index is the site root now (labHome; it was /all/ for a day) and nothing is
// served under it. The page's files are in experiments/all/; src/worker.mjs serves them at the root.
export const labHome = '/';
// Retired home pages. The files beside them, including /experiments/catalog.js, are still assets.
export const rootRedirects = ['/all', '/all/', '/experiments', '/experiments/', '/experiments/index.html'];
// Lab pages that left /lab/ (experiments/all/NOTES.md, archive/README.md): the name under /lab/ and where its
// old address goes. src/worker.mjs answers /lab/<name> and anything under it with a 302 that keeps the query, so
// an entry can be changed or removed later. A page folded into a game points at that game; an archived page
// points at the game it came from. scripts/redirects.test.mjs fails when a name here is still a folder in
// experiments/lab/. One thread edits this list; a builder asks for an entry.
export const labMoved = {
  // Pass the Flame A and B became one mode of Lantern on 2026-11-29. A shared flame link keeps its query and its
  // fragment (the browser carries a fragment across a redirect), and the mode reads both old link formats.
  'flame-a': '/lantern/?mode=flame',
  'flame-b': '/lantern/?mode=flame',
  // Folded into Cinderhill on 2026-11-28 (owner: "Fold other work on cinder hill into this"); pageMoved below covers
  // the addresses they held for a few hours after /lab/ was retired.
  'cinderhill-battle': '/cinderhill/',
  'cinderhill-tournament': '/cinderhill/',
  // Rejected small pages with no parent game go to the all-games page.
  'pisti': '/',
  'night-lamp-keeper': '/',
  'night-kite': '/',
  'night-loaves': '/',
  'hub-a': '/small/',
  'hub-b': '/small/',
  'hub-c': '/small/',
  'lantern-3d': '/lantern/',
  'lantern-spark': '/lantern/?mode=spark',
  'lantern-tide': '/lantern/?mode=tide',
  'lantern-duet': '/lantern/?mode=duet',
  'lantern-race': '/lantern/?mode=race',
  'lantern-ripples': '/lantern/?view=3d',
  'lantern-fp': '/lantern/',
  'lantern-song': '/lantern/',
  'lantern-echo': '/lantern/',
  'lantern-voice': '/lantern/',
  'lantern-rhythm': '/lantern/',
  'ant-nemesis': '/ant-promotion/',
  'ant-wilds': '/ant-promotion/',
  'ant-swarm': '/ant-promotion/',
  'ant-draft': '/ant-promotion/',
  'ant-draft-b': '/ant-promotion/',
  'ant-quests': '/ant-promotion/',
  'ant-nest': '/ant-promotion/',
  'ant-creatures': '/ant-promotion/?look=4',
  'ant-hide': '/ant-promotion/',
  'ant-evolve': '/ant-promotion/',
  'night-flock': '/flock/',
  'night-flock-2': '/flock/',
  'night-vine': '/vine/',
  'boat-b': '/',
  // The small games moved to /small/<name>/ on 2026-11-25, under the home that lists them (experiments/small/).
  'night-bells': '/small/night-bells/',
  'wild-pour': '/small/wild-pour/',
  'night-podwire': '/small/night-podwire/',
  'wild2-face-shift': '/small/wild2-face-shift/',
  'night-channels': '/small/night-channels/',
  'night-sand': '/small/night-sand/',
  'night-splitlight': '/small/night-splitlight/',
  'ring': '/small/ring/',
  'pitch': '/small/pitch/',
  'night-saltplate': '/small/night-saltplate/',
  'night-rubbing': '/small/night-rubbing/',
  'thankful': '/small/thankful/',
};
// Top-level pages that were folded into a game after /lab/ was retired: the name and where it goes. src/worker.mjs
// answers /<name> and anything under it with a 302 that keeps the query. scripts/redirects.test.mjs fails when a
// name here is still a folder in experiments/.
export const pageMoved = {
  'war': '/cinderhill/',
  'cinderhill-battle': '/cinderhill/',
  'cinderhill-tournament': '/cinderhill/',
  // Pass the Flame A and B, one mode of Lantern since 2026-11-29: /flame-a/#f=... lands on /lantern/?mode=flame#f=...
  // and /flame-b/?flame=... on /lantern/?mode=flame&flame=... (the old query joins the target's with "&").
  'flame-a': '/lantern/?mode=flame',
  'flame-b': '/lantern/?mode=flame',
  // Folded on 2026-11-29 (owner: "too elementary", "too basic", "I don't understand Good match"). They had no
  // parent game, so their addresses go to the all-games page. The code is in archive/experiments/.
  'nightshift': '/',
  'boat': '/',
  'breath': '/',
  'matchmaker': '/',
  // Hold Still joined The Night Watch on 2026-12-22 (archive/experiments/holdstill/).
  'holdstill': '/watch/',
  // Otterbend was archived on 2026-12-22 (archive/experiments/otterbend/).
  'otterbend': '/',
  // Fix-It Stall was archived on 2026-12-26 (archive/experiments/fixit/). Old race links land on the small games.
  'fixit': '/small/',
  // The Fox replaced Intern and its five trials on 2026-12-13 (archive/README.md).
  // Hillfall was a test build, live for a few hours on 2026-12-15 (archive/experiments/hillfall/).
  'hillfall': '/cinderhill/',
  'intern': '/fox/',
  'intern-lamp': '/fox/',
  'intern-water': '/fox/',
  'intern-shadow': '/fox/',
  'fox-moon': '/fox/',
  'fox-late': '/fox/',
  // Closed on 2026-12-15. The game addresses and their former export pages lead to the same export.
  'smallworks': '/saves/smallworks/',
  'neighbours': '/saves/neighbours/',
  'lefthand': '/saves/lefthand/',
  'warren': '/saves/warren/',
  'word': '/saves/word/',
};
// Which requests run src/worker.mjs before the static assets. Until 2026-12-09 (launch-scale, 2026-11-30) only the
// addresses the Worker answers itself did; files were served by the assets alone, at no Worker invocation
// (https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Since the move (bead lab-ad73)
// every page address runs the Worker on both hosts, because asset matching ignores the hostname and the first host must
// show the move notice and later the move page on every page. Files are still served by the assets alone: a negative
// pattern wins over '/*', and '*' matches across '/' (checked with wrangler dev on 2026-12-09). Cost: one invocation per
// page view, not per file. The patterns need a folder ('/*/*.js'), so a top-level name such as /sw.js (the legacy host
// below) or /feed.xml still reaches the Worker. HTML reaches the Worker as well.
// Cloudflare accepts at most 100 entries; wrangler.jsonc repeats the list and
// scripts/worker-first.test.mjs keeps the two equal and checks each route.
export const fileTypes = ['js', 'mjs', 'css', 'json', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg', 'ico', 'glb', 'gltf', 'bin', 'gz', 'br',
  'unityweb', 'data', 'mp3', 'ogg', 'wav', 'm4a', 'woff', 'woff2', 'ttf', 'otf', 'txt', 'webmanifest', 'map', 'mp4', 'webm', 'md', 'csv', 'pck', 'whl', 'zip'];
export const workerFirst = ['/*', ...fileTypes.map(ext => `!/*/*.${ext}`)];
export const assets = { notFoundHandling: 'none', runWorkerFirst: workerFirst };
// The Analytics Engine dataset for the anonymous visit count (src/visit.mjs, scripts/referrals.mjs).
export const visitsDataset = 'play_visits';
// The per-address limit on that count (src/visit.mjs): counts per Cloudflare location, so it is approximate. 120 a minute
// leaves room for many phones behind one carrier address and stops one looping script from filling the count.
// The namespace id is this account's only 7101 (lab-ai uses 41xx, crumbwar 7001, cinderhill 7002).
export const visitLimit = { namespace: '7101', simple: { limit: 120, period: 60 } };
