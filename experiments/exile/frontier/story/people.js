import { fnv1a } from '../../../kit/seed.js';
import { successors } from './successors.js';

export const YEARS = 22;

export const SITES = {
  camp: 'Greywood Camp', crossing: 'Bell Ferry', mill: 'Barley Mill', mine: 'Cinder Mine',
  fort: 'Toll Fort', keep: 'Stonemere Keep', hill: 'Lambing Hill', marsh: 'Reed Marsh',
};

// IDs follow the posts in the world. Names and family ties belong to one generation.
export const CAST = [
  { id: 'mara', site: 'camp', name: 'Mara', role: 'Carter', age: 39, sex: 'female', color: '#b86b42',
    bio: 'Drives the grain cart. She keeps one empty seat for whoever needs to get home.' },
  { id: 'ivo', site: 'crossing', name: 'Ivo', role: 'Ferryman', age: 31, sex: 'male', color: '#247574',
    bio: 'Can cross the river blind in fog. Has never been past the bend.' },
  { id: 'nell', site: 'mill', name: 'Nell', role: 'Miller', age: 29, sex: 'female', color: '#be8a32',
    bio: 'Cuts a notch in the mill door for every family she owes. The hinge is coming loose.' },
  { id: 'tam', site: 'mine', name: 'Tam', role: 'Smith', age: 49, sex: 'male', color: '#884537',
    bio: 'Made the floodgate key and swore he only made one.' },
  { id: 'sefa', site: 'fort', name: 'Safiye', role: 'Scribe', age: 34, sex: 'female', color: '#60548a',
    bio: 'Keeps the toll book. The guards have orders to bring her every letter and let none out.' },
  { id: 'varric', site: 'keep', name: 'Varric', role: 'King', age: 33, sex: 'male', color: '#993944',
    bio: 'Your elder brother. He ordered your exile the morning they found your father in the reeds.' },
  { id: 'oda', site: 'hill', name: 'Oda', role: 'Shepherd', age: 61, sex: 'female', color: '#617640',
    bio: 'Took in thirteen families on the night of the flood. Now she wants her barn back.' },
  { id: 'ren', site: 'marsh', name: 'Ren', role: 'Healer', age: 28, sex: 'male', color: '#3d728c',
    bio: 'Makes his rounds by boat. His patients leave a lamp in the window until he comes.' },
].map(p => ({ ...p, identity: p.id, seed: p.id }));

// Each seat has its own names. Two households can be centuries apart on the
// same day in the valley. Neither can take a title the other is still using.
// With ten names this always leaves three after the six transfers and the hero.
const earlier = [
  ['Ari', 'Ell', 'Vale', 'Reed', 'Lark', 'Flint', 'River', 'Wren', 'Ashby', 'Aster'],
  ['Scout', 'Sky', 'Briar', 'Dale', 'Wyn', 'Pip', 'Bryn', 'Lane', 'Linn', 'Sparrow'],
  ['Keir', 'West', 'Pax', 'Winter', 'Bay', 'Quill', 'Lee', 'Fern', 'Ray', 'Moss'],
  ['Rye', 'Birch', 'Clair', 'Rook', 'Laine', 'Gale', 'Bo', 'Sorrel', 'Rain', 'Blair'],
  ['Wick', 'Brook', 'Blaise', 'Willow', 'Haven', 'Hollis', 'Joss', 'Fernley', 'March', 'Penn'],
  ['Gray', 'Thorn', 'Sage', 'Blythe', 'Dusk', 'Quinn', 'Frost', 'Elm', 'Morgan', 'Drew'],
];

// Keep the order of the six households. A signed or pending nomination keeps
// its name. In particular a new candidate mustn't share Keir's workshop name.
const names = {
  River: 'Deniz', Flint: 'Harun', Vale: 'Leyla', Scout: 'Nico', Sky: 'Esra', Sparrow: 'Soren',
  Keir: 'Kieran', West: 'Elsie', Winter: 'Irene', Bay: 'Eren', Quill: 'Malik', Moss: 'Milo',
  Rye: 'Rana', Birch: 'Birgit', Rook: 'Ronan', Rain: 'Ines', Wick: 'Tariq', Haven: 'Hana',
  March: 'Marc', Thorn: 'Theo', Dusk: 'Selma', Frost: 'Faris', Elm: 'Emma',
};
const heirs = earlier.map(row => row.map(n => names[n] || n));

// Reserve both nomination lists. An older household in a party can
// still transfer its seat to a previously nominated heir.
const reserved=new Set([...earlier.flat(),...heirs.flat(),...CAST.map(p=>p.name)].map(n=>n.toLowerCase()));
export const reservedName=key=>reserved.has(key);

export function heirName(s, offset, nominated = false) {
  const list = (nominated ? earlier : heirs)[s.household];
  const recent = new Set([s.name, ...s.lineage.map(g => g.name)]);
  const start = (fnv1a(s.seed) + s.generation * 3) % list.length;
  return [...list.slice(start), ...list.slice(0, start)].filter(name => !recent.has(name))[offset];
}

export function successor(s, id) {
  const posts = successors[id];
  return posts[(fnv1a(s.seed + ':' + id) + s.generation - 2) % posts.length];
}

const styles = { female: ['braid', 'curls', 'long', 'bun', 'crop'], male: ['crop', 'long', 'curls', 'shaved', 'braid'] };

export function person(s, id) {
  const i = CAST.findIndex(p => p.id === id);
  if (i < 0) return null;
  const p = CAST[i];
  const last = s.memorial?.[id];
  if (last && s.generation > last) s = { ...s, generation: last };
  if (s.generation === 1) {
    if (id === 'varric' && s.endings.crown && s.endings.crown !== 'compact') {
      return { ...p, role: 'Brother', bio: 'Your brother returned the seal. His letters bear his own name now.' };
    }
    if (id === 'sefa' && s.decisions.testimony) {
      return { ...p, bio: 'She keeps the toll book by choice now. Anyone may read it at the gate.' };
    }
    return p;
  }
  const { name, bio } = successor(s, id);
  const identity = [s.seed, s.generation, id].join('/');
  const n = fnv1a(identity);
  const age = (p.age >= 40 ? 39 : 25) + n % 19;
  const role = id === 'varric' ? 'Steward' : p.role;
  const style = styles[p.sex][(n >>> 8) % styles[p.sex].length];
  const hair = age >= 50 && n % 2 ? 5 : (n >>> 16) % 7;
  return { ...p, name, age, role, identity, seed: identity, style, hair, bio,
    skin: (n >>> 20) % 6, beard: p.sex === 'male' && (n >>> 24) % 3 === 0 };
}

export function cast(s) {
  return CAST.map(p => ({ ...person(s, p.id) }));
}
