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
