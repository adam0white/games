// One private page can travel with the keys. The kitchen keeps no price book.
import { SITES } from './people.js';
import { option } from './scenes.js';

export const words = '“Mum got home after dark. That cut meant they’d save our place.”';
const figures = r => 'Day ' + r.day + ' · ' + SITES[r.site] + ' · 7 barley for the ' +
  (r.kind === 'stall' ? 'stall.' : 'road kitchens.');
const note = r => r.note === 'words' ? words : figures(r);
const paper = s => ['door', s.seed, s.household, s.generation, s.notch.practice.day].join('.');

export function reviewNote(s, blocked) {
  const r = s.notch;
  if (blocked || !r?.practice || r.generation !== s.generation) return { line: '', choices: [] };
  if (r.note) return { line: ' For ' + s.heir.name + ' · ' + note(r), choices: [] };
  const leave = (key, label, detail) => option(key, label, detail, 'You fold the page around the key.', {
    xp: 0, record: false, paper: paper(s), apply: a => { a.notch.note = key; },
  });
  return { line: ' You remember the mill. What should ' + s.heir.name + ' know? Leave one note or sign without one.',
    choices: [
      leave('words', 'Leave the child’s words', words),
      leave('figures', 'Leave the signed count', figures(r)),
    ] };
}

// A dated local price belongs to the reader. Neither page copies it to the next player character.
export function passNote(s) {
  const r = s.notch;
  if (r?.practice && r.generation === s.generation) delete r.practice.price;
}

export function fromHome(s) {
  const r = s.notch;
  return r?.note && s.generation === r.generation + 1;
}

export function atHill(s, c) {
  const r = s.notch;
  if (!fromHome(s) || c.doorFree === undefined || c.record || c.deceased.includes('oda') || s.memorial?.oda) return [];
  const late = r.note === 'words';
  const lock = c.doorFree ? '' : 'Keep what you promised for work or trade.';
  return [option(late ? 'lateBread' : 'tallyDoor', late ? 'Keep ten seats till dark' : 'Mark forty turns on a board',
    late ? 'The child’s note · Serve thirty now. Share your flatbread with ten after work.' :
      'The signed count · Mark each place. Ten workers can come back after their shift.',
    late ? 'A child lifts the cloth. Steam slips out. “Mum, yours is still warm.”' :
      'Ten marks still show at dusk. The cook runs a thumb along them and puts the pot back on.', {
      cost: late ? { bread: 2 } : { wood: 1 }, xp: 0, disabled: lock, paper: paper(s) + '.' + r.note,
      apply: a => { a.notch.used = true; },
    })];
}

export function familyPage(s) {
  const r = s.notch;
  if (!r.note) return r.practice ? 'The drawing stayed in the chest. No note went with the key.' : figures(r);
  return note(r) + (r.used ? r.note === 'words' ? ' Ten ate after dark on the hill.' :
    ' The cook saved ten places on the board.' : '');
}
