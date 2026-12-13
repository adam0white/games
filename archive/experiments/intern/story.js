import { NEED } from './sim.js';

const SCENES = ['bench', 'workshop', 'business', 'company', 'conglomerate', 'world', 'planets'];

export const STORY_WORDS = {
  en: {
    storyReplay: 'The story so far', storySkip: 'Skip', storyNext: 'Next card', storyDone: 'Continue',
    storyCompleted: 'Chapter {n} complete', storyYouAreHere: 'You are here',
    storyResult: 'Fits {fits} · Best {best} · Time {time} · Flaws caught {flaws}',
    storyResultNoFits: 'Time {time} · Flaws caught {flaws}', storyReadings: 'Manual readings {n}',
    storyBestReading: 'Best reading {n} steps off', storyPartial: 'Partial chapter record',
    storyOrders: 'Orders {n}', storyDelivered: 'Delivered {n}',
    storyMastery0: 'You fitted both kinds and taught Mina a standard she could repeat.',
    storyMastery1: 'You finished the first round of local work and grew a crew at your own pace.',
    storyMastery2: 'You finished every district by assigning crews and handling the jobs that needed your hand.',
    storyMastery3: 'You brought a whole line up to standard while it kept delivering.',
    storyMastery4: 'You completed orders that linked the local groups into one network.',
    storyMastery4roads: 'You kept every branch supplied by loading the truck along one road at a time.',
    storyMastery5: 'You completed orders that prepared a network for longer journeys.',
    storyMastery6: 'Your deliveries reached all three distant settlements.',
    storyTake0: '{who} takes the bench and starts filling local orders using the fits you showed her.',
    storyTake1: '{who} runs the local work and keeps the crews moving as you take on the town.',
    storyTake2: '{who} keeps booking orders while you take charge of how the line works.',
    storyTake3: '{who} takes the line and assigns the crews for the next set of orders.',
    storyTake4: '{who} combines loads for the larger orders while you build up the receiving network.',
    storyTake5: '{who} makes sure the receiving stations have supplies as you plan each launch.',
    storyTake6: '{who} keep the work going on each world after the last delivery.',
    goalNow: 'Now', goalWhy: 'Why', goalNext: 'Next', goalProgress: '{n}/{m}',
    goalGuide: 'Now · {now} Why · {why} Next · {next}',
    goalFit: 'Set the gauge, then test.', goalSettling: 'Let the fit settle.', goalNextFit: 'Take the next fit.',
    goalMina: 'Let Mina try.', goalMinaWatch: 'Watch Mina try.', goalMinaCoach: 'Check Mina’s setting.',
    goalMinaSolo: 'Watch Mina work alone.', goalMinaReady: 'Let Mina work alone.', goalWhy0: 'Give Mina a fit she can repeat.',
    goalHandoff: 'Hand over this chapter.', goalWhyHandoff: '{who} takes over.',
    goalBench: 'Take the waiting job on the Bench.', goalGrow: 'Buy a step in Grow.', goalStreet: 'Let Mina’s crew work.',
    goalWhy1: 'Finish the local jobs.', goalSend: 'Send an idle crew from Work.', goalTown: 'Let the crews work.',
    goalWhy2: 'Finish every district.', goalWhy3: 'Keep the line steady.', goalLineWait: 'Let the line run.',
    goalCoPull: 'Pull a sample · {shop}', goalCoTake: 'Gauge a sample · {shop}', goalCoRead: 'Read it · {shop}',
    goalCoSet: 'Review the reset · {shop}', goalCoBand: 'Change the check · {shop}', goalCoAccount: 'Review the account.',
    goalOrder: 'Choose an order in Work.', goalOrderWait: 'Let the order finish.', goalLaunch: 'Choose a route in Work.',
    goalFlight: 'Wait for arrival.', goalWhy4: 'Connect the local groups.',
    goalNwPick: 'Load one road: tap its name.', goalNwGo: 'Send the load.', goalNwOut: 'Let the trip finish.',
    goalWhy5: 'Prepare supplies for longer routes.', goalWhy6: 'Reach all three settlements.', goalEnd: 'Read your ledger.',
    helpers: 'Helpers', helperHistory: 'Helpers trained', helperProgress: 'Training', helperTag: 'Helper',
    helperSuggest: 'Helper · Buy the next thing', helperAutoBuy: 'Inez · Auto-buy',
    helperDispatch: 'Jo · Dispatcher', helperForeman: 'Ravi · Foreman',
    helperSuggestText: 'You bought {n} upgrades in Grow. This helper buys the next upgrade in one tap. It sits at the bottom of the Work tab.',
    helperAutoBuyText: 'You bought with the helper {n} times. Turn on Auto-buy in Options and Inez will buy the next upgrade when you can afford it.',
    helperDispatchText: 'You sent crews {n} times. Jo now sends an idle crew to the best open district. You can still send crews yourself.',
    helperForemanText: 'You judged {n} readings by hand at {shop}. Ravi now takes routine samples here and asks when a decision is needed.',
    helperSuggestProgress: 'Buy in Grow to earn the helper · {n}/{m}',
    helperDispatchProgress: 'Send crews by hand to teach Jo · {n}/{m}',
    helperForemanProgress: 'Judge hand readings to train Ravi · {n}/{m}',
    helperSeal: 'Routine checks delegated', helperActive: 'On duty', helperPaused: 'Paused',
    helperResetRule: 'Reset or leave?', helperBandChoice: 'Choose the check.', helperLeave: 'Leave it running',
    helperRule_leave: 'Leave a steady {shop} running.', helperRule_out: 'Read two more dots after one outside the band.',
    helperRule_run: 'Ask to reset when five dots confirm a shift.',
    helperRule_count: 'Confirm a failing count with three dots.',
    helperForemanLast_sample: 'Ravi took a reading.', helperForemanLast_leave: 'Ravi left it running.', helperForemanLast_none: 'Ravi is ready to read.',
    helperStatus_off: 'Paused', helperStatus_waiting: 'Waiting', helperStatus_sampling: 'Sampling',
    helperStatus_decision: 'Your decision', helperStatus_watching: 'Watching',
    firsts: 'Firsts', firstPerfect: 'First perfect fit', firstCrew: 'First crew', firstDistrict: 'First district finished', firstSteady: 'First steady {shop}',
    perfectStreak: '{n} perfect in a row', bestStreak: 'Best streak {n}',
    masteryTour: 'Bench challenge', masteryTourProgress: '{n}/{m} different jobs fitted exactly',
    pointerGrow: 'Grow buys tools and trains hands.', pointerBench: 'The Bench has jobs only you can do.',
    pointerSend: 'Pick a crew, then a district to send it.', pointerLine: 'Pull samples from the Line.',
    pointerRead: 'On the Bench, gauge the sample and tap Read it.', pointerOrder: 'Choose an order in Work to set the crew’s next job.', pointerRoads: 'Tap a road’s name to load it, then send.',
    pointerLaunch: 'Choose a route in Work to reach the next settlement.',
    badgeSamples: '{n} samples', badgeCrews: '{n} crews to send', badgeBench: '{n} bench jobs', badgeDecisions: '{n} decisions',
    waitSettle: 'Settling…', waitQueued: 'Next fit queued', waitSample: 'Sample on the way…', waitPurchase: 'Saving up', sampleOnGauge: 'On the gauge',
  },
  tr: {
    storyReplay: 'Buraya nasıl geldik?', storySkip: 'Atla', storyNext: 'Sonraki kart', storyDone: 'Devam et',
    storyCompleted: 'Bölüm {n} tamamlandı', storyYouAreHere: 'Şu an buradasın',
    storyResult: 'Ayar {fits} · En iyi {best} · Süre {time} · Yakalanan kusur {flaws}',
    storyResultNoFits: 'Süre {time} · Yakalanan kusur {flaws}', storyReadings: 'Elle yapılan ölçüm {n}',
    storyBestReading: 'En iyi ölçümde sapma {n} birim', storyPartial: 'Eksik bölüm kaydı',
    storyOrders: 'Sipariş {n}', storyDelivered: 'Teslimat {n}',
    storyMastery0: 'İki türü de ayarlayıp Mina’ya kendi başına tutturabileceği bir ölçü öğrettin.',
    storyMastery1: 'İlk yerel işleri tamamladın ve ekibini kendi hızında büyüttün.',
    storyMastery2: 'Ekipleri yönlendirip el becerisi isteyen işleri üstlenerek bütün semtleri bitirdin.',
    storyMastery3: 'Hat teslimata devam ederken bütün üretimi istenen düzeye getirdin.',
    storyMastery4: 'Yerel grupları tek ağda buluşturan siparişleri tamamladın.',
    storyMastery4roads: 'Aracı her seferinde tek yol boyunca doldurarak bütün şubelerin ihtiyacını karşıladın.',
    storyMastery5: 'Ağı daha uzun yolculuklara hazırlayan siparişleri tamamladın.',
    storyMastery6: 'Teslimatların uzaktaki üç yerleşime de ulaştı.',
    storyTake0: '{who} tezgâhı devralıyor ve gösterdiğin ayarlarla yerel siparişleri yapmaya başlıyor.',
    storyTake1: 'Sen kasabanın işlerine bakarken {who} yerel işleri yürütüyor ve ekiplerle ilgileniyor.',
    storyTake2: 'Sen hattın nasıl çalışacağına karar verirken {who} siparişleri almaya devam ediyor.',
    storyTake3: '{who} hattı devralıyor ve yeni siparişlere ekip atıyor.',
    storyTake4: 'Sen teslimat ağını kurarken {who} büyük siparişlerin yüklerini birleştiriyor.',
    storyTake5: 'Sen uçuşları planlarken {who} varış istasyonlarının malzemelerini hazırlıyor.',
    storyTake6: '{who} son teslimattan sonra her dünyada işi sürdürüyor.',
    goalNow: 'Şimdi', goalWhy: 'Neden', goalNext: 'Sonraki', goalProgress: '{n}/{m}',
    goalGuide: 'Şimdi · {now} Neden · {why} Sonraki · {next}',
    goalFit: 'Ölçüyü ayarla ve dene.', goalSettling: 'Ayarın oturmasını bekle.', goalNextFit: 'Sıradaki ayara geç.',
    goalMina: 'Mina denesin.', goalMinaWatch: 'Mina denerken izle.', goalMinaCoach: 'Mina’nın ayarını kontrol et.',
    goalMinaSolo: 'Mina’yı tek başına çalışırken izle.', goalMinaReady: 'Mina tek başına çalışsın.', goalWhy0: 'Mina ölçüyü kendi başına tutturabilsin.',
    goalHandoff: 'Bu bölümü devret.', goalWhyHandoff: '{who} devralsın.',
    goalBench: 'Tezgâhta bekleyen işi al.', goalGrow: 'Büyüt’ten bir iyileştirme al.', goalStreet: 'Mina’nın ekibi çalışsın.',
    goalWhy1: 'Yerel işler tamamlansın.', goalSend: 'İş sekmesinden boş bir ekip gönder.', goalTown: 'Ekipler çalışsın.',
    goalWhy2: 'Bütün semtler tamamlansın.', goalWhy3: 'Hat düzenli çalışsın.', goalLineWait: 'Hat çalışmaya devam etsin.',
    goalCoPull: 'Numune al · {shop}', goalCoTake: 'Numuneyi ölç · {shop}', goalCoRead: 'Oku · {shop}',
    goalCoSet: 'Yeniden ayarı değerlendir · {shop}', goalCoBand: 'Kontrolü değiştir · {shop}', goalCoAccount: 'Hesabı incele.',
    goalOrder: 'İş sekmesinden sipariş seç.', goalOrderWait: 'Siparişin tamamlanmasını bekle.', goalLaunch: 'İş sekmesinden rota seç.',
    goalFlight: 'Varışı bekle.', goalWhy4: 'Yerel gruplar bağlansın.',
    goalNwPick: 'Bir yolu yükle: adına dokun.', goalNwGo: 'Yükü gönder.', goalNwOut: 'Seferin bitmesini bekle.',
    goalWhy5: 'Daha uzun rotaların malzemesi hazırlansın.', goalWhy6: 'Üç yerleşime de ulaşılsın.', goalEnd: 'Defterini oku.',
    helpers: 'Yardımcılar', helperHistory: 'Eğitilen yardımcılar', helperProgress: 'Eğitim', helperTag: 'Yardımcı',
    helperSuggest: 'Yardımcı · Sıradakini al', helperAutoBuy: 'Inez · Otomatik alım',
    helperDispatch: 'Jo · Ekip yönlendirme', helperForeman: 'Ravi · Ustabaşı',
    helperSuggestText: 'Büyüt’ten {n} iyileştirme aldın. Bu yardımcı sıradaki iyileştirmeyi tek dokunuşla alır. İş sekmesinin en altında durur.',
    helperAutoBuyText: '{n} kez yardımcıyla alışveriş yaptın. Seçenekler’den otomatik alımı açarsan, paran yettiğinde Inez sıradaki iyileştirmeyi alır.',
    helperDispatchText: '{n} kez ekip gönderdin. Jo artık boş bir ekibi en uygun açık semte gönderiyor. İstersen ekipleri kendin de gönderebilirsin.',
    helperForemanText: '{shop} için {n} ölçümü kendin değerlendirdin. Ravi burada düzenli numune alır ve karar gerektiğinde sana sorar.',
    helperSuggestProgress: 'Yardımcı için Büyüt’ten al · {n}/{m}',
    helperDispatchProgress: 'Jo öğrensin diye ekibi kendin gönder · {n}/{m}',
    helperForemanProgress: 'Ravi öğrensin diye ölçümleri değerlendir · {n}/{m}',
    helperSeal: 'Düzenli kontroller devredildi', helperActive: 'Görevde', helperPaused: 'Beklemede',
    helperResetRule: 'Sıfırlansın mı, kalsın mı?', helperBandChoice: 'Kontrolü seç.', helperLeave: 'Çalışmaya devam etsin',
    helperRule_leave: 'Düzenli çalışıyorsa {shop} olduğu gibi kalsın.', helperRule_out: 'Şerit dışında bir noktadan sonra iki ölçüm daha yap.',
    helperRule_run: 'Beş nokta kaymayı doğrularsa ayarı sor.',
    helperRule_count: 'Aksayan sayıyı üç noktayla doğrula.',
    helperForemanLast_sample: 'Ravi bir ölçüm yaptı.', helperForemanLast_leave: 'Ravi olduğu gibi bıraktı.', helperForemanLast_none: 'Ravi ölçmeye hazır.',
    helperStatus_off: 'Beklemede', helperStatus_waiting: 'Bekliyor', helperStatus_sampling: 'Numune alıyor',
    helperStatus_decision: 'Kararını bekliyor', helperStatus_watching: 'İzliyor',
    firsts: 'İlkler', firstPerfect: 'İlk kusursuz ayar', firstCrew: 'İlk ekip', firstDistrict: 'Tamamlanan ilk semt', firstSteady: 'Düzenli çalışan ilk {shop}',
    perfectStreak: 'Üst üste {n} kusursuz ayar', bestStreak: 'En iyi seri {n}',
    masteryTour: 'Tezgâh hedefi', masteryTourProgress: '{n}/{m} farklı işte kusursuz ayar',
    pointerGrow: 'Büyüt’ten araç alabilir ve ekipleri eğitebilirsin.', pointerBench: 'Yalnızca senin yapabileceğin işler Tezgâhta.',
    pointerSend: 'Bir ekip, ardından gideceği semti seç.', pointerLine: 'Hat sekmesinden numune al.',
    pointerRead: 'Tezgâhta ölçeği kaydır ve Oku’ya dokun.', pointerOrder: 'Ekibin yeni işi için İş sekmesinden sipariş seç.', pointerRoads: 'Yüklemek için bir yolun adına dokun, sonra gönder.',
    pointerLaunch: 'Sıradaki yerleşime ulaşmak için İş sekmesinden rota seç.',
    badgeSamples: '{n} numune', badgeCrews: '{n} boş ekip', badgeBench: '{n} tezgâh işi', badgeDecisions: '{n} karar',
    waitSettle: 'Oturuyor…', waitQueued: 'Sonraki ayar sırada', waitSample: 'Numune geliyor…', waitPurchase: 'Birikiyor', sampleOnGauge: 'Ölçüde',
  },
};

