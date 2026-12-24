// What the home page and the Party room know about each main game beyond the catalog (experiments/catalog.js).
// Games that have files in previews/. A main game added to the catalog before it is captured gets a plain card.
export const PREVIEWS = new Set(['lantern', 'ant-promotion', 'kitchen', 'cinderhill', 'exile', 'haul', 'crumbwar', 'defence', 'fox',
  'murmur', 'stairwell', 'watch', 'pass', 'glance', 'rope', 'advisors', 'pair', 'thankful']);
// Games with a 960 px still (previews/<slug>-l.webp, written by capture.mjs only where the capture is that sharp). It is
// offered to the large pictures only: the lead card and the Trailer slides.
export const LARGE = new Set(['lantern']);
// Per game: the Turkish of the catalog's line (the game's own Turkish name is the catalog's trTitle), and one tag
// that sets the game apart (lines, tags and order chosen 2026-11-29 by blind judging, experiments/all/NOTES.md). `focus`: how far down the picture (in %) the play is, so the
// Trailer's wide cut of a 4:5 picture keeps it. `key` tags show on every card in both looks.
// `enOnly`: the Turkish card says "English only" (Exile; Cinderhill, owner 2026-12-02, lab-094: most of its campaign is
// English until lab-5w7.79). `play`: where the card's Play goes when that is not the catalog address (Crumbwar's picture
// shows Feast, so Play opens Feast; owner 2026-12-02, lab-1dlc). The catalog address still names the game everywhere else.
// `keys`: the game plays without a pointer, and its card says "Keyboard" (2026-12-15: only the three whose arrow keys
// were read in their code; add a game when its keys are checked).
export const FACTS = {
  lantern: { focus: 72, start: true, facts: ['endless'], tr: 'Karanlık nehirde tekneyi yönlendir ve alevini şafağa kadar söndürme.' },
  'ant-promotion': { focus: 50, facts: ['animals52', 'quick'], tr: 'Karınca olarak başla, zayıf hayvanları ye ve hangi türe dönüşeceğini seç.' },
  kitchen: { focus: 45, facts: ['cart', 'thumb'], keys: true, tr: 'Düşen yiyecekleri tepsiyle yakala ve konukların siparişlerini pişir.' },
  cinderhill: { focus: 50, facts: ['rts', 'campaign'], enOnly: true, tr: 'Yuva kaz, yiyeceğe koku izi bırak ve kolonini rakibinden uzun yaşat.' },
  exile: { focus: 45, facts: ['computer', 'adventure3d'], key: true, keys: true, enOnly: true, tr: 'Ormanda kamp kur, baskını püskürt ve kardeşinin kalesine doğru yürü.' },
  haul: { focus: 40, facts: ['duel45', 'ranked'], bot: true, tr: 'Karıncaların bir kısmıyla şeker topla, kalanlarla krakeri yuvaya çek.' },
  crumbwar: { focus: 50, facts: ['bots', 'modes3'], play: '/crumbwar/feast/', tr: 'Yiyecek toplayıp büyü, küçük karıncaları avla ve büyüklerden uzak dur.' },
  defence: { focus: 42, facts: ['towerDefense', 'storyCampaign'], tr: 'Bağışıklık hücrelerini çoğalt, bedenin beş yerini korumaya çağır.' },
  fox: { focus: 45, facts: ['idle', 'paperTheatre'], keys: true, enOnly: true, tr: 'Kâğıt bir ayla masal anlat, alkış kazandıkça kendi tiyatronu büyüt.' },
  // The story games: the Story tag comes first, then one tag for what each game is about (2026-12-24: all six said
  // "People can say no", so the tags told nobody which one to pick). The Turkish has not been read by a native speaker.
  murmur: { focus: 58, facts: ['innerVoice'], enOnly: true, tr: 'Dilan’ın ya da Halil’in zihnindeki ses ol. Sen öner, o karar versin.' },
  stairwell: { focus: 42, facts: ['winVote'], enOnly: true, tr: 'Kapılara siparişleri bırak ve ek ödeme için apartman sakinlerinin oyunu al.' },
  watch: { focus: 40, facts: ['nightRounds'], enOnly: true, tr: 'Sur içindeki köyü korumak için akşam nöbetçi seç, gece feneri taşı.' },
  pass: { focus: 34, facts: ['kitchenDebt'], enOnly: true, tr: 'Teyzenin mutfağında işleri dağıt ve banka borcunu ödeyecek para kazan.' },
  glance: { focus: 25, facts: ['nights5'], enOnly: true, tr: 'Görevlilerin raporlarını oku ve barajdan ne kadar su bırakacağına karar ver.' },
  rope: { focus: 26, facts: ['climbers5'], enOnly: true, tr: 'Beş kişiyi dağa çıkar ve hep birlikte ne zaman döneceğinize karar ver.' },
  // From Pocket, 2026-12-23. Their Turkish lines are the ones Pocket showed.
  advisors: { focus: 40, facts: ['season16', 'hardChoices'], keys: true, tr: 'İki danışmanı dinle ve köyün kışı karşılarken ne yapacağına karar ver.' },
  pair: { focus: 45, facts: ['questions8', 'guessEach'], keys: true, tr: 'Soruları kendin için cevapla ve arkadaşının ne dediğini tahmin et.' },
  thankful: { focus: 42, facts: ['minuteDay', 'flowerDiary'], keys: true, tr: 'Şükretmek için bir an ayır. Her teşekkürle bahçende bir çiçek açsın.' },
};
