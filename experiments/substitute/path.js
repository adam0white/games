// The path of version 3: every puzzle and match in order, who joins where, and what a win carries to the next match.
// Pure: no page and no storage. The page keeps the progress as plain JSON, save.js writes it. path-check.mjs proves every puzzle.
import * as G from './v3.js';

const L = (en, tr) => ({ en, tr });
const FIRST = ['long'], WITH_KAAN = ['long','pace'], WITH_NIL = ['long','pace','vision'], ALL = ['long','pace','vision','shield'];
const scoreIn = n => n === 1 ? L('Score now', 'Şimdi gol at') : L(`Score in ${n} plays`, `${n} turda gol at`);
const TAKE = L('Take the ball now', 'Topu şimdi kap');
const winIn = (n, down = 1) => L(`Win. ${n} plays, you start ${down ? '0-1' : '0-0'}`, `Kazan. ${n} tur, maç ${down ? '0-1' : '0-0'} başlıyor`);

// What sets each opponent apart in a match, in a sentence a player can say (about, below). sunday: the keeper stays in the middle, and one arrow, never two.
// bus: the keeper follows the ball. hounds: three run to the ball. foxes: a second arrow when the first is covered. mirrors: two and the keeper go with our men without the ball. crown: hounds and mirrors at once.
// foxes and mirrors wear other shirts than in v3.js for that, in the path only: the daily keeps those of v3.js. opens (below) picks kick-offs in which the trait shows at once.
const SHIRTS = { 3:['press','keep','press','mark'], 4:['mark','guard','mark','press'] }, shirts = team => SHIRTS[team] ? { jobs:SHIRTS[team].slice() } : {};
// guide limits the first play to one player and one order. lead only points at orders, one after the other (touch.js: hint(lead)); the others may act in the same play.
// A puzzle. d is what setPuzzle takes. The hints: whom to look at, then the first order (only a text where the first order is a change).
const pz = (id, d, title, line, win, hints, more = {}) => ({ id, kind:'puzzle', chapter:id[0] === 'r' ? 7 : +id[0], at:{ bench:[], side:0, k:0, aim:'score', ...d },
  title, goal:d.aim === 'ball' ? TAKE : d.aim === 'keep' ? L(`No goal for ${d.limit} plays`, `${d.limit} tur gol yeme`) : scoreIn(d.limit), line, win, joins:null, teaches:'', choose:0, must:[], guide:null, lead:null, hints, ...more });
