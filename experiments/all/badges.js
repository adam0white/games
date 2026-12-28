// Read-only. The browser supplies Pocket marks and IndexedDB results alongside played.js's store.
// A press counts for exploring Picnic. Playing requires the same evidence as a sticker.
import { MAIN, STORY, slugOf } from '../experiments/catalog.js';
import { SMALL, LEFT } from '../small/catalog.js';
import { clubs } from '../kit/club.js';
import { earnedGames, playedAll, RESULTS, STREAK, STORY_KEYS, storyProgress } from './played.js';
import { visitRun } from './badge-chip.js';
import { dailyCounts } from './badge-dailies.js';
import { halilEnded } from './badge-halil.js';

const valid = n => Number.isSafeInteger(n) && n > 0;
const count = n => valid(n) ? n : 0;
const json = (store, key) => { try { return store.json(key); } catch { return null; } };
const object = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

// Save formats as in played.js. Rope's "over" ends a climb, season.over ends the story
// (rope/src/sim/season.ts). Watch saves a volume at the close (watch/src/watch/worker.ts).
export const storyEnd = {
  exile: mark => mark === 'charter',
  glance: s => s?.run?.state?.phase === 'end',
  murmur: s => (s?.host ?? s?.state ?? s)?.phase === 'end',
  pass: s => (s?.record?.host ?? s?.host ?? s)?.state?.phase === 'end',
  rope: s => s?.season?.over === true,
  stairwell: s => (s?.save?.state?.world ?? s?.world ?? s?.engine?.world ?? s)?.phase === 'end',
  watch: page => page?.kind === 'volume' || ['a volume closed', 'the end'].includes(page?.when),
};

