const copy = {
  title:['Bucket Line','Kova Zinciri'], subtitle:['Village fire brigade','Köy itfaiyesi'],
  campaign:['Campaign','Köyler'], daily:['Daily blaze','Günün yangını'],
  options:['Settings','Ayarlar'], pause:['Pause','Duraklat'], menu:['Menu','Menü'], resume:['Resume','Devam et'],
  play:['Play','Oyna'], watch:['Last replay','Son tekrar'], review:['Replay','Tekrar izle'],
  retry:['Try again','Tekrar dene'], forward:['Next village','Sonraki köy'],
  prev:['Previous village','Önceki köy'], next:['Next village','Sonraki köy'],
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
  locked:['Save the previous village first.','Önce bir önceki köyü kurtar.'],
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
  reasonSpent:['I’m too tired for the line.','Zincir için çok yorgunum.'],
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
  gearWon:['Earned {tool}','Kazanılan donanım — {tool}'], complete:['All five villages saved','Beş köy de kurtuldu'],
  rules:['Fire & people','Ateş ve köylüler'],
  rule1:['Keep five houses and put every fire out by turn 14. Embers strike two roofs on turn 8. The last embers land on turn 10. Tap a roof to ask for a line. Pick two replies. The arrows show next turn’s heat.','14. turun sonuna kadar beş evi koru ve yangını söndür. 8. turda iki çatıya kor düşer. Son korlar 10. turda düşer. Bir eve dokun ve iki yanıt seç. Oklar gelecek turun ısısını gösterir.'],
  rule2:['Water goes first. Each remaining fire grows by 1. At 6 or more it also sends 2 heat downwind. A house falls at 11. Soak a cold roof or put out a fire to stop embers for this turn and two more.','Önce su dökülür. Kalan her ateş 1 artar. 6 ve üzerinde rüzgâr yönüne 2 ısı da gönderir. Ev 11’de yıkılır. Islatılan veya söndürülen çatı bu tur ve sonraki iki tur kor tutmaz.'],
  rule3:['Carriers spend 2 energy and 1 water each. Alone they cool 2, together 7. At full trust both together cool 8. Others rest for 1 energy. A tired villager may pump 2 water while resting.','Taşıyanlar 2 güç ve 1 su harcar. Tek başına 2, birlikte 7 ısı azaltırlar. İkisi de tam güven duyarsa 8 azaltırlar. Dinlenenler 1 güç kazanır. Yorgun biri dinlenirken 2 su çekebilir.'],
  rule4:['A home barrel cools its owner’s roof by 2. A shield cools 1 and stops sparks both ways for three turns. Both cost 1 energy and no well water. When you accept a counteroffer, they set a bucket aside for two turns. Next time they carry, it cools 2 extra, even at an empty well. Accept a counteroffer or cool someone’s burning home for +1 trust. Ignore their home at 6 or more for −1. Some won’t face high heat below 2 trust.','Fıçı kendi evini 2 soğutur. Siper 1 soğutur ve üç tur korların gelişini ve gidişini önler. İkisi de 1 güç harcar, kuyu suyu kullanmaz. Önerisini kabul ettiğin kişi iki tur için bir kova ayırır. Tekrar su taşıdığında kuyu boş olsa bile ısıyı 2 daha azaltır. Öneriyi kabul etmek veya yanan evini soğutmak güveni 1 artırır. Evi 6 ve üzerindeyken ilgilenmezsen güven 1 azalır. Bazıları güven 2’nin altındayken yüksek ateşe yaklaşmaz.'],
};
export const tables = Object.fromEntries(['en','tr'].map((lang,i) =>
  [lang,Object.fromEntries(Object.entries(copy).map(([k,v])=>[k,v[i]]))]));

export function speech(t,reply,target,spare=0) {
  const {name,reason,action}=reply;
  let line;
  if (action==='line' && spare) line=t('spareReady',{name:target});
  else if (action==='line') line = name===target ? t('own') : t('ready',{name:target});
  else if (reason==='norm:home') line=t('reasonHome');
  else if (reason==='need:safety') line=t('reasonSafe');
  else line = t(reason==='norm:spent'?'reasonSpent':'reasonRisk') + ' ' +
    t({pump:'offerPump',screen:'offerScreen',home:'offerHome'}[action]);
  if (action!=='line') line+=' '+t('stash');
  return name+' — “'+line+'”';
}