// at.on of a match is the three a player has there who changes nobody the page did not ask for: who must start, then the three of the match before (path-check.mjs).
const mt = (id, at, title, line, win, more = {}) => ({ id, kind:'match', chapter:id[0] === 'n' ? 7 : +id[1], at:{ limit:10, score:[0,1], met:ALL, ...shirts(at.team), ...at },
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
    L('All three','Üçü birden'), L('Efe runs, Umut passes. But number 2 walks into the way of that pass. Who can stop him?','Efe koşar, Umut pas verir. Ama 2 numara pasın yoluna giriyor. Onu kim durdurur?'),
    L('One ran, one passed, one stood in the way. Nobody was standing around.','Biri koştu, biri pas verdi, biri yolu kesti. Boş duran olmadı.'),
    [{ k:2, text:L('Ela is one step from the square where the arrow of number 2 ends.','Ela, 2 numaranın okunun bittiği kareye bir adım uzakta.') }, { k:2, order:'9' }],
    { lead:[{ k:0, order:'11', text:L('Efe runs first: drag him up one square.','Önce Efe koşsun: bir kare yukarı sürükle.') },
      { k:1, order:'pass0', text:L('Now Umut passes to Efe, in the same play.','Şimdi aynı turda Umut pas versin, Efe alsın.') },
      { k:-1, i:1, text:L('Number 2 walks into the pass and takes the ball. Who can stand in his way?','2 numara pasın yoluna girip topu alıyor. Yolunu kim kesebilir?') }] }),
  pz('1.6', { team:0, met:FIRST, on:[0,2,4], pos:[11,2,7], opp:[13,6,18], jobs:['press','press','keep'], side:1, k:1, limit:3 },
    L('Three against three','Üçe üç'), L('Take the ball, pass it on, then shoot. There is more than one way.','Topu kap, pas ver, sonra şut çek. Birden fazla yolu var.'), L('A whole attack, and you planned it.','Baştan sona bir atak. Planı da senindi.'),
    [{ k:1, text:L('Umut and Ela both stand next to number 2. One of them takes the ball, the others can already run.','Umut ve Ela 2 numaranın yanında. Biri topu kapsın, ötekiler şimdiden koşabilir.') }, { k:1, order:'6' }]),
  mt('m1', { team:0, met:FIRST, on:[0,2,4], bench:[], limit:7, score:[0,0] },
    NAMES[0], L('Their keeper stays in the two middle columns. Score at the left edge or at the right edge.','Kaleci ortadaki iki sütundan çıkmaz. Golü sol ya da sağ kenardan at.'), L('Your first win. Seven plays were enough.','İlk galibiyetin. Yedi tur yetti.'), { choose:0 }),
  // 2
  pz('2.3', { team:1, met:FIRST, on:[0,2], pos:[8,12], opp:[16,9], jobs:['keep','press'], limit:3 },
    L('Efe wants to shoot','Efe şut istiyor'), L('From row 3 or higher Efe does not pass. On row 2 he does.','Efe 3. sıradan ve daha ileriden pas vermez. 2. sırada verir.'), L('One step back and he passed. Do not mention it to him.','Bir adım geri gitti, pası verdi. Ona hiç söyleme.'),
    [{ k:0, text:L('Bring Efe back to row 2.','Efe 2. sıraya dönsün.') }, { k:0, order:'4' }]),
  pz('2.2', { team:1, met:WITH_KAAN, on:[2,3], pos:[6,4], opp:[18], jobs:['keep'], limit:3 },
    L('Kaan runs','Kaan koşuyor'), L('Kaan runs two squares in one play. After any step, short or long, he rests for one play.','Kaan bir turda iki kare koşar. Bir adım da atsa sonra bir tur dinlenir.'), L('He ran, he rested, he scored.','Koştu, dinlendi, golü attı.'),
    [{ k:1, text:L('Kaan can be on row 4 after one play.','Kaan bir turda 4. sıraya çıkabilir.') }, { k:1, order:'12' }], { joins:3, teaches:'pace' }),
  pz('5.3', { team:1, met:WITH_KAAN, on:[0,4], pos:[5,7], opp:[16], jobs:['keep'], k:1, limit:3 },
    L('The keeper is late','Kaleci geç kalır'), L('The keeper walks towards the column the ball is in now. When the ball moves on, he is one play late.','Kaleci, topun şu anki sütununa doğru yürür. Top yer değiştirirse bir tur geç kalır.'), L('He stood where the ball had been.','Topun az önce olduğu yerde duruyordu.'),
    [{ k:1, text:L('Ela can take the ball one square sideways. The keeper comes after it. Then pass back to the other side.','Ela topla bir kare yana gitsin. Kaleci peşinden gelir. Sonra pası öbür tarafa ver.') }, { k:1, order:'6' }], { chapter:2 }),
  pz('4.2', { team:1, met:WITH_KAAN, on:[0,2], pos:[11,8], opp:[14,5], jobs:['mark','mark'], side:1, k:0, aim:'ball', limit:1 },
    L('Both arrows','İki ok birden'), L('Stand on A only and he tries B. Stand on both in the same play and the ball is yours.','Yalnız A okunda durursan B okunu dener. Aynı turda ikisinde de durursan top senin.'), L('He had two ideas. You had two players.','Onun iki fikri vardı, senin iki oyuncun.'),
    [{ k:0, text:L('One player for each arrow.','Her ok için bir oyuncu.') }, { k:0, order:'10' }], { chapter:2 }),
  mt('m2', { team:1, met:WITH_KAAN, on:[0,3,4], limit:7, score:[0,0] },
    NAMES[1], L('Their keeper follows the ball. Lead him to one side, then score on the other. Kaan starts.','Kaleci topu takip eder. Onu bir yana çek, golü öbür yandan at. Kaan ilk üçte.'), L('The keeper went where the ball was. You did not.','Kaleci topun peşinden gitti. Sen öbür yandan attın.'), { must:[3] }),
  // 3
  pz('3.2', { team:2, met:WITH_KAAN, on:[0,3], pos:[6,12], opp:[8,14], jobs:['press','mark'], limit:2 },
    L('Look where they go','Nereye gidiyorlar?'), L('The pass to Kaan looks open. Look at the arrows first.','Kaan boşta gibi. Önce oklara bak.'), L('Number 1 ran to stop a pass that never came.','1 numara hiç gelmeyen bir pası kesmeye koştu.'),
    [{ k:0, text:L('Number 2 leaves the column in front of Efe.','2 numara, Efe önündeki sütundan çıkıyor.') }, { k:0, order:'10' }]),
  pz('3.1', { team:2, met:WITH_NIL, on:[0,1], pos:[8,11], opp:[9,15], jobs:['mark','mark'], k:1, limit:2 },
    L('Nil sees a way','Nil yolu görür'), L('Number 1 stands between Nil and Efe. A pass from Nil gets past him, from anybody else it does not.','Nil ve Efe arasında 1 numara duruyor. Yalnız Nil pas verirse top yanından geçer.'), L('It went past number 1 and he did nothing about it.','Top 1 numarayı geçti. O da arkasından baktı.'),
    [{ k:1, text:L('Nobody stops a pass from Nil.','Nil pas verince kimse kesemez.') }, { k:1, order:'pass0' }], { joins:1, teaches:'vision' }),
  pz('4.3', { team:2, met:WITH_NIL, on:[0,4], bench:[1], pos:[7,15], opp:[11], jobs:['mark'], limit:2, en:[0,3,3,3,5], subs:1 },
    L('Efe is tired','Efe yoruldu'), L('Efe has no stamina left: he cannot run. Number 1 is in the way. Nil is on the bench.','Efe için enerji kalmadı, koşamaz. Önünde 1 numara var. Nil yedekte.'), L('Efe saw the goal from the best seat.','Efe golü en iyi yerden izledi.'),
    [{ k:0, text:L('Bring on somebody for Efe.','Efe çıksın, yerine biri girsin.') }, { k:0, text:L('Nil comes on for Efe and passes to Ela.','Efe çıkar, Nil girer. Nil pas verir, Ela alır.') }], { chapter:3 }),
  pz('3.3', { team:2, met:WITH_NIL, on:[0,1], pos:[7,6], opp:[18,12], jobs:['keep','press'], limit:3, sore:[-1,0,-1,-1,-1] },
    L('Nil is sore','Nil küs'), L('Efe did not pass to Nil when you told him to. Until he does, she does not pass to him.','Pas ver dedin, Efe vermedi, Nil küstü. Efe pas verirse barışırlar.'), L('He passed, she passed back. That was all it took.','Efe pas verdi, Nil de geri verdi. Hepsi bu kadarmış.'),
    [{ k:0, text:L('Efe has the ball. Nil is waiting for it.','Efe topla bekliyor, Nil pas istiyor.') }, { k:0, order:'pass1' }]),
  mt('m3', { team:2, met:WITH_NIL, on:[0,1,4], limit:6, score:[0,0] },
    NAMES[2], L('Three of them run to the ball. Let them come, then pass to the other side. Nil and Ela start.','Üçü birden topa koşar. Bırak gelsinler, sonra öbür yana pas ver. Nil ve Ela ilk üçte.'), L('They ran all day. The ball was somewhere else.','Bütün gün koştular. Top hep başka yerdeydi.'), { must:[1,4] }),
  // 4
  pz('4.1', { team:3, met:ALL, on:[1,2], pos:[5,7], opp:[6], jobs:['press'], k:1, limit:3 },
    L('Umut stays','Umut yerinde'), L('If Umut stays where he is he keeps the ball. Each time it uses one stamina.','Umut yerinde kalırsa topu kaptırmaz. Her seferinde bir enerji kullanır.'), L('Number 1 ran into him. Umut did not move.','1 numara geldi, çarptı. Umut kıpırdamadı.'),
    [{ k:0, text:L('Umut keeps the ball. Nil has time to go up.','Top Umut ile güvende. Nil ileri çıkabilir.') }, { k:0, order:'9' }], { teaches:'shield' }),
  pz('6.1', { team:3, met:ALL, on:[0,2], pos:[10,4], opp:[17,6,5], jobs:['press','mark','mark'], side:1, k:2, limit:3 },
    L('Take it and score','Kap ve gol at'), L('Number 3 shoots next. Take the ball, then score yourself.','3 numara şut çekmek üzere. Topu kap, sonra golü sen at.'), L('They were about to shoot. Then you did.','Şut çekeceklerdi. Sen çektin.'),
    [{ k:1, text:L('Umut stands beside number 3.','Umut, 3 numaranın yanında.') }, { k:1, order:'5' }], { chapter:4 }),
  mt('m4', { team:3, on:[0,1,2], limit:10 },
    NAMES[3], L('They scored before you came. Stop one arrow and they try another. Stand on both, or take the ball.','Sen gelmeden bir gol attılar. Bir oku kesersen ötekini denerler. İkisinde de dur ya da topu kap.'), L('They had a second plan. You had a player there.','İkinci bir planları vardı. Orada da senin bir oyuncun.'), { must:[2] }),
  // 5
  pz('5.1', { team:4, met:ALL, on:[0,4], pos:[11,15], opp:[19,6,16], jobs:['guard','mark','press'], k:0, limit:3 },
    L('Come back first','Önce geri gel'), L('Their keeper follows your player furthest up without the ball. Here that is Ela.','Kaleci, topsuz en ilerideki oyuncunu takip eder. Burada o oyuncu Ela.'), L('Ela went, the keeper went with her, and the goal was empty.','Ela gitti, kaleci de peşinden gitti. Kale boş kaldı.'),
    [{ k:1, text:L('Ela can lead the keeper out of the column. Efe needs one step back to keep the ball safe.','Ela kaleciyi o sütundan çekebilir. Efe topu korumak için bir adım geri gelsin.') }, { k:1, order:'14' }]),
  pz('5.2', { team:4, met:ALL, on:[3,4], pos:[5,2], opp:[11,15,12], jobs:['mark','press','press'], side:1, k:2, aim:'keep', limit:2 },
    L('One play early','Bir tur erken'), L('Number 3 shoots in play 2. Only somebody who is in his column before that stops the shot.','3 numara ikinci turda şut çeker. Şutu ancak ondan önce o sütuna giren biri keser.'), L('He wanted to shoot. Kaan was already there.','Şut çekecekti. Kaan çoktan oradaydı.'),
    [{ k:0, text:L('Arrow A stays in the left column. Who can be below it after this play?','A oku sol sütunda kalıyor. Bu turda onun altına kim girebilir?') }, { k:0, order:'4' }]),
  mt('m5', { team:4, on:[0,1,4], limit:10 },
    NAMES[4], L('They scored early. The keeper and two others follow your players without the ball. Lead them away.','Erken gol attılar. Kaleci ve iki kişi topsuz oyuncularını takip eder. Onları uzağa çek.'), L('They copied everything except the goals.','Her şeyi taklit ettiler, goller hariç.'), { must:[4] }),
  // 6
  pz('6.2', { team:5, met:ALL, on:[0,1,4], bench:[2], pos:[13,11,6], opp:[17,18], jobs:['guard','press'], side:1, k:1, limit:3, en:[0,3,3,3,5], subs:1 },
    L('Umut comes on','Umut giriyor'), L('Efe cannot run any more and they have the ball. You have one change.','Efe artık koşamıyor, top da onlarda. Bir değişiklik hakkın var.'), L('Umut came on, and the ball changed sides.','Umut girdi, top bize geçti.'),
    [{ k:0, text:L('Bring on Umut for Efe.','Efe çıksın, Umut girsin.') }, { k:0, text:L('Umut comes on for Efe and goes to the left edge. Number 2 comes forward. Then close both arrows.','Efe çıkar, Umut girer ve sol kenara gider. 2 numara öne gelir. Sonra iki oku da kapat.') }]),
  pz('6.4', { team:5, met:ALL, on:[0,1,2], pos:[5,1,2], opp:[16,4,11], jobs:['guard','mark','press'], k:1, limit:3 },
    L('One never gets the ball','Biri topa hiç değmez'), L('Efe can score, if the keeper is somewhere else. All three have something to do.','Kaleci başka yerde olursa Efe gol atar. Üçünün de işi var.'), L('Umut never touched the ball. The keeper went with him all the same.','Umut topa hiç değmedi. Kaleci yine de onun peşinden gitti.'),
    [{ k:2, text:L('When Efe has the ball, the keeper goes to the column of whoever is furthest up of the others. Umut can be that player.','Top Efe alınca kaleci, ötekilerden en ileride olanın sütununa gider. O kişi Umut olabilir.') }, { k:2, order:'6' }]),
  mt('m6', { team:5, on:[0,1,4] },
    NAMES[5], L('They scored early. Three run to the ball, the keeper follows your furthest player without it.','Erken gol attılar. Üçü topa koşar, kaleci topsuz en ilerideki oyuncunu takip eder.'), L('You beat the champions with a team that argues.','Şampiyonları, tartışıp duran bir takımla yendin.')),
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
  mt('n3', { team:2, on:[0,1,3], limit:12 }, again(2), L('A goal down this time. Nil and Kaan both start.','Bu sefer bir gol geridesin. Nil ve Kaan ilk üçte.'), L('They still have not seen the ball.','Topu hâlâ göremediler.'), { must:[1,3] }),
  pz('r4', { team:3, met:ALL, on:[1,2], pos:[10,5], opp:[15,4,18], jobs:['mark','press','press'], k:1, limit:3 },
    L('Two on the way','İkisi de yolda'), L('Number 2 comes for Umut and number 3 comes down. Which column stays free?','2 numara topa geliyor, 3 numara aşağı iniyor. Hangi sütun boş kalır?'), L('Umut waited. Nil did not.','Umut bekledi, Nil beklemedi.'),
    [{ k:0, text:L('Nil has to leave the column of number 3.','Nil, 3 numaranın sütunundan çıksın.') }, { k:0, order:'9' }]),
  mt('n4', { team:3, on:[0,1,3], limit:12, en:[1,1,1,1,1] }, again(3), L('A late kick-off. Everybody is tired: one stamina each.','Geç saatte maç. Herkes yorgun: birer enerji.'), L('Tired, and still ahead.','Yorgunlar ama yine öndeler.')),
  pz('r5', { team:4, met:ALL, on:[1,2], pos:[6,13], opp:[17,11,19], jobs:['mark','mark','press'], side:1, k:0, limit:3 },
    L('He is waiting','Bekliyor'), L('Number 1 does nothing this play. Next play he passes. Be there.','1 numara bu tur bir şey yapmıyor. Öbür tur pas verecek. Orada ol.'), L('He passed and Nil was standing there. Very kind of him.','Pas verdi, karşısında Nil vardı. Çok kibar adam.'),
    [{ k:0, text:L('Nil goes up the third column.','Nil üçüncü sütundan çıksın.') }, { k:0, order:'10' }]),
  mt('n5', { team:4, on:[0,1,4], limit:8 }, again(4), L('They still follow your players. Ela starts, and you have two plays less.','Yine oyuncularını takip ederler. Ela ilk üçte, bu sefer iki tur eksik.'), L('They still follow. You still score.','Onlar hâlâ takip ediyor. Sen hâlâ gol atıyorsun.'), { must:[4] }),
  pz('r6', { team:5, met:ALL, on:[1,2], pos:[7,13], opp:[8,15,16], jobs:['press','press','guard'], side:1, k:1, limit:4 },
    L('Four plays','Dört tur'), L('Number 2 goes back with the ball. After that he has nowhere further back to go.','2 numara topla geri gidiyor. Sonra daha geriye gidecek yeri kalmıyor.'), L('Four plays and not one too many.','Dört tur. Bir tane bile fazla değil.'),
    [{ k:0, text:L('Nil goes after number 2. Umut waits.','Nil topun peşinden gitsin, Umut beklesin.') }, { k:0, order:'11' }]),
  mt('n6', { team:5, on:[0,1,2] }, again(5), L('The champions once more. Efe, Nil and Umut start.','Şampiyonlarla bir daha. Efe, Nil ve Umut ilk üçte.'), L('Nobody is left to beat. They would like a rest.','Yenecek kimse kalmadı. Takım biraz dinlenmek istiyor.'), { choose:0 }),
];
// The kick-offs of the first win against each of the six: seeds in which what sets the opponent apart shows in the first plays and has to be dealt with for the first goal,
// with most of the threes a player can pick, and no two restarts look alike. V3.md says how they were found. After the first win, in the matches of chapter 7 and in the daily any kick-off can come.
// A change in v3.js that moves a kick-off, or another limit or other shirts of a match, needs new ones.
const OPENS = { m1:[4,16,28,39,40,46,65,70,96,99,100,122],
  m2:[6,21,29,77,85,86,89,91,94,102,112,130],
  m3:[3,25,29,70,151,167,188,281,322,369,385,436],
  m4:[38,98,108,169,205,212,246,307,404,410,443,479],
  m5:[7,9,136,162,175,234,255,287,386,418,467,481],
  m6:[20,45,46,54,128,143,153,165,175,348,441,486] };