const slugs = list => list.map(([href]) => slugOf(href));
export function badges(store, now, { progress = [], endings = [], lang = 'en', earned: saved = new Set(), seen = new Set() } = {}) {
  // Crumbwar records admission only. Exclude it from every badge, including the tour and totals.
  const main = slugs(MAIN).filter(slug => slug !== 'crumbwar'), stories = slugs(STORY), small = SMALL.map(g => g.slug);
  const games = [...new Set([...main, ...small])].map(slug => ({ slug }));
  const { played: proof, dishes, open, best } = dailyCounts({ json: key => json(store, key) }, now);
  // Continue accepts a Lantern date alone. Only the validated daily above can prove play here.
  const gameStore = { ...store, json: key => key === 'lantern-daily' ? null : json(store, key) };
  for (const slug of progress) proof.add(slug);
  // A game that left the site or moved keeps the stickers, rounds and wins it gave, so nobody's count falls. Only the
  // complete sets ("all") ask for the games on the lists today.
  const ever = [...new Set([...games.map(g => g.slug), ...LEFT.map(g => g.slug)])].map(slug => ({ slug }));
  const stickers = new Set(earnedGames(gameStore, ever, proof, now).map(g => g.slug));
  const unmarked = main.filter(slug => !stickers.has(slug)).map(slug => ({ slug }));
  const toured = main.length - unmarked.length + playedAll(gameStore, unmarked, now).length;
  const played = list => list.filter(s => stickers.has(s)).length;
  // A game that moved out of Pocket still counts toward the two smaller badges, so nobody's progress falls.
  const pocket = played(small), pocketEver = played([...new Set([...small, ...LEFT.map(g => g.slug)])]);
  const results = object(json(store, RESULTS));
  let runs = 0, wins = 0, winners = 0;
  for (const { slug } of ever) {
    const r = results[slug], n = count(r?.runs), w = Math.min(n, count(r?.wins));
    runs += n; wins += w;
    if (w) winners++;
  }
  // Murmur keeps Dilan's finished week across restarts (campaign/call/save.ts, bothFinished).
  const calls = json(store, 'murmur-finished-v1')?.calls;
  const dilan = Number.isSafeInteger(calls) && calls >= 0;
  // Exile's timed trials earn a sticker. Only the local campaign mark or
  // explicit story progress can count toward the two reading badges.
  const begun = stories.filter(slug => {
    if (slug === 'exile') return progress.includes(slug) || endings.includes(slug) ||
      STORY_KEYS[slug].some(key => storyProgress[slug](json(store, key)));
    return stickers.has(slug) || (slug === 'murmur' && dilan);
  }).length;
  const finished = dilan || halilEnded(json(store, 'murmur-halil-v1')) || stories.some(slug => endings.includes(slug) || (slug !== 'exile' && count(results[slug]?.runs)) ||
    STORY_KEYS[slug]?.some(key => storyEnd[slug](json(store, key))));
  let member = false;
  try { member = clubs({ readJson: k => json(store, k) }).length > 0; } catch { /* malformed club */ }
  const visit = visitRun(json(store, STREAK));
  const list = [], tr = lang === 'tr';
  function add(id, n, goal, en, turkish, hint) {
    const earned = saved.has(id) || (goal > 0 && n >= goal);
    const hidden = !!hint && !earned;
    const [name, how] = hidden ? ['?', hint[tr ? 1 : 0]] : tr ? turkish : en;
    list.push({ id, name, how, hidden, earned, fresh: earned && !seen.has(id),
      n: hidden ? 0 : earned ? goal : Math.min(n, goal), goal });
  }

  add('first', stickers.size, 1, ['First spark', 'Earn your first game sticker.'], ['İlk kıvılcım', 'İlk oyun çıkartmanı kazan.']);
  add('run', runs, 1, ['First round played', 'Play a round in a Pocket game.'], ['Oynanan ilk tur', 'Bir Cep oyununda bir tur oyna.']);
  add('runs-10', runs, 10, ['10 rounds played', 'Play 10 rounds in Pocket games.'], ['Oynanan 10 tur', 'Cep oyunlarında 10 tur oyna.']);
  add('win', wins, 1, ['Bravo', 'Win a round in a Pocket game.'], ['Bravo', 'Bir Cep oyununda bir tur kazan.']);
  add('wins-10', wins, 10, ['Silver cup', 'Win 10 rounds in Pocket games.'], ['Gümüş kupa', 'Cep oyunlarında 10 tur kazan.']);
  add('wins-50', wins, 50, ['Golden crown', 'Win 50 rounds in Pocket games.'], ['Altın taç', 'Cep oyunlarında 50 tur kazan.']);
  add('trio', winners, 3, ['Triple scoop', 'Win in 3 different Pocket games.'], ['Üç top dondurma', '3 farklı Cep oyununda kazan.']);

  add('pocket-5', pocketEver, 5, ['Handful', 'Play 5 different Pocket games.'], ['Bir avuç', '5 farklı Cep oyunu oyna.']);
  add('pocket-12', pocketEver, 12, ['A dozen', 'Play 12 different Pocket games.'], ['Bir düzine', '12 farklı Cep oyunu oyna.']);
  add('pocket-all', pocket, small.length, ['Full pockets', 'Play every Pocket game.'], ['Dolu cepler', 'Tüm Cep oyunlarını oyna.']);
  add('picnic', toured, main.length, ['Grand tour', `Open every Picnic game except Crumbwar (${main.length}).`], ['Büyük tur', `Crumbwar dışındaki tüm Piknik oyunlarını aç (${main.length}).`]);
  add('story', begun, 1, ['Once upon a time', 'Begin a story game.'], ['Bir varmış bir yokmuş', 'Bir hikâye oyununa başla.']);
  add('ending', Number(finished), 1, ['The last page', 'Reach the end of a story game.'], ['Son sayfa', 'Bir hikâye oyununun sonuna ulaş.']);
  add('library', begun, stories.length, ['Bookshelf', 'Begin every story game.'], ['Kitaplık', 'Tüm hikâye oyunlarına başla.']);

  add('dish', best, 1, ['First bite', 'Play a daily.'], ['İlk lokma', 'Bir günlük oyun oyna.']);
  add('dishes', best, 3, ['Three courses', 'Fill 3 daily plates in one day: a win or a score above zero.'], ['Üç çeşit', 'Aynı gün 3 günlük tabağı doldur: kazan ya da sıfırdan fazla puan al.']);
  add('feast', dishes, open, ['Full feast', 'Fill the plate of every open daily in one day.'], ['Ziyafet', 'Aynı gün açık olan tüm günlük oyunların tabağını doldur.']);
  add('visit-3', visit, 3, ['Little flame', 'Visit Picnic 3 days in a row.'], ['Küçük alev', '3 gün üst üste Piknik’e uğra.']);
  add('visit-7', visit, 7, ['Campfire', 'Visit Picnic 7 days in a row.'], ['Kamp ateşi', '7 gün üst üste Piknik’e uğra.']);
  add('visit-30', visit, 30, ['Beacon', 'Visit Picnic 30 days in a row.'], ['Deniz feneri', '30 gün üst üste Piknik’e uğra.']);
  add('stickers-10', stickers.size, 10, ['Scrapbook', 'Collect 10 stickers.'], ['Hatıra defteri', '10 çıkartma topla.']);
  add('stickers-25', stickers.size, 25, ['Gallery', 'Collect 25 stickers. Games that left still count.'], ['Galeri', '25 çıkartma topla. Siteden ayrılan oyunlar da sayılır.']);
  add('stickers-all', played(games.map(g => g.slug)), games.length, ['Complete set', `Collect every sticker except Crumbwar’s (${games.length}).`], ['Tam takım', `Crumbwar dışındaki tüm çıkartmaları topla (${games.length}).`]);
  add('club', Number(member), 1, ['A seat at the table', 'Join or start a club.'], ['Sofrada bir yer', 'Bir kulübe katıl veya kulüp kur.']);

  const all = (...group) => Number(group.every(s => stickers.has(s)));
  add('colony', all('ant-promotion', 'haul', 'cinderhill'), 1,
    ['Crumb patrol', 'Play Ant Promotion, Haul and Cinderhill.'], ['Kırıntı devriyesi', 'Karınca Terfisi, Haul ve Cinderhill oyna.'],
    ['Three ant colonies smell the crumbs.', 'Üç karınca kolonisi kırıntıların kokusunu aldı.']);
  add('garden', all('sling', 'vine', 'thankful'), 1,
    ['Green thumb', 'Play Seed Sling, Night Vine and Thankful Garden.'], ['Yeşil parmak', 'Tohum Sapanı, Gece Asması ve Teşekkür Bahçesi oyna.'],
    ['A seed, a vine and a flower of thanks.', 'Bir tohum, bir sarmaşık ve bir teşekkür çiçeği.']);
  add('flock', all('ducklings', 'flock', 'fox'), 1,
    ['Paw prints', 'Play Follow Me, Night Flock and The Fox Ate the Moon.'], ['Pati izleri', 'Peşimden Gel, Gece Sürüsü ve The Fox Ate the Moon oyna.'],
    ['Who left duck, sheep and fox tracks?', 'Ördek, koyun ve tilki izleri nereden geldi?']);
  add('band', all('night-bells', 'night-podwire', 'night-saltplate'), 1,
    ['Night music', 'Play Night Bells, Podwire and Saltplate.'], ['Gece müziği', 'Gece Çanları, Podwire ve Tuz Levha oyna.'],
    ['A bell, a wire and a plate make a band.', 'Bir çan, bir tel ve bir levha birlikte çalıyor.']);
  return list;
}
