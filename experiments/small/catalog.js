// The small games the home at /small/ shows, in deck order. This is the one place that knows where each game lives:
// most live at /small/<slug>/; the ten that joined on 2026-11-29 (Alibi to Thumb Duel) kept their own top-level
// addresses (/alibi/ and so on), so shared links, saves and lab records stay. When a game moves, change its href here
// and add a redirect; nothing else on the home knows an address. kit/home.js reads the slug from the address's last
// part, so a game at /<slug>/ or /small/<slug>/ needs no option to find its way back.
// slug: the game's folder name. It is also its recording name in kit/lab.js and the key in the home's own saves
// (hub:opened, hub:results, hub:c:night), so it never changes, even when the address does.
// name, line: { en, tr }; a name with no tr is the game's own English title. time: [words key, minutes].
// kind: quick, think or calm, the three stops of "Three tonight" and the three rows of the collection. tr: true when
// the game itself plays in Turkish.
// joined: the first whole UTC day the game was on the home (JOINED below, read from git history on 2026-12-03). Today's
// pick and tonight's three draw only from games that joined on or before the day, so a new game changes no day before
// its join date. Set it to the first UTC day after the game ships (docs/runbooks/small-games.md, step 10).
// Order is append-only: a new game goes at the end of SMALL, and no existing game moves. The deck, the three rows and the
// root page's tiles read this order. scripts/stable-picks.test.mjs fails when a known game moves or a selection shifts.
// of: how many levels the game has, for the card's "n / of" (marks.js); left out for a game with no fixed count. It must
// equal the game's own count: scripts/small-catalog.test.mjs reads that from the game's code and fails when they differ.
// players: how the game is played, one of PLAYERS or an array when it has several (the first is the main way). Read
// keys: true when the game plays without a pointer (docs/agent-play.md, read 2026-12-15, plus the boards that use
// kit/keys.js); the cards then say "Keyboard". Leave it out until the keys are checked.
// from each game's code on 2026-11-29. The root page uses the same words for the main games. `friend: 'byLink'` on
// Paper Pitch is older and stays for whatever reads it.
export const PLAYERS = ['solo', 'same-phone', 'friend-link', 'online'];
export const playersOf = game => [].concat(game.players ?? []);
// UTC days. The first twelve were on the three draft homes (archive/lab/hub-a, -b, -c) by 2026-11-24 with the same seeds;
// the ten from the experiments page merged 2026-11-29 06:15 UTC; Two Advisors 2026-12-02 08:17 UTC; Body Defence, Know
// Each Other and Intern to CEO 2026-12-02 23:03 UTC (PR 725, deployed 23:06), so their first whole day is 2026-12-03.
export const JOINED = {
  'night-bells': '2026-11-24', 'wild-pour': '2026-11-24', 'night-podwire': '2026-11-24', 'wild2-face-shift': '2026-11-24',
  'night-channels': '2026-11-24', 'night-sand': '2026-11-24', 'night-splitlight': '2026-11-24', ring: '2026-11-24',
  pitch: '2026-11-24', 'night-saltplate': '2026-11-24', 'night-rubbing': '2026-11-24', thankful: '2026-11-24',
  fixit: '2026-11-29', ducklings: '2026-11-29', harvest: '2026-11-29', duel: '2026-11-29', alibi: '2026-11-29',
  grapevine: '2026-11-29', borrowed: '2026-11-29', flock: '2026-11-29', sling: '2026-11-29', vine: '2026-11-29',
  advisors: '2026-12-02', pair: '2026-12-03', bucketline: '2026-12-25',
};
const g = (slug, href, name, line, time, kind, extra = {}) => ({ slug, href, name, line, time, kind, joined: JOINED[slug], ...extra });
export const SMALL = [
  g('night-bells', '/small/night-bells/', { en: 'Night Bells', tr: 'Gece Çanları' }, { en: 'Tap bells as their rings light up to play each night’s pattern.', tr: 'Çanlara halkaları parlayınca dokun ve gecenin ezgisini tamamla.' }, ['minLevel', 1], 'quick', { tr: true, of: 24, players: 'solo' }),
  g('wild-pour', '/small/wild-pour/', { en: 'Pour' }, { en: 'Tilt a jug and pour just enough water to reach the glass’s line.', tr: 'Sürahiyi eğ ve suyu bardaktaki çizgiye kadar taşırmadan doldur.' }, ['minLevel', 1], 'quick', { keys: true, tr: true, of: 8, players: 'solo' }),
  g('night-podwire', '/small/night-podwire/', { en: 'Podwire' }, { en: 'Pull and release the wire to send a wave that splits the seed pods.', tr: 'Teli çekip bırak ve oluşan dalgayla tohum keselerini çatlat.' }, ['minLevel', 1], 'quick', { keys: true, tr: true, of: 18, players: 'solo' }),
  g('wild2-face-shift', '/small/wild2-face-shift/', { en: 'Face Shift' }, { en: 'Stretch a rubber face to match the expression in each portrait.', tr: 'Lastik yüzü esnet ve her portredeki yüz ifadesini yakalamaya çalış.' }, ['minRound', 2], 'quick', { keys: true, tr: true, players: 'solo' }),
  g('night-channels', '/small/night-channels/', { en: 'Night Channels', tr: 'Gece Kanalları' }, { en: 'Dig channels from the spring to water the beds so they bloom.', tr: 'Kaynaktan tarhlara kadar kanal kaz ve suyla çiçekleri açtır.' }, ['minLevel', 2], 'think', { keys: true, tr: true, of: 30, players: 'solo' }),
  g('night-sand', '/small/night-sand/', { en: 'Night Sand', tr: 'Gece Kumu' }, { en: 'Scoop and shift the sand until you uncover what lies beneath it.', tr: 'Kumu kepçeyle alıp taşı ve altında saklı olanları ortaya çıkar.' }, ['minLevel', 1], 'think', { keys: true, tr: true, of: 10, players: 'solo' }),
  g('night-splitlight', '/small/night-splitlight/', { en: 'Splitlight' }, { en: 'Turn the glass to guide each colour of light to its own receiver.', tr: 'Camı çevir ve ışığın her rengini kendine ait alıcıya yönlendir.' }, ['minLevel', 1], 'think', { tr: true, of: 18, players: 'solo' }),
  g('ring', '/small/ring/', { en: 'Firefly Ring', tr: 'Ateş Böceği Halkası' }, { en: 'Draw loops around fireflies of one colour. Bigger groups score more.', tr: 'Tek renkten ateş böceklerini sar. Büyük halkalar daha çok puan getirir.' }, ['minLevel', 1], 'think', { keys: true, tr: true, players: 'solo' }),
  g('pitch', '/small/pitch/', { en: 'Paper Pitch', tr: 'Kâğıt Futbolu' }, { en: 'Draw the ball across a grid to score before the other side does.', tr: 'Topu kareli sahada çizgilerle ilerlet ve rakibinden önce gol at.' }, ['minMatch', 3], 'think', { keys: true, tr: true, friend: 'byLink', players: ['solo', 'same-phone', 'friend-link'] }),
  g('night-saltplate', '/small/night-saltplate/', { en: 'Saltplate', tr: 'Tuz Levha' }, { en: 'Tune a vibrating plate until the salt settles into the engraving.', tr: 'Levhanın titreşim frekansını ayarla, tuz levhadaki desene yerleşsin.' }, ['minLevel', 1], 'calm', { keys: true, tr: true, of: 18, players: 'solo' }),
  g('night-rubbing', '/small/night-rubbing/', { en: 'Carbon Cabinet' }, { en: 'Rub a pencil over the paper to reveal a fossil and file its print.', tr: 'Kâğıdı kurşun kalemle tara, fosil ortaya çıkınca baskısını arşivle.' }, ['minLevel', 1], 'calm', { keys: true, tr: true, of: 12, players: 'solo' }),
  // Joined 2026-11-29 from the experiments page; their addresses did not move.
  g('ducklings', '/ducklings/', { en: 'Follow Me', tr: 'Peşimden Gel' }, { en: 'Guide the mother duck to the nest. Her ducklings follow your route.', tr: 'Anne ördeği yuvaya götür. Yavrular da aynı yoldan peşinden gelir.' }, ['minLevel', 1], 'quick', { keys: true, tr: true, of: 40, players: 'solo' }),
  g('harvest', '/harvest/', { en: 'Harvest Morning', tr: 'Hasat Sabahı' }, { en: 'Cut wheat and get it to the cart before the storm crosses the field.', tr: 'Fırtına tarlayı geçmeden buğdayı biç ve arabanın yanına taşı.' }, ['minLevel', 2], 'quick', { keys: true, tr: true, of: 12, players: 'solo' }),
  g('duel', '/duel/', { en: 'Thumb Duel' }, { en: 'Play quick thumb duels against a friend or work up the bot ladder.', tr: 'Arkadaşınla başparmak düellosu yap ya da botlara karşı sırayla ilerle.' }, ['minMatch', 1], 'quick', { tr: true, of: 8, players: ['same-phone', 'solo', 'friend-link'] }),
  g('alibi', '/alibi/', { en: 'Alibi' }, { en: 'Rewind the clock and spot the alibi that clashes with what you see.', tr: 'Saati geri al ve gördüklerinle kimin ifadesi çelişiyor, onu bul.' }, ['minLevel', 2], 'think', { keys: true, tr: true, of: 36, players: 'solo' }),
  g('grapevine', '/grapevine/', { en: 'Grapevine', tr: 'Kulaktan Kulağa' }, { en: 'Pass news through villagers who change it until it fits the request.', tr: 'Haberi değiştiren köylülerden geçirip dinleyene istediği gibi ulaştır.' }, ['minLevel', 1], 'think', { keys: true, tr: true, of: 60, players: 'solo' }),
  g('borrowed', '/borrowed/', { en: 'Borrowed Time', tr: 'Ödünç Zaman' }, { en: 'Find out whose memories these are before the candle goes out.', tr: 'Mum sönmeden önce anıları topla ve kime ait olduklarını bul.' }, ['minRound', 3], 'think', { keys: true, tr: true, of: 12, players: 'solo' }),
  g('flock', '/flock/', { en: 'Night Flock', tr: 'Gece Sürüsü' }, { en: 'Guide sheep into the fold and keep the wolf away from any stragglers.', tr: 'Sürüyü ağıla götür ve kurdu geride kalan koyunlardan uzak tut.' }, ['minLevel', 1], 'think', { keys: true, tr: true, of: 20, players: 'solo' }),
  // Joined 2026-12-02 from the experiments page. Neither has `of`: a new Two Advisors village starts over, and
  // Know Each Other has no levels. Body Defense and Intern to CEO moved to the main page on 2026-12-04 UTC.
  g('sling', '/sling/', { en: 'Seed Sling', tr: 'Tohum Sapanı' }, { en: 'Sling seeds from flower to flower until every patch is in bloom.', tr: 'Çiçekten çiçeğe tohum fırlat ve bütün tarhların çiçek açmasını sağla.' }, ['minLevel', 1], 'calm', { keys: true, tr: true, of: 24, players: 'solo' }),
  g('vine', '/vine/', { en: 'Night Vine', tr: 'Gece Asması' }, { en: 'Guide a vine with your lamp and cut weeds to reach the window.', tr: 'Asmayı fenerle pencereye yönlendir, önündeki yabani otları kes.' }, ['minLevel', 1], 'think', { keys: true, tr: true, of: 15, players: 'solo' }),
  // Joined 2026-12-25 from the experiments page; its address did not move.
  g('bucketline', '/bucketline/', { en: 'Bucket Line', tr: 'Kova Zinciri' }, { en: 'Pick two neighbours to carry water and save the village from fire.', tr: 'Su taşıyacak iki komşunu seç ve köyü yangından birlikte kurtarın.' }, ['minLevel', 3], 'think', { keys: true, tr: true, of: 15, players: 'solo' }),
];