for (const s of STEPS) s.opens = OPENS[s.id] ?? null;
const about = [L('Their keeper stays in the two middle columns.','Kalecileri ortadaki iki sütunda durur.'), L('Their keeper follows the ball.','Kalecileri topu takip eder.'), L('Three of them run to the ball.','Üçü birden topa koşar.'),
  L('Stop one of their arrows and they try another.','Bir oklarını kesersen ötekini denerler.'), L('Two of them and the keeper follow your players without the ball.','İkisi ve kaleci topsuz oyuncularını takip eder.'), L('Three run to the ball, the keeper follows your furthest player without it.','Üçü topa koşar, kaleci topsuz en ilerideki oyuncunu takip eder.')];
const stepsOf = n => STEPS.filter(s => s.chapter === n).map(s => s.id);
// team is the opponent whose captain stands for the chapter. The seventh chapter meets all six again: there the team of a step is in step.at.team.
export const CHAPTERS = [...['sunday','bus','hounds','foxes','mirrors','crown'].map((id, i) => ({ id, team:i, name:NAMES[i], about:about[i], steps:stepsOf(i + 1) })),
  { id:'again', team:5, name:L('Once more','Bir daha'), about:L('The same six teams. A harder puzzle and a match with each.','Aynı altı takım. Her biriyle zor bir bulmaca ve bir maç.'), steps:stepsOf(7) }];

