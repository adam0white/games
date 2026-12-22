import { moment } from './sim.js';

// The key is resolution.reason, verbatim from HF. What the person does
// instead comes from the settled action and is printed separately.
export const reasons = {
  'norm:school': ['No stiff poses. I taught school for forty years. Come closer.', 'Hazır ol yok. Kırk yıl öğretmenlik yaptım. Yaklaş bakalım.'],
  'norm:twins': ['No twin photos. We share a birthday. Let us have separate portraits.', 'İkiz pozu yok. Doğum günümüz zaten ortak. Fotoğraflarımız ayrı olsun.'],
  'norm:gossip': ['No whispers. Mum can lip-read across the Bosphorus.', 'Fısıldamak yok. Annem Boğaz’ın öte yanından bile dudak okur.'],
  'norm:tease': ['No funny faces. Last time they put mine on a mug.', 'Suratımı buruşturmam. Geçen sefer kupaya bastılar.'],
  'norm:beard': ['No whispering with Cem. That beard takes the paint off.', 'Cem’le fısıldaşmam. O sakal boyayı bile kazır.'],
  'need:leisure': ['Let me play. I’ve been doing dishes since noon.', 'Biraz eğleneyim. Öğlenden beri bulaşık yıkıyorum.'],
  'need:belonging': ['I miss our little talks. Let me lean in.', 'Sohbetimizi özledim. Biraz yaklaşayım.'],
  'need:esteem': ['I ironed this twice. Let me show it off.', 'İki kere ütüledim. Biraz hava atayım.'],
};