function details(stats, t, locale) {
  const fmt = n => Number.isFinite(n) ? n.toLocaleString(locale) : '—';
  const sec = Math.floor(stats.ms / 1000);
  const time = Number.isFinite(sec) ? Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : '—';
  return [t(stats.fits > 0 ? 'storyResult' : 'storyResultNoFits', { fits: fmt(stats.fits), best: fmt(stats.best) + '/100', time, flaws: fmt(stats.flaws) }),
    stats.reads > 0 ? t('storyReadings', { n: fmt(stats.reads) }) : '',
    stats.reads > 0 ? t('storyBestReading', { n: fmt(stats.bestRead) }) : '',
    stats.orders > 0 ? t('storyOrders', { n: fmt(stats.orders) }) : '',
    stats.delivered > 0 ? t('storyDelivered', { n: fmt(stats.delivered) }) : '',
    stats.partial === 1 ? t('storyPartial') : '',
  ].filter(Boolean).join(' · ');
}

// Store the numbers, not the text, so the story follows the theme and language selected when it is read.
// roads: chapter 5 is (or was) played on the trucks, not the round 1 orders.
export function chapterCards(kind, stage, stats, t, locale = 'en', roads = false) {
  const arrive = { scene: SCENES[stage], title: t('stage' + stage), text: t('storyArrive' + stage + (roads && stage === 4 ? 'roads' : '')) };
  if (kind === 'opening') return [arrive];
  if (kind === 'catchup') return [{ ...arrive, detail: t('storyYouAreHere') }];

  const leaving = kind === 'finish' ? stage : stage - 1;
  const scene = SCENES[leaving];
  const who = t('delegate' + leaving);
  const statsLine = stats && details(stats, t, locale);
  const record = { scene, title: t('storyCompleted', { n: leaving + 1 }), text: t('storyMastery' + leaving + (roads && leaving === 4 ? 'roads' : '')), detail: statsLine };
  const handoff = { scene, title: who, text: t('storyTake' + leaving, { who }) };
  if (kind === 'finish') return [record, handoff, { scene: 'finish', title: t('finishTitle'), text: t('finishStory') }];
  return [record, handoff, arrive];
}