const ID = new Map(STEPS.map((s, i) => [s.id, i])), step = id => { const s = STEPS[ID.get(id)]; if (!s) throw Error('No such step: ' + id); return s; };
const PEOPLE = 5, OVERNIGHT = 2, IDS = [0,1,2,3,4];

// ----- progress -----
// last: what each of the five did in the match won last, as words of DID; the talk after it is made from that.
// tries: puzzles failed and matches not won. eased: matches whose moment has paid its heart. wins: matches that moved the path on; the higher one decides a merge.
export const fresh = () => ({ v:1, done:[], passed:[], tries:{}, eased:[], wins:0, hearts:[1,1,1,1,1], sore:[-1,0,-1,-1,-1], talk:false, last:null });
const list = (x, ok) => { const has = new Set(Array.isArray(x) ? x.filter(id => typeof id === 'string' && ID.has(id) && ok(step(id))) : []); return STEPS.filter(s => has.has(s.id)).map(s => s.id); };
const whole = (n, lo, hi, other) => Number.isInteger(n) && n >= lo && n <= hi ? n : other;
const DID = ['played','bench','goal','goals','setup','got','ignored','kept','greedy','snub','safety','again','alone'];
const cleanLast = x => x && ID.has(x.id) && step(x.id).kind === 'match' && Array.isArray(x.did) && x.did.length === PEOPLE ? { id:x.id, did:x.did.map(a => DID.filter(w => Array.isArray(a) && a.includes(w))) } : null;
export function clean(x) {
  const f = fresh();
  if (!x || typeof x !== 'object' || x.v !== 1) return f;
  const done = list(x.done, () => true), end = Math.max(-1, ...[...done, ...list(x.passed, () => true)].map(id => ID.get(id)));
  // The path is walked in order, so an open puzzle behind the last step that is over was put in later. It counts as left open and pulls nobody back.
  const left = [...(Array.isArray(x.passed) ? x.passed : []), ...STEPS.slice(0, Math.max(0, end)).map(s => s.id)], five = (a, lo, hi, d) => Array.from({ length:PEOPLE }, (_, i) => whole(Array.isArray(a) ? a[i] : null, lo, hi, d[i]));
  return { v:1, done, passed:list(left, s => s.kind === 'puzzle' && !done.includes(s.id)), tries:Object.fromEntries(STEPS.map(s => [s.id, whole(x.tries?.[s.id], 1, 9999, 0)]).filter(([, n]) => n)),
    eased:list(x.eased, s => s.kind === 'match'), wins:whole(x.wins, 0, 9999, 0), hearts:five(x.hearts, 0, G.HEARTS, f.hearts), sore:five(x.sore, -1, PEOPLE - 1, f.sore).map((n, i) => n === i ? -1 : n), talk:x.talk === true, last:cleanLast(x.last) };
}
// Two copies of one save. Lists join. Hearts, grudges and the talk belong together, so they come from one side: more wins, then the talk already used, then more hearts.
const rank = p => [p.wins, p.talk ? 0 : 1, p.hearts.join(''), p.sore.map(n => n + 1).join(''), JSON.stringify(p.last)];
const ahead = (a, b) => { const x = rank(a), y = rank(b), n = x.findIndex((v, i) => v !== y[i]); return n < 0 || x[n] > y[n] ? a : b; };
export function merge(a, b) {
  a = clean(a); b = clean(b);
  const top = ahead(a, b), tries = { ...a.tries };
  for (const [id, n] of Object.entries(b.tries)) tries[id] = Math.max(n, tries[id] ?? 0);
  return clean({ ...top, done:[...a.done, ...b.done], passed:[...a.passed, ...b.passed], eased:[...a.eased, ...b.eased], tries });
}
const over = (p, id) => p.done.includes(id) || p.passed.includes(id);
export const nextStep = p => STEPS.find(s => !over(p, s.id))?.id ?? null;
export const isOpen = (p, id) => over(p, id) || nextStep(p) === id;
export const failed = (p, id) => p.tries[id] ?? 0;
// A person is there from the start of the step where he or she joins; a gift likewise.
export const people = p => STEPS.filter(s => s.joins !== null && isOpen(p, s.id)).map(s => s.joins);
export const gifts = p => STEPS.filter(s => s.teaches && isOpen(p, s.id)).map(s => s.teaches);

