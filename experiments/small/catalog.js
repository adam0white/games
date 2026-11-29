// The small games the home at /small/ shows, in deck order. This is the one place that knows where each game lives:
// most live at /small/<slug>/; the ten that joined on 2026-11-29 (Alibi to Thumb Duel) kept their own top-level
// addresses (/alibi/ and so on), so shared links, saves and lab records stay. When a game moves, change its href here
// and add a redirect; nothing else on the home knows an address. kit/home.js reads the slug from the address's last
// part, so a game at /<slug>/ or /small/<slug>/ needs no option to find its way back.
// slug: the game's folder name. It is also its recording name in kit/lab.js and the key in the home's own saves
// (hub:opened, hub:results, hub:c:night), so it never changes, even when the address does.
// name, line: { en, tr }; a name with no tr is the game's own English title. time: [words key, minutes].
// kind: quick, think or calm, the three stops of "Three tonight" and the three rows of the collection. tr: true when
// the game itself plays in Turkish. Adding a game changes future picks (marks.js seeds over this list); that is fine.
// of: how many levels the game has, for the card's "n / of" (marks.js); left out for a game with no fixed count. It must
// equal the game's own count: scripts/small-catalog.test.mjs reads that from the game's code and fails when they differ.
// The ten arrivals have no `of` yet (their builders were changing them when they joined); NOTES.md says where each
// keeps its count and save, for adding `of` and a progress reader in marks.js.
// players: how the game is played, one of PLAYERS or an array when it has several (the first is the main way). Read
// from each game's code on 2026-11-29. The root page uses the same words for the main games. `friend: 'byLink'` on
// Paper Pitch is older and stays for whatever reads it.
export const PLAYERS = ['solo', 'same-phone', 'friend-link', 'online'];
export const playersOf = game => [].concat(game.players ?? []);
const g = (slug, href, name, line, time, kind, extra = {}) => ({ slug, href, name, line, time, kind, ...extra });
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
  g('fixit', '/fixit/', { en: 'Fix-It Stall', tr: 'Tamir Tezgâhı' }, { en: 'Mend toys, kettles and zips at a market stall before the customer gives up.', tr: 'Pazar tezgâhında oyuncak, çaydanlık, fermuar onar; müşteri vazgeçmeden yetiş.' }, ['minLevel', 2], 'quick', { tr: true, players: ['solo', 'friend-link'] }),
  g('ducklings', '/ducklings/', { en: 'Follow Me', tr: 'Peşimden Gel' }, { en: 'Lead a mother duck home. Each duckling swims exactly where she swam.', tr: 'Anne ördeği yuvaya götür. Yavrular tam onun izinden yüzer.' }, ['minLevel', 1], 'quick', { tr: true, players: 'solo' }),
  g('harvest', '/harvest/', { en: 'Harvest Morning' }, { en: 'Cut the wheat and get it to the cart before the storm reaches the field.', tr: 'Fırtına tarlaya varmadan buğdayı biç, demetleri arabaya yetiştir.' }, ['minLevel', 2], 'quick', { players: 'solo' }),
  g('duel', '/duel/', { en: 'Thumb Duel' }, { en: 'Two thumbs, one phone: quick duels with a friend beside you, the bot, or a friend by link.', tr: 'İki başparmak, tek telefon: yanındakiyle, bilgisayarla ya da davet bağlantısıyla düellolar.' }, ['minMatch', 1], 'quick', { players: ['same-phone', 'solo', 'friend-link'] }),
  g('alibi', '/alibi/', { en: 'Alibi' }, { en: 'A wordless whodunit. Scrub the clock and catch the alibi that does not match.', tr: 'Sözsüz bir polisiye. Saati ileri geri kaydır; kimin ifadesi gördüklerinle çelişiyor?' }, ['minLevel', 2], 'think', { tr: true, players: 'solo' }),
  g('grapevine', '/grapevine/', { en: 'Grapevine', tr: 'Kulaktan Kulağa' }, { en: 'Route the news through villagers who each change it, so it arrives right.', tr: 'Haberi köylüden köylüye aktar; her biri onu değiştirir, doğru haliyle ulaştır.' }, ['minLevel', 1], 'think', { tr: true, players: 'solo' }),
  g('borrowed', '/borrowed/', { en: 'Borrowed Time', tr: 'Ödünç Zaman' }, { en: 'Live a borrowed life and find out whose it was before the candle burns down.', tr: 'Ödünç bir hayat yaşa; mum sönmeden kimin hayatını yaşadığını bul.' }, ['minRound', 3], 'think', { tr: true, players: 'solo' }),
  g('flock', '/flock/', { en: 'Night Flock', tr: 'Gece Sürüsü' }, { en: 'Drive the sheep uphill into the fold with your sheepdog, one evening at a time.', tr: 'Çoban köpeğinle koyunları yokuş yukarı ağıla sür, her akşam yeniden.' }, ['minLevel', 1], 'think', { tr: true, players: 'solo' }),
  g('sling', '/sling/', { en: 'Seed Sling' }, { en: 'Sling seeds from flower to flower until every patch blooms.', tr: 'Tohumu çiçekten çiçeğe fırlat, bütün tarhlar çiçeklensin.' }, ['minLevel', 1], 'calm', { players: 'solo' }),
  g('vine', '/vine/', { en: 'Night Vine', tr: 'Gece Asması' }, { en: 'Move the lamp and the vine grows to it. Flick across a stem to prune.', tr: 'Lambayı taşı, asma ona doğru uzasın. Dalın üstünden hızla kaydırıp buda.' }, ['minLevel', 1], 'calm', { tr: true, players: 'solo' }),
];
