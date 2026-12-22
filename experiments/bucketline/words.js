import { names } from './people.js';
const copy = {
  buckets:['First buckets','İlk kovalar'], pasture:['The pasture','Otlak'], orchard:['Orchard','Meyve bahçesi'],
  pass:['Windy pass','Rüzgârlı geçit'], oath:['Your word','Sözün'], crest:['The summit','Zirve'],
  crust:['Salt trail','Tuz yolu'], ford:['The crossing','Nehir geçidi'], marsh:['The marsh','Bataklık'],
  clay:['Clay yard','Kil avlusu'], bricks:['Brick sheds','Tuğla depoları'], furnace:['The furnace','Ocak'],
  jetty:['The jetty','İskele'], beacon:['Lighthouse','Deniz feneri'], squall:['The squall','Fırtına'],
  map:['All fires','Yangınlar'], cleared:['Won','Kazandın'], shut:['Locked','Kilitli'], open:['Open','Açık'],
  targets:['Goals on a win','Zafer hedefleri'], earned:['Goals earned','Kazanılan hedefler'],
  credit:['Earlier win · best {n}','Önceki zafer · rekor {n}'],
  goalHeat:['Total heat ≤ {n}','Toplam ısı ≤ {n}'], goalTrust:['{name} ♥ 3 at the end','Son turda {name} ♥ 3'],
  helpSpare:['Accept a different offer, then send that neighbour to carry within two turns to use a spare.','Birinin karşı teklifini kabul et, iki tur içinde su taşısın ve yedek kovayı kullansın.'],
  goalSpare:['Use a spare bucket','{n} yedek kova kullan'], goalEarly:['Pull down a shed by turn 4','En geç 4. turda kulübe yık'],
  goalRescue:['Free the goat','Keçiyi kurtar'], goalKept:['Keep a promise and break none','Söz ver ve hiçbir sözünü bozma'],
  goalReserve:['Finish with {n}+ water','En az {n} suyla bitir'], goalFast:['Win by turn {n}','En geç {n}. turda kazan'],
  goalTrip:['Complete a river relay','Nehir zincirini tamamla'],
  lineTip:['Pick two who will carry to cool one roof by 7.','Bir çatıyı 7 soğutmak için su taşıyacak iki kişi seç.'],
  goatTip:['While the house burns, send its owner to free the goat before they can carry.','Ev yanarken sahibi su taşımadan önce keçiyi kurtarmalı, onu seç.'],
  shedTip:['Once, ask the owner to pull down a shed to stop sparks both ways at that roof for good (−1 trust).','Bir kez ev sahibinden kulübeyi yıkmasını iste, o çatıda kor geçişi iki yönde de dursun (−1 güven).'],
  promiseTip:['Promise to cool a helper’s burning home next turn or lose all their trust.','Yardımcının yanan evini sonraki turda soğutmaya söz ver, tutmazsan güveni sıfırlanır.'],
  riverTip:['One boat, one try — three willing carriers cool 10 without well water for 3 energy each.','Tek kayık, tek şans — üç gönüllü kişi başı 3 güçle kuyudan su almadan 10 soğutur.'],
  windTip:['Check both wind arrows before choosing who to send.','Kimi göndereceğini seçmeden iki rüzgâr okuna da bak.'],
  wellTip:['The well fills every other turn, so let tired hands pump.','Kuyu iki turda bir dolar, yorgunlar su çeksin.'],
  kilnTip:['Watch for pairs of embers on turns 6 and 10.','6. ve 10. turda iki eve kor düşer.'],
  capeTip:['On even turns, fire spreads against the wind too.','Çift sayılı turlarda ateş rüzgâra karşı da yayılır.'],
  goat:['Goat','Keçi'], gap:['Firebreak','Yangın şeridi'], due:['Cool the roof now · {name}','Şimdi soğut · {name}'],
  owes:['Next turn · {name}','Sonraki tur · {name}'], broken:['Promise broken · {name} ♥ 0','Söz tutulmadı · {name} ♥ 0'],
  kept:['Promise kept · {name}','Söz tutuldu · {name}'], freed:['Goat safe','Keçi kurtuldu'], gone:['Goat lost','Keçi kayıp'],
  askLine:['Well','Kuyu'], askShed:['Shed','Kulübe'], askPromise:['Promise','Söz ver'], askRiver:['River','Nehir'],
  shed:['Pull down','Yık'], rescue:['Free goat','Keçiyi kurtar'], river:['River −3 ⚡','Nehir −3 ⚡'],
  refuses:['I need more trust to give up my shed.','Kulübemi yıkmak için sana daha çok güvenmeliyim.'],
  saveGoat:['I’ll get my goat out first.','Önce keçimi çıkarayım.'],
  drop:['I’ll pull my shed down to stop sparks.','Korları durdurmak için kulübemi yıkarım.'],
  row:['I’ll join the river line if you find two more.','İki kişi daha bulursan nehirden su taşırım.'],
  deal:['I’ll carry now if you cool my roof next turn.','Gelecek tur çatımı soğutursan şimdi su taşırım.'],
  pickRiver:['Pick three for the river','Nehir için üç kişi seç'], three:['Pick three','Üç kişi seç'], sendThree:['Send all three','Üçünü gönder'],
  failedTrip:['Boat spent · no river water','Kayık gitti · nehirden su yok'], lastBoat:['Boat spent','Kayık gitti'],
  costShed:['Firebreak · −1 ♥','Yangın şeridi · −1 ♥'], noDeal:['No promise','Söz verilmedi'],
  willBreak:['Trust → 0','Güven → 0'], willKeep:['Promise kept','Söz tutulur'],
  totals:['Heat {n} · spares used {used}','Isı {n} · kullanılan yedek {used}'],
  goatRule:['A rescue costs 1 energy. If the house falls first, the goat is lost.','Keçiyi kurtarmak 1 güç ister. Önce ev yıkılırsa keçi kaybolur.'],
  shedRule:['The owner needs 2 trust and spends 2 energy. The gap stops sparks, but the fire still grows.','Ev sahibinin 2 güveni olmalı. Kulübeyi yıkmak 2 güç harcar. Kor geçemez ama ateş büyür.'],
  promiseRule:['Offer cover to the owner of the hottest other home. You owe them only if they carry. Cool that home next turn and keep it standing to gain 1 trust.','Diğer evlerden en sıcak olanın sahibine söz verebilirsin. Sadece su taşırsa sözün geçerli olur. Bir sonraki tur evini soğutup yıkılmasını önlersen 1 güven kazanırsın.'],
  riverRule:['Even a failed trip costs the boat and 3 energy per willing carrier. Others do what they offered.','Nehir zinciri kopsa bile kayık gider ve her gönüllü 3 güç harcar. Diğerleri teklif ettikleri işi yapar.'],
  title:['Bucket Line','Kova Zinciri'], subtitle:['Village fire brigade','Köy itfaiyesi'],
  campaign:['Campaign','Köyler'], daily:['Daily blaze','Günün yangını'],
  options:['Settings','Ayarlar'], pause:['Pause','Duraklat'], menu:['Menu','Menü'], resume:['Resume','Devam et'],
  play:['Play','Oyna'], watch:['Last replay','Son tekrar'], review:['Replay','Tekrar izle'],
  retry:['Try again','Tekrar dene'], forward:['Next fire','Sonraki yangın'],
  prev:['Previous fire','Önceki yangın'], next:['Next fire','Sonraki yangın'],
  back:['Back','Geri'],advance:['Next turn','Sonraki tur'], close:['Close','Kapat'],
  leave:['Save & leave','Kaydet ve çık'], storage:['Could not save on this device.','Bu cihaza kaydedilemedi.'],
  invalid:['This replay cannot be read.','Bu tekrar okunamadı.'],
  spring:['Willow Spring','Söğütpınar'], ridge:['High Ridge','Yüksektepe'], salt:['Salt Flats','Tuzova'],
  kiln:['Red Kiln','Kızıl Fırın'], cape:['Storm Cape','Fırtına Burnu'],
  springInfo:['Save five roofs. The wind holds steady.','Beş evi kurtar. Rüzgâr sabit.'],
  ridgeInfo:['The wind turns. Watch where the sparks will land.','Rüzgâr yön değiştirir. Kıvılcımları izle.'],
  saltInfo:['The spring feeds the well every other turn.','Pınar kuyuya iki turda bir su verir.'],
  kilnInfo:['The kiln spits fire onto two roofs on turns 6 and 10.','Fırın 6. ve 10. turda iki çatıya birden kor saçar.'],
  capeInfo:['On even turns, fire spreads against the wind too.','Çift sayılı turlarda ateş rüzgâra karşı da yayılır.'],
  locked:['Win the previous fire first.','Önceki yangını söndür.'],
  best:['Best {n}','Rekor {n}'], kit:['Gear','Donanım'], plain:['Buckets','Kovalar'], tank:['Cistern +3','Depo +3'],
  gloves:['Stamina +1','Güç +1'], canvas:['Wet +1 turn','Islaklık +1 tur'],
  look:['Light','Işık'], dawn:['Morning','Sabah'], dusk:['Dusk','Akşam'], sound:['Sound','Ses'],
  on:['On','Açık'], off:['Off','Kapalı'], motion:['Motion','Hareket'], full:['Full','Tam'], still:['Reduced','Az'],
  turn:['Turn {n}/14','Tur {n}/14'], goal:['Save 5 homes · put every fire out','5 evi kurtar · tüm ateşleri söndür'],
  wind:['Wind','Rüzgâr'], water:['Well','Kuyu'], lostCount:['Lost','Yıkılan'],
  wave:['Embers','Kor'], now:['Now','Şimdi'], later:['Turn {n}','Tur {n}'], clear:['No more embers','Başka kor yok'],
  heat:['Spread at 6 · ruin at 11','6’da yayılır · 11’de yıkılır'],
  pick:['Tap a roof, then two people','Bir ev ve iki kişi seç'], stats:['⚡ energy  ♥ trust','⚡ güç  ♥ güven'],
  fill:['Rest · well +4','Dinlen · su +4'], send:['Send both','İkisini gönder'], two:['Pick two','İki kişi seç'], one:['Pick one more','Bir kişi daha seç'],
  solo:['Alone −2 · pair −7 · water costs 1 each','Tek −2 · çift −7 · kişi başı 1 su'],
  line:['Join line','Zincire katıl'], home:['My roof −2','Evim −2'], screen:['Shield −1','Koru −1'], pump:['Pump +2','Su çek +2'],
  dry:['No water','Su yok'], shield:['Shield','Siper'], relay:['Relay','Zincir'], safe:['Safe','Güvende'], wet:['Wet','Islak'], ash:['Lost','Yıkıldı'],
  reasonHome:['My roof is burning. I’ll use my own barrel.','Evim yanıyor. Kendi fıçımı kullanırım.'],
  reasonSafe:['I need to know my family is safe. I’ll soak our roof.','Ailem güvende olsun. Bizim çatıyı ıslatırım.'],
  reasonRisk:['I don’t trust you at this heat.','Bu sıcakta sana güvenmiyorum.'],
  reasonSpent:['I’m too tired for that.','Bunun için çok yorgunum.'],
  offerHome:['I’ll take my barrel home.','Fıçımı eve götürürüm.'],
  offerScreen:['I’ll block the sparks.','Kıvılcımları keserim.'],offerPump:['I can work the pump.','Su çekebilirim.'],
  stash:['I’ll save a bucket.','Bir kova ayırırım.'], extra:['spare','yedek'], carrySpare:['Line + spare','Zincir + yedek'], spareReady:['I saved a bucket. I’ll bring it to {name} for 2 extra cooling.','Bir kova ayırdım. Onu da getirip {name} için ısıyı 2 daha azaltırım.'],
  ready:['I’ll pass buckets to {name}.','{name} için kova taşırım.'],
  own:['That’s my house. Pass me the first bucket!','Benim evim! İlk kovayı bana ver!'],
  warn:['At 6, flames jump downwind. Two carriers can cool 7.','6’da ateş rüzgârla yayılır. İki kişi 7 azaltır.'],
  prepare:['Wet the next roof before the embers fall.','Kor düşmeden sıradaki çatıyı ıslat.'],
  ruined:['{name} lost a home. One more and we lose the village.','{name} evini kaybetti. Bir ev daha yıkılırsa kaybederiz.'],
  fireOut:['Village saved','Köy kurtuldu'], defeat:['Two homes lost','İki ev yıkıldı'], late:['Still burning at dawn','Şafakta yangın sürüyor'],
  result:['{n}/6 homes · {turns} turns · {points} points','{n}/6 ev · {turns} tur · {points} puan'],
  damage:['Homes {saved} · victory {win} · speed {time} · trust {trust} · water {water} · heat −{n}','Evler {saved} · zafer {win} · hız {time} · güven {trust} · su {water} · ısı −{n}'],
  gearWon:['Earned {tool}','Kazanılan donanım — {tool}'], complete:['All 15 fires out','15 yangın da söndü'],
  rules:['Fire & people','Ateş ve köylüler'],
  rule1:['Keep five houses and put every fire out by turn 14. Embers strike {n} roofs on turn 8. The last embers land on turn 10. Tap a roof to ask for a line. Pick two replies. The arrows show next turn’s heat.','14. turun sonuna kadar beş evi koru ve yangını söndür. 8. turda {n} çatıya kor düşer. Son korlar 10. turda düşer. Bir eve dokun ve iki yanıt seç. Oklar gelecek turun ısısını gösterir.'],
  rule2:['Water goes first. Each remaining fire grows by 1. At 6 or more it also sends 2 heat downwind. A house falls at 11. Soak a cold roof or put out a fire to stop embers for this turn and two more.','Önce su dökülür. Kalan her ateş 1 artar. 6 ve üzerinde rüzgâr yönüne 2 ısı da gönderir. Ev 11’de yıkılır. Islatılan veya söndürülen çatı bu tur ve sonraki iki tur kor tutmaz.'],
  rule3:['Carriers spend 2 energy and 1 water each. Alone they cool 2, together 7. At full trust both together cool 8. Others rest for 1 energy. A tired villager may pump 2 water while resting.','Taşıyanlar 2 güç ve 1 su harcar. Tek başına 2, birlikte 7 ısı azaltırlar. İkisi de tam güven duyarsa 8 azaltırlar. Dinlenenler 1 güç kazanır. Yorgun biri dinlenirken 2 su çekebilir.'],
  rule4:['A home barrel cools its owner’s roof by 2. A shield cools 1 and stops sparks both ways for three turns. Both cost 1 energy and no well water. When you accept a counteroffer, they set a bucket aside for two turns. Next time they carry from the well, it cools 2 extra, even at an empty well. Accept a counteroffer or cool someone’s burning home for +1 trust. Ignore their home at 6 or more for −1. Some won’t face high heat below 2 trust.','Fıçı kendi evini 2 soğutur. Siper 1 soğutur ve üç tur korların gelişini ve gidişini önler. İkisi de 1 güç harcar, kuyu suyu kullanmaz. Önerisini kabul ettiğin kişi iki tur için bir kova ayırır. Kuyudan tekrar su taşıdığında kuyu boş olsa bile ısıyı 2 daha azaltır. Öneriyi kabul etmek veya yanan evini soğutmak güveni 1 artırır. Evi 6 ve üzerindeyken ilgilenmezsen güven 1 azalır. Bazıları güven 2’nin altındayken yüksek ateşe yaklaşmaz.'],
};
export const tables = Object.fromEntries(['en','tr'].map((lang,i) =>
  [lang,Object.fromEntries(Object.entries(copy).map(([k,v])=>[k,v[i]]))]));

export const label = (t,prefix,key,vars) => t(prefix+key[0].toUpperCase()+key.slice(1),vars);
export function goalText(t,goal) {
  const [key,n]=goal.split(':');
  return label(t,'goal',key,{n,name:names[n]});
}

export function speech(t,reply,target,spare=0,promised=false) {
  const {name,reason,action}=reply;
  let line;
  if (action==='rescue') line=t('saveGoat');
  else if (action==='shed') line=t('drop');
  else if (action==='river') line=t('row');
  else if (action==='line' && promised) line=t('deal');
  else if (reason==='norm:property') line=t('refuses')+' '+t(action==='pump'?'offerPump':'offerScreen');
  else if (action==='line' && spare) line=t('spareReady',{name:target});
  else if (action==='line') line = name===target ? t('own') : t('ready',{name:target});
  else if (reason==='norm:home') line=t('reasonHome');
  else if (reason==='need:safety') line=t('reasonSafe');
  else line = t(reason==='norm:spent'?'reasonSpent':'reasonRisk') + ' ' +
    t({pump:'offerPump',screen:'offerScreen',home:'offerHome'}[action]);
  if (action!==reply.plan) line+=' '+t('stash');
  return name+' — “'+line+'”';
}