// ----- one step -----
// A kick-off depends on the seed and the play it falls in, and several shapes look alike once ours stand a row lower. So a seed may bring the same picture
// after two goals. setup() takes the first of some seeds, beginning with the given one, with the fewest such pairs. The picture: our squares and their ball, or its mirror.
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
const SEEDS = 24;
function fresher(at, seed) {
  // The next one to try is far away: with seed + 1 two seeds side by side would end in the same match.
  let best = seed, least = Infinity, x = seed;
  for (let i = 0; i < SEEDS && least; i++) { const n = twins(at, x); if (n < least) { least = n; best = x; } x = (Math.imul(x, 1664525) + 1013904223) >>> 0; }
  return best;
}
// on: the three who start, in any order. The state carries what start() was given, so moment() can play the match again.
export function setup(p, id, { on, seed = 1 } = {}) {
  const st = step(id);
  if (st.kind === 'puzzle') return { ...G.setPuzzle({ ...st.at, seed }), step:id };
  const here = people(p), asked = st.choose ? [...new Set([...st.must, ...(on ?? []).filter(i => here.includes(i))])].slice(0, 3) : [];
  const start = asked.length === 3 ? asked.sort((a, b) => a - b) : st.at.on;
  const args = { ...st.at, on:start, bench:st.at.bench ?? here.filter(i => !start.includes(i)).sort((a, b) => a - b), hearts:p.hearts.slice(), sore:p.sore.slice() };
  // Until this match is won: one of its own kick-offs, another one after a match not won.
  args.seed = st.opens && !p.done.includes(id) ? st.opens[(seed + failed(p, id)) % st.opens.length] : fresher(args, seed);
  return { ...G.start(args), step:id, args };
}
// The state before every play and after the last one.
const states = s => { const out = [G.start(s.args)]; for (const m of s.moves) out.push(G.play(out.at(-1), m)); return out; };
// What each of the five did in a match, for the talk after it.
function deeds(s) {
  const all = states(s), n = s.moves.length, count = () => Array(PEOPLE).fill(0), on = count(), goals = count(), got = count(), setup = count(), did = IDS.map(() => new Set());
  let from = -1;
  for (let i = 0; i < n; i++) {
    const t = G.swap(all[i], s.moves[i].sub), m = all[i + 1], pass = m.events.find(e => e.t === 'pass'), goal = m.events.find(e => e.t === 'goal' && !e.side);
    t.on.forEach((id, k) => { on[id]++; const o = s.moves[i].calls[k], r = m.acts[k] === o ? '' : G.reply(t, k, o).cause; if (DID.includes(r)) did[id].add(r); });
    for (const e of m.events) if (e.t === 'shield') did[t.on[e.k]].add('kept');
    if (goal) { goals[t.on[goal.i]]++; if (from >= 0) setup[from]++; }
    if (pass) got[t.on[pass.x]]++;
    from = pass ? t.on[pass.k] : -1;
  }
  return IDS.map(id => { const d = did[id]; if (n && [...s.args.on, ...s.args.bench].includes(id)) { d.add(on[id] ? 'played' : 'bench'); if (goals[id]) d.add(goals[id] > 1 ? 'goals' : 'goal'); if (setup[id]) d.add('setup'); if (got[id]) d.add('got'); else if (on[id] === n && !goals[id]) d.add('ignored'); } return DID.filter(w => d.has(w)); });
}
const news = (was, now, st) => {
  const out = [], next = nextStep(now);
  if (st.teaches && !over(was, st.id)) out.push({ t:'gift', gift:st.teaches });
  if (next && next !== nextStep(was)) { out.push({ t:'opens', id:next }); if (step(next).joins !== null) out.push({ t:'joins', id:step(next).joins }); }
  return out;
};
// A finished puzzle or match. Only a first win changes hearts, grudges and the path: an old step played again changes nothing, and a match not won gives everything back.
export function finish(p0, id, s) {
  const p = clean(p0), st = step(id);
  if (p.done.includes(id) || !s.outcome) return { p, news:[] };
  if (s.outcome !== 'won') { p.tries[id] = failed(p, id) + 1; return { p, news:[] }; }
  const moves = !p.passed.includes(id);
  p.done.push(id);
  if (st.at.sore && s.sore[1] < 0) p.sore[1] = -1;      // the drill in which Efe and Nil make up: she comes to the next match as it left her
  if (st.kind === 'match') {
    // A night's sleep: nobody keeps three hearts and nobody wakes up with none.
    // A grudge comes only from the match itself: Nil was told to be passed to, and was not (the event snub). Scoring makes nobody angry.
    p.hearts = s.hearts.map(h => Math.max(1, Math.min(OVERNIGHT, h))); p.sore = s.sore.slice(); p.wins++; p.talk = true; p.last = s.args ? { id, did:deeds(s) } : null;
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
    ['goal', L('I scored. I shoot from row 3. The others have to walk to row 4 first.','Gol attım. Ben 3. sıradan şut çekerim. Ötekiler önce 4. sıraya yürüyecek.'), 'row3'],
    ['greedy', L('You told me to pass and I did not. On row 2 I pass. On row 3 I see the goal.','Pas ver dedin, vermedim. 2. sırada veririm. 3. sırada gözüm kaleyi görür.'), 'pass2'],
    ['bench', L('Nice bench. Did you know that I can shoot from row 3 and they cannot?','Yedek kulübesi güzelmiş. 3. sıradan bir tek ben şut çekebilirim, haberin olsun.'), 'row3'],
    ['ignored', L('Nobody passed to me. Pass to me on row 3 and I can shoot in the next play.','Kimse bana pas vermedi. 3. sırada pas gelirse sonraki tur şut çekebilirim.'), 'row3'],
    ['setup', L('I passed and somebody else scored. I am fine. I pass from rows 1 and 2, remember.','Pas verdim, golü başkası attı. İyiyim. 1. ve 2. sırada pas veririm, unutma.'), 'pass2'],
    ['', L('Next time I want an empty column in front of me. Then I do not need anybody.','Bir dahaki sefere önümdeki sütun boş olsun. O zaman kimseye ihtiyacım yok.'), 'row3'],
    ['', L('If you want a pass from me, ask on row 2. Higher up I say no.','Benden pas istiyorsan 2. sırada iste. Daha ileride vermem.'), 'pass2'],
  ],
  [ // Nil
    ['goal', L('I scored. Now they watch me. Good, my passes go past them anyway.','Gol attım. Artık bana bakarlar. Baksınlar, pasım yanlarından geçer.'), 'past'],
    ['goals', L('More than one goal, and I am the one who passes. My passes go past their men, too.','Birden fazla gol attım, hem de asıl işim pas. Pasım da rakibin yanından geçer.'), 'past'],
    ['snub', L('I said no to a pass. When somebody does not pass to me, I do not pass to them. One pass ends it.','Bir pasa hayır dedim. Bana pas vermeyene ben de vermem. Bir pas yeter, barışırız.'), 'anger'],
    ['setup', L('I passed, we scored. A man in the way does not stop my pass. Use that again.','Pas verdim, gol oldu. Araya giren adam pasımı kesemez. Yine kullan.'), 'past'],
    ['bench', L('I watched it all from the bench. A man in the way stops their passes. He does not stop mine.','Maçı kenardan izledim. Araya giren, ötekilerin pasını keser. Benimkini kesemez.'), 'past'],
    ['ignored', L('Nobody passed to me. I noticed. With the ball I can pass even when a man is in the way.','Kimse bana pas vermedi. Fark ettim. Top bendeyken arada adam olsa da pas veririm.'), 'past'],
    ['got', L('You got the ball to me. Do it again when every other line is closed.','Top bana geldi. Bütün yollar kapalıyken yine bana ver.'), 'past'],
    ['', L('Give me the ball when one of theirs stands in the way. My pass goes past him.','Araya biri girdiyse topu bana ver. Pasım yanından geçer.'), 'past'],
    ['', L('Do not ask for a pass to me that will be refused. I hear the no, and I remember it.','Reddedilecek bir pası bana isteme. O hayırı duyarım, unutmam da.'), 'anger'],
  ],
  [ // Umut
    ['kept', L('One of them ran into me and I kept the ball. I only have to stand still.','Biri gelip bana çarptı, top bende kaldı. Yerimde durmam yetiyor.'), 'still'],
    ['safety', L('You sent me forward and I stayed. I go up there only with two hearts.','Beni ileri gönderdin, gitmedim. Oraya ancak iki kalple çıkarım.'), 'two'],
    ['goal', L('I scored. I am still surprised. With two hearts I go up there again.','Gol attım. Hâlâ şaşkınım. İki kalple yine oraya çıkarım.'), 'two'],
    ['goals', L('More than one goal. Do not tell my mother, she worries. With two hearts I go up again.','Birden fazla gol. Anneme söyleme, merak eder. İki kalple yine çıkarım.'), 'two'],
    ['bench', L('The bench was safe. I would still like to play. I take the ball from the side, too.','Yedekte güvendeydim. Yine de oynamak isterim. Topu yandan da kaparım.'), 'side'],
    ['ignored', L('Nobody passed to me. I understand. Talk to me and I go further up next time.','Kimse bana pas vermedi. Anlıyorum. Benimle konuş, bir dahaki sefere daha ileri giderim.'), 'two'],
    ['', L('With one heart I stop at row 2. This talk makes it two. Then I go all the way up.','Tek kalple 2. sırada dururum. Bu konuşmayla iki olur. O zaman sonuna kadar giderim.'), 'two'],
    ['', L('Put me beside the man with the ball. I take it from the side. I say sorry afterwards.','Beni toplu adamın yanına koy. Topu yandan alırım. Sonra özür dilerim.'), 'side'],
  ],
  [ // Kaan
    ['goals', L('More than one goal. Right after a run I cannot shoot, so let me rest first. I like that part.','Birden fazla gol. Koştuktan hemen sonra şut çekemem, önce dinleneyim. O kısmı da severim.'), 'rest'],
    ['goal', L('I scored. Right after a run I cannot shoot. One play of rest, then I can. Tell nobody.','Gol attım. Koştuktan hemen sonra şut çekemem. Bir tur dinlenince çekerim. Kimseye söyleme.'), 'rest'],
    ['again', L('You called me while I was resting. After any step I stand still for one play.','Dinlenirken bana seslendin. Bir adım da atsam sonra bir tur dururum.'), 'rest'],
    ['bench', L('I sat the whole match. I can run two squares in one play. On the bench I ran none.','Bütün maç oturdum. Bir turda iki kare koşarım. Yedekte hiç koşmadım.'), 'two'],
    ['ignored', L('Nobody passed to me. Send me two squares ahead, then pass while I rest.','Kimse bana pas vermedi. Beni iki kare ileri gönder, dinlenirken pas ver.'), 'two'],
    ['', L('Pass to me while I rest. In the play after that I am ready again.','Ben dinlenirken pas ver. Ondan sonraki tur yine hazırım.'), 'rest2'],
    ['', L('If you need me in the next play, tell me to stay in this one.','Sonraki tur bana ihtiyacın varsa bu tur dur de.'), 'stay'],
  ],
  [ // Ela
    ['goals', L('More than one goal. I can run for long: I have five stamina, the others have three.','Birden fazla gol. Uzun süre koşarım: bende beş enerji var, ötekilerde üç.'), 'legs'],
    ['goal', L('I scored. Keep somebody within two steps of me and I get there again.','Gol attım. İki adım yakınımda biri olsun, yine oraya giderim.'), 'near'],
    ['alone', L('You sent me off alone and I stayed. Two steps from a team-mate, that is my limit.','Beni tek başıma gönderdin, gitmedim. Bir arkadaşıma en fazla iki adım uzak dururum.'), 'near'],
    ['bench', L('I sat there with five stamina. Five. The others have three. Think about it.','Beş enerjiyle oturdum. Beş. Ötekilerde üç tane var. Bir düşün.'), 'legs'],
    ['ignored', L('Nobody passed to me. I have five stamina, the others have three. Let me run to where the ball can reach me.','Kimse bana pas vermedi. Beş enerjim var, ötekilerin üç. Topun gelebileceği yere ben koşarım.'), 'legs'],
    ['setup', L('I passed, we scored. I pass to a team-mate within two steps, not further.','Pas verdim, gol oldu. İki adım yakındakine pas veririm, daha uzağa vermem.'), 'near'],
    ['', L('Let me do the running. I have five stamina, the others have three.','Koşma işini bana ver. Benim beş enerjim var, ötekilerin üç.'), 'legs'],
    ['', L('Move two of us together. Alone I do not go far, with somebody near I do.','Bizi ikişer gönder. Tek başıma uzağa gitmem, yakınımda biri varsa giderim.'), 'near'],
  ],
];
export const PEACE = [L('I do not pass to Efe until he passes to me. Or you talk to us now.','Efe bana pas verene kadar ben de vermem. Ya da şimdi bizi konuştur.'), null, L('I do not pass to Umut until he passes to me. Or you talk to us now.','Umut bana pas verene kadar ben de vermem. Ya da şimdi bizi konuştur.'),
  L('I do not pass to Kaan until he passes to me. Or you talk to us now.','Kaan bana pas verene kadar ben de vermem. Ya da şimdi bizi konuştur.'), L('I do not pass to Ela until she passes to me. Or you talk to us now.','Ela bana pas verene kadar ben de vermem. Ya da şimdi bizi konuştur.')];
