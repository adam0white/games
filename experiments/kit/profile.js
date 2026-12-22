// The name suggestion stays local until the player signs in to their own account.
// It moves with site settings between hosts. This module never publishes it to other players.
import { write as save } from './save.js';

const KEY = 'kit:name';
function clean(name) {
  if (typeof name !== 'string') return '';
  const text = name.replace(/[\p{Cc}<>]/gu, '').normalize('NFC').trim().replace(/\s+/gu, ' ');
  return Array.from(text).slice(0, 16).join('').trimEnd();
}

// An unreadable key is different from an empty one. Adoption must leave it alone.
function stored() {
  try { return clean(localStorage.getItem(KEY)); } catch { return null; }
}

export function read() { return stored() ?? ''; }
export function write(name) { return save(KEY, clean(name)); }
export function adopt(candidates) {
  const current = stored();
  if (current !== '') return current ?? '';
  for (const candidate of candidates) {
    const name = clean(candidate);
    if (name) return save(KEY, name) ? name : '';
  }
  return '';
}
