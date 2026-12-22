// A saved name or suggestion may be used in the game without becoming the
// shared name. Only commit an input event once, even if change precedes submit.
import * as profile from './profile.js';
import { agentRun } from './lab.js';

// HTML maxlength counts UTF-16 units. Drop a high surrogate stranded at the cut.
export const fitName = (value, limit) => value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '');

export function nameEdit(field, { limit, clean, save, suggest = value => value }) {
  let original, shown, pending, adopted = '', cleared = false;
  const normalized = value => profile.normalizeName(clean(value));
  function fill(saved) {
    pending = null;
    original = saved;
    // null means missing. Sling also remembers a deliberately empty string.
    const value = saved ?? (cleared ? '' : suggest(fitName(profile.read(), limit)));
    shown = field.value = value.trim() ? fitName(value, limit) : '';
  }
  field.addEventListener('input', () => {
    const value = field.value;
    const name = normalized(value);
    if (value === shown || (name && name === normalized(shown)) || (!value.trim() && !shown)) {
      // Undo intermediate keystrokes, preserving even an absent local save.
      if (pending && !pending.undo) save(original);
      pending = { value, undo: true };
      return;
    }
    const local = value.trim() ? fitName(value, limit) : '';
    pending = { value, local, name: value.length <= limit ? name : '', saved: save(local) };
  });
  function commit() {
    const edit = pending;
    pending = null;
    if (!edit || edit.value !== field.value) return;
    if (edit.undo) { field.value = shown; return; }
    const { local, name, saved } = edit;
    cleared = !local.trim();
    original = shown = field.value = local;
    if (!saved || agentRun()) return;
    if (cleared) {
      if (adopted && profile.read() === adopted) {
        // Another tab can write between the ownership check and the clear.
        if (profile.read() === adopted) profile.write('');
      }
      adopted = '';
      return;
    }
    if (name !== adopted) adopted = '';
    if (name && !profile.read()) profile.adopt([name], written => { adopted = written; });
  }
  field.addEventListener('change', commit);
  return { fill, commit };
}
