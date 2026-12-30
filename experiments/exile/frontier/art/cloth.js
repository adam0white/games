// NPC silhouettes and colours are anchored to occupations. A seed chooses
// details within a costume. Explicit appearance and equipment always win.
import { random, mix } from './forms.js';
import { maker } from './insignia.js';
import { profile } from './appearance.js';
import { likeness } from './likeness.js';
import { personal } from './pins.js';

export const skins = [0xf1c399, 0xd99a70, 0xc3835f, 0xa76647, 0x844b35, 0x643929];
export const hairs = [0x241c1a, 0x42291d, 0x734331, 0x995334, 0xb18548, 0xbcb3a4, 0x544639];
const clothes = [0x376575, 0x5d6846, 0x88493d, 0xb1803f, 0x35645c, 0x414971, 0x8d5a39];
const roles = {
  wayfarer: {hat:'guild',traveller:true},
  hero: {color: 0x246576, armor: 'leather', weapon: 'sword', cape: true},
  king: {color: 0x993944, armor: 'plate', weapon: 'sword', variant: 'longsword', cape: true, hat: 'crown', beard: true},
  // Use the king's seeded hair draw so his colouring and build survive abdication.
  brother: {color: 0x993944, armor: 'leather', cape: true, beard: true},
  steward: {color: 0x993944, armor: 'mail', style: 'curls', cape: true, weapon: 'dagger'},
  carter: {color: 0xb86b42, hat: 'hat', style: 'braid', sex: 'female', age: 39},
  ferryman: {color: 0x247574, style: 'curls', beard: true},
  miller: {color: 0xbe8a32, sex: 'female', style: 'bun'},
  boatwright: {color: 0x276063, sex:'female', age:38, hair:2, skin:2, style:'braid', hat:'kerchief'},
  farmer: {color: 0x9c5437, age:32, hair:2, skin:2, style:'curls', beard:false},
  keeper: {color:0x575579, sex:'female', age:54, hair:5, skin:3, style:'bun', face:4},
  pilot: {color:0x927535, age:44, hair:0, skin:2, style:'crop', beard:true, face:2},
  smith: {color: 0x884537, armor: 'leather', hair: 5, beard: true, age: 49},
  scribe: {color: 0x60548a, sex: 'female', style: 'braid'},
  shepherd: {color: 0x617640, weapon: 'staff', cape: true, sex: 'female', style: 'bun', age: 61, hair: 5},
  healer: {color: 0x3d728c, style: 'long'},
  guard: {color: 0x88402f, armor: 'mail', weapon: 'spear', hat: 'helm', shield: true},
  captain: {color: 0x962f26, armor: 'plate', weapon: 'sword', variant: 'sabre', cape: true, hat: 'helm', shield: true},
  raider: {color: 0x79392b, armor: 'leather', weapon: 'axe', beard: true, hat: 'hood'},
  archer: {color: 0x6a472e, armor: 'leather', weapon: 'bow', hat: 'hood'},
};
export const brass = 0xe8b664, leather = 0x6b3923, dark = 0x34251f;
export const iron = 0x657587, steel = 0xbbcbd2, linen = 0xe5d3ac;
export const cord = 0xc29764, wood = 0x8b5533;
function colour(palette, option, fallback) {
  if (option == null) return palette[fallback];
  return palette[option] ?? option;
}
export function costume(opts) {
  const role = String(opts.role || 'hero').toLowerCase();
  const seed = opts.identity ?? opts.seed ?? opts.id ?? role;
  const r = random(seed);
  const choose = items => items[Math.floor(r() * items.length)];
  const base = {
    seed, role, color: choose(clothes), hat: 'none', armor: 'cloth',
    shield: false, cape: false, weapon: 'none', sex: 'male', age: 28, ...roles[role]
  };
  for (const key in opts) if (opts[key] != null && key !== 'role') base[key] = opts[key];
  if (['sabre','longsword','longbow'].includes(base.weapon)) {
    base.variant = base.weapon;
    base.weapon = base.weapon === 'longbow' ? 'bow' : 'sword';
  }
  const female = base.sex === 'female';
  base.style ??= choose(female ? ['braid', 'braid', 'long', 'bun', 'curls'] : ['crop', 'crop', 'curls', 'long', 'shaved']);
  base.beard ??= !female && base.age >= 24 && r() > 0.55;
  const skin = colour(skins, base.skin, Math.floor(r() * skins.length));
  let hair = colour(hairs, base.hair, Math.floor(r() * 5));
  if (base.age > 45 && opts.hair == null) hair = mix(hair, hairs[5], Math.min(0.88, (base.age - 45) / 30));
  const bulky = role === 'smith' || role === 'captain';
  const natural = bulky ? 1.16 : (female ? 0.94 : 1.0) * (0.95 + 0.12 * r());
  const build = role==='hero'&&base.frame ? (female?.94:1)+(base.frame===1?-.068:.087) : natural;
  const height = role === 'hero' ? 1 : (female ? 0.96 : 1) * (0.96 + r() * 0.09);
  const f = random(seed+'-face');
  const expression = ['carter','miller','healer'].includes(role) ? .002 : role==='captain' ? -.002 : 0;
  const result={ ...base, seed, female, build, height, skin, hair,
    maker:maker(base.handMark),armorer:maker(base.bodyMark),weaver:maker(base.cloakMark),
    grade:Math.min(4,Math.max(0,base.handGrade|0)),tallies:Math.min(6,Math.max(0,(base.generation|0)-1)),
    iris: choose([0x48301c, 0x38606a, 0x465738]),
    trim: (role === 'king' || role === 'hero' || role === 'captain') ? brass : linen,
    phaseOffset:r()*6.28, eyes:.92+.17*r(), jaw:.88+.22*r(),
    nose:.933+.144*r(), cheek:.926+.162*r(), brow:(r()-.5)*.009,
    lipWidth:.026+.007*f(), lipHeight:.84+.32*f(), noseWidth:.87+.26*f(),
    smile:expression+(f()-.47)*.003, chin:(f()-.5)*.012, freckles:f()<.38 };
  // Personalize the animation phase separately from facial measurements.
  // The base phase also shapes individual locks, braids and cloth folds.
  result.timing=opts.seat&&opts.seat!==seed?random(opts.seat+'/timing')()*6.28:result.phaseOffset;
  profile(result);
  likeness(result);
  personal(result,opts);
  return result;
}
