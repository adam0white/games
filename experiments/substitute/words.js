const copy = {
  title:['The Substitute','Yedek Hoca'], subtitle:['Three-a-side. They don’t trust you yet.','Üçe üç. Henüz sana güvenmiyorlar.'],
  season:['Season','Sezon'], pieces:['Set pieces','Duran toplar'], daily:['Daily','Günün maçı'],
  play:['Play','Oyna'], resume:['Resume','Devam et'], squadBtn:['Squad','Kadro'], cabinet:['Trophies','Kupalar'],
  options:['Settings','Ayarlar'], pause:['Pause','Duraklat'], menu:['Menu','Menü'], close:['Close','Kapat'], back:['Back','Geri'],
  leave:['Save & leave','Kaydet ve çık'], retry:['Play again','Tekrar oyna'], forward:['Next','Sıradaki'],
  storage:['Could not save on this device.','Bu cihaza kaydedilemedi.'], invalid:['That save cannot be read.','Bu kayıt okunamadı.'],
  prev:['Previous','Önceki'], next:['Next','Sonraki'], locked:['Win the one before first.','Önce bir öncekini kazan.'],
  best:['Best {n}','Rekor {n}'], won:['Won','Kazanıldı'], solved:['Solved','Çözüldü'],
  sunday:['Sunday Legs','Pazar Bacakları'], bus:['The Bus','Otobüs'], hounds:['Hounds','Tazılar'],
  foxes:['Foxes','Tilkiler'], mirrors:['Mirrors','Aynalar'], crown:['The Crown','Taç'],
  sundayInfo:['Slow to close you down.','Baskıya geç kalırlar.'], busInfo:['They guard the edge of their box.','Ceza sahasının önünü tutarlar.'],
  houndsInfo:['They chase the ball. One of them is quick.','Topu kovalarlar. Biri çok hızlı.'], foxesInfo:['Three ways to hurt you, every time.','Her seferinde üç tehdit.'],
  mirrorsInfo:['They know your best players.','En iyi oyuncularını tanırlar.'], crownInfo:['The champions. One shoots from far.','Şampiyon. Biri uzaktan vurur.'],
  pieceName:['Set piece {n}','Duran top {n}'], pieceGoal:['Score within {n} plays.','{n} hamlede gol at.'],
  dailyInfo:['One match. The same for everyone today.','Tek maç. Bugün herkes için aynı.'],
  clock:['Play {n} of {m}','Hamle {n}/{m}'], us:['Us','Biz'], bench:['Bench','Yedekler'], subsLeft:['Subs: {n}','Değişiklik: {n}'],
  go:['Play it','Oynat'], undo:['Undo sub','Değişikliği geri al'],
  tip:['Red arrows: their next move. A ✕ call costs ♥. Tap a player and pick another.','Kırmızı oklar: rakibin hamlesi. ✕ emir ♥ götürür. Oyuncuya dokun, başka emir seç.'],
  tipSub:['Tap a bench player, then the one to take off.','Yedeğe, sonra çıkacak oyuncuya dokun.'],
  // orders
  run:['Run','Koş'], drop:['Drop','Geri gel'], hold:['Hold','Bekle'], dribble:['Dribble','Çalım'], sprint:['Sprint','Depar'],
  shoot:['Shoot','Şut'], foul:['Hard tackle','Sert gir'], pass:['Pass {name}','Pas {name}'],
  doRun:['I’ll run.','Koşarım.'], doDrop:['I’ll drop back.','Geri gelirim.'], doHold:['I’ll hold.','Yerimde kalırım.'],
  doDribble:['I’ll dribble.','Çalım atarım.'], doSprint:['I’ll sprint.','Depar atarım.'], doShoot:['I’ll shoot.','Şut çekerim.'],
  doFoul:['I’ll go in hard.','Sert girerim.'], doPass:['I’ll pass to {name}.','Pasım: {name}.'],
  // why not
  whySnub:['Not to {name}.','{name} mi? Vermem.'], whySpent:['My legs are gone.','Bacaklarım bitti.'], whyFoul:['I don’t kick people.','Ben adam tekmelemem.'],
  whyEsteem:['I want my goal.','Golümü istiyorum.'], whyAutonomy:['Let me take him on.','Bırak adamı geçeyim.'],
  whyLeisure:['Old legs. One minute.','Yaşlı bacaklar. Bir dakika.'], whySafety:['I don’t know you yet.','Seni daha tanımıyorum.'],
  whyTrust:['Why run for you?','Senin için niye koşayım?'],
  yes:['On it.','Tamam.'], yesCaptain:['For you, coach.','Senin için hocam.'],
  // what will happen
  seeGoal:['GOAL for us!','GOL! Biz attık!'], seeConcede:['They score.','Gol yedik.'], seeBlock:['{name}’s shot is blocked.','{name} şutu engellendi.'],
  seeSave:['We block their shot.','Şutlarını kestik.'], seeCut:['Pass to {name} is cut out.','Pas kesildi ({name}).'], seeSteal:['We cut out their pass.','Paslarını kestik.'],
  seeTackled:['{name} is tackled.','{name} topu kaptırdı.'], seeWin:['{name} wins the ball.','{name} topu kaptı.'], seeFoul:['{name} stops him. Booked.','{name} durdurdu. Sarı kart.'],
  seePass:['{from} finds {name}.','Pas: {from} → {name}.'], seeKeep:['We keep the ball.','Top bizde.'], seeThey:['They keep the ball.','Top onlarda.'],
  seeShield:['{name} shields it.','{name} topu sakladı.'], seeHalf:['Half-time: ⚡+1.','Devre arası: ⚡+1.'], seeUnheard:['{name} ♥−1: not heard.','{name} ♥−1: dinlenmedi.'], seeTrust:['{name} ♥+{n}.','{name} ♥+{n}.'], seeDoubt:['{name} ♥−1.','{name} ♥−1.'],
  seeMend:['{name} forgives {from}.','{name} barıştı: {from}.'], seeSnub:['{name} is sore at {from}.','{name} küstü: {from}.'],
  costs:['costs ♥','♥ götürür'], heard:['♥+1 · uses a sub','♥+1 · bir değişiklik harcar'], rest:['Breather','Soluklan'], doRest:['I needed that.','Buna ihtiyacım vardı.'],
  nextShot:['{name} is free to shoot next.','{name} sıradaki hamlede şut atabilir.'], nextDanger:['They shoot next!','Sıradaki hamlede şut atarlar!'],
  // status words on cards
  wants:['wants it','istiyor'], sore:['sore at {name}','küs: {name}'], booked:['booked','sarı kartlı'], tired:['tired','yorgun'], wary:['wary','temkinli'],
  // end
  win:['You won','Kazandın'], loss:['You lost','Kaybettin'], draw:['A draw is not a win','Beraberlik galibiyet değil'],
  pieceWon:['Scored!','Gol!'], pieceLost:['No goal','Gol yok'],
  result:['{us}–{them} · {points} points','{us}–{them} · {points} puan'],
  trust:['Trust','Güven'], earned:['New: {what}','Yeni: {what}'],
  // squad
  gift:['Gift','Yetenek'], quirk:['But','Ama'], lineup:['Tap two players to swap places.','Yer değiştirmek için iki oyuncuya dokun.'],
  giftLong:['Shoots from midfield if his marker is far','Adamı uzaktaysa orta sahadan vurur'], giftVision:['Her passes are never cut out','Pasları kesilmez'],
  giftShield:['Keeps the ball when marked','Markajda topu saklar'], giftPace:['Sprints two rows','İki sıra depar atar'], giftEngine:['Five ⚡, never stops','Beş ⚡, hiç durmaz'],
  quirkEsteem:['shoots when he wants a goal; sulks if ignored','gol isteyince şut çeker; pas gelmezse küser'],
  quirkAutonomy:['dribbles when she feels like it; holds grudges','canı isteyince çalım atar; kin tutar'],
  quirkSafety:['stays back until he trusts you (♥♥)','sana güvenene kadar geride kalır (♥♥)'],
  quirkLeisure:['stops running at one ⚡','bir ⚡ kalınca koşmaz'], quirkFoul:['never tackles hard','asla sert girmez'],
  traitCool:['Cool head: hungry later','Soğukkanlı: daha geç acıkır'], traitMend:['Lets go: a goal ends every grudge','Affeder: gol küslüğü bitirir'],
  traitWind:['Second wind: four ⚡','İkinci nefes: dört ⚡'], traitHeart:['Captain: starts with one more ♥','Kaptan: bir ♥ fazlayla başlar'],
  traitBrave:['Brave: never wary','Cesur: çekinmez'],
  howCool:['Efe scores 5 goals','Efe 5 gol atsın'], howMend:['Mend 3 grudges with a pass','3 küslüğü pasla bitir'], howWind:['Win 3 matches','3 maç kazan'],
  howHeart:['Beat the Hounds','Tazıları yen'], howBrave:['Win without conceding','Gol yemeden kazan'],
  kit:['Kit','Forma'], sun:['Sun','Güneş'], coral:['Coral','Mercan'], mint:['Mint','Nane'], violet:['Violet','Menekşe'], snow:['Snow','Kar'],
  // trophies
  cupSeason:['Beat every side','Her takımı yen'], cupClean:['Win without conceding','Gol yemeden kazan'], cupBench:['Win without a sub','Değişiklik yapmadan kazan'],
  cupHearts:['End a match with everyone at ♥♥♥','Maçı herkes ♥♥♥ iken bitir'], cupPieces:['Solve every set piece','Tüm duran topları çöz'],
  cupDaily:['Win three dailies','Üç günün maçını kazan'], cupPeace:['Mend a grudge with a pass','Bir küslüğü pasla bitir'], cupFour:['Score four in a match','Bir maçta dört gol at'],
  sound:['Sound','Ses'], on:['On','Açık'], off:['Off','Kapalı'], motion:['Motion','Hareket'], full:['Full','Tam'], still:['Reduced','Az'],
  arrows:['Their arrows','Rakip okları'], bold:['Bold','Kalın'], thin:['Thin','İnce'], pace:['Pace','Tempo'], calm:['Calm','Sakin'], quick:['Quick','Hızlı'],
  rules:['How it works','Nasıl oynanır'],
  rule1:['Most goals after 14 plays wins. Each play, every player gets one order. Their next move is shown in red before you choose. With the ball, their carrier may have up to three moves ready. He takes the first one you leave open.','14 hamle sonunda çok gol atan kazanır. Her hamlede her oyuncuya bir emir verirsin. Rakibin hamlesi önceden kırmızıyla görünür. Top onlardayken topu taşıyanın en çok üç hazır hamlesi olur. Açık bıraktığın ilkini yapar.'],
  rule2:['Two players on the same row of a lane mark each other. A marked player with the ball loses it. A pass to a marked player is cut out.','Aynı şeritte aynı sıradaki iki oyuncu birbirini tutar. Tutulan oyuncu topu kaptırır. Tutulana atılan pas kesilir.'],
  rule3:['Shoot from their two rows when nobody marks you. It always goes in. The same goes for them at your end. A hard tackle stops one shot.','Kimse seni tutmuyorsa rakibin iki sırasından şut at. Hep gol olur. Aynısı senin kalende onlar için geçerli. Sert giriş bir şutu durdurur.'],
  rule4:['Moving costs one ⚡. It comes back only on the bench, one a play, and one at half-time. A player may say no. You see the answer before you play.','Hareket bir ⚡ harcar. Yalnızca yedekte geri gelir, hamle başına bir, devre arasında bir. Oyuncu hayır diyebilir. Cevabı oynamadan görürsün.'],
  rule5:['A call a player turned down costs one ♥. At ♥0 they stop running for you until you give them a Breather: one play standing still gives one ♥ back and uses one of your three subs. A goal from your call gives ♥ to the scorer and the passer. Three subs a match. Taking off a fresh player costs ♥.','Oyuncunun reddettiği emir bir ♥ götürür. ♥0 olunca senin için koşmaz; Soluklan dersen bir hamle durur, bir ♥ geri gelir ve üç değişiklikten birini harcar. Emrinden gelen gol, atana ve pası verene ♥ kazandırır. Maçta üç değişiklik. Dinç oyuncuyu çıkarmak ♥ götürür.'],
};
export const tables = Object.fromEntries(['en','tr'].map((lang, i) =>
  [lang, Object.fromEntries(Object.entries(copy).map(([k, v]) => [k, v[i]]))]));

const cap = s => s[0].toUpperCase() + s.slice(1);
export const callName = (t, order, name) => order.startsWith('pass') ? t('pass', { name:name(Number(order[4])) }) : t(order);
const doing = (t, action, name) => action.startsWith('pass') ? t('doPass', { name:name(Number(action[4])) }) : t('do' + cap(action));

// One line for a reply. HF gives the choice and the reason; these are the words.
export function speech(t, who, order, reply, name) {
  const { action, verdict, reason } = reply;
  if (action === order) return who + ' — “' + (reason === 'suggestion:captain' ? t('yesCaptain') : t('yes')) + ' ' + doing(t, action, name) + '”';
  const [kind, what] = reason.split(':');
  const why = kind === 'norm' ? t('why' + cap(what), { name:order.startsWith('pass') ? name(Number(order[4])) : '' })
    : kind === 'need' ? t('why' + cap(what)) : t('whyTrust');
  return who + ' — “' + why + ' ' + doing(t, action, name) + '”' + (verdict === 'refused' ? '' : '');
}
