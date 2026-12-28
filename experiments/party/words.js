// The Party room's own words (party.js), in English and Turkish (kit/i18n.js). The words its boards and clubs are drawn with
// are /today/'s (today/words.js): those modules are shared.
export const PARTY = {
  en: {
    badges: 'Badges', notes: 'Notes · Experiments',
    noBoards: "The tables are quiet for now. Today's dailies are ready.", boardsOff: 'The tables need a connection. Your own results are kept on this device.', boards: "Today's scores",
    people: '{n} people shared a score today', botNote: 'Bots are computer players. Their best is the par to beat; they are never counted as people.', lately: 'Lately', none: 'Nothing yet.',
    boardsReady: 'Tables loaded.', newsTitle: "What's new", newsAll: 'All news ({n})', stripBest: 'Best on today\'s river: {s}', stripPar: "The bot's {s} on today's river", party: 'Party',
    close: 'Close', feedShort: 'Feed', jar: 'Firefly jar', discordShort: 'Discord', clubsNone: 'A small board for you and friends', clubsMany: '{n} clubs',
    clubsToday: 'Scores today · {n}', tablesQuiet: 'Open: be the first today', tablesOff: 'No connection', shelf: 'Sticker book',
    stickersNone: 'Play a game to earn its sticker', stickersCount: '{n} of {all} stickers', stickersLine: '{n} of {all}. Finish a run or make progress to earn a sticker.', stickersAll: 'Every sticker is yours.', stickerWaits: 'no sticker yet',
    together: 'With a friend', togetherLine: '{n} games, on one phone or by link', onePhone: 'On one phone', onePhoneHow: 'Sit side by side and share the screen.', byLink: 'Each on your own phone', byLinkHow: 'Open the game, make an invite there and send your friend the link or the room code.', clubsTitle: 'Your clubs', clubsWhat: 'A small board for you and your friends, shared by link. No account.', clubNameLabel: 'Make a club for friends', clubMakeGo: 'Make',
    clubMaxNote: 'Five clubs is the most on one device.', clubHow: 'Daily scores you share on the Lantern or Seed Sling board also appear in your clubs.', about: 'About', privacy: 'Privacy',
  },
  // This room's new words (2026-12-16) have not been read by a native Turkish speaker.
  tr: {
    badges: 'Rozetler', notes: 'Notlar · Deneyler',
    noBoards: 'Masalar şimdilik sessiz. Bugünün günlük oyunları hazır.', boardsOff: 'Masalar için bağlantı gerekir. Senin sonuçların bu cihazda kayıtlı.', boards: 'Bugünün puanları',
    people: 'Bugün {n} kişi puan paylaştı', botNote: 'Botlar bilgisayar oyunculardır. En iyileri geçilecek puandır; asla kişi olarak sayılmazlar.', lately: 'Son gelişmeler', none: 'Henüz bir şey yok.',
    boardsReady: 'Puan tabloları yüklendi.', newsTitle: 'Yenilikler', newsAll: 'Bütün haberler ({n})', stripBest: 'Günün nehrinde en iyi {s}', stripPar: 'Günün nehrinde botun {s} puanını geç',
    party: 'Parti', close: 'Kapat', feedShort: 'Akış', jar: 'Ateş böceği kavanozu', discordShort: 'Discord', clubsNone: 'Sen ve arkadaşların için küçük bir tablo', clubsMany: '{n} kulüp',
    clubsToday: 'Bugünkü puanlar · {n}', tablesQuiet: 'Açık: bugün ilk sen ol', tablesOff: 'Bağlantı yok', shelf: 'Çıkartma defteri',
    stickersNone: 'Bir oyun oyna, çıkartmasını kazan', stickersCount: '{all} çıkartmadan {n} tanesi', stickersLine: '{all} çıkartmadan {n} tanesi sende. Bir tur bitir veya oyunda ilerle, çıkartmasını kazan.', stickersAll: 'Bütün çıkartmalar senin.', stickerWaits: 'çıkartması henüz yok',
    together: 'Arkadaşla', togetherLine: '{n} oyun: tek telefonda ya da bağlantıyla', onePhone: 'Tek telefonda', onePhoneHow: 'Yan yana oturun, ekranı paylaşın.', byLink: 'Herkes kendi telefonunda', byLinkHow: 'Oyunu aç, orada bir davet oluştur ve bağlantıyı ya da oda kodunu arkadaşına gönder.', clubsTitle: 'Kulüpler', clubsWhat: 'Sen ve arkadaşların için küçük bir tablo, bağlantıyla paylaşılır. Hesap gerekmez.',
    clubNameLabel: 'Arkadaşların için bir kulüp kur', clubMakeGo: 'Kur', clubMaxNote: 'Bir cihaz en çok beş kulüpte olabilir.',
    clubHow: 'Fener veya Tohum Sapanı tablosunda paylaştığın günlük puanlar kulüplerinde de görünür.', about: 'Hakkında', privacy: 'Gizlilik',
  },
};

// The Tables tile's line, from the pulse's model (today/pulse.js): today's river's best score, or the bots' par to beat. A
// score with no name on it: names are inside the sheet only (owner rule, 2026-11-30). Pure, for scripts/rooms.test.mjs.
export function tablesWords(model, state, t, num) {
  if (state === 'off') return t('tablesOff');
  if (!model) return '';
  return model.top ? t(model.top.bot ? 'stripPar' : 'stripBest', { s: num(model.top.s) }) : t('tablesQuiet');
}
