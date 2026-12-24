// The path of version 3: every puzzle and match in order, who joins where, and what a win carries to the next match.
// Pure: no page and no storage. The page keeps the progress as plain JSON, save.js writes it. path.check.mjs proves every puzzle.
import * as G from './v3.js';

const L = (en, tr) => ({ en, tr });
const FIRST = ['long'], WITH_KAAN = ['long','pace'], WITH_NIL = ['long','pace','vision'], ALL = ['long','pace','vision','shield'];
const scoreIn = n => n === 1 ? L('Score now', 'Şimdi gol at') : L(`Score in ${n} plays`, `${n} turda gol at`);
const TAKE = L('Take the ball now', 'Topu şimdi kap');
const winIn = (n, down = 1) => L(`Win. ${n} plays, you start ${down ? '0-1' : '0-0'}`, `Kazan. ${n} tur, maç ${down ? '0-1' : '0-0'} başlıyor`);

// What sets each opponent apart in a match, in a sentence a player can say (about, below). sunday: the keeper goes to the middle, and one arrow, never two.
// bus: the keeper follows the ball. hounds: three run to the ball. foxes: they shoot from row 4, one row further away than anybody else. mirrors: two and the keeper go with our men
// without the ball. crown: hounds and mirrors at once. All of it is in v3.js, so a name means the same here, in chapter 7 and in the daily.
// guide limits the first play to one player and one order. lead only points at orders, one after the other (touch.js: hint(lead)); the others may act in the same play.
// A puzzle. d is what setPuzzle takes. The hints: whom to look at, then the first order (only a text where the first order is a change).
const pz = (id, d, title, line, win, hints, more = {}) => ({ id, kind:'puzzle', chapter:id[0] === 'r' ? 7 : +id[0], at:{ bench:[], side:0, k:0, aim:'score', ...d },
  title, goal:d.aim === 'ball' ? TAKE : d.aim === 'keep' ? L(`No goal for ${d.limit} plays`, `${d.limit} tur gol yeme`) : scoreIn(d.limit), line, win, joins:null, teaches:'', choose:0, must:[], guide:null, lead:null, hints, ...more });
// at.on of a match is the three a player has there who changes nobody the page did not ask for: who must start, then the three of the match before (path.check.mjs).
const mt = (id, at, title, line, win, more = {}) => ({ id, kind:'match', chapter:id[0] === 'n' ? 7 : +id[1], at:{ limit:10, score:[0,1], met:ALL, ...at },
  title, goal:winIn(at.limit ?? 10, (at.score ?? [0,1])[1]), line, win, joins:null, teaches:'', choose:3, must:[], guide:null, lead:null, hints:[], ...more });
const NAMES = [L('Sunday Legs','Pazar Bacakları'), L('The Bus','Otobüs'), L('Hounds','Tazılar'), L('Foxes','Tilkiler'), L('Mirrors','Aynalar'), L('The Crown','Kraliyet')];
const again = i => L(NAMES[i].en + ', again', NAMES[i].tr + ', yeniden');

