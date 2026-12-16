import { textOf } from './i18n.js';

const WORDS = {
  en: { title: 'Firefly jar', hint: 'Release fireflies one at a time and see what they draw.', release: 'Release a firefly', sky: 'Fireflies in the sky: {n}', reveal: 'A teapot in the sky', again: 'Refill the jar', close: 'Close' },
  tr: { title: 'Ateş böceği kavanozu', hint: 'Ateş böceklerini tek tek sal ve ne çizdiklerine bak.', release: 'Bir ateş böceği sal', sky: 'Gökyüzündeki ateş böcekleri: {n}', reveal: 'Gökyüzünde bir çaydanlık', again: 'Kavanozu doldur', close: 'Kapat' },
};

const POINTS = [[17, 32], [25, 51], [35, 63], [41, 76], [64, 76], [76, 67], [84, 50], [74, 40], [61, 35], [48, 26]];
const CSS = `
dialog {
  box-sizing: border-box;
  width: min(360px, calc(100vw - 32px));
  max-height: calc(100dvh - 32px);
  padding: 18px;
  border: 1px solid #c9a66b;
  border-radius: 22px;
  color: #fff0cf;
  background: #101827;
  font: 16px/1.4 system-ui, sans-serif;
  color-scheme: dark;
}
dialog::backdrop { background: #080d18cc; }
h2 { margin: 0 0 12px; font: 26px/1.1 Georgia, serif; }
.scene {
  position: relative;
  overflow: hidden;
  height: min(180px, 38dvh);
  border-radius: 14px;
  background:
    radial-gradient(circle at 88% 19%, #fff0cf 0 5px, transparent 6px),
    radial-gradient(ellipse at 20% 103%, #283c44 34%, transparent 35%),
    radial-gradient(ellipse at 78% 110%, #25363f 42%, transparent 43%),
    linear-gradient(#0b1527, #22324a);
}
.scene.signed::before {
  content: '';
  position: absolute;
  inset: 0;
  background: #ebbb6442;
  clip-path: polygon(17% 32%, 25% 36%, 34% 54%, 36% 43%, 42% 35%, 48% 26%, 52% 35%,
    61% 35%, 66% 42%, 74% 40%, 84% 43%, 84% 53%, 76% 67%, 70% 67%, 70% 62%, 76% 59%,
    80% 50%, 74% 46%, 68% 49%, 70% 65%, 64% 76%, 41% 76%, 35% 64%, 25% 51%);
}
.fly {
  position: absolute;
  top: var(--y);
  left: var(--x);
  width: 6px;
  height: 6px;
  translate: -50% -50%;
  border-radius: 50%;
  background: #fff4bd;
  box-shadow: 0 0 7px 3px #ffc35baf, 0 0 24px 5px #ffc35b50;
}
@media (prefers-reduced-motion: no-preference) {
  .fly { animation: fly 550ms ease-out both; }
  @keyframes fly { from { transform: translate(-8px, 40px); opacity: 0; } 65% { transform: translate(4px, -4px); } }
}
p { min-height: 1.4em; margin: 8px 0; color: #ffda94; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
button {
  min-height: 44px;
  min-width: 44px;
  padding: 0 14px;
  border: 1px solid #c9a66b;
  border-radius: 10px;
  background: #ffd991;
  color: #181b24;
  font: inherit;
  cursor: pointer;
}
button + button { background: transparent; color: inherit; }
button:focus-visible { outline: 2px solid white; outline-offset: 2px; }
`;

let active = null;

// Open from Party. Each jar is made for this visit and removed on close.
export function fireflies(lang, doc = document, opener = doc.activeElement) {
  if (active) return;
  const t = key => textOf(WORDS, lang, key);
  const el = tag => doc.createElement(tag);
  const host = el('div'), root = host.attachShadow({ mode: 'open' });
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
  } catch {
    const style = el('style'); style.textContent = CSS; root.append(style);
  }
  const dialog = el('dialog'), title = el('h2'), scene = el('div'), caption = el('p'), actions = el('div');
  const release = el('button'), close = el('button');
  title.textContent = t('title'); dialog.setAttribute('aria-label', title.textContent);
  scene.className = 'scene'; scene.setAttribute('aria-hidden', 'true');
  caption.id = 'firefly-caption'; dialog.setAttribute('aria-describedby', caption.id);
  caption.setAttribute('role', 'status');
  actions.className = 'actions';
  release.type = close.type = 'button'; release.autofocus = true;
  close.textContent = t('close');
  let next = 0;
  const empty = () => {
    next = 0; scene.replaceChildren(); scene.className = 'scene';
    caption.textContent = t('hint'); release.textContent = t('release');
  };
  empty();
  release.addEventListener('click', () => {
    if (next === POINTS.length) { empty(); return; }
    const [x, y] = POINTS[next++], fly = el('span');
    fly.className = 'fly'; fly.style.setProperty('--x', `${x}%`); fly.style.setProperty('--y', `${y}%`);
    scene.append(fly);
    if (next === POINTS.length) {
      scene.className = 'scene signed'; caption.textContent = t('reveal'); release.textContent = t('again');
    } else caption.textContent = t('sky').replace('{n}', next);
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    active = null;
    host.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }, { once: true });
  actions.append(release, close); dialog.append(title, scene, caption, actions);
  root.append(dialog); doc.body.append(host);
  dialog.showModal(); active = dialog;
}
