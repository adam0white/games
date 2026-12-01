import { tables } from '../lobby-words.js';

// The lobby and its embedded play page resolve server-supplied rating reasons from the same tables.
tables.en['tester-unlock'] = 'Unlocked with the tester button · unrated';
tables.tr['tester-unlock'] = 'Test düğmesiyle açıldı · derecesiz';

// A lobby click may open the round in this tab or its same-origin queue iframe.
// Only that navigation inherits the visible recording notice.
const key = 'haul:play-notice';
export function rememberPlayNotice(mode, visible) {
  try {
    if (visible) sessionStorage.setItem(key, JSON.stringify({ mode, time: Date.now() }));
    else sessionStorage.removeItem(key);
  } catch { /* Play remains available without recording. */ }
}
export function takePlayNotice(mode) {
  try {
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!value) return false;
    const notice = JSON.parse(value);
    const age = Date.now() - notice.time;
    return notice.mode === mode && age >= 0 && age < 30000;
  } catch { return false; }
}

// Carry only the net menu preference into the next admission in this tab.
// The detached lobby notice never attaches a recorder.
const tipKey = 'haul:pending-bot-tip';
const homeKey = 'haul:pending-home';
function rememberChange(key, from, to) {
  try {
    if (localStorage.getItem('hf-lab-recording-off') === '1' ||
        localStorage.getItem('hf-lab-events-off:crumbwar') === '1') {
      sessionStorage.removeItem(key);
      return;
    }
    const initial = sessionStorage.getItem(key) ?? from;
    if (initial === to) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, initial);
  } catch { /* Settings still work without tab storage. */ }
}
function takeChange(key, choices) {
  try {
    const from = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return choices.includes(from) ? from : null;
  } catch { return null; }
}

export const rememberBotTipChange = (from, to) => rememberChange(tipKey, from, to);
export const takeBotTipChange = () => takeChange(tipKey, ['on', 'off']);
export const rememberHomeChange = (from, to) => rememberChange(homeKey, from, to);
export const takeHomeChange = () => takeChange(homeKey, ['climb', 'doors', 'arena']);
