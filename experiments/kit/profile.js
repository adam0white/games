// The name suggestion stays local until the player signs in to their own account.
// It moves with site settings between hosts. This module never publishes it to other players.
import { write as save } from './save.js';

const KEY = 'kit:name';
const LIMIT = 16;
export function normalizeName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/[\p{Cc}<>]/gu, '').normalize('NFC').trim().replace(/\s+/gu, ' ');
}
function clean(name) {
  return Array.from(normalizeName(name)).slice(0, LIMIT).join('').trimEnd();
}

// An unreadable key is different from an empty one. Adoption must leave it alone.
function stored() {
  try { return clean(localStorage.getItem(KEY)); } catch { return null; }
}

export function read() { return stored() ?? ''; }
export function write(name) { return save(KEY, clean(name)); }
// The return value includes names already there. Only the writer gets onWrite.
export function adopt(candidates, onWrite) {
  const current = stored();
  if (current !== '') return current ?? '';
  for (const candidate of candidates) {
    const name = normalizeName(candidate);
    if (!name || Array.from(name).length > LIMIT) continue;
    if (!save(KEY, name)) return '';
    onWrite?.(name);
    return name;
  }
  return '';
}