// Two or three lines: one or two about the last match, then what he or she wants, on something not said yet.
function lines(p, id) {
  const did = p.last?.did[id] ?? [], past = SAYS[id].filter(([w]) => w && did.includes(w)).slice(0, 2), want = SAYS[id].filter(([w]) => !w), other = want.find(x => !past.some(y => y[2] === x[2])) ?? want[0];
  return (past.length ? [...past, other] : want).map(x => x[1]);
}
// One entry for each thing a talk can do. who speaks (id is the same person), says is the first line and lines are all of them, each true.
// gives: { heart:1 } for the one who speaks, or { peace:other }: the grudge at that player is over.
export const talks = p => !p.talk ? [] : [...people(p).filter(i => p.hearts[i] < OVERNIGHT).map(id => { const x = lines(p, id); return { t:'listen', id, other:-1, who:id, says:x[0], lines:x, gives:{ heart:1 } }; }),
  ...people(p).filter(i => people(p).includes(p.sore[i])).map(id => ({ t:'settle', id, other:p.sore[id], who:id, says:PEACE[p.sore[id]], lines:[PEACE[p.sore[id]]], gives:{ peace:p.sore[id] } }))];
export function talk(p0, pick) {
  const p = clean(p0);
  if (!talks(p).some(x => x.t === pick?.t && x.id === pick.id)) return p;
  if (pick.t === 'listen') p.hearts[pick.id]++; else p.sore[pick.id] = -1;
  p.talk = false;
  return p;
}
// The heart for a solved moment, once for each match that is still to be won.
export function easeWith(p0, id, person) {
  const p = clean(p0);
  if (step(id).kind !== 'match' || p.done.includes(id) || p.eased.includes(id) || !people(p).includes(person)) return p;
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
// The same for everybody. Everything about a day is worked out from its date and written out in full, so a later change on the path does not change a day.
// Never edit these lines: a new kind of day gets a new start date. The three other line-ups are left out: with the kick-offs of 2026-12-23 the careful bot won 63 to 92% with them, 74 to 100% with these seven.
const DAILY = { from:'2026-12-27', teams:[1,2,3,0,4,5], trios:[[0,1,2],[1,2,4],[0,3,4],[0,1,3],[0,2,4],[0,1,4],[0,2,3]], limit:10, score:[0,1] };
export function daily(day) {
  const at = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + 'T00:00:00Z') : NaN;
  if (Number.isNaN(at) || day < DAILY.from) return null;
  const n = Math.round((at - Date.parse(DAILY.from + 'T00:00:00Z')) / 864e5), team = DAILY.teams[n % 6], on = DAILY.trios[n % 7].slice();
  return { args:{ team, on, bench:[0,1,2,3,4].filter(i => !on.includes(i)), limit:DAILY.limit, score:DAILY.score.slice(), seed:+day.replaceAll('-', ''), met:['long','vision','shield','pace'], hearts:[1,1,1,1,1], sore:[-1,0,-1,-1,-1], subs:3 },
    title:L(`${NAMES[team].en}. You start 0-1`, `${NAMES[team].tr}. Maç 0-1 başlıyor`) };
}