export const STEPS = [
  // 1
  pz('1.1', { team:0, met:FIRST, on:[0], pos:[9], opp:[18], jobs:['keep'], limit:1 },
    L('The first goal','İlk gol'), L('Efe can shoot from row 3. The keeper is on his way, but a shot is faster than he is.','Efe 3. sıradan şut çekebilir. Kaleci geliyor ama şut ondan hızlıdır.'), L('That is all a goal needs.','Gol için bu kadarı yeter.'),
    [{ k:0, text:L('Drag Efe up to the goal.','Efe şut çeksin: yukarı, kaleye sürükle.') }, { k:0, order:'shoot' }],
    { joins:0, teaches:'long', guide:{ k:0, orders:['shoot'], text:L('Drag Efe up to the goal.','Efe şut çeksin: yukarı, kaleye sürükle.') } }),
  pz('1.2', { team:0, met:FIRST, on:[0], pos:[10], opp:[14], jobs:['press'], limit:2 },
    L('One step aside','Bir adım yana'), L('Number 1 comes for the ball. Step aside, then shoot.','1 numara topa geliyor. Yana çekil, sonra şut çek.'), L('Number 1 came for the ball. The ball had left.','1 numara topa geldi. Top çoktan gitmişti.'),
    [{ k:0, text:L('Take Efe one square to the side.','Efe yana gitsin: bir kare sağa ya da sola sürükle.') }, { k:0, order:'9' }],
    { guide:{ k:0, orders:['9','11'], text:L('Number 1 is coming for the ball. Where can Efe go?','1 numara topa geliyor. Efe nereye gidebilir?') } }),
  pz('1.3', { team:0, met:FIRST, on:[0,4], pos:[5,8], opp:[12], jobs:['press'], k:1, limit:2 },
    L('Ela is here','Ela geldi'), L('Our players move first, then the ball. Ela passes to the square where Efe will be.','Önce oyuncular yürür, sonra top gider. Ela pası, Efe nereye varacaksa oraya atar.'), L('He ran, and the ball was there.','Efe koştu, top oradaydı.'),
    [{ k:0, text:L('Efe can shoot from row 3. Send him there, and let Ela pass in the same play.','Efe 3. sıradan şut çeker. Onu oraya gönder, Ela da aynı turda pas versin.') }, { k:0, order:'9' }],
    { joins:4, lead:{ k:0, order:'9', text:L('Efe runs first: drag him up one square. Then let Ela pass to him in the same play.','Önce Efe koşsun: bir kare yukarı sürükle. Sonra aynı turda Ela pas versin.') } }),
  pz('1.4', { team:0, met:FIRST, on:[2,4], pos:[9,5], opp:[6,10], jobs:['press','mark'], side:1, k:1, aim:'ball', limit:1 },
    L('From the side','Yandan'), L('Umut stands beside number 2. From the side or the front he can take the ball, never from behind.','Umut, 2 numaranın yanında. Yandan ya da önden topu kapabilir, arkadan kapamaz.'), L('Clean. Number 2 is still looking for the ball.','Tertemiz. 2 numara hâlâ topu arıyor.'),
    [{ k:0, text:L('Umut is one step from the ball.','Umut topa bir adım uzakta.') }, { k:0, order:'10' }], { joins:2 }),
  // A lead with several entries: the next one shows once the order before it is given. The last one names nobody of ours, only the man (i): the player finds out who can stop number 2.
  pz('1.5', { team:0, met:FIRST, on:[0,2,4], pos:[7,8,13], opp:[12,5,17], jobs:['press','press','mid'], k:1, limit:2 },
    L('All three','Üçü birden'), L('One goal, three players. Look at the arrow of number 2, too. All three have something to do.','Bir gol, üç oyuncu. 2 numaranın okuna da bak. Üçünün de işi var.'),
    L('One ran, one passed, one stood in the way. Nobody was standing around.','Biri koştu, biri pas verdi, biri yolu kesti. Boş duran olmadı.'),
    [{ k:2, text:L('Ela is one step from the square where the arrow of number 2 ends.','Ela, 2 numaranın okunun bittiği kareye bir adım uzakta.') }, { k:2, order:'9' }],
    { lead:[{ k:0, order:'11', text:L('Begin with Efe. Where can he shoot from?','Efe ile başla. Nereden şut çekebilir?') },
      { k:1, order:'pass0', text:L('The ball has to be there, too, in the same play.','Top da aynı turda oraya varmalı.') },
      { k:-1, i:1, text:L('Number 2 walks into the pass and takes the ball. Who can stand in his way?','2 numara pasın yoluna girip topu alıyor. Yolunu kim kesebilir?') }] }),
  pz('1.6', { team:0, met:FIRST, on:[0,2,4], pos:[11,2,7], opp:[13,6,18], jobs:['press','press','keep'], side:1, k:1, limit:3 },
    L('Three against three','Üçe üç'), L('Take the ball, pass it on, then shoot. There is more than one way.','Topu kap, pas ver, sonra şut çek. Birden fazla yolu var.'), L('A whole attack, and you planned it.','Baştan sona bir atak. Planı da senindi.'),
    [{ k:1, text:L('Umut and Ela both stand next to number 2. One of them takes the ball, the others can already run.','Umut ve Ela 2 numaranın yanında. Biri topu kapsın, ötekiler şimdiden koşabilir.') }, { k:1, order:'6' }]),
  mt('m1', { team:0, met:FIRST, on:[0,2,4], bench:[], limit:7, score:[0,0] },
    NAMES[0], L('When you have the ball, their keeper wants to be in the middle. Score at the left or right edge.','Top sendeyken kaleci ortada durmak ister. Golü sol ya da sağ kenardan at.'), L('Seven plays were enough.','Yedi tur yetti.'), { choose:0 }),
  // 2
  pz('2.3', { team:1, met:FIRST, on:[0,2], pos:[8,12], opp:[16,9], jobs:['keep','press'], limit:3 },
    L('Efe wants to shoot','Efe şut istiyor'), L('From row 3 or higher Efe does not pass. On row 2 he does.','Efe 3. sıradan ve daha ileriden pas vermez. 2. sırada verir.'), L('One step back and he passed. Do not mention it to him.','Bir adım geri gitti, pası verdi. Ona hiç söyleme.'),
    [{ k:0, text:L('Bring Efe back to row 2.','Efe 2. sıraya dönsün.') }, { k:0, order:'4' }]),
  pz('2.2', { team:1, met:WITH_KAAN, on:[2,3], pos:[6,4], opp:[18], jobs:['keep'], limit:3 },
    L('Kaan runs','Kaan koşuyor'), L('Kaan runs two squares in one play. After any step, short or long, he rests for one play.','Kaan bir turda iki kare koşar. Bir adım da atsa sonra bir tur dinlenir.'), L('He ran, he rested, he scored.','Koştu, dinlendi, golü attı.'),
    [{ k:1, text:L('Kaan can be on row 4 after one play.','Kaan bir turda 4. sıraya çıkabilir.') }, { k:1, order:'12' }], { joins:3, teaches:'pace' }),
  pz('5.3', { team:1, met:WITH_KAAN, on:[0,4], pos:[5,7], opp:[16], jobs:['keep'], k:1, limit:3 },
    L('The keeper is late','Kaleci geç kalır'), L('The keeper walks towards the column the ball is in now. When the ball moves on, he is one play late.','Kaleci, topun şu anki sütununa doğru yürür. Top yer değiştirirse bir tur geç kalır.'), L('He stood where the ball had been.','Topun az önce olduğu yerde duruyordu.'),
    [{ k:1, text:L('Ela can take the ball one square sideways. The keeper follows it. Then pass back.','Ela topla bir kare yana gitsin. Kaleci peşinden gelir. Sonra pası öbür tarafa ver.') }, { k:1, order:'6' }], { chapter:2 }),
  pz('4.2', { team:1, met:WITH_KAAN, on:[0,2], pos:[11,8], opp:[14,5], jobs:['mark','mark'], side:1, k:0, aim:'ball', limit:1 },
    L('Both arrows','İki ok birden'), L('Stand on A only and he tries B. Stand on both in the same play and the ball is yours.','Yalnız A okunda durursan B okunu dener. Aynı turda ikisinde de durursan top senin.'), L('He had two ideas. You had two players.','Onun iki fikri vardı, senin iki oyuncun.'),
    [{ k:0, text:L('One player for each arrow.','Her ok için bir oyuncu.') }, { k:0, order:'10' }], { chapter:2 }),
  mt('m2', { team:1, met:WITH_KAAN, on:[0,3,4], limit:7, score:[0,0] },
    NAMES[1], L('Their keeper follows the ball. Lead him to one side, then score on the other. Kaan starts.','Kaleci topu takip eder. Onu bir yana çek, golü öbür yandan at. Kaan ilk üçte.'), L('Their keeper follows the ball. You scored all the same.','Kalecileri topu takip eder. Sen yine de gol attın.'), { must:[3] }),
  // 3
  pz('3.2', { team:2, met:WITH_KAAN, on:[0,3], pos:[6,12], opp:[8,14], jobs:['press','mark'], limit:2 },
    L('Look where they go','Nereye gidiyorlar?'), L('The pass to Kaan looks open. Look at the arrows first.','Kaan boşta gibi. Önce oklara bak.'), L('Number 1 ran to stop a pass that never came.','1 numara hiç gelmeyen bir pası kesmeye koştu.'),
    [{ k:0, text:L('Number 2 leaves the column in front of Efe.','2 numara, Efe önündeki sütundan çıkıyor.') }, { k:0, order:'10' }]),
  pz('3.1', { team:2, met:WITH_NIL, on:[0,1], pos:[8,6], opp:[9,14,4], jobs:['press','press','press'], k:1, limit:2 },
    L('Nil sees a way','Nil yolu görür'), L('Number 1 is in the way. Only a pass from Nil gets past him, straight or diagonal. Where to?','1 numara yolda. Onu yalnız Nil pas verirse top geçer, düz ya da çapraz. Nereye?'), L('It went past number 1 and he did nothing about it.','Top 1 numarayı geçti. O da arkasından baktı.'),
    [{ k:0, text:L('Where Efe stands now, no straight or diagonal way leads to him.','Efe şu an düz ya da çapraz bir pasın gidemeyeceği yerde.') }, { k:0, order:'12' }], { joins:1, teaches:'vision' }),
  pz('4.3', { team:2, met:WITH_NIL, on:[0,4], bench:[1], pos:[7,15], opp:[11], jobs:['mark'], limit:2, en:[0,3,3,3,5], subs:1 },
    L('Efe is tired','Efe yoruldu'), L('Efe has no stamina left: he cannot run. Number 1 is in the way. Nil is on the bench.','Efe için enerji kalmadı, koşamaz. Önünde 1 numara var. Nil yedekte.'), L('Efe saw the goal from the best seat.','Efe golü en iyi yerden izledi.'),
    [{ k:0, text:L('Bring on somebody for Efe.','Efe çıksın, yerine biri girsin.') }, { k:0, text:L('Nil comes on for Efe and passes to Ela.','Efe çıkar, Nil girer. Nil pas verir, Ela alır.') }], { chapter:3 }),
  pz('3.3', { team:2, met:WITH_NIL, on:[0,1], pos:[7,6], opp:[18,12], jobs:['keep','press'], limit:3, sore:[-1,0,-1,-1,-1] },
    L('Nil is sore','Nil küs'), L('Nil is angry with Efe and does not pass to him. One pass from him ends it.','Nil, Efe ile küs ve ona pas vermiyor. Efe bir pas verirse barışırlar.'), L('He passed, she passed back. That was all it took.','Efe pas verdi, Nil de geri verdi. Hepsi bu kadarmış.'),
    [{ k:0, text:L('Efe has the ball. Nil is waiting for it.','Efe topla bekliyor, Nil pas istiyor.') }, { k:0, order:'pass1' }]),
  mt('m3', { team:2, met:WITH_NIL, on:[0,1,4], limit:6, score:[0,0] },
    NAMES[2], L('Three of them run to the ball. Let them come, then pass to the other side. Nil and Ela start.','Üçü birden topa koşar. Bırak gelsinler, sonra öbür yana pas ver. Nil ve Ela ilk üçte.'), L('Three of them run to the ball. You scored all the same.','Üçü birden topa koşar. Sen yine de gol attın.'), { must:[1,4] }),
  // 4
  pz('4.1', { team:3, met:ALL, on:[1,2], pos:[5,7], opp:[6], jobs:['press'], k:1, limit:3 },
    L('Umut stays','Umut yerinde'), L('If Umut stays where he is he keeps the ball. Each time it uses one stamina.','Umut yerinde kalırsa topu kaptırmaz. Her seferinde bir enerji kullanır.'), L('Number 1 ran into him. Umut did not move.','1 numara geldi, çarptı. Umut kıpırdamadı.'),
    [{ k:0, text:L('Umut keeps the ball. Nil has time to go up.','Top Umut ile güvende. Nil ileri çıkabilir.') }, { k:0, order:'9' }], { teaches:'shield' }),
  pz('5.2', { team:3, met:ALL, on:[0,3], pos:[10,14], opp:[15,17,16], jobs:['mid','press','mark'], side:1, k:2, aim:'keep', limit:2 },
    L('One play early','Bir tur erken'), L('Foxes shoot from row 4. In this play the ball gets there, in the next one they shoot.','Tilkiler 4. sıradan şut çeker. Top bu tur oraya varır, şut öbür tur gelir.'), L('Two ways to a shot. Somebody was standing in each.','Şuta giden iki yol vardı. İkisinde de biri duruyordu.'),
    [{ k:1, text:L('Kaan can be where arrow A ends. Below the end of arrow B is as good as on it.','Kaan, A okunun ucuna varabilir. B okunun ucunun altında durmak da yeter.') }, { k:1, order:'12' }], { chapter:4 }),
  mt('m4', { team:3, on:[0,1,2], limit:10 },
    NAMES[3], L('They shoot from row 4, 3 rows from your goal. Stand below the ball in its column one play before.','4. sıradan, kalene üç sıra uzaktan şut çekerler. Bir tur önceden topun altında, aynı sütunda dur.'), L('They were a goal ahead at the start. You were ahead at the end.','Onlar bir gol önde başladı. Maçı sen önde bitirdin.'), { must:[2] }),
  // 5
  pz('5.1', { team:4, met:ALL, on:[0,4], pos:[11,15], opp:[19,6,16], jobs:['guard','mark','press'], k:0, limit:3 },
    L('Ela is furthest up','Ela en ileride'), L('Their keeper follows your player furthest up without the ball. Here that is Ela.','Kaleci, topsuz en ilerideki oyuncunu takip eder. Burada o oyuncu Ela.'), L('Ela went, the keeper went with her, and the goal was empty.','Ela gitti, kaleci de peşinden gitti. Kale boş kaldı.'),
    [{ k:1, text:L('Ela can lead the keeper out of the column. Efe needs one step back to keep the ball safe.','Ela kaleciyi o sütundan çekebilir. Efe topu korumak için bir adım geri gelsin.') }, { k:1, order:'14' }]),
  pz('6.1', { team:4, met:ALL, on:[0,2], pos:[10,4], opp:[17,6,5], jobs:['press','mark','mark'], side:1, k:2, limit:3 },
    L('Take it and score','Kap ve gol at'), L('Number 3 shoots next. Take the ball, then score yourself.','3 numara şut çekmek üzere. Topu kap, sonra golü sen at.'), L('They were about to shoot. Then you did.','Şut çekeceklerdi. Sen çektin.'),
    [{ k:1, text:L('Umut stands beside number 3.','Umut, 3 numaranın yanında.') }, { k:1, order:'5' }], { chapter:5 }),
  mt('m5', { team:4, on:[0,1,4], limit:10 },
    NAMES[4], L('They scored early. Keeper and two others follow whoever has no ball. Lead them away.','Erken gol attılar. Kaleci ve iki kişi topsuz oyuncularını takip eder. Onları uzağa çek.'), L('They follow your players. You scored more goals than they did.','Onlar oyuncularını takip eder. Sen onlardan fazla gol attın.'), { must:[4] }),
  // 6
  pz('6.2', { team:5, met:ALL, on:[0,1,4], bench:[2], pos:[13,11,6], opp:[17,18], jobs:['guard','press'], side:1, k:1, limit:3, en:[0,3,3,3,5], subs:1 },
    L('Umut comes on','Umut giriyor'), L('Efe cannot run any more and they have the ball. You have one change.','Efe artık koşamıyor, top da onlarda. Bir değişiklik hakkın var.'), L('Umut came on, and the ball changed sides.','Umut girdi, top bize geçti.'),
    [{ k:0, text:L('Bring on Umut for Efe.','Efe çıksın, Umut girsin.') }, { k:0, text:L('Umut comes on for Efe and goes to the left edge. Number 2 comes forward. Then close both arrows.','Efe çıkar, Umut girer ve sol kenara gider. 2 numara öne gelir. Sonra iki oku da kapat.') }]),
  pz('6.4', { team:5, met:ALL, on:[0,1,2], pos:[5,1,2], opp:[16,4,11], jobs:['guard','mark','press'], k:1, limit:3 },
    L('One never gets the ball','Biri topa hiç değmez'), L('Efe can score, if the keeper is somewhere else. All three have something to do.','Kaleci başka yerde olursa Efe gol atar. Üçünün de işi var.'), L('Umut never touched the ball. The keeper went with him all the same.','Umut topa hiç değmedi. Kaleci yine de onun peşinden gitti.'),
    [{ k:2, text:L('When Efe has the ball, the keeper follows the furthest player of the others. That can be Umut.','Top Efe alınca kaleci, ötekilerden en ileride olanın sütununa gider. O kişi Umut olabilir.') }, { k:2, order:'6' }]),
  mt('m6', { team:5, on:[0,1,4] },
    NAMES[5], L('Three run to the ball. Of your players without the ball, their keeper follows the one furthest up.','Üçü topa koşar. Kaleci, topsuz oyuncularından en ileride olanı takip eder.'), L('You beat the champions with a team that can say no.','Şampiyonları, hayır diyebilen bir takımla yendin.')),
  // Afterwards: for each of the six a hard puzzle and a match with one difference.
  pz('r1', { team:0, met:ALL, on:[0,2], pos:[5,13], opp:[19,17,6], jobs:['mid','press','press'], side:1, k:2, limit:3 },
    L('From one side to the other','Bir yandan öbür yana'), L('Number 3 shoots next. Umut waits far up.','3 numara şut çekmek üzere. Umut çok ileride.'), L('Taken on one side, scored on the other.','Bir yanda kaptın, öbür yanda attın.'),
    [{ k:1, text:L('Efe takes the ball. Where can a pass from there go?','Efe topu kapar. Oradan pas nereye gider?') }, { k:1, order:'12' }]),
  mt('n1', { team:0, on:[0,1,4], limit:8 }, again(0), L('This time you start a goal down.','Bu sefer bir gol geriden başlıyorsun.'), L('A goal down at the start, ahead at the end.','Geriden başladın, önde bitirdin.')),
  pz('r2', { team:1, met:ALL, on:[2,3], pos:[6,8], opp:[5,9], jobs:['mark','mark'], limit:3 },
    L('The long pass','Uzun pas'), L('Kaan can be on row 5 after one play. A pass needs a straight or diagonal way.','Kaan bir turda 5. sıraya çıkar. Pas düz ya da çapraz gider.'), L('From one end to the other.','Bir uçtan öbür uca.'),
    [{ k:0, text:L('Umut can move the ball before he passes.','Umut pastan önce topla yer değiştirebilir.') }, { k:0, order:'7' }]),
  mt('n2', { team:1, on:[0,1,4], bench:[], limit:8 }, again(1), L('A goal down, and nobody on the bench. Let each of them stand still now and then.','Bir gol geridesin, yedek de yok. Ara sıra herkesi yerinde tut.'), L('Three players were enough.','Üç oyuncu yetti.')),
  pz('r3', { team:2, met:ALL, on:[0,1,2], pos:[9,11,7], opp:[19,6,15], jobs:['keep','press','press'], k:1, limit:3, sore:[-1,0,-1,-1,-1] },
    L('No time to make peace','Barışacak vakit yok'), L('Nil does not pass to Efe now. Umut has no quarrel with anybody.','Nil küs, Efe ondan pas alamaz. Umut kimseyle küs değil.'), L('Nil, Umut, Efe, goal. Nobody had to say sorry.','Nil, Umut, Efe, gol. Kimse özür dilemedi.'),
    [{ k:1, text:L('Nil passes to Umut without a word.','Nil pas verir, Umut alır. Sorun yok.') }, { k:0, order:'10' }]),
  mt('n3', { team:2, on:[0,1,3], limit:12 }, again(2), L('A goal down this time. Nil and Kaan both start.','Bu sefer bir gol geridesin. Nil ve Kaan ilk üçte.'), L('A goal down at the start, and you turned it around.','Bir gol geriden başladın ve maçı çevirdin.'), { must:[1,3] }),
  pz('r4', { team:3, met:ALL, on:[1,2], pos:[10,5], opp:[15,4,18], jobs:['mark','press','press'], k:1, limit:3 },
    L('Two on the way','İkisi de yolda'), L('Number 2 comes for Umut and number 3 comes down. Which column stays free?','2 numara topa geliyor, 3 numara aşağı iniyor. Hangi sütun boş kalır?'), L('Umut waited. Nil did not.','Umut bekledi, Nil beklemedi.'),
    [{ k:0, text:L('Nil has to leave the column of number 3.','Nil, 3 numaranın sütunundan çıksın.') }, { k:0, order:'9' }]),
  mt('n4', { team:3, on:[0,1,3], limit:12, en:[1,1,1,1,1] }, again(3), L('A late kick-off. Everybody is tired: one stamina each.','Geç saatte maç. Herkes yorgun: birer enerji.'), L('Tired, and still ahead.','Yorgunlar ama yine öndeler.')),
  pz('r5', { team:4, met:ALL, on:[1,2], pos:[6,13], opp:[17,11,19], jobs:['mark','mark','press'], side:1, k:0, limit:3 },
    L('He is waiting','Bekliyor'), L('Number 1 does nothing this play. Next play he passes. Be there.','1 numara bu tur bir şey yapmıyor. Öbür tur pas verecek. Orada ol.'), L('He passed and Nil was standing there. Very kind of him.','Pas verdi, karşısında Nil vardı. Çok kibar adam.'),
    [{ k:0, text:L('Nil goes up column M.','Nil, M sütunundan ileri çıksın.') }, { k:0, order:'10' }]),
  mt('n5', { team:4, on:[0,1,4], limit:8 }, again(4), L('They still follow your players. Ela starts, and you have two plays less.','Yine oyuncularını takip ederler. Ela ilk üçte, bu sefer iki tur eksik.'), L('They still follow. You still score.','Onlar hâlâ takip ediyor. Sen hâlâ gol atıyorsun.'), { must:[4] }),
  pz('r6', { team:5, met:ALL, on:[1,2], pos:[7,13], opp:[8,15,16], jobs:['press','press','guard'], side:1, k:1, limit:4 },
    L('Four plays','Dört tur'), L('Number 2 goes back with the ball. After that he has nowhere further back to go.','2 numara topla geri gidiyor. Sonra daha geriye gidecek yeri kalmıyor.'), L('Four plays and not one too many.','Dört tur. Bir tane bile fazla değil.'),
    [{ k:0, text:L('Nil goes after number 2. Umut waits.','Nil topun peşinden gitsin, Umut beklesin.') }, { k:0, order:'11' }]),
  mt('n6', { team:5, on:[0,1,2] }, again(5), L('The champions once more. Efe, Nil and Umut start.','Şampiyonlarla bir daha. Efe, Nil ve Umut ilk üçte.'), L('Nobody is left to beat. They would like a rest.','Yenecek kimse kalmadı. Takım biraz dinlenmek istiyor.'), { choose:0 }),
];
// Where the matches begin: seeds in which no order and no change brings a goal of ours in the first or the second play, whoever starts, with one, two or three hearts each,
// and no two restarts after our goals look alike (one pair at m1). V3.md says how they were found, path.check.mjs tries every order again.
// OPENS: until the first win. There, too, what sets the opponent apart shows on the way to the first goal. AGAIN: every match won before, and chapter 7.
// A change in v3.js that moves a kick-off or an arrow, and another limit, another bench or other jobs of a match, need new ones.
const OPENS = { m1:[6,13,53,57,78,84,110,122,135,170,190,247],
  m2:[6,34,35,41,42,53,70,163,178,182,229,387],
  m3:[119,124,155,173,212,757,1062,2540,3240,300622,300929,303836],
  m4:[56,404,1521,2125,2455,2457,2741,3092,4310,13139,18917,47500],
  m5:[11,81,158,179,230,253,289,381,407,601,645,9083],
  m6:[44,59,86,131,224,433,733,778,864,1468,1942,2466] };
