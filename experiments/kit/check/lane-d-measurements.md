# Lane D measurements

## Page load

Raw bytes from the checkout, compared with its starting commit. Each file counts once per page. The count includes the HTML, linked CSS, external scripts, static module dependencies and module preloads. For the rooms it also includes the first idle badge imports and the artwork module used by Daily and Party. For Exile it includes Unity's data, WASM and framework files. Requests below are inferred from these file paths. Browser caches, response compression, API traffic, service workers, manifests injected at runtime and viewport-dependent images can change the totals.

| Page | Bytes before | Bytes after | File requests before / after | JS files before / after | Script entry points |
| --- | ---: | ---: | ---: | ---: | --- |
| Picnic `/` | 223,811 | 224,048 | 25 / 25 | 22 / 22 | `offline`, `hub`, `visit` |
| Pocket `/small/` | 436,201 | 437,109 | 36 / 36 | 33 / 33 | `offline`, `main`, `visit` |
| Daily `/today/` | 386,128 | 386,365 | 40 / 40 | 36 / 36 | `club`, `offline`, `today`, `three`, `visit` |
| Party `/party/` | 424,011 | 424,393 | 44 / 44 | 39 / 39 | `offline`, `party`, `river`, `visit` |
| Body Defense `/defence/` | 589,764 | 590,527 | 31 / 31 | 29 / 29 | `main`, `notes/button`, `took` |
| Sky Kitchen `/kitchen/` | 1,845,756 | 1,846,519 | 150 / 150 | 28 / 28 | `main`, `notes/button`, `visit`, `took` |
| Exile `/exile/` | 13,927,734 | 13,928,267 | 10 / 10 | 7 / 7 | Unity loader and framework, inline boot and kit imports, `visit`, `took` |

