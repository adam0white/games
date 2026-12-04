import { ORDER } from './sites.js';

export const OPENING_KEY = 'defence:story:opening:v1';

export function shouldOpen(campaign, seen, mode = 'on', replay = false) {
  return replay || (mode === 'on' && seen !== '1' && !ORDER.some(id => campaign?.sites?.[id]?.held === true)
    // A returning player who has finished a run or met anything in the guide has started the day already.
    && !(campaign?.runs > 0) && !Object.keys(campaign?.seen ?? {}).length);
}

const card = (key, art, tone = '') => ({ key: `story_${key}`, art, tone });

export const opening = () => ['mira', 'plum', 'memory', 'vessel', 'path']
  .map((art, i) => card(`open_${i + 1}`, art));

export const before = site => ORDER.includes(site) ? [card(`before_${site}`, site)] : [];

export function after(site, won, completed = false) {
  if (!ORDER.includes(site)) return [];
  if (!won) return [card(`loss_${site}`, 'loss', 'lost')];
  const cards = [card(`after_${site}`, site, 'held')];
  if (completed) cards.push(card('ending', 'ending', 'held'));
  return cards;
}

const NOTES = ['eat', 'rush', 'mark', 'help', 'col', 'bac', 'vir', 'fun', 'cap', 'clu'];
export const fieldNote = key => NOTES.includes(key) ? `story_note_${key}` : null;