const AGAIN = { m1:[100005,100007,100014,100019,100025,100026,100033,100035,100040,100042,100043,100044,100046,100050,100052,100054,100057,100065,100076,100084,100085,100090,100103,100109],
  m2:[6,15,41,53,55,59,69,70,71,97,120,178,100005,100030,100032,100076,100085,100088,100096,100106,100109,100165,100186,100190],
  m3:[5,135,155,461,469,757,821,1156,1167,2540,100004,100017,100026,100029,100031,100033,100036,100039,100110,100112,100138,100156,100206,100219],
  m4:[100003,100010,100046,100053,100096,100098,100111,100150,100156,100177,100182,100199,100209,100237,100301,100312,100327,100336,100384,100400,100601,100609,100692,101636],
  m5:[100008,100009,100013,100018,100019,100020,100033,100044,100051,100052,100058,100060,100062,100071,100078,100085,100086,100087,100090,100100,100109,100112,100114,100124],
  m6:[34,44,59,61,66,69,80,86,109,131,239,419,573,100027,100164,100198,100272,100711,100740,100766,104921,106019,106275,108846],
  n1:[10,47,76,98,120,182,234,300,313,379,443,649],
  n2:[20,37,44,51,56,97,127,136,149,172,188,197,205,246,397,654,1484,100041,100046,100096,100119,100166,100671,111493],
  n3:[5,41,44,57,85,137,138,193,221,285,310,362,395,410,483,702,100017,100033,100059,100110,100137,100143,100182,100300],
  n4:[100096,100121,100125,100149,100182,100209,100220,100227,100239,100336,100344,100380,100384,100389,100471,100589,100622,100708,100769,101078,101255,101315,101636,101728],
  n5:[100009,100011,100033,100055,100095,100112,100116,100128,100132,100134,100135,100137,100142,100160,100172,100182,100183,100191,100221,100253,100265,100278,100279,100280],
  n6:[100011,100027,100036,100042,100046,100052,100066,100095,100113,100116,100160,100163,100164,100169,100175,100187,100251,100272,100274,100290,100296,100340,100369,100374] };
