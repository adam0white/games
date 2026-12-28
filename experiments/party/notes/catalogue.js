// The public page reads only published game metadata. It does not import the
// tester app or ask whether the visitor is signed in. Keep the actual game
// paths from the catalog, including /small/ and the earlier editions.
import { EXPERIMENTS, MAIN, TRIALS, UNLISTED, slugOf } from '../../experiments/catalog.js';
import { SMALL } from '../../small/catalog.js';
import { FACTS } from '../../all/facts.js';

const local={
  threecrowns:['Three Crowns','Sözünü her zaman dinlemeyen vadi halkını aynı sofrada buluştur.'],
  nighttrain:['The Night Train','Verdiğin sözleri hatırlayan dört ekiple gece demiryolu kur.'],
  shadow:['Gölgemin Planları Var','Kendi kapına ulaş. Gölge de kendi yolunu seçsin.'],
  substitute:['Yedek Hoca','Üçe üç futbol takımını yönet. Oyuncular bazen kendi kararlarını verir.'],
};

const earlier=[
  ['convoy','/exile/convoy.html','Exile · The original campaign','Exile · İlk sefer',
    'Build a forest camp and march on your brother’s keep. The original Unity game saves only in this browser.',
    'Ormanda bir kamp kur ve kardeşinin kalesine yürü. İlk Unity sürümü yalnızca bu tarayıcıya kaydeder.'],
  ['classic','/substitute/classic.html','The Substitute · First season','Yedek Hoca · İlk sezon',
    'Coach the original squad. Your first season has separate progress.',
    'İlk kadroyu yönet. Bu sezondaki ilerlemen ayrı kaydedilir.'],
];

export function catalogue(lang='en'){
  const tr=lang==='tr';
  const first=['threecrowns','nighttrain','shadow','substitute'];
  const released=new Map([
    ...MAIN.map(([href,en,line,more])=>{
      const slug=slugOf(href);
      return [slug,{slug,href,room:'Picnic',name:tr&&more?.trTitle||en,line:tr&&FACTS[slug]?.tr||line}];
    }),
    ...SMALL.map(g=>[g.slug,{slug:g.slug,href:g.href,room:'Pocket',name:g.name[lang],line:g.line[lang]}]),
  ]);
  const experiments=[...EXPERIMENTS,...TRIALS,...UNLISTED].filter(([href])=>href!=='/saves/').map(([href,en,line])=>{
    const slug=slugOf(href);
    return {href,slug,name:tr&&local[slug]?.[0]||en,line:tr&&local[slug]?.[1]||line,
      english:tr&&['threecrowns','nighttrain'].includes(slug)};
  });
  const order=g=>first.indexOf(g.slug)<0?first.length:first.indexOf(g.slug);
  experiments.sort((a,b)=>order(a)-order(b));
  return {
    experiments,
    picks:['flock','night-channels','bucketline','haul'].map(slug=>released.get(slug)),
    earlier:earlier.map(([slug,href,en,turkish,line,description])=>({
      slug,href,name:tr?turkish:en,line:tr?description:line,english:tr&&slug==='convoy',
    })),
  };
}
