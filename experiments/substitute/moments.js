// Your moment, as a collection: 36 positions out of matches the bots played, six for each opponent, in which a goal, the ball or a save was possible and missed. Ten of them are new with rules 6 (2026-12-24).
// They are in order from easy to hard within an opponent. moments.check.mjs proves what is said here: node experiments/substitute/moments.check.mjs
//   MOMENTS         [{ id, team, plays, aim, title:{ en, tr }, hint:{ k, text }, win:{ en, tr }, line, was:{ play, goals } }]
//     aim 'score' | 'ball' | 'keep', as in setPuzzle. title: what is on the pitch, never what to do. hint: whom to look at and why, not the order. win: a sentence for afterwards. line: one way that works,
//     as [{ sub, calls }] for next(). was: which play of the real match it was, and the score then (theirs second).
//   openMoment(id)  the position as a state of v3.js, new each time; null for an id that is not here
//   hints(id)       the two hints in the form touch.js takes: the text, then the first order (a text when the first thing is a change)
// An id never changes and is never given to another position: saves keep the ids of the solved ones. Which letter it has says nothing about how hard it is.
// Gone with rules 6, because the new rules solve or spoil them, and never to be given again: bus-b bus-e hounds-a foxes-a foxes-b foxes-e mirrors-c crown-b sunday-f hounds-f.
// A position carries its own jobs and people, so new kick-offs or new jobs in v3.js leave it alone. How many arrows an opponent shows and from which row he
// shoots come from v3.js (arrows, shoots): after a change there run the check.
import { setPuzzle } from './v3.js';

const L = (en, tr) => ({ en, tr }), names = ['Efe','Nil','Umut','Kaan','Ela'];
const JOBS = [['press','mid','press','press'], ['mark','keep','press','press'], ['press','keep','press','press'], ['press','mid','wait','press'], ['mark','guard','mark','press'], ['press','guard','press','press']];
// What the player has learned about the people by the time this opponent is beaten.
const ALL = ['long','pace','vision','shield'], MET = [ALL.slice(0, 1), ALL.slice(0, 2), ALL.slice(0, 3), ALL, ALL, ALL];
const AT = new Map();
// k: the place of the player the hint is about. line: one word for each play, 'calls' or 'out>in:calls'.
const m = (id, title, at, k, text, win, line, play, goals) => {
  AT.set(id, { met:MET[at.team], jobs:JOBS[at.team], ...at });
  return { id, team:at.team, plays:at.limit, aim:at.aim, title, hint:{ k, text }, win, was:{ play, goals },
    line:line.split(' ').map(w => { const [calls, sub] = w.split(':').reverse(); return { sub:sub ? sub.split('>').map(Number) : null, calls:calls.split(',') }; }) };
};