export function storyGoal(s, v, t) {
  const next = s.stage === 6 ? t('ledger') : t('stage' + (s.stage + 1));
  let now, why = t('goalWhy' + s.stage), value, max;
  if (v.nw) {
    value = v.nw.count;
    max = v.nw.goal;
    now = t(v.canHandoff ? 'goalHandoff' : !v.nw.home ? 'goalNwOut' : v.nw.trip.crates ? 'goalNwGo' : 'goalNwPick');
  } else if (s.late) {
    value = s.late.completed[s.stage];
    max = v.late.goal;
    now = t(s.done ? 'goalEnd' : v.canHandoff ? 'goalHandoff' : s.late.order ? (s.stage === 6 ? 'goalFlight' : 'goalOrderWait') : s.stage === 6 ? 'goalLaunch' : 'goalOrder');
  } else if (s.co) {
    value = Math.floor(v.co.count / 1000);
    max = v.co.goal / 1000;
    const first = v.co.todo[0];
    const controls = { pull: 'goalCoPull', take: 'goalCoTake', read: 'goalCoRead', set: 'goalCoSet', band: 'goalCoBand' };
    if (!first || first.optional) now = t('goalLineWait');
    else if (first.what === 'handoff') now = t(s.co.closing ? 'goalHandoff' : 'goalCoAccount');
    else now = t(controls[first.what], { shop: t('coShop', { n: first.shop + 1 }) });
  } else if (s.stage === 0) {
    const b = s.bench;
    const shown = s.shown.reduce((n, count) => n + Math.min(NEED, count), 0);
    value = shown + (s.coachDone ? 2 : s.coach?.unit ?? 0);
    max = 2 * NEED + 3;
    if (s.solo) now = t('goalMinaSolo');
    else if (s.coach && s.coach.step < 3) now = t('goalMinaWatch');
    else if (b.phase === 'hold' || v.lockEta > 0) now = t('goalSettling');
    else if (s.coach) now = t('goalMinaCoach');
    else if (v.canHandoff) now = t(s.coachDone ? 'goalMinaReady' : 'goalMina');
    else now = t(b.phase === 'closed' ? 'goalOpen' : b.phase === 'lit' ? 'goalNextFit' : 'goalFit');
  } else {
    value = v.done;
    max = v.total;
    if (v.canHandoff) now = t('goalHandoff');
    else if (s.stage === 2 && (v.route || v.sendable.length)) now = t('goalSend');
    else if (v.piled > 0 || s.bench.phase === 'open') now = t('goalBench');
    else if (s.stage === 1 && v.offers.some(o => o.have >= o.cost)) now = t('goalGrow');
    else now = t(s.stage === 1 ? 'goalStreet' : 'goalTown');
  }
  if (v.canHandoff && s.stage > 0) why = t('goalWhyHandoff', { who: t('delegate' + s.stage) });
  return { now, why, next, value, max };
}