for (const s of STEPS) { s.opens = OPENS[s.id] ?? null; s.again = AGAIN[s.id] ?? null; }
const about = [L('When you have the ball, their keeper wants to be in the middle.','Top sendeyken kalecileri ortada durmak ister.'), L('Their keeper follows the ball.','Kalecileri topu takip eder.'), L('Three of them run to the ball.','Üçü birden topa koşar.'),
  L('They shoot from row 4, three rows from your goal.','4. sıradan, kalene üç sıra uzaktan şut çekerler.'), L('Two of them and the keeper follow your players without the ball.','İkisi ve kaleci topsuz oyuncularını takip eder.'), L('Three run to the ball. Of your players without the ball, their keeper follows the one furthest up.','Üçü topa koşar. Kaleci, topsuz oyuncularından en ileride olanı takip eder.')];
const stepsOf = n => STEPS.filter(s => s.chapter === n).map(s => s.id);
// team is the opponent whose captain stands for the chapter. The seventh chapter meets all six again: there the team of a step is in step.at.team.
export const CHAPTERS = [...['sunday','bus','hounds','foxes','mirrors','crown'].map((id, i) => ({ id, team:i, name:NAMES[i], about:about[i], steps:stepsOf(i + 1) })),
  { id:'again', team:5, name:L('Once more','Bir daha'), about:L('The same six teams. A harder puzzle and a match with each.','Aynı altı takım. Her biriyle zor bir bulmaca ve bir maç.'), steps:stepsOf(7) }];

const ID = new Map(STEPS.map((s, i) => [s.id, i])), step = id => { const s = STEPS[ID.get(id)]; if (!s) throw Error('No such step: ' + id); return s; };
const PEOPLE = 5, OVERNIGHT = 2, IDS = [0,1,2,3,4];

// ----- progress -----
// last: what each of the five did in the match won last, as words of DID; the talk after it is made from that.
// said: how often each sentence of a talk was heard. tries: puzzles failed and matches not won. eased: matches whose moment has paid its heart. wins: matches that moved the path on; the higher one decides a merge.
export const fresh = () => ({ v:1, done:[], passed:[], tries:{}, eased:[], wins:0, hearts:[1,1,1,1,1], sore:[-1,0,-1,-1,-1], talk:false, last:null, said:{} });
const list = (x, ok) => { const has = new Set(Array.isArray(x) ? x.filter(id => typeof id === 'string' && ID.has(id) && ok(step(id))) : []); return STEPS.filter(s => has.has(s.id)).map(s => s.id); };
const whole = (n, lo, hi, other) => Number.isInteger(n) && n >= lo && n <= hi ? n : other;
const DID = ['played','bench','goal','goals','setup','got','ignored','kept','greedy','snub','safety','again','alone'];
const cleanLast = x => x && ID.has(x.id) && step(x.id).kind === 'match' && Array.isArray(x.did) && x.did.length === PEOPLE ? { id:x.id, did:x.did.map(a => DID.filter(w => Array.isArray(a) && a.includes(w))) } : null;
const cleanSaid = x => Object.fromEntries([...SAYS.flatMap((l, id) => l.map((_, n) => id + '.' + n)), ...IDS.map(i => 'p.' + i)].map(k => [k, whole(x?.[k], 1, 99, 0)]).filter(([, n]) => n));
export function clean(x) {
  const f = fresh();
  if (!x || typeof x !== 'object' || x.v !== 1) return f;
  const done = list(x.done, () => true), end = Math.max(-1, ...[...done, ...list(x.passed, () => true)].map(id => ID.get(id)));
  // The path is walked in order, so an open puzzle behind the last step that is over was put in later. It counts as left open and pulls nobody back.
  const left = [...(Array.isArray(x.passed) ? x.passed : []), ...STEPS.slice(0, Math.max(0, end)).map(s => s.id)], five = (a, lo, hi, d) => Array.from({ length:PEOPLE }, (_, i) => whole(Array.isArray(a) ? a[i] : null, lo, hi, d[i]));
  return { v:1, done, passed:list(left, s => s.kind === 'puzzle' && !done.includes(s.id)), tries:Object.fromEntries(STEPS.map(s => [s.id, whole(x.tries?.[s.id], 1, 9999, 0)]).filter(([, n]) => n)),
    eased:list(x.eased, s => s.kind === 'match'), wins:whole(x.wins, 0, 9999, 0), hearts:five(x.hearts, 0, G.HEARTS, f.hearts), sore:five(x.sore, -1, PEOPLE - 1, f.sore).map((n, i) => n === i ? -1 : n), talk:x.talk === true, last:cleanLast(x.last), said:cleanSaid(x.said) };
}
// Two copies of one save. Lists join. Hearts, grudges and the talk belong together, so they come from one side: more wins, then the talk already used, then more hearts.
const rank = p => [p.wins, p.talk ? 0 : 1, p.hearts.join(''), p.sore.map(n => n + 1).join(''), JSON.stringify(p.last)];
const ahead = (a, b) => { const x = rank(a), y = rank(b), n = x.findIndex((v, i) => v !== y[i]); return n < 0 || x[n] > y[n] ? a : b; };
export function merge(a, b) {
  a = clean(a); b = clean(b);
  const top = ahead(a, b), tries = { ...a.tries };
  for (const [id, n] of Object.entries(b.tries)) tries[id] = Math.max(n, tries[id] ?? 0);
  const said = { ...a.said }; for (const [k, n] of Object.entries(b.said)) said[k] = Math.max(n, said[k] ?? 0);
  return clean({ ...top, said, done:[...a.done, ...b.done], passed:[...a.passed, ...b.passed], eased:[...a.eased, ...b.eased], tries });
}
const over = (p, id) => p.done.includes(id) || p.passed.includes(id);
export const nextStep = p => STEPS.find(s => !over(p, s.id))?.id ?? null;
export const isOpen = (p, id) => over(p, id) || nextStep(p) === id;
export const failed = (p, id) => p.tries[id] ?? 0;
// The daily needs what the first four chapters teach: all five people, the grudge, changes, keeping the ball.
export const DAILY_AFTER = 'm4', dailyOpen = p => p.done.includes(DAILY_AFTER);
// A person is there from the start of the step where he or she joins; a gift likewise.
export const people = p => STEPS.filter(s => s.joins !== null && isOpen(p, s.id)).map(s => s.joins);
export const gifts = p => STEPS.filter(s => s.teaches && isOpen(p, s.id)).map(s => s.teaches);

