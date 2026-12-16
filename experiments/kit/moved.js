// The "we moved" notice (bead lab-ad73). src/worker.mjs adds this script to every page on play.adamwhite.work
// before the handoff starts (worker-settings.mjs handoffFrom), except frozen pages (noticeSkip). It never runs on
// pocketpicnic.party. One short line in English or Turkish, a button that carries this browser's saves to the new
// address and lands on the same page with the same query (kit/move-page.js), and Hide, which is remembered.
// Not inside a run: it shows only while the page is fresh and leaves at the player's first press anywhere else on the
// page, so a run never starts under it. No game code is touched.
import { alreadyMoved, collectSite, OLD, SENT } from './move.js';
const HIDDEN = 'kit:moved-notice:hidden';

export async function showMovedNotice(doc = document) {
  if (doc.defaultView?.location.origin !== OLD) return null;
  const store = (() => { try { return doc.defaultView.localStorage; } catch { return null; } })();
  if (store?.getItem(HIDDEN) === '1') return null;
  if (store && store.getItem(SENT) !== null) {
    // A visit after the move needs a notice only when there is something new to carry.
    // Don't add it over a game the player started while IndexedDB was read.
    const controller = new AbortController();
    const acted = () => controller.abort();
    const options = { capture: true, signal: controller.signal };
    doc.addEventListener('pointerdown', acted, options);
    doc.addEventListener('keydown', acted, options);
    let moved = false;
    try { moved = await alreadyMoved(await collectSite(store), store); } catch { /* the move page can try again */ }
    const pressed = controller.signal.aborted;
    controller.abort();
    if (moved || pressed) return null;
  }
  let tr = false; try { tr = (store?.getItem('kit:lang') ?? navigator.language ?? '').toLowerCase().startsWith('tr'); } catch { /* English */ }
  const T = tr
    ? { text: 'Site artık pocketpicnic.party adresinde.', go: 'Kayıtlarımla oraya git', hide: 'Gizle', label: 'Adres değişti' }
    : { text: 'This site now lives at pocketpicnic.party.', go: 'Take my saves there', hide: 'Hide', label: 'New address' };
  const box = doc.createElement('aside');
  box.className = 'kit-moved-notice';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', T.label);
  Object.assign(box.style, { position: 'fixed', left: '8px', right: '8px', bottom: 'max(8px, env(safe-area-inset-bottom))', zIndex: '2147483000', boxSizing: 'border-box', margin: '0 auto', maxWidth: '520px', padding: '10px 12px', borderRadius: '10px', background: '#2b2824', color: '#f6f1e7', font: '15px/1.4 system-ui, sans-serif', display: 'flex', flexWrap: 'wrap', gap: '8px 10px', alignItems: 'center', boxShadow: '0 4px 18px rgba(0,0,0,.35)' });
  const text = doc.createElement('p');
  text.textContent = T.text;
  Object.assign(text.style, { margin: '0', flex: '1 1 200px' });
  const button = (label, primary, onClick) => {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label;
    Object.assign(b.style, { font: 'inherit', minHeight: '44px', padding: '8px 12px', borderRadius: '8px', border: '1px solid #f6f1e7', cursor: 'pointer', background: primary ? '#f6f1e7' : 'transparent', color: primary ? '#2b2824' : 'inherit' });
    b.addEventListener('click', onClick);
    return b;
  };
  const { location } = doc.defaultView;
  const remove = () => { box.remove(); doc.removeEventListener('pointerdown', away, true); doc.removeEventListener('keydown', away, true); };
  const away = event => { if (!box.contains(event.target)) remove(); };
  box.append(text,
    button(T.go, true, () => location.assign(`/move/#to=${encodeURIComponent(location.pathname + location.search + location.hash)}`)),
    button(T.hide, false, () => { try { store?.setItem(HIDDEN, '1'); } catch { /* hidden for this page */ } remove(); }));
  doc.addEventListener('pointerdown', away, true);
  doc.addEventListener('keydown', away, true);
  doc.body.append(box);
  return box;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => showMovedNotice(), { once: true });
  else showMovedNotice();
}
