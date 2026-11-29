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
export function rememberBotTipChange(from, to) {
  try {
    if (localStorage.getItem('hf-lab-recording-off') === '1' ||
        localStorage.getItem('hf-lab-events-off:crumbwar') === '1') {
      sessionStorage.removeItem(tipKey);
      return;
    }
    const initial = sessionStorage.getItem(tipKey) ?? from;
    if (initial === to) sessionStorage.removeItem(tipKey);
    else sessionStorage.setItem(tipKey, initial);
  } catch { /* Settings still work without tab storage. */ }
}
export function takeBotTipChange() {
  try {
    const from = sessionStorage.getItem(tipKey);
    sessionStorage.removeItem(tipKey);
    return ['on', 'off'].includes(from) ? from : null;
  } catch { return null; }
}