// ----- one step -----
// A kick-off depends on the seed and the play it falls in, and several shapes look alike once ours stand a row lower. So a seed may bring the same picture
// after two goals: twins() counts such pairs. The picture: our squares and their ball, or its mirror.
export function picture(at, seed, turn) {
  const s = { ...G.start({ ...at, seed }), turn:turn - 1, side:0, k:0, pos:[16,1,2], opp:at.jobs?.map((_, i) => [19,18,17,15][i]) ?? [19,18,17,15], intent:{ to:[19,18,17,15], acts:[] } };      // a shot nobody stops
  return pictureOf(G.advance(s, ['shoot','hold','hold'], G.obeys(s)));
}
export const pictureOf = n => { const look = f => n.pos.map(f).sort((a, b) => a - b) + '/' + f(n.opp[n.k]); return [look(q => q), look(q => G.sq(G.W - 1 - G.col(q), G.row(q)))].sort()[0]; };
export function twins(at, seed) {
  const seen = []; let n = 0;
  for (let turn = 1; turn < at.limit; turn++) { const x = picture(at, seed, turn); for (let i = 0; i < turn - 2; i++) if (seen[i] === x) n++; seen.push(x); }
  return n;
}
// on: the three who start, in any order. The state carries what start() was given, so moment() can play the match again.
export function setup(p, id, { on, seed = 1 } = {}) {
  const st = step(id);
  if (st.kind === 'puzzle') return { ...G.setPuzzle({ ...st.at, seed }), step:id };
  const here = people(p), asked = st.choose ? [...new Set([...st.must, ...(on ?? []).filter(i => here.includes(i))])].slice(0, 3) : [];
  const start = asked.length === 3 ? asked.sort((a, b) => a - b) : st.at.on;
  // What they have learned by now counts, also in an early match played again: s.met says what each can do in this one.
  const learned = gifts(p), args = { ...st.at, met:ALL.filter(g => st.at.met.includes(g) || learned.includes(g)), on:start, bench:st.at.bench ?? here.filter(i => !start.includes(i)).sort((a, b) => a - b), hearts:p.hearts.slice(), sore:p.sore.slice() };
  // Another kick-off after a match not won.
  const from = st.opens && !p.done.includes(id) ? st.opens : st.again;
  args.seed = from[(seed + failed(p, id)) % from.length];
  return { ...G.start(args), step:id, args };
}
// The state before every play and after the last one.
const states = s => { const out = [G.start(s.args)]; for (const m of s.moves) out.push(G.play(out.at(-1), m)); return out; };
// What each of the five did in a match, for the talk after it.
function deeds(s, refused) {
  const all = states(s), n = s.moves.length, count = () => Array(PEOPLE).fill(0), on = count(), goals = count(), got = count(), setup = count(), did = IDS.map(() => new Set());
  let from = -1;
  for (let i = 0; i < n; i++) {
    const t = G.swap(all[i], s.moves[i].sub), m = all[i + 1], pass = m.events.find(e => e.t === 'pass'), goal = m.events.find(e => e.t === 'goal' && !e.side);
    t.on.forEach(id => on[id]++);
    for (const e of m.events) if (e.t === 'shield') did[t.on[e.k]].add('kept');
    if (goal) { goals[t.on[goal.i]]++; if (from >= 0) setup[from]++; }
    if (pass) got[t.on[pass.x]]++;
    from = pass ? t.on[pass.k] : -1;
  }
  for (const x of refused) { const [id, cause] = x.split('.'); if (DID.includes(cause)) did[id]?.add(cause); }
  return IDS.map(id => { const d = did[id]; if (n && [...s.args.on, ...s.args.bench].includes(id)) { d.add(on[id] ? 'played' : 'bench'); if (goals[id]) d.add(goals[id] > 1 ? 'goals' : 'goal'); if (setup[id]) d.add('setup'); if (got[id]) d.add('got'); else if (on[id] === n && !goals[id]) d.add('ignored'); } return DID.filter(w => d.has(w)); });
}
const news = (was, now, st) => {
  const out = [], next = nextStep(now);
  if (st.teaches && !over(was, st.id)) out.push({ t:'gift', gift:st.teaches });
  if (next && next !== nextStep(was)) { out.push({ t:'opens', id:next }); if (step(next).joins !== null) out.push({ t:'joins', id:step(next).joins }); }
  return out;
};
// A finished puzzle or match. Only a first win changes hearts, grudges and the path: an old step played again changes nothing, and a match not won gives everything back.
// refused: the orders somebody said no to during the match, as 'person.cause' (coach.js). They are not in the plays: the pitch does not play a refused order.
export function finish(p0, id, s, refused = []) {
  const p = clean(p0), st = step(id);
  if (p.done.includes(id) || !s.outcome) return { p, news:[] };
  if (s.outcome !== 'won') { p.tries[id] = failed(p, id) + 1; return { p, news:[] }; }
  const moves = !p.passed.includes(id);
  p.done.push(id);
  if (st.at.sore && s.sore[1] < 0) p.sore[1] = -1;      // the drill in which Efe and Nil make up: she comes to the next match as it left her
  if (st.kind === 'match') {
    // A night's sleep: nobody keeps three hearts and nobody wakes up with none.
    // The pitch does not play a refused order, so today a match can end Nil's grudge and not begin one. Scoring makes nobody angry.
    // What changed on the path while the match was open is not undone by it: a heart given meanwhile is added, and only grudges that this match changed are taken from it.
    const { hearts:had = p.hearts, sore:was = s.sore } = s.args ?? {}, given = p.hearts.map((h, i) => Math.max(0, h - had[i]));
    p.hearts = s.hearts.map((h, i) => Math.max(1, Math.min(OVERNIGHT, h + given[i]))); p.sore = s.sore.map((x, i) => s.args && x === was[i] ? p.sore[i] : x); p.wins++; p.talk = true; p.last = s.args ? { id, did:deeds(s, refused) } : null;
  }
  const now = clean(p);
  return { p:now, news:moves ? news(p0, now, st) : [] };
}
// Three failed tries: a puzzle may be left open. Whoever joins there and what it teaches still come. A match has to be won.
export const mayPass = (p, id) => step(id).kind === 'puzzle' && !over(p, id) && failed(p, id) >= 3;
export function pass(p0, id) {
  if (!mayPass(p0, id)) return { p:clean(p0), news:[] };
  const p = clean({ ...p0, passed:[...p0.passed, id] });
  return { p, news:news(p0, p, step(id)) };
}

