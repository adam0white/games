// What the home page and the Party room know about each main game beyond the catalog (experiments/catalog.js).
// Games that have files in previews/. A main game added to the catalog before it is captured gets a plain card.
export const PREVIEWS = new Set(['lantern', 'ant-promotion', 'kitchen', 'cinderhill', 'exile', 'haul', 'crumbwar', 'defence', 'fox',
  'murmur', 'stairwell', 'watch', 'pass', 'glance', 'rope']);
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
  lantern: { focus: 72, start: true, facts: ['endless'], tr: 'Küçük bir tekneyi karanlık nehirde yönet, alevini şafağa kadar yanık tut.' },
  'ant-promotion': { focus: 50, facts: ['animals52', 'quick'], tr: 'Karınca olarak başla, senden zayıf hayvanları ye ve sırada ne olacağını seç.' },
  kitchen: { focus: 45, facts: ['cart', 'thumb'], keys: true, tr: 'Düşen yiyecekleri tepsiyle yakala ve misafirlerin siparişleri için pişir.' },
  cinderhill: { focus: 50, facts: ['rts', 'campaign'], enOnly: true, tr: 'Yuva kaz, yiyeceğe koku izleri çiz ve rakip karınca kolonisinden uzun yaşa.' },
  exile: { focus: 45, facts: ['computer', 'adventure3d'], key: true, keys: true, enOnly: true, tr: 'Ormanda bir kamp kur, baskını püskürt, sonra kardeşinin kalesine yürü.' },
  haul: { focus: 40, facts: ['duel45', 'ranked'], bot: true, tr: '20 karıncayı krakeri eve çekmekle şeker toplamak arasında böl.' },
  crumbwar: { focus: 50, facts: ['bots', 'modes3'], play: '/crumbwar/feast/', tr: 'Kalabalık bir odada bir koloni yönet: yiyeceği eve taşı, rakipleri ısır, büyü.' },
  defence: { focus: 42, facts: ['towerDefense', 'storyCampaign'], tr: 'Küçük bir bedende beş yeri koru: bağışıklık hücresi havuzları aç, hücreleri büyüt ve onlara sinyal ver.' },
  fox: { focus: 45, facts: ['idle', 'paperTheatre'], keys: true, enOnly: true, tr: 'Kâğıttan bir ayla bir masal anlat, masalı bir arkadaşına öğret ve kendi ellerinle bir tiyatro kurup büyüt.' },
  // The story games: what sets them apart is the people, who are simulated and can refuse.
  murmur: { focus: 58, facts: ['sayNo'], enOnly: true, tr: 'Altı gün boyunca Dilan’ın zihnindeki seslerden biri ol.' },
  stairwell: { focus: 42, facts: ['sayNo'], enOnly: true, tr: 'Yedi daireli bir apartmana göz kulak ol, sakinlerini dinle.' },
  watch: { focus: 40, facts: ['sayNo'], enOnly: true, tr: 'Gün batımında nöbetçileri görevlendir, sonra surlarla çevrili köyde feneri taşı.' },
  pass: { focus: 34, facts: ['sayNo'], enOnly: true, tr: 'Teyzenden kalan restoranda altı akşam servisini yönet.' },
  glance: { focus: 25, facts: ['sayNo'], enOnly: true, tr: 'Fırtınalı bir hafta boyunca gece nöbeti tut ve görevlilerin gördüklerini oku.' },
  rope: { focus: 26, facts: ['sayNo'], enOnly: true, tr: 'Beş kişiye dağa çıkarken ve dönerken liderlik et.' },
};
