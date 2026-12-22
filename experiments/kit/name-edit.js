// A game may show the same player's name in several fields. Keep suggestions
// out of its save (and any automatic reconnect) until a visible form accepts one.
import * as profile from './profile.js';
import { agentRun } from './lab.js';

// HTML maxlength counts UTF-16 units. Drop a high surrogate stranded at the cut.
export const fitName = (value, limit) => value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '');

export function nameEdit(fields, { limit, clean, save }) {
  // Matching text on load does not establish which game adopted it.
  let pending = null, adopted = '';
  let prefill = null, cleared = false;
  const normalized = value => profile.normalizeName(clean(value));
  const suggestion = () => clean(fitName(profile.read(), limit), true);
  function fill(field, saved, fallback = '') {
    field.value = saved || (cleared ? '' : suggestion() || fallback);
    prefill = !saved && field.value ? { field, name: normalized(field.value) } : null;
  }
  function commit(field) {
    // A button can commit before change (Enter). Neither a second event nor an
    // untouched suggestion, saved name or generated default is a new edit.
    if (pending?.field !== field) return;
    const { value, name, saved } = pending;
    pending = prefill = null;
    if (!saved || value !== field.value || agentRun()) return;
    if (!value) {
      if (adopted && profile.read() === adopted) profile.write('');
      adopted = '';
      return;
    }
    // Clearing a later local choice must leave the old shared name alone.
    if (name !== adopted) adopted = '';
    if (name && !profile.read()) profile.adopt([name], written => {
      if (written === name) adopted = written;
    });
  }
  for (const field of fields) {
    field.addEventListener('input', () => {
      const value = field.value;
      const name = normalized(value);
      cleared = !value.trim();
      if (prefill?.field === field && name === prefill.name) {
        // Undo any intermediate keystrokes without saving the suggestion itself.
        if (pending?.field === field) save('');
        pending = null;
        return;
      }
      pending = { field, value, name: value.length <= limit ? name : '', saved: save(fitName(value, limit)) };
    });
    field.addEventListener('change', () => commit(field));
  }
  return { commit, fill, suggestion };
}