// ----- between matches -----
// After a win one talk: a heart for one player, or the end of a grudge. It waits until the next match.
// What they say. when: words of DID, all of which have to be so ('' = always so). First what happened, then what they want next. Each line names a rule that helps; the last word is what it is about.
export const SAYS = [
  [ // Efe
    ['goals', L('I scored more than once. I shoot from row 3, so bring me the ball there again.','Birden fazla gol attım. 3. sıradan şut çekerim, topu yine oraya getir.'), 'row3'],
    ['goals', L('More than one goal. The secret: an empty column in front of me.','Birden fazla gol. Sırrı şu: önümdeki sütun boştu.'), 'row3'],
    ['goal', L('I scored. I shoot from row 3. The others have to walk to row 4 first.','Gol attım. Ben 3. sıradan şut çekerim. Ötekiler önce 4. sıraya yürüyecek.'), 'row3'],
    ['goal', L('A goal. The column in front of me was empty, that is all I ask for.','Bir gol. Önümdeki sütun boştu, başka bir şey istemem.'), 'row3'],
    ['greedy', L('You asked me for a pass and I said no. On row 2 I pass. On row 3 I see the goal.','Pas ver dedin, hayır dedim. 2. sırada veririm. 3. sırada gözüm kaleyi görür.'), 'pass2'],
    ['greedy', L('You wanted a pass and I was looking at the goal. Take me back to row 2, then I pass.','Pas istedin, ben kaleye bakıyordum. Beni 2. sıraya çek, o zaman veririm.'), 'pass2'],
    ['bench', L('Nice bench. Did you know that I can shoot from row 3 and they cannot?','Yedek kulübesi güzelmiş. 3. sıradan bir tek ben şut çekebilirim, haberin olsun.'), 'row3'],
    ['bench', L('I watched from the bench. Nobody of ours shot from row 3. That is my job.','Yedekten izledim. Bizden kimse 3. sıradan şut çekmedi. O benim işim.'), 'row3'],
    ['ignored', L('Nobody passed to me. Pass to me on row 3 and I can shoot in the next play.','Kimse bana pas vermedi. 3. sırada pas gelirse sonraki tur şut çekebilirim.'), 'row3'],
    ['ignored', L('A whole match and not one pass to me. Look for me on row 3.','Koca maçta bana tek pas gelmedi. Beni 3. sırada ara.'), 'row3'],
    ['setup', L('I passed and somebody else scored. I am fine. I pass from rows 1 and 2, remember.','Pas verdim, golü başkası attı. İyiyim. 1. ve 2. sırada pas veririm, unutma.'), 'pass2'],
    ['setup', L('I passed and we scored from it. Next time I would like to be the one who shoots.','Pasımdan gol çıktı. Bir dahaki sefere şutu ben çekmek isterim.'), 'row3'],
    ['', L('Next time I want an empty column in front of me. Then I do not need anybody.','Bir dahaki sefere önümdeki sütun boş olsun. O zaman kimseye ihtiyacım yok.'), 'row3'],
    ['', L('If you want a pass from me, ask on row 2. Higher up I say no.','Benden pas istiyorsan 2. sırada iste. Daha ileride vermem.'), 'pass2'],
    ['', L('When one of theirs stands in front of me, take me to the side. One step is often enough.','Önümde rakip varsa beni yana çek. Çoğu zaman bir adım yeter.'), 'aside'],
    ['', L('When I have no stamina left I cannot run. I can still shoot, so leave me where I can see the goal.','Enerjim bitince koşamam. Ama şut çekerim, beni kaleyi gören bir yerde bırak.'), 'legs'],
    ['', L('A shot costs me no stamina. Ask me for one even when I am tired.','Şut enerji harcamaz. Yorgunken bile benden şut isteyebilirsin.'), 'free'],
    ['', L('Put me in an empty column before the ball comes. Then I can shoot in the next play.','Top gelmeden beni boş bir sütuna koy. Bir sonraki tur şut çekerim.'), 'early'],
  ],
  [ // Nil
    ['goal', L('I scored. Now they watch me. Good, my passes go past them anyway.','Gol attım. Artık bana bakarlar. Baksınlar, pasım yanlarından geçer.'), 'past'],
    ['goal', L('I scored. Do not get used to it. I still see the pass first.','Gol attım. Alışma. Ben yine önce pası görürüm.'), 'past'],
    ['goals', L('More than one goal, and I am the one who passes. My passes go past their men, too.','Birden fazla gol attım, hem de asıl işim pas. Pasım da rakibin yanından geçer.'), 'past'],
    ['goals', L('Two goals or more, from me. Now they will stand in front of me. Then I pass.','İki gol ya da daha fazla, hem de benden. Artık önümde dururlar. O zaman pas veririm.'), 'past'],
    ['snub', L('I said no to a pass. When I am angry with somebody, I do not pass to that player. One pass to me ends it.','Bir pasa hayır dedim. Küs olduğum oyuncuya pas vermem. Bana bir pas versin, barışırız.'), 'anger'],
    ['snub', L('You asked me for a pass and I said no. You know why. One pass from the same player and it is forgotten.','Benden pas istedin, hayır dedim. Nedenini biliyorsun. Aynı oyuncudan bir pas gelsin, unuturum.'), 'anger'],
    ['setup', L('I passed, we scored. A man in the way does not stop my pass. Use that again.','Pas verdim, gol oldu. Araya giren adam pasımı kesemez. Yine kullan.'), 'past'],
    ['setup', L('That goal began with my pass. Men in the way are not my problem.','O gol benim pasımla başladı. Araya girenler beni ilgilendirmez.'), 'past'],
    ['bench', L('I watched it all from the bench. A man in the way stops their passes. He does not stop mine.','Maçı kenardan izledim. Araya giren, ötekilerin pasını keser. Benimkini kesemez.'), 'past'],
    ['bench', L('From the bench I saw passes that I would have given. Even with a man in the way.','Yedekten, verebileceğim paslar gördüm. Araya biri girse de verirdim.'), 'past'],
    ['ignored', L('Nobody passed to me. I noticed. With the ball I can pass even when a man is in the way.','Kimse bana pas vermedi. Fark ettim. Top bendeyken arada adam olsa da pas veririm.'), 'past'],
    ['ignored', L('Not one pass to me in the whole match. I do not need free space, I need the ball.','Bütün maç bana tek pas gelmedi. Bana boş yer değil, top lazım.'), 'past'],
    ['got', L('You got the ball to me. Do it again when every other line is closed.','Top bana geldi. Bütün yollar kapalıyken yine bana ver.'), 'past'],
    ['got', L('I got the ball. I like that. Do it again and I find the way through.','Bana pas geldi. Bunu severim. Yine ver, yolu ben bulurum.'), 'past'],
    ['', L('Give me the ball when one of theirs stands in the way. My pass goes past him.','Araya biri girdiyse topu bana ver. Pasım yanından geçer.'), 'past'],
    ['', L('When I am angry with somebody, I do not pass to that player. One pass to me ends it.','Küs olduğum oyuncuya pas vermem. Bana bir pas versin, barışırız.'), 'anger'],
    ['', L('My pass goes straight or diagonal, past any man. Look for somebody in line with me.','Pasım düz ya da çapraz gider, araya girene takılmaz. Benimle aynı çizgide birini ara.'), 'line'],
    ['', L('On row 3 Efe passes to nobody. On rows 1 and 2 he passes to me, too.','Efe 3. sırada kimseye pas vermez. 1. ve 2. sırada bana da verir.'), 'anger'],
    ['', L('A pass costs me no stamina. When I am tired I can still pass.','Pas enerji harcamaz. Yorulsam da pas veririm.'), 'free'],
    ['', L('I can shoot, too, from row 4. Then nobody has to pass to anybody.','Ben de şut çekerim, 4. sıradan. O zaman kimsenin pas vermesine gerek kalmaz.'), 'row4'],
  ],
  [ // Umut
    ['kept', L('One of them ran into me and I kept the ball. I only have to stand still.','Biri gelip bana çarptı, top bende kaldı. Yerimde durmam yetiyor.'), 'still'],
    ['kept', L('He ran into me. I said sorry and kept the ball. It costs me one stamina each time.','Bana çarptı. Özür diledim, topu da vermedim. Her seferinde bir enerjim gider.'), 'still'],
    ['safety', L('You wanted me further forward and I said no. I go up there only with two hearts.','Beni ileri göndermek istedin, hayır dedim. Oraya ancak iki kalple çıkarım.'), 'two'],
    ['safety', L('You asked me to go up with one heart. That was too far for me. With two I go.','Tek kalple orası bana çok ileriydi. İki kalple giderim.'), 'two'],
    ['goal', L('I scored. I am still surprised. With two hearts I go up there again.','Gol attım. Hâlâ şaşkınım. İki kalple yine oraya çıkarım.'), 'two'],
    ['goal', L('I scored, and nobody got hurt. With two hearts I try it again.','Gol attım, kimseye de bir şey olmadı. İki kalple yine denerim.'), 'two'],
    ['goals', L('More than one goal. Do not tell my mother, she worries. With two hearts I go up again.','Birden fazla gol. Anneme söyleme, merak eder. İki kalple yine çıkarım.'), 'two'],
    ['goals', L('Two goals or more. Was that really me? With two hearts I go up again.','İki gol ya da daha fazla. O gerçekten ben miydim? İki kalple yine çıkarım.'), 'two'],
    ['bench', L('The bench was safe. I would still like to play. I take the ball from the side, too.','Yedekte güvendeydim. Yine de oynamak isterim. Topu yandan da kaparım.'), 'side'],
    ['bench', L('Nothing happened to me on the bench. But from the side I can take the ball from anybody.','Yedekte bana hiçbir şey olmadı. Ama yandan gelip topu herkesten kaparım.'), 'side'],
    ['ignored', L('Nobody passed to me. I understand. With two hearts I go further up, a pass finds me there, too.','Kimse bana pas vermedi. Anlıyorum. İki kalple daha ileri çıkarım, pas orada da gelir.'), 'two'],
    ['ignored', L('Nobody passed to me. Maybe I looked worried. With two hearts I look better.','Kimse bana pas vermedi. Belki korkmuş görünüyordum. İki kalple daha iyi görünürüm.'), 'two'],
    ['', L('With one heart I do not go up past row 2. With two I go all the way up.','Tek kalple 2. sıradan ileri çıkmam. İki kalple sonuna kadar giderim.'), 'two'],
    ['', L('Put me beside the man with the ball. I take it from the side. I say sorry afterwards.','Beni toplu adamın yanına koy. Topu yandan alırım. Sonra özür dilerim.'), 'side'],
    ['', L('Behind the man with the ball I can do nothing. Put me beside him or in front of him.','Toplu adamın arkasında bir şey yapamam. Beni yanına ya da önüne koy.'), 'side'],
    ['', L('Somebody has to stay back. I like staying back. I stand in the column of their shot.','Birinin geride kalması lazım. Ben severim. Şut hangi sütundan gelecekse orada dururum.'), 'back'],
    ['', L('When I stand still, one stamina comes back. I am very good at standing still.','Bir tur durunca bir enerjim geri gelir. En iyi bildiğim iş durmak.'), 'rest'],
    ['', L('I can shoot, too, from row 4. But to go there I need two hearts.','Ben de şut çekerim, 4. sıradan. Ama oraya gitmek için bana iki kalp lazım.'), 'row4'],
  ],
  [ // Kaan
    ['goals', L('More than one goal. Right after a run I cannot shoot, so let me rest first. I like that part.','Birden fazla gol. Koştuktan hemen sonra şut çekemem, önce dinleneyim. O kısmı da severim.'), 'rest'],
    ['goals', L('Two goals or more. Now I would like to lie down. After a run I always rest.','İki gol ya da daha fazla. Şimdi uzanmak isterim. Koşudan sonra hep dinlenirim.'), 'rest'],
    ['goal', L('I scored. Right after a run I cannot shoot. One play of rest, then I can. Tell nobody.','Gol attım. Koştuktan hemen sonra şut çekemem. Bir tur dinlenince çekerim. Kimseye söyleme.'), 'rest'],
    ['goal', L('I scored. I was rested, that is the whole trick.','Gol attım. Dinlenmiştim, bütün numara bu.'), 'rest'],
    ['again', L('You called me while I was resting and I said no. After any step I stand still for one play.','Dinlenirken bana seslendin, hayır dedim. Bir adım da atsam sonra bir tur dururum.'), 'rest'],
    ['again', L('I do not run in two plays one after the other. One to run, one to rest.','İki tur üst üste koşmam. Bir tur koşarım, bir tur dinlenirim.'), 'rest'],
    ['bench', L('I sat the whole match. I can run two squares in one play. On the bench I ran none.','Bütün maç oturdum. Bir turda iki kare koşarım. Yedekte hiç koşmadım.'), 'two'],
    ['bench', L('The bench is a good place. But on the pitch I run two squares in one play.','Yedek iyi yer. Ama sahada bir turda iki kare koşarım.'), 'two'],
    ['ignored', L('Nobody passed to me. Send me two squares ahead and pass while I rest. One play later I can use the ball.','Kimse bana pas vermedi. Beni iki kare ileri gönder, dinlenirken pas ver. Bir tur sonra topu kullanırım.'), 'two'],
    ['ignored', L('No pass to me in the whole match. In one play I can be two squares away. Pass there.','Bütün maç bana pas gelmedi. Bir turda iki kare öteye varırım. Pası oraya ver.'), 'two'],
    ['', L('Pass to me while I rest. In that play I cannot pass or shoot. In the next one I can.','Ben dinlenirken pas ver. O tur pas da şut da atamam. Sonraki tur atarım.'), 'rest2'],
    ['', L('If you need me in the next play, tell me to stay in this one.','Sonraki tur bana ihtiyacın varsa bu tur dur de.'), 'stay'],
    ['', L('The others are still on the way when I am already there. Give me the long way.','Ötekiler yoldayken ben varmış olurum. Uzun yolu bana ver.'), 'two'],
    ['', L('Let me run one play early. Then I am rested when you need the shot.','Beni bir tur erken koştur. Şut gerektiğinde dinlenmiş olurum.'), 'early'],
    ['', L('While I rest I do not pass, either. So do not leave me alone with the ball after a run.','Dinlenirken pas da vermem. Koştuktan sonra topla beni yalnız bırakma.'), 'alone'],
    ['', L('Two squares cost me two stamina, one square costs one. I count them.','İki kare iki enerji, bir kare bir enerji. Hepsini sayarım.'), 'count'],
  ],
  [ // Ela
    ['goals', L('More than one goal. I can run for long: I have five stamina, the others have three.','Birden fazla gol. Uzun süre koşarım: bende beş enerji var, ötekilerde üç.'), 'legs'],
    ['goals', L('Two goals or more, and I could go on. I have five stamina.','İki gol ya da daha fazla. Devam da ederim, bende beş enerji var.'), 'legs'],
    ['goal', L('I scored. Keep somebody within two steps of me and I get there again.','Gol attım. İki adım yakınımda biri olsun, yine oraya giderim.'), 'near'],
    ['goal', L('I scored. When one of ours is close to me, I go anywhere.','Gol attım. Yakınımda bizden biri varsa her yere giderim.'), 'near'],
    ['alone', L('You wanted to send me off alone and I said no. Two steps from a team-mate, that is my limit.','Beni tek başıma göndermek istedin, hayır dedim. Bir arkadaşıma en fazla iki adım uzak dururum.'), 'near'],
    ['alone', L('That was too far from everybody. Send somebody along and I go.','Orası herkese çok uzaktı. Yanımda biri gelirse giderim.'), 'near'],
    ['bench', L('I sat there with five stamina. Five. The others have three. Think about it.','Beş enerjiyle oturdum. Beş. Ötekilerde üç tane var. Bir düşün.'), 'legs'],
    ['bench', L('Five stamina, and I used none. Let me run next time.','Beş enerji, hiçbirini kullanmadım. Bir dahaki sefere koşayım.'), 'legs'],
    ['ignored', L('Nobody passed to me. I have five stamina, the others have three. Let me run to where the ball can reach me.','Kimse bana pas vermedi. Beş enerjim var, ötekilerin üç. Topun gelebileceği yere ben koşarım.'), 'legs'],
    ['ignored', L('Nobody passed to me in the whole match. Keep somebody within two steps, then the ball comes and goes.','Bütün maç kimse bana pas vermedi. İki adım yakınımda biri olsun, top gider gelir.'), 'near'],
    ['setup', L('I passed, we scored. I pass to a team-mate within two steps, not further.','Pas verdim, gol oldu. İki adım yakındakine pas veririm, daha uzağa vermem.'), 'near'],
    ['setup', L('My pass, our goal. The other one was close, so I did not say no.','Pas benden, gol bizden. Arkadaşım yakındı, o yüzden hayır demedim.'), 'near'],
    ['', L('Let me do the running. I have five stamina, the others have three.','Koşma işini bana ver. Benim beş enerjim var, ötekilerin üç.'), 'legs'],
    ['', L('Move two of us together. Alone I do not go far, with somebody near I do.','Bizi ikişer gönder. Tek başıma uzağa gitmem, yakınımda biri varsa giderim.'), 'near'],
    ['', L('When the others are tired, give the long runs to me.','Ötekiler yorulunca uzun koşuları bana ver.'), 'legs2'],
    ['', L('Leave somebody near me and I go to the edge, too.','Yakınımda biri kalsın, kenara kadar da giderim.'), 'near2'],
    ['', L('A diagonal is two steps for me. A team-mate there is still near.','Çapraz bana göre iki adım. Orada biri varsa yine yakınımda sayılır.'), 'diagonal'],
    ['', L('I can shoot, too, from row 4. For a shot I need nobody near me.','Ben de şut çekerim, 4. sıradan. Şut için yanımda kimse olmasa da olur.'), 'row4'],
  ],
];
const PRON = { 0:'he', 2:'he', 3:'he', 4:'she' }, HIM = { he:'him', she:'her' };
// Today Nil is angry with nobody but Efe, from the start. The other lines are for older saves and for a rule by which she gets angry again.
export const PEACE = ['Efe', '', 'Umut', 'Kaan', 'Ela'].map((n, i) => !n ? null : [L(`I do not pass to ${n} until ${PRON[i]} passes to me. Or you talk to us now.`, `${n} bana pas verene kadar ben de vermem. Ya da şimdi bizi konuştur.`),
  L(`${n} did not pass to me, so I do not pass to ${HIM[PRON[i]]}. A word from you would end it, too.`, `${n} bana pas vermedi, ben de ona vermem. Sen araya girersen de biter.`)]);