Kitchen includes the 118 explicit gzipped model paths (794,604 bytes) and two unique textures (21,567 bytes) from [art.js](../../kitchen/art.js#L78). Exile's `?hf=1` and `?hf=2` add a Worker and its bundle. Picnic's first Lantern still is 7,026, 22,134 or 34,490 bytes depending on the source selected. The Lantern loop adds 398,998 bytes in moving mode. Its neighboring loops, the thumbnail strip, and Party's news images depend on the view, filters, saved state and viewport. Pocket draws card art in JS. None of these seven pages links a web font. Shared sound is generated in code.

Largest locally measurable player files in the experiment lane:

| File | Bytes |
| --- | ---: |
| `exile/Build/webgl.data.unityweb` | 7,495,959 |
| `exile/Build/webgl.wasm.unityweb` | 6,239,117 |
| `exile/hf/exile-hf.js` | 808,531 |
| `lantern/index.html` | 463,439 |
| `all/previews/lantern-loop.webp` | 398,998 |
| `kitchen/vendor/r187/three.core.js` | 395,915 |
| `all/previews/cinderhill-loop.webp` | 391,872 |
| `all/previews/defence-loop.webp` | 390,194 |

The tracked 2,824,020-byte Glance fixture and 1,989,676-byte sibling fixture are test inputs. The registered-game bundle was unavailable as a built artifact. The Unity files, the opt-in HF bundle, and the preview loops have direct readers. The kit phone check and experiment notes stay out of the static build. [build.mjs](../../../scripts/build.mjs#L67)

## Before and after

| Operation | Before | After | Evidence |
| --- | ---: | ---: | --- |
| Formatter constructions across 120 bilingual draws | 240 | 4 | `scripts/i18n.test.mjs` with both Intl constructors counted |
| 1,000 bilingual count/day output pairs | 39.75 ms | 1.41 ms | Node 26.12.0, median of five after one warmup |
| Lab switch reads across 1,200 unrelated storage notifications | 7,200 | 0 | `scripts/lab-client.test.mjs` |
| JSON code units serialized for a 10-record queue write | 6,942 | 3,460 | Instrumented old and new writer, 3,471 stored units both |
| JSON code units serialized for a near-limit queue plus a 200 KB record | 14,639,712 | 1,054,950 | Instrumented writer, 49 records and 1,037,553 stored units both |
| Queue write median in the near-limit case | 1.557 ms | 0.302 ms | 15 Node runs per writer; in-memory storage |
| Regular 512px icon | 66,561 B | 58,502 B | PNG byte count and identical decoded RGBA |
| Maskable 512px icon | 35,863 B | 33,090 B | PNG byte count and identical decoded RGBA |
| Firefly Jar | — | 4,555 B | Optional on-demand module, plus the already-loaded i18n dependency |

## Local storage audit

Limits describe what normal current writers can retain. Fixed-count flags and counters use one key or a fixed row per item. Game saves have variable JSON size within those structures. Older saves, arbitrary migration inputs and edits through devtools can exceed current writer limits.

| Shared write path | Retention |
| --- | --- |
| `kit/save.js`, `kit/settings.js:31–65`, `kit/i18n.js`, `kit/audio.js:102` | Generic wrappers keep the caller's value. Settings keep one string per option plus an optional default. One language and one shared Music switch. |
| `kit/home.js:78–99`, `all/played.js`, `all/rooms.js:72–81`, `small/marks.js:179–222` | One opened/result row per game, fixed visit timestamps and room settings, current three/night records. Daily reads the games' saves. Party keeps a last-open timestamp. Pocket deck order is session storage. |
| `kit/hint.js:247`, `kit/ask.js:80`, `kit/homescreen.js:18–29`, `kit/offline.js:36` | One marker per named hint, feedback or install prompt, plus fixed offline settings. Response copies live in Cache Storage. |
| `kit/club.js:19–33`, `kit/room.js:29–35` | Five clubs. One unpruned resume token per turn-based room code. Relay tokens live in session storage. |
| `kit/account.js:165–209,332`, `kit/save-export.js:161`, `kit/move.js:247–275` | Account metadata scales with the number of save groups and keys. One account-take marker. Transfer/export preserves existing saves. |
| `kit/lab.js:92–114,245–276,367–411` | Fixed consent/identity/channel flags. Queue keeps at most 60 records, 1,048,576 JSON code units, 30 days, 20 attempts. Imported queues now get the same size bound before drainage. Input traces persist through the queue. In-memory trace parts target 64 KiB, at most 120 parts per run, with 20,000 game events and a 384 KiB final-part limit. |

| Game | Local state and retention | Writer |
| --- | --- | --- |
| Lantern | Menu, wallet, records, tutorials, purchases and modes. Five stored rolls, top ten, one daily, 50 numbered bests and 20 beyond. Beyond's old bests still have readers. | `lantern/index.html:976,1146,2247,2334,2405–2417,2964–2970,3116`, `lantern/extras.js:74–92` |
| Ant Promotion | Rank, progress, settings and per-species meadow tallies. | `ant-promotion/index.html:281,326–329`, `ant-promotion/meadow-page.js:25–26` |
| Sky Kitchen | One main state with capped staff and content, story progress, current rush and rival state, plus preferences. | `kitchen/main.js:34–73,892,1414–1443` |
| Haul | Settings, language, casual completions up to three, kit lab queue. | `workers/crumbwar/public/haul/play/haul.js:255,333,523` |
| Cinderhill | Painter and game preferences, finite mission/campaign/lineage trees, unpruned per-room war resume tokens. | `cinderhill/painter.js:25–29`, `cinderhill/game/main.js:22–30`, `cinderhill/war/main.js:71–106`, `cinderhill/war/wire.js:156–172` |
| Exile | Kit lab storage. Unity's game filesystem is IndexedDB. | `exile/index.html:83–114` |
| Crumbwar | Kit settings, lab storage and an update marker. Match state lives on the server. | `workers/crumbwar/public/` |
| Body Defense | Preferences, a run/training checkpoint, finite campaign/awards, up to three unreadable backups. | `defence/main.js:47–104,134`, `defence/campaign.js:6,113,136` |
| The Fox Ate the Moon | One compressed game, with selected/recent takes capped at three per job. Converted saves clear old blobs after a successful save. Legacy Intern saves and separate demo/agent slots remain. | `fox/storage.js:91–96`, `fox/main.js:3722–3756`, `fox/sim.js:268–274` |
| Murmur | Week/side-story checkpoints, call counters and completion markers. Receipts by revision and refs by branch are unpruned so source recovery can read them. Sources live in IndexedDB. | `games/murmur/src/ui/app.ts:109,276`, `ui/cast-chapter.ts:353–369`, `campaign/call/save.ts:28,65` |
| Stairwell | Legacy notebook, migration mark and feedback field. Primary week save is IndexedDB. | `games/stairwell/src/ui/native-storage.ts:16,62,118`, `ui/lab.ts:51` |
| Watch | Look, sound, feedback and cast-source marker. Pages are in IndexedDB. | `games/watch/src/ui/PictureSettings.tsx:4–18`, `ui/exporting.tsx:199`, `watch/store.ts:145,181` |
| Pass | Teaching and feedback switches. Primary save is IndexedDB. | `games/pass/src/ui/teaching.ts:63`, `ui/feedback.ts:124`, `ui/autosave.ts` |
| Glance | One cast checkpoint, pace and feedback. Preparations in IndexedDB. | `games/glance/src/continuity.ts:46`, `ui/app.ts:205,845` |
| Rope | One cast checkpoint, pace and feedback. | `games/rope/src/ui/store.ts:6,128–129`, `game.ts:1137,2899` |
| Night Bells | Stars for 24 nights, latest daily and peal. | `small/night-bells/main.js:24,60–71,208` |
| Wild Pour | Eight stars, one daily and a forecast flag. | `small/wild-pour/main.js:26–46,250,307` |
| Night Podwire | Progress, an 18-plate book and 40 daily results. | `small/night-podwire/main.js:23,86–88` |
| Face Shift | Four classic stars, classic/booth aggregates and one daily. | `small/wild2-face-shift/main.js:20–44,88` |
| Night Channels | Preferences, 30 garden bests, an unpruned integer key per daily win. A tab can still read its active day's key after midnight. | `small/night-channels/main.js:23–25,58–63,238–251,288` |
| Night Sand | Preferences, ten level results and endless best. | `small/night-sand/main.js:21–35` |
| Night Splitlight | 18 plate bests/skips and latest daily. | `small/night-splitlight/main.js:32,366–368,481–492` |
| Ring | Aggregate/night tables and 40 daily rows. | `small/ring/main.js:22–35,143` |
| Pitch | Ladder, fixed book and an unpruned result/replay path per date. Old dates are playable. | `small/pitch/main.js:20–57,665–708` |
| Night Saltplate | 18 plates, one free shape and latest daily. | `small/night-saltplate/main.js:25–27,105,256,276` |
| Carbon Cabinet | Pigment/proof and stars per plate, latest daily and deep-study progress. | `small/night-rubbing/main.js:72–117`, `small/night-rubbing/deep.js:73–87,502–504` |
| Thankful Garden | Unpruned diary. Three lights per day, up to 24 Unicode characters each. Past entries are browsable. | `small/thankful/sim.js:5–9`, `small/thankful/main.js:75–94,132` |
| Fix-It | Campaign/coins and 30 date bests. | `fixit/main.js:29–52,483` |
| Ducklings | 40 level results and one daily. | `ducklings/index.html:282–302,557` |
| Harvest Morning | 30 daily results, 60 payout markers, bounded level and tool arrays. | `harvest/main.js:29–63,300–310` |
| Thumb Duel | Match aggregates and eight ladder rungs. | `duel/main.js:32–58` |
| Alibi | Profile, shift and checkpoint. Two 84-entry daily histories and campaign marks. | `alibi/game.js:30–75,107–118,844,2111` |
| Grapevine | Level progress and unpruned daily stars/late/hops/tier. The active chain and seven replayable dates have readers. | `grapevine/index.html:230–265,280–292,1374–1409` |
| Borrowed Time | Twelve album pages, campaign/gallery and unpruned daily scores that Daily enumerates. | `borrowed/index.html:195–210,1225,1288,2211`, `today/dailies.js:70–72` |
| Night Flock | Twenty levels and stars, one daily and a music flag. | `flock/main.js:29–60,214–223,441` |
| Advisors | Eight village seasons. Two legacy keys remain for migration. | `advisors/index.html:143–180`, `advisors/sim.js:51–53,733–741` |
| Pair | Twelve pairs and 400 prior answers per pair. Pending keys expire after a day. Pair detail and club maps are untrimmed. A stored room token allows reconnection. | `pair/saves.js:21–25,50–129` |
| Seed Sling | Fifteen legacy stars, 24 gardens and unpruned dated bests that can be replayed. | `sling/main.js:25–58,209–210,419–425` |
| Night Vine | Settings, gardens and one daily. | `vine/main.js:34–58,297` |

## Owner handoff

- [all/index.html](../../all/index.html#L43) creates the first-picture preload with an inline script. Move that startup to a same-origin external script and preserve the existing preload-to-`srcset` equality test. The shortcut is shared with the actual selected look and filter.
- [move.js](../move.js#L268) can write an oversized merged queue before the next recording page opens. The transfer owner can apply the retention limits at merge time if the acknowledgement accounts for discarded diagnostic records.
- [all/rooms.js](../../all/rooms.js#L55) loads daily data, news and progress code for both badges. Separating the small amount of data needed for each badge would target roughly 31 KB and five file loads on Picnic and 41 KB and five file loads on Pocket, before compression. The existing deferred work keeps those imports off the synchronous first draw.
- [exile/index.html](../../exile/index.html#L74) starts roughly 13.8 MB of Unity files even on a portrait phone. Consider testing a manual load from the portrait card and retaining immediate landscape start. The HF bundle is opt-in and has a Worker and test reader.
- [small/night-channels/main.js](../../small/night-channels/main.js#L242) writes date keys forever. A future cleanup needs an audit of dated links and tabs that held an active run across midnight. Room resume tokens need server-confirmed expiry. The rest of the unpruned histories listed above are read by progress, recovery or replay.
- The whole-repo reference search found callers of the score module and references to other RNGs. Its own `rng` export had zero external callers. Retaining the private implementation avoided adding a module request to games without `seed.js`; four golden tunes cover the cleanup. Archived code and CSS with runtime-built class names were left in place.
- Wildcard candidates were moon phases, shadow puppets and Firefly Jar. Firefly Jar won because an ordinary tap builds a recognisable picnic object with no timer, score, audio or persisted state. The shared Settings owner can add a bilingual `Firefly Jar` / `Ateş Böceği Kavanozu` button and use this click hook in [all/extras.js](../../all/extras.js):

  ```js
  button.onclick = () => import('/kit/fireflies.js').then(({ fireflies }) => fireflies(opts.lang()));
  ```

  Chromium failed at Mach-port registration. WebKit aborted before opening a page. The checks exercised the wildcard's modal wiring with a DOM stand-in. Native dialog focus, the visuals and the 360×660 layout still need browser verification.
