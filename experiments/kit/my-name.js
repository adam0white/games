// One name for one person across the games friends play together (owner, 2026-12-22): Paper Pitch and Know Each Other.
// The name typed last in any of them is the site's own name (kit/profile.js) and wins in the others. A player who never
// typed one, and came from a club, is offered the club's label for them ("Soft Bee"): lent to this tab, never written as
// the shared name. A game's own saved name is only read here; the game stores it as it always did.
import { read, write } from './profile.js';

const LENT = 'kit-room:label';
export function lendLabel(label) { try { sessionStorage.setItem(LENT, String(label ?? '').slice(0, 32)); } catch { /* the game picks its own */ } }
// The lent label within `max` characters: whole, or its last word (the animal).
export function lentLabel(max = 24) {
  let label = ''; try { label = sessionStorage.getItem(LENT) || ''; } catch { /* none */ }
  return label.length <= max ? label : label.split(' ').pop().slice(0, max);
}
// `own`: the name this game has stored. It stays when it is the shared name written longer (the shared one holds 16).
export function myName(own = '', max = 24) {
  const mine = String(own ?? '').trim(), shared = read();
  return (shared && !mine.startsWith(shared) ? shared : mine).slice(0, max).trim();
}
export const typedName = name => write(String(name ?? ''));