// What was said is counted (p.said: person.number in SAYS, or p.player for a grudge), so that a sentence comes back only when there is no other. The numbers stay as they are: put new sentences at the end of a person.
const heard = (p, at) => p.said[at] ?? 0, least = (p, id, ns) => ns.reduce((a, b) => heard(p, id + '.' + b) < heard(p, id + '.' + a) ? b : a);
// Two or three sentences, as numbers in SAYS[id]: one or two about the last match, then what he or she wants, on something not said yet.
function lines(p, id) {
  const S = SAYS[id], did = p.last?.did[id] ?? [], of = w => S.map((_, n) => n).filter(n => S[n][0] === w), often = n => heard(p, id + '.' + n), want = of('');
  const past = [...new Set(S.map(x => x[0]))].filter(w => w && did.includes(w)).map(w => least(p, id, of(w))), low = Math.min(...want.map(often)), some = past.filter(n => often(n) <= low).slice(0, 2);
  const next = got => { const free = want.filter(n => !got.includes(n)), other = free.filter(n => !got.some(g => S[g][2] === S[n][2])); return least(p, id, other.length ? other : free); };
  if (some.length) { const n = next(some); return some.length > 1 && often(n) ? some : [...some, n]; }      // two are enough when every wish was heard
  const one = next([]); return [one, next([one])];
}
// One entry for each thing a talk can do. who speaks (id is the same person), says is the first line and lines are all of them, each true.
// gives: { heart:1 } for the one who speaks, or { peace:other }: the grudge at that player is over.
// There are always two or more, so that it is a choice who gets the heart: when fewer than two are below two hearts, the others are asked, too, after them. A third heart lasts for the next match.
export function talks(p) {
  if (!p.talk) return [];
  const here = people(p), settle = here.filter(i => here.includes(p.sore[i])).map(id => { const x = PEACE[p.sore[id]], line = x[heard(p, 'p.' + p.sore[id]) % x.length]; return { t:'settle', id, other:p.sore[id], who:id, says:line, lines:[line], gives:{ peace:p.sore[id] } }; });
  const listen = id => { const x = lines(p, id).map(n => SAYS[id][n][1]); return { t:'listen', id, other:-1, who:id, says:x[0], lines:x, gives:{ heart:1 } }; };
  const low = here.filter(i => p.hearts[i] < OVERNIGHT), rest = low.length + settle.length > 1 ? [] : here.filter(i => !low.includes(i) && p.hearts[i] < G.HEARTS);
  return [...low.map(listen), ...settle, ...rest.map(listen)];
}
export function talk(p0, pick) {
  const p = clean(p0), offers = talks(p);
  if (!offers.some(x => x.t === pick?.t && x.id === pick.id)) return p;
  // The one who was picked said everything, the others what stands above their button.
  const count = at => { p.said[at] = Math.min(99, heard(p, at) + 1); };
  for (const x of offers) if (x.t === 'settle') count('p.' + x.other); else lines(p, x.id).slice(0, x.t === pick.t && x.id === pick.id ? 3 : 1).map(n => x.id + '.' + n).forEach(count);
  if (pick.t === 'listen') p.hearts[pick.id]++; else p.sore[pick.id] = -1;
  p.talk = false;
  return clean(p);
}
// The heart for a solved moment, once for each match that is still to be won. owed: the moment was solved before the match was won, and the heart is given only now.
export function easeWith(p0, id, person, owed = false) {
  const p = clean(p0);
  if (step(id).kind !== 'match' || !owed && p.done.includes(id) || p.eased.includes(id) || !people(p).includes(person)) return p;
  p.eased.push(id); p.hearts[person] = Math.min(G.HEARTS, p.hearts[person] + 1);
  return clean(p);
}