export const MOMENTS = [
  // sunday
  m('sunday-a', L('Ela on row 3', 'Ela 3. sırada'), { team:0, on:[0,2,4], bench:[], pos:[6,11,9], opp:[15,18,14,12], side:0, k:2, aim:'score', limit:2, subs:0, hearts:[1,1,1,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,1], sore:[-1,-1,-1,-1,-1] },
    0, L('The keeper goes to the left in this play. Efe can shoot from row 3.', 'Kaleci bu turda sola gidiyor. Efe 3. sıradan şut çekebilir.'), L('One pass, one shot.', 'Bir pas, bir şut.'),
    '10,hold,pass0 shoot,hold,hold', 2, [0,0]),
  m('sunday-b', L('Ela does not go alone', 'Ela yalnız gitmez'), { team:0, on:[0,2,4], bench:[], pos:[4,14,6], opp:[10,18,11,9], side:1, k:2, aim:'keep', limit:2, subs:0, hearts:[1,1,0,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    0, L('Ela can take the ball on N2 in play 2, but only if one of ours is at most two steps from there.', 'Ela 2. turda topu N2 karesinde kapabilir ama bizden biri oraya en çok iki adım uzakta olmalı.'), L('Efe came closer, so Ela went.', 'Efe yaklaştı, Ela da gitti.'),
    '5,hold,hold hold,hold,7', 6, [0,1]),
  m('sunday-c', L('One pass left', 'Tek pas kaldı'), { team:0, on:[0,2,4], bench:[], pos:[3,6,4], opp:[12,18,9,10], side:1, k:0, aim:'ball', limit:2, subs:0, hearts:[2,1,2,1,1], en:[2,2,1,2,4], ran:[1,0,1,0,0], sore:[-1,-1,-1,-1,-1] },
    2, L('Number 3 wants to go to L2. Ela can be there first.', '3 numara L2 karesine gidiyor. Ela oraya önce varabilir.'), L('He had one pass left, and Umut stood on it.', 'Tek pası kalmıştı, Umut da tam oradaydı.'),
    '2,hold,5 hold,10,hold', 6, [1,0]),
  m('sunday-e', L('Number 1 on row 3', '1 numara 3. sırada'), { team:0, on:[0,2,4], bench:[], pos:[4,5,6], opp:[10,16,15,13], side:1, k:0, aim:'score', limit:3, subs:0, hearts:[1,1,2,1,2], en:[1,2,1,2,3], ran:[0,0,1,0,0], sore:[-1,-1,-1,-1,-1] },
    2, L('Ela stands in front of number 1 and can take the ball. The other two can move in the same play.', 'Ela, 1 numaranın önünde duruyor, topu kapabilir. Öteki ikisi de aynı turda yürüyebilir.'), L('Ela took it, Efe scored, and Umut kept number 4 away.', 'Ela kaptı, Efe attı, Umut da 4 numarayı uzak tuttu.'),
    '8,9,10 hold,hold,pass0 shoot,hold,hold', 5, [1,0]),
  m('sunday-d', L('Two tired players', 'Yorgun iki oyuncu'), { team:0, on:[0,2,4], bench:[], pos:[5,6,15], opp:[4,17,9,14], side:0, k:0, aim:'score', limit:3, subs:0, hearts:[1,1,1,1,1], en:[1,2,1,2,3], ran:[1,0,1,0,1], sore:[-1,-1,-1,-1,-1] },
    1, L('Number 1 comes for the ball. On the right, N2 is free.', '1 numara topa geliyor. Sağda N2 boş.'), L('Ela came one step back, then went up again. The ball came with her.', 'Ela önce bir adım geri geldi, sonra yukarı çıktı. Top da onu buldu.'),
    'pass1,7,11 hold,pass2,15 hold,hold,shoot', 3, [0,0]),
  m('sunday-g', L('Efe on row 2', 'Efe 2. sırada'), { team:0, on:[0,2,4], bench:[], pos:[5,6,14], opp:[17,19,8,9], side:0, k:0, aim:'score', limit:3, subs:0, hearts:[1,1,1,1,1], en:[0,2,1,2,4], ran:[1,0,1,0,0], sore:[-1,-1,-1,-1,-1] },
    1, L('Efe cannot walk in this play. Nobody of theirs is in column N below row 5.', 'Efe bu tur yürüyemez. N sütununda 5. sıranın altında rakip yok.'), L('Two passes, and Ela scored.', 'İki pas, golü Ela attı.'),
    'pass1,7,hold hold,pass2,15 hold,hold,shoot', 4, [0,1]),
  // bus
  m('bus-a', L('Two arrows', 'İki ok'), { team:1, on:[0,4,3], bench:[], pos:[14,7,4], opp:[16,17,5,19], side:1, k:1, aim:'ball', limit:1, subs:0, hearts:[2,2,1,2,2], en:[2,2,2,2,3], ran:[1,0,0,0,1], sore:[-1,-1,-1,-1,-1] },
    0, L('First he passes to number 3. If that is closed, he passes to number 1.', 'Önce 3 numaraya pas verir. O yol kapanırsa 1 numaraya verir.'), L('Two ways out, and both were closed.', 'İki yolu vardı, ikisi de kapandı.'),
    '13,hold,12', 6, [1,0]),
  m('bus-g', L('Umut beside the ball', 'Umut topun yanında'), { team:1, on:[1,2,4], bench:[0,3], pos:[2,4,3], opp:[15,19,5,9], side:1, k:2, aim:'keep', limit:3, subs:1, hearts:[1,1,1,1,1], en:[2,0,0,2,2], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    1, L('Number 3 shoots in this play. Umut is beside him, but he has no stamina left.', '3 numara bu tur şut çekiyor. Umut yanında ama enerjisi bitti.'), L('The place was right. Efe came on and took the ball there.', 'Yer doğruydu. Efe girdi ve topu orada kaptı.'),
    '1>0:hold,5,hold hold,pass0,hold hold,hold,hold', 5, [0,1]),
  m('bus-h', L('Nil on the left', 'Nil solda'), { team:1, on:[1,2,4], bench:[], pos:[12,6,5], opp:[15,16,14,13], side:1, k:0, aim:'ball', limit:2, subs:0, hearts:[1,1,1,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    1, L('Number 1 goes to N3 with the ball. If Umut is below him by then, he looks for a pass.', '1 numara topla N3 karesine gidiyor. Umut o sırada altındaysa pas arar.'), L('Two passes were left to him, and one of ours stood on each.', 'İki pası kalmıştı. İkisinin de önünde bizden biri vardı.'),
    'hold,7,hold 8,hold,6', 1, [0,1]),
  m('bus-c', L('Number 3 has the ball', 'Top 3 numarada'), { team:1, on:[2,0,4], bench:[], pos:[9,7,13], opp:[18,17,14,15], side:1, k:2, aim:'score', limit:3, subs:0, hearts:[1,1,1,1,1], en:[2,2,2,2,4], ran:[1,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    2, L('Ela can take the ball from the side. Number 4 goes to N3, unless somebody of ours goes there too.', 'Ela topu yandan kapabilir. 4 numara N3 karesine gidiyor. Bizden biri de oraya giderse yerinde kalır.'), L('Ela passed back, and Efe was there.', 'Ela geriye pas verdi, Efe oradaydı.'),
    '8,11,14 hold,10,pass1 hold,shoot,hold', 3, [0,0]),
  m('bus-d', L('Kaan is on the bench', 'Kaan yedekte'), { team:1, on:[2,0,4], bench:[3], pos:[8,9,6], opp:[15,18,12,13], side:0, k:0, aim:'score', limit:2, subs:1, hearts:[2,2,3,2,1], en:[2,2,2,2,4], ran:[0,0,0,0,1], sore:[-1,-1,-1,-1,-1] },
    2, L('Number 1 wants to go to M4. Somebody fast can be there first.', '1 numara M4 karesine gidiyor. Hızlı biri oraya önce varabilir.'), L('Kaan came on and stood in the way. Efe did the rest.', 'Kaan girdi, yolu kapattı. Gerisi Efe için kolaydı.'),
    '2>0:pass1,10,14 hold,shoot,hold', 5, [1,1]),
  m('bus-f', L('Efe does not pass here', 'Efe buradan pas vermez'), { team:1, on:[0,2,3], bench:[4], pos:[9,10,8], opp:[15,16,13,14], side:0, k:0, aim:'score', limit:3, subs:1, hearts:[1,1,1,2,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    0, L('On row 3 Efe does not pass. Somebody can come on for him and pass at once.', 'Efe 3. sırada pas vermez. Yerine giren biri hemen pas verebilir.'), L('One pass back, one pass forward, one goal.', 'Bir pas geriye, bir pas ileriye, bir gol.'),
    '0>0:pass1,6,12 hold,pass2,hold hold,hold,shoot', 1, [0,0]),
  // hounds
  m('hounds-g', L('Number 1 in the middle', '1 numara ortada'), { team:2, on:[0,2,3], bench:[], pos:[2,7,5], opp:[14,17,12,15], side:1, k:0, aim:'ball', limit:2, subs:0, hearts:[1,1,1,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    2, L('Number 1 wants to go to L4. Kaan can be there in one play.', '1 numara L4 karesine gitmek istiyor. Kaan oraya bir turda varabilir.'), L('Kaan closed the way to the side. He came forward instead, and Efe took the ball.', 'Kaan yan yolu kapattı. Adam öne geldi, topu Efe kaptı.'),
    '6,hold,13 10,hold,hold', 1, [0,1]),
  m('hounds-b', L('Kaan is resting', 'Kaan dinleniyor'), { team:2, on:[0,1,3], bench:[2,4], pos:[5,11,19], opp:[4,16,14,9], side:0, k:0, aim:'score', limit:2, subs:1, hearts:[1,2,1,1,0], en:[1,1,2,2,4], ran:[1,1,0,1,0], sore:[-1,0,-1,-1,-1] },
    2, L('Kaan cannot move in this play. Umut can come on for him and go one step back.', 'Kaan bu tur yürüyemez. Umut onun yerine girip bir adım geri gelebilir.'), L('Umut came on, got the ball and scored.', 'Umut girdi, topu aldı, golü attı.'),
    '2>0:pass2,10,15 hold,hold,shoot', 3, [0,0]),
  m('hounds-c', L('Three on row 3', 'Üçü de 3. sırada'), { team:2, on:[0,1,3], bench:[], pos:[10,11,9], opp:[15,19,14,12], side:0, k:2, aim:'score', limit:3, subs:0, hearts:[2,2,2,1,1], en:[2,2,2,2,4], ran:[1,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    1, L('Efe could shoot from N3, but Nil stands there.', 'Efe N3 karesinden şut çekebilir ama orada Nil duruyor.'), L('Nil went one step back, and Efe had his square.', 'Nil bir adım geri gitti, kare Efe için boşaldı.'),
    'hold,7,hold 11,hold,pass0 shoot,hold,hold', 2, [0,0]),
  m('hounds-h', L('Three beside Nil', 'Üçü de Nil ile yan yana'), { team:2, on:[1,2,4], bench:[0,3], pos:[10,7,5], opp:[9,17,14,11], side:0, k:0, aim:'score', limit:3, subs:1, hearts:[1,1,1,1,1], en:[2,0,0,2,1], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    0, L('Three of them stand beside Nil. Umut and Ela are free on row 2.', 'Rakiplerin üçü Nil ile yan yana. Umut ve Ela 2. sırada boşta.'), L('The ball went back once. Then Efe came on and scored.', 'Top bir kez geri gitti. Sonra Efe girdi ve golü attı.'),
    'pass1,hold,hold hold,pass0,hold 0>0:shoot,hold,hold', 6, [0,1]),
  m('hounds-d', L('Nil is angry', 'Nil küs'), { team:2, on:[0,1,4], bench:[], pos:[10,9,5], opp:[11,19,12,14], side:0, k:0, aim:'score', limit:3, subs:0, hearts:[2,2,2,2,2], en:[2,2,2,2,4], ran:[1,0,0,0,1], sore:[-1,0,-1,-1,-1] },
    0, L('On row 3 Efe does not pass. And Nil is sore until he passes to her.', 'Efe 3. sırada pas vermez. Nil de ondan pas alana kadar küs.'), L('He passed, she scored. She is not sore any more.', 'Efe pas verdi, Nil attı. Artık küs değil.'),
    '6,8,hold pass1,12,9 hold,shoot,hold', 2, [0,0]),
  m('hounds-e', L('They all come', 'Hepsi geliyor'), { team:2, on:[0,1,3], bench:[], pos:[4,5,15], opp:[8,18,13,14], side:0, k:0, aim:'score', limit:3, subs:0, hearts:[1,2,2,1,2], en:[2,2,2,2,4], ran:[1,1,0,0,0], sore:[-1,-1,-1,-1,-1] },
    1, L('Three of them run to the ball. Nobody can stop a pass from Nil.', 'Üçü birden topa koşuyor. Nil pas verince kimse kesemez.'), L('Three came for the ball. Kaan was alone on the other side.', 'Üçü topa geldi. Kaan öbür yanda yalnızdı.'),
    'pass1,hold,hold hold,pass2,hold hold,hold,shoot', 2, [0,0]),
  // foxes
  m('foxes-g', L('Nil on row 1', 'Nil 1. sırada'), { team:3, on:[1,3,4], bench:[], pos:[3,5,6], opp:[14,17,12,15], side:1, k:0, aim:'keep', limit:3, subs:0, hearts:[1,1,1,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    0, L('Nil stands in column N. As long as she stays there, nobody can shoot in it.', 'Nil, N sütununda duruyor. Orada kaldıkça o sütundan kimse şut çekemez.'), L('Nil did not take one step. That closed a column for three plays.', 'Nil bir adım bile atmadı. Bir sütun üç tur kapalı kaldı.'),
    'hold,13,hold hold,hold,hold hold,hold,5', 1, [0,1]),
  m('foxes-c', L('The keeper wants K5', 'Kaleci K5 istiyor'), { team:3, on:[0,3,4], bench:[1,2], pos:[4,11,12], opp:[8,17,15,13], side:1, k:0, aim:'score', limit:2, subs:1, hearts:[1,2,2,1,0], en:[2,2,2,2,4], ran:[0,0,0,1,0], sore:[-1,-1,-1,-1,-1] },
    2, L('Their keeper goes to K5. If somebody stands there first, he stays where he is.', 'Kaleci K5 karesine gidiyor. Oraya önce biri varırsa yerinde kalır.'), L('The keeper wanted that corner. Nil was in it.', 'Kaleci o köşeyi istiyordu. Nil oradaydı.'),
    '2>0:8,hold,16 shoot,hold,hold', 2, [0,1]),
  m('foxes-h', L('Nil has no stamina', 'Nil için enerji kalmadı'), { team:3, on:[1,2,3], bench:[0,4], pos:[10,5,8], opp:[9,17,11,12], side:1, k:1, aim:'ball', limit:2, subs:1, hearts:[1,1,1,1,1], en:[2,0,0,1,4], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    0, L('Number 2 goes to M5 with the ball. Nil is in that column, but she cannot run any more.', '2 numara topla M5 karesine gidiyor. Nil o sütunda ama artık koşamıyor.'), L('Efe came on and was there before him.', 'Efe girdi ve ondan önce oradaydı.'),
    '0>0:14,hold,hold 18,hold,hold', 4, [0,1]),
  m('foxes-d', L('Nil below the ball', 'Nil topun altında'), { team:3, on:[1,3,4], bench:[], pos:[5,6,8], opp:[9,19,14,13], side:1, k:0, aim:'score', limit:3, subs:0, hearts:[2,2,2,1,0], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    1, L('If number 3 cannot go to M3, number 1 passes to number 4.', '3 numara M3 karesine gidemezse 1 numara 4 numaraya pas verir.'), L('He passed, and Ela stood right beside it.', 'Pası attı, Ela hemen yanındaydı.'),
    '4,10,hold hold,hold,12 hold,hold,shoot', 3, [0,1]),
  m('foxes-i', L('Efe and Ela on row 2', 'Efe ile Ela 2. sırada'), { team:3, on:[0,3,4], bench:[], pos:[6,13,7], opp:[15,18,12,17], side:1, k:0, aim:'score', limit:3, subs:0, hearts:[1,1,1,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    0, L('The ball goes to the keeper on N5. A long pass from there to the left goes over M4.', 'Top N5 karesine, kaleciye gidiyor. Oradan sola uzun bir pas M4 karesinden geçer.'), L('Efe stood on M4, and the ball came to him.', 'Efe M4 karesindeydi, top ona geldi.'),
    '10,hold,11 14,hold,hold shoot,hold,hold', 1, [0,1]),
  m('foxes-f', L('Umut on row 4', 'Umut 4. sırada'), { team:3, on:[1,2,4], bench:[], pos:[7,13,14], opp:[11,18,17,12], side:0, k:1, aim:'score', limit:3, subs:0, hearts:[2,1,1,1,1], en:[2,2,0,2,4], ran:[0,1,1,0,1], sore:[-1,-1,-1,-1,-1] },
    0, L('Nobody can stop a pass from Nil, even when somebody stands right in front of her.', 'Nil pas verince kimse kesemez, tam önünde biri dursa bile.'), L('Number 1 came for the ball. It went past him to Ela.', '1 numara topa geldi. Top yanından geçti, Ela aldı.'),
    'hold,pass0,15 pass2,hold,hold hold,hold,shoot', 4, [0,1]),
  // mirrors
  m('mirrors-g', L('Ela on the goal line', 'Ela kale çizgisinde'), { team:4, on:[1,2,4], bench:[], pos:[7,0,2], opp:[18,17,9,11], side:1, k:0, aim:'keep', limit:3, subs:0, hearts:[1,1,1,1,1], en:[2,2,1,2,3], ran:[0,0,1,0,1], sore:[-1,0,-1,-1,-1] },
    2, L('Umut closes the left column and Nil the right one. The two in the middle are left for Ela.', 'Umut sol sütunu, Nil sağ sütunu kapatıyor. Ortadaki iki sütun Ela için kalıyor.'), L('Two columns for Ela, and she was in the right one each time.', 'Ela iki sütuna baktı, her seferinde doğru olandaydı.'),
    'hold,hold,1 hold,hold,2 hold,hold,hold', 2, [0,1]),
  m('mirrors-a', L('Number 4 has the ball', 'Top 4 numarada'), { team:4, on:[2,3,4], bench:[], pos:[2,11,1], opp:[8,18,9,10], side:1, k:3, aim:'ball', limit:2, subs:0, hearts:[1,1,2,0,1], en:[2,2,2,2,4], ran:[0,0,1,0,1], sore:[-1,-1,-1,-1,-1] },
    1, L('Kaan has ♥0, so he does not run. If he stays for one play, he gets one heart back.', 'Kaan ♥0 iken koşmaz. Bir tur yerinde kalırsa bir kalp geri gelir.'), L('Kaan waited one play. Then he went, and the ball came to him.', 'Kaan bir tur bekledi. Sonra gitti, top ona geldi.'),
    '3,hold,0 hold,10,hold', 3, [0,1]),
  m('mirrors-b', L('Efe on row 4', 'Efe 4. sırada'), { team:4, on:[0,1,4], bench:[], pos:[15,9,10], opp:[13,18,19,14], side:0, k:0, aim:'score', limit:3, subs:0, hearts:[1,1,2,2,2], en:[2,1,2,2,4], ran:[0,1,0,0,0], sore:[-1,0,-1,-1,-1] },
    0, L('On the right, number 3 stands in front of the goal. Efe can shoot from M3 too.', 'Sağda 3 numara kalenin önünde duruyor. Efe M3 karesinden de şut çekebilir.'), L('Two steps away from them, and the goal was open.', 'İki adım uzaklaştı, kale açıldı.'),
    '11,8,6 10,hold,hold shoot,hold,hold', 6, [0,3]),
  m('mirrors-d', L('Efe at the edge', 'Efe sahanın kenarında'), { team:4, on:[0,1,4], bench:[], pos:[4,10,9], opp:[18,19,17,8], side:0, k:0, aim:'score', limit:3, subs:0, hearts:[2,2,0,1,1], en:[2,2,2,2,4], ran:[1,1,0,0,0], sore:[-1,0,-1,-1,-1] },
    2, L('Nil can get the ball, but number 1 takes it from her at once. Who can take it back?', 'Nil topu alabilir ama 1 numara hemen kapar. Kim geri alabilir?'), L('They had the ball for one play.', 'Top onlarda yalnız bir tur kaldı.'),
    'pass1,14,13 hold,hold,14 hold,hold,shoot', 2, [0,1]),
  m('mirrors-f', L('Umut at the edge', 'Umut sahanın kenarında'), { team:4, on:[1,2,0], bench:[], pos:[6,11,5], opp:[13,16,14,15], side:0, k:1, aim:'score', limit:3, subs:0, hearts:[1,1,0,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    1, L('Umut keeps the ball if he stays. The other two have one play to get free.', 'Umut yerinde kalırsa topu kaptırmaz. Öteki ikisinin boşa çıkmak için bir turu var.'), L('Umut stood still, and the other two did the running.', 'Umut yerinde durdu, öteki ikisi koştu.'),
    '10,hold,9 hold,pass2,8 hold,hold,shoot', 7, [0,2]),
  m('mirrors-e', L('Efe and Ela on the bench', 'Efe ile Ela yedekte'), { team:4, on:[1,2,3], bench:[0,4], pos:[8,11,14], opp:[15,18,17,12], side:0, k:1, aim:'score', limit:2, subs:1, hearts:[2,2,1,1,2], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    0, L('Nil cannot shoot from row 3. Efe can, and he is on the bench.', 'Nil 3. sıradan şut çekemez. Efe çeker, o da yedekte.'), L('Efe came on, and his first touch was a goal.', 'Efe girdi, ilk dokunuşu gol oldu.'),
    '9,pass0,13 0>0:shoot,hold,hold', 2, [0,1]),
  // crown
  m('crown-a', L('Umut on row 3', 'Umut 3. sırada'), { team:5, on:[0,2,4], bench:[], pos:[8,10,13], opp:[11,18,16,5], side:0, k:1, aim:'score', limit:2, subs:0, hearts:[2,1,1,1,1], en:[2,2,1,2,4], ran:[1,0,1,0,0], sore:[-1,-1,-1,-1,-1] },
    2, L('Number 4 walks into the pass to Efe. Ela can be on L3 before him.', '4 numara, Efe için atılan pasın yoluna giriyor. Ela L3 karesine ondan önce varabilir.'), L('Ela kept the way free, and Efe scored.', 'Ela yolu açık tuttu, Efe golü attı.'),
    'hold,pass0,9 shoot,hold,hold', 5, [0,1]),
  m('crown-g', L('Three on row 2', 'Üçü de 2. sırada'), { team:5, on:[1,3,4], bench:[], pos:[5,4,6], opp:[12,19,13,14], side:1, k:0, aim:'ball', limit:2, subs:0, hearts:[1,1,1,1,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,0,-1,-1,-1] },
    2, L('The ball goes to N4 in this play. Ela is one step from that column.', 'Top bu tur N4 karesine gidiyor. Ela o sütuna bir adım uzakta.'), L('He wanted to come down on the right, and Ela stood there.', 'Sağdan inmek istedi, karşısında Ela vardı.'),
    '9,hold,10 hold,hold,11', 1, [0,1]),
  m('crown-c', L('Efe in the corner', 'Efe köşede'), { team:5, on:[0,2,3], bench:[], pos:[16,8,11], opp:[9,17,10,13], side:0, k:1, aim:'score', limit:3, subs:0, hearts:[1,2,1,1,0], en:[2,2,2,2,4], ran:[1,0,1,0,0], sore:[-1,-1,-1,-1,-1] },
    1, L('Umut keeps the ball for one play if he stays. Their keeper follows your player furthest up without the ball.', 'Umut yerinde kalırsa topu bir tur korur. Kaleci, topsuz en ilerideki oyuncunu takip eder.'), L('The keeper went with Kaan, and the goal was open for Efe.', 'Kaleci Kaan ile gitti, kale Efe için açıldı.'),
    '12,hold,19 hold,pass0,hold shoot,hold,hold', 3, [0,1]),
  m('crown-d', L('Nil on row 4', 'Nil 4. sırada'), { team:5, on:[1,3,4], bench:[], pos:[15,8,10], opp:[9,19,14,13], side:0, k:0, aim:'score', limit:3, subs:0, hearts:[1,2,1,2,0], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    1, L('Their keeper follows your player furthest up without the ball. That can be Kaan.', 'Kaleci, topsuz en ilerideki oyuncunu takip eder. O kişi Kaan olabilir.'), L('The ball went away and came back. The keeper was not there any more.', 'Top gitti, geri geldi. Kaleci artık orada değildi.'),
    'pass2,16,hold hold,hold,pass0 shoot,hold,hold', 3, [0,1]),
  m('crown-f', L('Number 1 on row 4', '1 numara 4. sırada'), { team:5, on:[0,1,3], bench:[2,4], pos:[7,4,5], opp:[12,17,14,15], side:1, k:0, aim:'score', limit:3, subs:1, hearts:[2,1,1,3,1], en:[2,2,2,2,4], ran:[0,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    2, L('Kaan rests after a step. In play 2 somebody else has to go.', 'Kaan bir adımdan sonra dinlenir. 2. turda başkası gitmeli.'), L('Ela came on, took the ball from their pass and scored.', 'Ela girdi, paslarını kesti, golü attı.'),
    '11,8,9 2>1:hold,hold,13 hold,hold,shoot', 3, [1,1]),
  m('crown-e', L('Efe has no stamina', 'Efe için enerji kalmadı'), { team:5, on:[0,1,4], bench:[2,3], pos:[5,8,13], opp:[9,17,14,12], side:0, k:0, aim:'score', limit:3, subs:1, hearts:[1,1,1,1,2], en:[0,2,2,2,4], ran:[1,0,0,0,0], sore:[-1,-1,-1,-1,-1] },
    1, L('Nobody can stop a pass from Nil. From K2 a diagonal line goes to M4.', 'Nil pas verince kimse kesemez. K2 karesinden M4 karesine çapraz bir çizgi gider.'), L('Umut came on, and the pass was for him.', 'Umut girdi, pas da onaydı.'),
    'pass1,4,hold 2>0:hold,pass2,14 hold,hold,shoot', 4, [0,1]),
];

export const openMoment = id => AT.has(id) ? setPuzzle(structuredClone(AT.get(id))) : null;
export function hints(id) {
  const x = MOMENTS.find(m => m.id === id), at = AT.get(id); if (!x) return [];
  const { sub, calls } = x.line[0], first = { k:x.hint.k, text:x.hint.text };
  if (sub) { const off = names[at.on[sub[0]]], on = names[at.bench[sub[1]]]; return [first, { k:sub[0], text:L(`${on} comes on for ${off}.`, `${off} çıkar, ${on} girer.`) }]; }
  const k = calls[x.hint.k] !== 'hold' ? x.hint.k : calls.findIndex(c => c !== 'hold');
  return [first, { k, order:calls[k] }];
}