// Games that left Pocket, each with the first UTC day it is no longer drawn. Until then it can still be today's pick or one
// of tonight's three, so a past day and a day under way keep what players saw (marks.js). Choose a `left` day on which
// none of the leaving games is drawn. The entries stay for good: past days need them.
// 2026-12-23: the owner moved these three to the main page (experiments/catalog.js MAIN).
const left = (day, game) => ({ ...game, left: day });
export const LEFT = [
  left('2026-12-26', g('advisors', '/advisors/', { en: 'Two Advisors', tr: 'İki Danışman' }, { en: 'Hear two advisers and make choices as your village faces winter.', tr: 'İki danışmanı dinle ve köyün kışı karşılarken ne yapacağına karar ver.' }, ['minRound', 8], 'think', { keys: true, tr: true, players: 'solo' })),
  left('2026-12-26', g('pair', '/pair/', { en: 'Know Each Other', tr: 'Birbirimizi Tanıyor muyuz?' }, { en: 'Answer questions about yourself and guess how your friend answers.', tr: 'Soruları kendin için cevapla ve arkadaşının ne dediğini tahmin et.' }, ['minRound', 8], 'quick', { keys: true, tr: true, players: ['same-phone', 'friend-link'] })),
  left('2026-12-26', g('thankful', '/small/thankful/', { en: 'Thankful Garden', tr: 'Teşekkür Bahçesi' }, { en: 'Take a moment for thanks and grow a flower for each one you give.', tr: 'Şükretmek için bir an ayır. Her teşekkürle bahçende bir çiçek açsın.' }, ['minDay', 1], 'calm', { keys: true, tr: true, players: 'solo' })),
  // 2026-12-23: the owner deleted Fix-It Stall. It was that day's pick, so its page stayed up until `left`.
  // Since 2026-12-26 its code is in archive/experiments/fixit/ and /fixit/ goes to /small/.
  left('2026-12-26', g('fixit', '/fixit/', { en: 'Fix-It Stall', tr: 'Tamir Tezgâhı' }, { en: 'Repair broken things by hand and serve customers before they leave.', tr: 'Bozuk eşyaları elinle onar ve müşteriler gitmeden işlerini bitir.' }, ['minLevel', 2], 'quick', { keys: true, tr: true, of: 44, players: ['solo', 'friend-link'] })),
];
