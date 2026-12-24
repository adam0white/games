// One name for one person across the games friends play together (owner, 2026-12-22): Paper Pitch, Know Each Other, Lantern Race.
// The name typed last in any of them is the site's own name (kit/profile.js) and wins in the others. A name that only Seed
// Sling's public board put there does not replace a name a game already has; it fills an empty one. A player who never typed
// a name, and came from a club, is offered the club's label for them ("Soft Bee"): lent to this tab, never written as the
// shared name. A game's own saved name is only read here; the game stores it as it always did.
import { read, write } from './profile.js';

const LENT = 'kit-room:label';
export function lendLabel(label) { try { sessionStorage.setItem(LENT, String(label ?? '').slice(0, 32)); } catch { /* the game picks its own */ } }
// The lent label within `max` characters: whole, or its last word (the animal).
export function lentLabel(max = 24) {
  let label = ''; try { label = sessionStorage.getItem(LENT) || ''; } catch { /* none */ }
  return label.length <= max ? label : label.split(' ').pop().slice(0, max);
}
// What was typed, in full (the shared name holds 16 characters). It counts only while the shared name is still that name.
// On this device only: the `kit-room:` keys are not part of an account's saves.
const TYPED = 'kit-room:typed-name';
function lastTyped() {
  let full = ''; try { full = localStorage.getItem(TYPED) || ''; } catch { /* none */ }
  return full && read() === tidy(full, 16) ? full : '';
}
const tidy = (name, max) => Array.from(String(name ?? '').replace(/[\p{Cc}<>]/gu, '').normalize('NFC').trim().replace(/\s+/gu, ' ')).slice(0, max).join('').trimEnd();
// `max` counts as an input's maxlength does; half an emoji at the cut goes.
const cut = (name, max) => name.slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trim();
// `own`: the name this game has stored.
export const myName = (own = '', max = 24) => cut(lastTyped() || String(own ?? '').trim() || read(), max);
// `before`: what the box held when the player began, `max` its length limit. Emptying a box that held the shared name, or as
// much of it as fits there, forgets it, as Seed Sling does.
export function typedName(name, before = '', max = 24) {
  const full = tidy(name, 24), was = String(before ?? '').trim();
  const forget = !full && was && [lastTyped(), read()].some(n => n && cut(n, max) === was);
  if (!full && !forget) return;
  if (write(full)) try { full ? localStorage.setItem(TYPED, full) : localStorage.removeItem(TYPED); } catch { /* the games keep their own */ }
}
// A name box: the name goes to the other games when the player has finished with it (it loses focus, or Enter), not on
// every key. Call it before the page adds its own Enter handler, which may hide the box.
export function nameBox(input) {
  let before = '', edited = false;
  const done = () => { if (!edited) return; edited = false; typedName(input.value, before, input.maxLength > 0 ? input.maxLength : 24); before = input.value; };
  input.addEventListener('focus', () => { before = input.value; edited = false; });
  input.addEventListener('input', () => { edited = true; });
  input.addEventListener('change', done);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
}