const memories = {
  'cem-nene': ['She still cuts his slice a little bigger. He still notices.', 'Dilimleri keserken ona hâlâ biraz fazla veriyor. O da farkında.'],
  'can-nene': ['He calls every Sunday to ask how long to boil an egg.', 'Her pazar arayıp yumurta kaç dakikada haşlanır diye sorar.'],
  'leyla-nene': ['The recipe said “a pinch”. We finally got to see how big.', 'Tarifte “bir tutam” yazıyordu. Sonunda ne kadar olduğunu gördük.'],
  'ece-nene': ['They have the same laugh. You can hear it through two doors.', 'Aynı kahkaha. İki kapı öteden duyulur.'],
  'can-cem': ['Can is older by six minutes. Cem says it shows.', 'Can altı dakika büyük. Cem’e göre belli oluyor.'],
  'cem-leyla': ['Their first dance was in a queue for bread.', 'İlk danslarını ekmek kuyruğunda etmişler.'],
  'cem-ece': ['Dad learnt to braid hair on the tassels of a rug.', 'Babası saç örmeyi halının püsküllerinde öğrenmiş.'],
  'can-leyla': ['He kept her seat all the way from İzmir.', 'İzmir’den beri onun yerini tutmuş.'],
  'can-ece': ['Uncle Can kept every postcard. Even the one with no stamp.', 'Can amca her kartı saklamış. Pulsuz olanı bile.'],
  'ece-leyla': ['Mum still carries a spare hair tie. Ece still needs one.', 'Annesi hâlâ yedek toka taşır. Ece’ye hâlâ lazım olur.'],
};
const candids = {
  cheek: ['She held on for a second after everyone said “done”.', 'Herkes “bitti” dedikten sonra bir an daha bırakmadı.'],
  dance: ['The music had stopped. They finished the turn anyway.', 'Müzik susmuştu. Onlar yine de dönüşü tamamladı.'],
  mirror: ['Each will tell you the other one started it.', 'İkisi de “Önce o yaptı” diyecek.'],
};
const outtakes = {
  cat: ['We found out who set the timer.', 'Zamanlayıcıyı kimin kurduğunu bulduk.'],
  blink: ['“Did we get one?” “Technically.”', '“Çektik mi?” “Sayılır.”'],
  school: ['After forty years of class photos, she got the last word.', 'Kırk yıllık sınıf fotoğraflarından sonra son söz onundu.'],
  twins: ['The first print in 49 years without “the twins” on the back.', '49 yıldır ilk kez fotoğrafın arkasında “ikizler” yazmıyor.'],
  gossip: ['She knew the punchline before he opened his mouth.', 'Daha ağzını açmadan fıkranın sonunu bildi.'],
  tease: ['The mug came along for its own portrait.', 'Kupa da fotoğraf çektirmeye gelmiş.'],
  beard: ['Twenty years together. Still negotiating the beard.', 'Yirmi yıldır birlikteler. Sakal hâlâ pazarlık konusu.'],
};
export function caption(shot, lang) {
  const {plan:p,result:r,choice:c}=shot;
  const key=[p.id,p.withId].sort().join('-');
  const aside=outtakes[p.reason.split(':')[1]];
  const {candid, gesture}=moment(p,c.ms);
  if(candid) return candids[gesture][lang==='tr'?1:0];
  const words=c.ms>=3760 && c.ms<4440 ? outtakes.cat : !r.clear ? outtakes.blink :
    aside && (!c.lens || !r.alive) ? aside : memories[key];
  return words[lang==='tr'?1:0];
}
export const copy = {
  title:['Hold Still','Kıpırdama'], job:['Commission','Sipariş'], free:['Free photography','Serbest çekim'],
  daily:['Daily portrait','Günün portresi'], play:['Play','Oyna'], film:['Film','Film'],
  cake:['Nene turns 76','Nene 76 yaşında'], ferry:['The last ferry','Son vapur'],
  garden:['Wedding picnic','Düğün pikniği'], snow:['First snow','İlk kar'],
  album:['Album','Albüm'], pause:['Pause','Duraklat'], back:['Back','Geri'], next:['Next','Sonraki'],
  share:['Share print','Fotoğrafı paylaş'], page:['Share page','Sayfayı paylaş'], retake:['Retake','Yeniden çek'],
  keep:['Keep it','Sakla'], menu:['Home','Ana menü'], resume:['Resume','Devam'], again:['New roll','Yeni film'],
  delivery:['On brief · {hits} / {count}','Siparişe uygun · {hits} / {count}'], saved:['Saved','Kaydedildi'], shared:['Shared','Paylaşıldı'], failed:['Couldn’t share','Paylaşılamadı'],
  options:['Settings','Ayarlar'], empty:['Keep a portrait to start your album.','Albümün için bir fotoğraf sakla.'],
  sound:['Sound','Ses'], yes:['On','Açık'], off:['Off','Kapalı'], pace:['Pace','Hız'], normal:['Normal','Normal'], slow:['Slow','Yavaş'],
  honey:['Honey','Bal'], cool:['Sea glass','Deniz camı'], silver:['Silver','Gümüş'], rose:['Rose','Gül'],
  earnCool:['Catch a change of plan','Fikir değişikliğini yakala'], earnSilver:['Nail a commission shot','Siparişe tam uy'],
  earnRose:['Visit two gatherings','İki buluşmaya katıl'], earned:['New film','Yeni film'],
  choose:['Who stands with {name}?','{name} kiminle dursun?'], role:['Choose a relative','Birini seç'],
  nene:['Grandma','Büyükanne'], cem:['Dad','Baba'], can:['Uncle','Amca'], leyla:['Mum','Anne'], ece:['Daughter','Kızları'],
  formal:['Stand straight','Dik dur'], secret:['Whisper','Fısılda'], joke:['Silly face','Komik surat'],
  request:['Ask for a pose','Poz iste'], prompt:['{name}, {pose}…','{name}, {pose}…'],
  dance:['Last dance','Son dans'], cheek:['Cheek to cheek','Yanak yanağa'], mirror:['Copycats','Taklitçiler'],
  hint0:['Cem ducks twin portraits to dance with Leyla.', 'Cem ikiz pozundan kaçıp Leyla ile dans eder.'],
  hint1:['Nene hugs you after she refuses to pose.', 'Nene poz vermeyi reddedince sana sarılır.'],
  hint2:['Can and Ece copy each other after Can says no.', 'Can hayır deyince Ece ile birbirlerini taklit ederler.'],
  hint3:['Ask Ece to pull a face with Nene. Keep watching.', 'Ece’den Nene ile komik surat yapmasını iste. Sonrasını bekle.'],
  second:['Wait for the second look','İkinci anı bekle'], own:['Catch their idea','Onların fikrini yakala'], together:['With {name}','{name} ile'], freeAim:['Any pose, any frame','Poz ve kadraj serbest'],
  wide:['Everyone','Herkes'], close:['Close-up','Yakın plan'], shoot:['Shoot','Çek'], change:['Rearrange','Düzeni değiştir'],
  refused:['No','Hayır'], deferred:['Later','Sonra'], modified:['Instead','Onun yerine'], assented:['Yes','Olur'],
  yesLine:['“All right. Just the one.”','“Peki. Ama tek kare.”'], when:['Catch the look when the corners turn green.','Köşeler yeşil olunca o bakışı yakala.'],
  hold:['Keep watching. They think you’ve finished.','Biraz bekle. Çekim bitti sanıyorlar.'], candid:['There!','İşte!'],
  now:['Now!','Şimdi!'], eyes:['A blink','Gözler kapalı'], early:['Wait for the look','İfadeyi bekle'], late:['Just missed it','Biraz geç kaldın'],
  good:['Caught it','Yakaladın'], wrong:['Try another pose or partner','Başka poz ya da eş seç'], frame:['Try the other lens','Diğer kadrajı dene'],
   prize:['Right on brief','Tam istendiği gibi'], cast:['Family portraits','Aile portreleri'],
  intro:['Three pictures for the family album.','Aile albümü için üç fotoğraf.'],
  freeIntro:['Three prints. You pick the subjects.','Üç kare. Kimleri çekeceğini sen seç.'],
  storage:['Storage unavailable. Share your prints before leaving.','Kayıt yapılamadı. Çıkmadan fotoğrafları paylaş.'],
  webgl:['This camera needs WebGL 2.','Bu kamera için WebGL 2 gerekli.'],
  ...reasons,
};
export const tables = Object.fromEntries(['en','tr'].map((lng,i)=>[lng,Object.fromEntries(Object.entries(copy).map(([key,v])=>[key,v[i]]))]));
