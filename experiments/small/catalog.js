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
  advisors: '2026-12-02', defence: '2026-12-03', pair: '2026-12-03', intern: '2026-12-03',
};
const g = (slug, href, name, line, time, kind, extra = {}) => ({ slug, href, name, line, time, kind, joined: JOINED[slug], ...extra });
export const SMALL = [
  g('night-bells', '/small/night-bells/', { en: 'Night Bells', tr: 'Gece Çanları' }, { en: 'Tap each bell as its ring glows. Twenty-four nights of peals.', tr: 'Halkası parlayınca çana dokun. Yirmi dört gece çan sesi.' }, ['minLevel', 1], 'quick', { tr: true, of: 24, players: 'solo' }),
  g('wild-pour', '/small/wild-pour/', { en: 'Pour' }, { en: 'Tip a jug of real drops and fill the glass to the line.', tr: 'Gerçek damlalarla dolu sürahiyi eğ, bardağı çizgiye kadar doldur.' }, ['minLevel', 1], 'quick', { tr: true, of: 8, players: 'solo' }),
  g('night-podwire', '/small/night-podwire/', { en: 'Podwire' }, { en: 'Pull the string and let go. The wave splits the seed pods.', tr: 'Teli çek ve bırak. Dalga tohum keselerini patlatır.' }, ['minLevel', 1], 'quick', { tr: true, of: 18, players: 'solo' }),
  g('wild2-face-shift', '/small/wild2-face-shift/', { en: 'Face Shift' }, { en: 'Stretch a rubber face to copy each sitter before they lose patience.', tr: 'Lastik yüzü esnet, model sabrını yitirmeden ona benzet.' }, ['minRound', 2], 'quick', { tr: true, players: 'solo' }),
  g('night-channels', '/small/night-channels/', { en: 'Night Channels', tr: 'Gece Kanalları' }, { en: 'Dig with your thumb so the spring reaches the seedbeds.', tr: 'Kaynak suyu tohum yataklarına ulaşsın diye parmağınla kanal kaz.' }, ['minLevel', 2], 'think', { tr: true, of: 30, players: 'solo' }),
  g('night-sand', '/small/night-sand/', { en: 'Night Sand', tr: 'Gece Kumu' }, { en: 'Scoop sand in your hand and let it run. Ten beds and an endless garden.', tr: 'Kumu avucuna al, akıp gitsin. On kum yatağı ve sonsuz bir bahçe.' }, ['minLevel', 1], 'think', { tr: true, of: 10, players: 'solo' }),
  g('night-splitlight', '/small/night-splitlight/', { en: 'Splitlight' }, { en: 'Turn the glass so each colour finds its receiver.', tr: 'Camı çevir, her renk kendi alıcısını bulsun.' }, ['minLevel', 1], 'think', { tr: true, of: 18, players: 'solo' }),
  g('ring', '/small/ring/', { en: 'Firefly Ring', tr: 'Ateş Böceği Halkası' }, { en: 'Draw a ring around fireflies of one colour. Three nights, and bigger rings pay more.', tr: 'Aynı renkteki ateş böceklerinin çevresine halka çiz. Üç gece; halka büyüdükçe puan artar.' }, ['minLevel', 1], 'think', { tr: true, players: 'solo' }),
  g('pitch', '/small/pitch/', { en: 'Paper Pitch', tr: 'Kâğıt Futbolu' }, { en: 'The old pencil game: draw the ball into the goal, against the computer, a friend or a puzzle.', tr: 'Eski kalem oyunu: topu kaleye çiz; bilgisayara, arkadaşına ya da bir bulmacaya karşı.' }, ['minMatch', 3], 'think', { tr: true, friend: 'byLink', players: ['solo', 'same-phone', 'friend-link'] }),
  g('night-saltplate', '/small/night-saltplate/', { en: 'Saltplate', tr: 'Tuz Levha' }, { en: 'Tune a ringing plate until the salt draws the engraving.', tr: 'Çınlayan levhayı akort et, tuz oymadaki deseni çizsin.' }, ['minLevel', 1], 'calm', { tr: true, of: 18, players: 'solo' }),
  g('night-rubbing', '/small/night-rubbing/', { en: 'Carbon Cabinet' }, { en: 'Fossil rubbings: feel the stone through the paper, bring the specimen up and find what hides beside it. Twelve plates and a daily one.', tr: 'Fosil frotajı: taşı kâğıdın altında hisset, fosili ortaya çıkar, yanında saklananları bul. On iki levha ve bir günlük levha.' }, ['minLevel', 1], 'calm', { tr: true, of: 12, players: 'solo' }),
  g('thankful', '/small/thankful/', { en: 'Thankful Garden', tr: 'Teşekkür Bahçesi' }, { en: 'Three thanks a day. Each one grows a flower in your garden.', tr: 'Günde üç teşekkür. Her biri bahçende bir çiçek açtırır.' }, ['minDay', 1], 'calm', { tr: true, players: 'solo' }),
  // Joined 2026-11-29 from the experiments page; their addresses did not move.
  g('fixit', '/fixit/', { en: 'Fix-It Stall', tr: 'Tamir Tezgâhı' }, { en: 'Mend each broken thing by hand, and call the hurried customer up before they leave.', tr: 'Her bozuk eşyayı elinle onar; aceleci müşteriyi gitmeden öne çağır.' }, ['minLevel', 2], 'quick', { tr: true, of: 44, players: ['solo', 'friend-link'] }),
  g('ducklings', '/ducklings/', { en: 'Follow Me', tr: 'Peşimden Gel' }, { en: 'Lead a mother duck home past cars and cats. Each duckling swims exactly where she swam.', tr: 'Anne ördeği arabalar ve kediler arasından yuvaya götür. Yavrular tam onun izinden yüzer.' }, ['minLevel', 1], 'quick', { tr: true, of: 40, players: 'solo' }),
  g('harvest', '/harvest/', { en: 'Harvest Morning', tr: 'Hasat Sabahı' }, { en: 'Cut the wheat and get it to the cart before the storm crosses the field; spend the takings on tools.', tr: 'Fırtına tarlayı geçmeden buğdayı biç, arabaya yetiştir; kazancı aletlere harca.' }, ['minLevel', 2], 'quick', { tr: true, of: 12, players: 'solo' }),
  g('duel', '/duel/', { en: 'Thumb Duel' }, { en: 'Two thumbs, one phone: duel a friend beside you or by link, or climb a ladder of eight bots.', tr: 'İki başparmak, tek telefon: arkadaşınla ya da sekiz basamaklı bot merdiveninde düello.' }, ['minMatch', 1], 'quick', { tr: true, of: 8, players: ['same-phone', 'solo', 'friend-link'] }),
  g('alibi', '/alibi/', { en: 'Alibi' }, { en: 'A wordless whodunit. Scrub the clock and catch the alibi that does not match.', tr: 'Sözsüz bir polisiye. Saati ileri geri kaydır; kimin ifadesi gördüklerinle çelişiyor?' }, ['minLevel', 2], 'think', { tr: true, of: 36, players: 'solo' }),
  g('grapevine', '/grapevine/', { en: 'Grapevine', tr: 'Kulaktan Kulağa' }, { en: 'Route the news through villagers who each change it, so it arrives as the listener expects.', tr: 'Haberi köylüden köylüye aktar; her biri onu değiştirir, dinleyenin beklediği gibi ulaştır.' }, ['minLevel', 1], 'think', { tr: true, of: 60, players: 'solo' }),
  g('borrowed', '/borrowed/', { en: 'Borrowed Time', tr: 'Ödünç Zaman' }, { en: 'Live a borrowed life and prove whose it was from its memories before the candle burns down.', tr: 'Ödünç bir hayat yaşa; mum sönmeden anılardan kimin olduğunu kanıtla.' }, ['minRound', 3], 'think', { tr: true, of: 12, players: 'solo' }),
  g('flock', '/flock/', { en: 'Night Flock', tr: 'Gece Sürüsü' }, { en: 'Drive the flock home before dark, and keep the wolf off the stragglers.', tr: 'Karanlık basmadan sürüyü ağıla getir, kurdu geride kalanlardan uzak tut.' }, ['minLevel', 1], 'think', { tr: true, of: 20, players: 'solo' }),
  // Joined 2026-12-02 from the experiments page (Two Advisors first, the other three later that day); their addresses
  // did not move. None has `of`: a village of eight seasons starts over with a new village, Body Defence is one
  // level of eight waves, a Know Each Other game is ten questions with no level to reach, and an Intern to CEO run is
  // one run of seven chapters that a new run replaces (docs/runbooks/small-games.md, "of").
  g('advisors', '/advisors/', { en: 'Two Advisors', tr: 'İki Danışman' }, { en: 'Two lights at your shoulders, one village that remembers what you chose. Four seasons a year.', tr: 'Omzunda iki ışık, seçtiklerini unutmayan bir köy. Yılda dört mevsim.' }, ['minRound', 8], 'think', { tr: true, players: 'solo' }),
  g('defence', '/defence/', { en: 'Body Defence', tr: 'Vücut Savunması' }, { en: 'Hold four places in one small body: open pools of immune cells, grow the right ones, and choose when to raise the alarm.', tr: 'Küçük bir bedende dört yeri koru: bağışıklık hücresi havuzları aç, doğru olanları büyüt, alarmı ne zaman vereceğini seç.' }, ['minRound', 8], 'think', { tr: true, players: 'solo' }),
  g('pair', '/pair/', { en: 'Know Each Other', tr: 'Birbirimizi Tanıyor muyuz?' }, { en: 'Two phones or one: answer for yourself and guess for each other, eight questions at a time.', tr: 'İki telefon ya da bir: hem kendin için cevapla hem karşındakini tahmin et, her seferde sekiz soru.' }, ['minRound', 8], 'quick', { tr: true, players: ['same-phone', 'friend-link'] }),
  g('intern', '/intern/', { en: 'Intern to CEO', tr: 'Stajyerden CEO’ya' }, { en: 'Repair a reading lamp, teach someone your job, and send the first light to three planets.', tr: 'Bir okuma lambasını onar, işini birine öğret ve ilk ışığı üç gezegene gönder.' }, ['minRound', 25], 'calm', { tr: true, players: 'solo' }),
  g('sling', '/sling/', { en: 'Seed Sling', tr: 'Tohum Sapanı' }, { en: 'Sling seeds from flower to flower until every patch blooms, before the pouch runs empty.', tr: 'Tohumu çiçekten çiçeğe fırlat, kese boşalmadan bütün tarhlar çiçeklensin.' }, ['minLevel', 1], 'calm', { tr: true, of: 24, players: 'solo' }),
  g('vine', '/vine/', { en: 'Night Vine', tr: 'Gece Asması' }, { en: 'Carry the lamp so the vine reaches the window before dawn; cut the bindweed back.', tr: 'Feneri taşı, asma şafaktan önce pencereye varsın; sarmaşığı kes.' }, ['minLevel', 1], 'think', { tr: true, of: 15, players: 'solo' }),
];