// ----- your moment -----
// What the last play of a moment needs can be read off the position: a shot that he takes, or a man of ours who can take the ball from the shooter.
const shot = s => s.side === 0 && G.canScore(s) && !G.reply(s, s.k, 'shoot').cause;
const safe = s => s.side === 0 || !G.theyScore(s) || G.slots(s).some(k => { const o = String(s.opp[s.k]); return G.orders(s, k).includes(o) && !G.reply(s, k, o).cause; });
// Every play from here: all orders together that do not send two to one square. go(calls) returns true to stop.
function each(s, lists, go) {
  const calls = [];
  return (function at(k) {
    if (k === lists.length) return go(calls);
    for (const o of lists[k]) if (isNaN(o) || !calls.slice(0, k).includes(o)) { calls[k] = o; if (at(k + 1)) return true; }
    return false;
  })(0);
}
const keyOf = n => [n.goals, n.side, n.k, n.pos, n.opp, n.on.map(i => [n.en[i], n.hearts[i], n.sore[i], n.ran[i]])].join('|');
// Can the aim still be met from here in n plays? memo.work counts the plays that were tried.
function open(s, n, aim, memo) {
  if (s.goals[1]) return false;
  if (aim === 'score' && s.goals[0]) return true;
  if (!n) return aim === 'keep';
  if (n === 1) return aim === 'score' ? shot(s) : safe(s);
  const at = n + keyOf(s); if (memo.seen.has(at)) return memo.seen.get(at);
  const t = { ...s, intent:G.scheme(s) }, said = G.council(t), yes = each(t, said.map(Object.keys), calls => { memo.work++; return open(G.advance(t, calls, said), n - 1, aim, memo); });
  memo.seen.set(at, yes); return yes;
}
// The largest share of first plays after which the aim may still be met. An easier one would be a free heart: the page shows what an order leads to before it is given.
// To keep them out more is allowed: there are many ways to stand in the way of one shot, and what matters is to see it a play before.
const MANY = { score:.3, keep:.7 };
// Is this position worth a look: possible, and not after too many first plays? First plays are counted by the positions they lead to.
// It yields after every first play, so no part tries more plays than there are sets of three orders in one position (the number it yields).
function* worthIt(s, n, aim) {
  const said = G.council(s), first = new Map(), memo = { seen:new Map(), work:0 };
  each(s, said.map(Object.keys), calls => { const x = G.advance(s, calls, said), at = keyOf(x); memo.work++; if (!first.has(at)) first.set(at, x); });
  let good = 0;
  for (const x of first.values()) {
    if (memo.work) { yield memo.work; memo.work = 0; }
    if (open(x, n - 1, aim, memo) && ++good > MANY[aim] * first.size) return false;
  }
  return good > 0;
}
const asPuzzle = (s, aim, plays) => { const { args, step, ...rest } = s; return { ...rest, puzzle:true, aim, limit:s.turn + plays, goals:[0,0], subs:0, moves:[], events:[], acts:[], outcome:'' }; };
// After a match, won or not: one position from it with an aim. First the goals against, the last one first; then the last goal that was there and not scored.
// null when nothing in the match was both possible and hard enough to be worth a look.
// A generator, so that a page can search a little in each frame: for (r = g.next(); !r.done; r = g.next()) ...; r.value is what moment() returns.
export function* searchMoment(end) {
  if (!end?.args || !end.outcome) return null;
  const S = states(end), n = end.moves.length, goal = (i, side) => S[i + 1].goals[side] > S[i].goals[side];
  const calm = (i, plays) => { for (let j = i; j < i + plays; j++) if (goal(j, 0) || goal(j, 1)) return false; return true; };      // not across a kick-off
  const offer = function* (i, plays, aim) {
    const state = asPuzzle(S[i], aim, plays);
    return (yield* worthIt(state, plays, aim)) ? { state, plays, aim, turn:S[i].turn + 1 } : null;
  };
  for (let i = n - 1; i >= 0; i--) if (goal(i, 1)) for (const before of [1, 0, 2]) if (i >= before && calm(i - before, before)) { const m = yield* offer(i - before, before + 1, 'keep'); if (m) return m; }
  for (const plays of [2, 3]) for (let i = n - plays; i >= 0; i--) if (calm(i, plays)) { const m = yield* offer(i, plays, 'score'); if (m) return m; }
  return null;
}
// The same in one go.
export function moment(end) { const g = searchMoment(end); let r = g.next(); while (!r.done) r = g.next(); return r.value; }

// ----- is it decided? -----
// null while both are possible or nothing could be proved; 'lost': whatever we do now, this match is not won any more (a draw is not a win); 'won': whatever we do now, it is won.
// Proved, never guessed: every order, every change and the kick-offs to come, which seed and turn fix. After WORK plays tried without a proof it says null.
// A generator like searchMoment: it yields after at most STEP plays tried.
const WORK = 300000, STEP = 400;
const stateKey = s => [s.turn, s.assist, s.goals, s.side, s.k, s.subs, s.pos, s.opp, s.on, s.bench, IDS.map(i => [s.en[i], s.hearts[i], s.sore[i], s.ran[i]])].join('|');
// The least plays in which a side can score g times: with the ball one for a goal, without it two (get it, shoot). After every goal the other side kicks off.
const goalsTake = (g, ball) => g <= 0 ? 0 : (ball ? 1 : 2) + 2 * (g - 1);
function certain(s, plays) {
  if (s.puzzle) return '';
  const [us, them] = s.goals;
  if (goalsTake(them - us + 1, s.side === 0) > plays) return 'lost';
  return us > them && goalsTake(us - them, s.side === 1) > plays ? 'won' : '';
}
// Is there a way from s to an end that is a win (want), or to one that is not?
function* reach(s, want, memo) {
  if (s.outcome) return (s.outcome === 'won') === want;
  const sure = certain(s, s.limit - s.turn); if (sure) return (sure === 'won') === want;
  const at = stateKey(s); if (memo.seen.has(at)) return memo.seen.get(at);
  const subs = [null]; if (s.subs) for (const k of G.slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
  const later = new Map(); let found = false;
  for (const sub of subs) {
    const t = G.swap(s, sub), said = G.council(t), all = [];
    each(t, said.map(Object.keys), calls => { all.push(calls.slice()); return false; });
    for (const calls of all) {
      if (++memo.work > WORK) return null;
      if (memo.work % STEP === 0) yield STEP;
      const n = G.advance(t, calls, said);
      if (n.outcome) { if ((n.outcome === 'won') === want) { found = true; break; } continue; }
      const c = certain(n, n.limit - n.turn); if (c) { if ((c === 'won') === want) { found = true; break; } continue; }
      later.set(stateKey(n), n);
    }
    if (found) break;
  }
  if (!found) for (const n of later.values()) { n.intent = G.scheme(n); const r = yield* reach(n, want, memo); if (r === null) return null; if (r) { found = true; break; } }
  memo.seen.set(at, found); return found;
}
export function* settled(s) {
  if (!s || s.outcome) return null;
  const sure = certain(s, s.limit - s.turn); if (sure) return sure;
  const now = { ...s, intent:G.scheme(s) };
  // Ahead: first whether anything can still go wrong. Behind or level: whether it can still be won. Then the other question.
  for (const want of s.goals[0] > s.goals[1] ? [false, true] : [true, false]) { const r = yield* reach(now, want, { seen:new Map(), work:0 }); if (r === null) return null; if (!r) return want ? 'lost' : 'won'; }
  return null;
}

// ----- today's match -----
// The same for everybody. Everything about a day comes from its date and this table and is written out in full, so a later change on the path does not change a day.
// Never edit these lines once a day has been played: a new kind of day gets a new start date. The three other line-ups are left out: the careful bot won less often with them.
// seeds: a row for each opponent (in the order of teams), in it a list for each three. As on the path: no order and no change brings a goal in the first two plays, no two restarts look alike,
// and the careful bot wins. A pair of opponent and three comes back after 42 days with its next seed.
const DAILY = { from:'2026-12-30', teams:[1,2,3,0,4,5], trios:[[0,1,2],[1,2,4],[0,3,4],[0,1,3],[0,2,4],[0,1,4],[0,2,3]], limit:10, score:[0,1], seeds:[
  [[12,35,1,37,6,28,38,4,7,9,14,27],[71,4,35,37,59,22,127,6,97,28,55,69],[51,6,37,70,7,55,35,73,4,14,28,34],[70,38,140,23,378,6,229,194,227,27,34,69],[55,51,6,37,1,28,35,49,4,7,12,14],[6,12,51,1,4,35,37,28,38,9,27,34],[97,70,55,1,6,17,71,12,23,27,38,59]],
  [[51,57,44,20,62,67,41,87,85,23,34,43],[21,43,85,5,14,23,41,44,57,62,67,72],[51,44,57,31,5,23,34,41,14,20,21,26],[85,41,67,265,287,5,34,276],[51,41,44,57,20,23,26,31,34,39,62,21],[51,57,44,20,67,72,5,34,62,21,23,41],[445,142,87,41,23,34,124,287,5,14,67,72]],
  [[35,22,18,45,56,71,38,39,43,44,63,58],[18,49,22,27,45,58,26,38,44,56,35,41],[52,35,22,34,38,45,49,58,12,1,27,43],[22,52,34,49,35,44,18,39,38,43,26,27],[35,22,49,56,38,63,45,1,12,27,41,43],[35,22,18,49,45,12,39,56,38,1,43,41],[22,52,34,49,44,56,35,38,41,43,26,27]],
  [[1093,692,234,366,429,591,667,487,586,1035,1530,1624],[487,1035,1530,234,586,667,692,1624],[112,40,97,243,66,163,192,307,408,409,23,234],[163,234,408,156,1035,487,586,112],[23,40,97,243,376,387,149,192,307,586,234,409],[23,149,243,66,192,376,409,40,97,387,307,234],[174,732,592,234,408,996,156,487,112,163,295,1035]],
  [[19,11,12,2,3,25,6,7,22,9,8,13],[12,25,2,9,13,1,6,7,8,11,14,19],[19,2,11,12,25,3,8,14,9,26,1,6],[19,2,11,6,12,3,7,9,22,13,25,26],[2,12,19,11,7,3,14,8,1,6,9,13],[11,12,2,19,9,14,7,3,22,8,1,6],[19,11,2,6,13,7,3,12,1,8,9,22]],
  [[42,34,64,13,57,59,68,46,56,10,27,30],[102,42,61,64,69,10,80,86,13,34,52,57],[61,13,27,44,59,30,64,21,34,42,43,52],[61,57,13,34,21,27,44,52,10,30,42,56],[69,61,59,10,13,36,43,66,73,34,44,52],[59,80,34,57,61,13,66,27,30,44,52,56],[13,61,27,56,59,21,30,34,42,44,52,57]]] };
export function daily(day) {
  const at = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + 'T00:00:00Z') : NaN;
  if (Number.isNaN(at) || day < DAILY.from) return null;
  const n = Math.round((at - Date.parse(DAILY.from + 'T00:00:00Z')) / 864e5), team = DAILY.teams[n % 6], on = DAILY.trios[n % 7].slice(), seeds = DAILY.seeds[n % 6][n % 7];
  return { args:{ team, on, bench:[0,1,2,3,4].filter(i => !on.includes(i)), limit:DAILY.limit, score:DAILY.score.slice(), seed:seeds[Math.floor(n / 42) % seeds.length], met:['long','vision','shield','pace'], hearts:[1,1,1,1,1], sore:[-1,0,-1,-1,-1], subs:3 },
    title:L(`${NAMES[team].en}. You start 0-1`, `${NAMES[team].tr}. Maç 0-1 başlıyor`) };
}
