// Personal work only. The two inventory objects may be sold before the
// transfer. The household keeps the story, never a claim on either item.
import { balance } from './coat.js';
import { option } from './scenes.js';

const work = {
  axe: ['The hewing axe', 'The paper pattern for your axe handle.',
    'You lay your hand on the outline. Your thumb falls short of the mark. Beside it someone has written, “Cut it to fit your own hand.”'],
  cloak: ['The storm cloak', 'A drawing of the fastening you sewed.',
    'A scrap of cloth falls out of the book. You tuck one hand behind your back and try the loop. The fastening slips shut on the first try.'],
  bell: ['The survey bell', 'A sketch of the climb to Needle Gate.',
    'The drawing ends halfway up the stair. You turn the page sideways. The last few steps run up the margin, all the way to the bell.'],
  wool: ['The last roll of wool', 'The mark that settled the loan.',
    'Two strokes of ink, one for each roll. Someone tested the nib on the other side. For a moment you thought there was a third.'],
};

const favours = {
  mara: ['The return load', 'The return journey fills one line of the ledger. Someone saved the space below it for a drawing of the horse.'],
  ivo: ['The safe channel', 'The channel runs right across the fold. You smooth it with the side of your hand and the two banks meet.'],
  nell: ['The dry shelf', 'You shake flour out of the fold. A little drawing shows where to find a bag if you come in late.'],
  tam: ['The old hinge', 'Two holes in the sketch line up when you close the book. You open and shut it twice to be sure.'],
  sefa: ['The missing road', 'A fine green line runs past the last house. You turn the sheet over. The road goes on.'],
  varric: ['The high beacon', 'A pinhole marks the beacon. You hold it up to the fire and the hill lights up.'],
  oda: ['Shelter for the flock', 'You count the sheep in the drawing. One has slipped out of sight behind the shelter. Only the tip of its nose shows.'],
  ren: ['The relief watch', 'Two hands filled in the rota. In the space for a third someone has drawn a bed.'],
};

// Called by the lived traveller host after an accepted action. These
// marks expire with this holder's decisions. Advice alone grants no mark.
export function rememberWork(p, a) {
  const d = p.story.decisions;
  if (a.kind === 'craft' && a.id === 'axe') d.hewed = true;
  if (a.kind === 'craft' && a.id === 'stormCape') d.sewed = true;
  if (a.kind === 'survey' && a.id === 'bell') d.rang = true;
}

function paid(s, generation) {
  const loan = s.coat?.loan;
  return loan && !balance(s.coat) && loan.paid.at(-1)?.generation === generation;
}

function earned(s) {
  const keys = Object.keys(favours).filter(id => s.ties[id]?.help);
  if (s.decisions.hewed) keys.push('axe');
  if (s.decisions.sewed) keys.push('cloak');
  if (s.decisions.rang) keys.push('bell');
  if (paid(s, s.generation)) keys.push('wool');
  return keys;
}

const title = key => (work[key] || favours[key])[0];
// A sketch at home needs no living witness. It names neither a private
// correspondent nor anyone who gave evidence under seal.
export function reading(key, author) {
  return key ? ' ' + author + ' left you a page, “' + title(key) + '”. ' + (work[key]?.[2] || favours[key][1]) : '';
}

export function reviewWork(s, c, blocked) {
  const keys = c.lived === 1 ? earned(s) : [];
  if (!keys.length) return { line: '', choices: [] };
  const { name, keepsake } = s.heir;
  const line = (keepsake ? ' For ' + name + ' · ' + title(keepsake) + '. You can still change it.' :
    ' Which work should ' + name + ' remember? Leave one page or sign without one.') + ' No cost. You keep all your goods.';
  const choices = keys.filter(key => key !== keepsake).map(key => option('leave-' + key,
    (keepsake ? 'Choose instead · ' : 'Leave · ') + title(key), work[key]?.[1] || 'Your drawing of a favour for a neighbour.',
    'You put the page beside the key.', {
      disabled: blocked, record: false, apply: a => { a.heir.keepsake = key; },
    }));
  if (keepsake) choices.unshift(option('unpinPage', 'Take the page back', 'Sign without it or choose another.',
    'You put the page back in the drawer.', { record: false, apply: a => { delete a.heir.keepsake; } }));
  return { line, choices };
}

export function readWork(s) {
  const g = s.lineage[0];
  return g?.keepsake ? [option('rereadPage', 'Reread “' + title(g.keepsake) + '”',
    'A page from ' + g.name + '.', reading(g.keepsake, g.name).trim(), { record: false })] : [];
}

export function validWork(s, holder) {
  const d = s.decisions, draft = s.heir?.keepsake;
  const old = s.lineage.filter(g => g.keepsake !== undefined);
  if (!old.length && [d.hewed, d.sewed, d.rang, draft].every(x => x === undefined)) return true;
  if (holder && !holder.training || [d.hewed, d.sewed, d.rang].some(x => x !== undefined && x !== true)) return false;
  if (draft !== undefined && !(s.handover && earned(s).includes(draft))) return false;
  const count = key => old.filter(g => g.keepsake === key).length;
  const axe = count('axe') + (d.hewed ? 1 : 0), cloak = count('cloak') + (d.sewed ? 1 : 0);
  const bell = count('bell') + (d.rang ? 1 : 0);
  if (bell > 1 || holder && (axe > (holder.practice?.axe || 0) || cloak > (holder.practice?.stormCape || 0) ||
      axe + cloak > (holder.stats?.craft || 0) || cloak && !holder.patterns?.tailor ||
      bell && !holder.artifacts?.includes('almanac'))) return false;
  return old.every(({ keepsake: k, generation }) => typeof k === 'string' &&
    (k === 'wool' ? paid(s, generation) : Object.hasOwn(work, k) || Object.hasOwn(favours, k)));
}
