// Portal copies ship the kit without all/site.js. mark.test.mjs checks the full name against SITE_NAME.
export const markVariant = value => /^[1-4]$/.test(String(value)) ? Number(value) : 1;

export function tabVariant(search = location.search) {
  return markVariant(new URLSearchParams(search).get('mark'));
}

// The name is the same in every language (owner, 2026-12-22: "don't translate to other languages, use as is across").
// Look 1 is the room header's title made small (the owner's pick that day): gold name, raised ember, "party" in mint, a mint rule.
export function markWords(lang, variant) {
  if (variant === 2) return /^tr\b/i.test(lang) ? 'bir pocket picnic oyunu' : 'a pocket picnic game';
  return variant === 3 ? 'pocket picnic' : 'pocket picnic party';
}

// Gold reaches 4.5:1 on backgrounds with relative luminance below .081.
// A translucent card can sit over a bright canvas. Use the plum backing when in doubt.
export function needsPlum(color) {
  const match = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(color);
  if (!match || Number(match[4] ?? 1) < 1) return true;
  const [r, g, b] = match.slice(1, 4).map(n => {
    const c = n / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b > .081;
}

function backing(card) {
  for (let el = card; el; el = el.parentElement) {
    const { backgroundColor, backgroundImage } = getComputedStyle(el);
    if (backgroundImage !== 'none') return true;
    if (backgroundColor !== 'rgba(0, 0, 0, 0)') return needsPlum(backgroundColor);
  }
  return true;
}

function fits(card, mark, avoid) {
  const box = mark.getBoundingClientRect();
  if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) return false;
  if (avoid) {
    const a = card.getBoundingClientRect(), b = avoid.getBoundingClientRect();
    if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) return false;
  }
  // A footer may grow freely inside a card whose outer screen scrolls (Pour).
  for (let el = card; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) return false;
    if (getComputedStyle(el).position === 'fixed' || el.matches('dialog')) break;
  }
  return true;
}

// Look up mounted marks on resize and language changes. Dialogs are discarded on close.
const updates = new WeakMap();
let watching = false;
function refresh() {
  for (const mark of document.querySelectorAll('.kit-mark')) updates.get(mark)?.();
}

// Pass a card, a selector, or the existing link itself (for a row inside a story game's menu).
export function siteMark(where, { lang, variant, avoid } = {}) {
  const target = typeof where === 'string' ? document.querySelector(where) : where;
  if (!target?.getClientRects) return null;
  const link = target.matches('a') ? target : target.querySelector(':scope > .kit-home');
  const card = link?.parentElement ?? target;
  if (!card) return null;
  const existing = card.querySelector(':scope > .kit-mark');
  if (existing) return existing;
  const look = variant == null ? tabVariant() : markVariant(variant), rule = look === 3;
  const mark = document.createElement('span'), dot = document.createElement('span');
  mark.className = 'kit-mark';
  dot.setAttribute('aria-hidden', 'true');
  Object.assign(mark.style, {
    display: 'none', width: 'max-content', flex: 'none', gridColumn: '1 / -1',
    flexDirection: rule ? 'column' : 'row', alignItems: 'center', gap: rule ? '2px' : '6px',
    margin: '3px auto', borderRadius: '12px', pointerEvents: 'none', whiteSpace: 'nowrap',
    font: `italic 400 ${look === 2 ? 14 : 17}px/1.2 Georgia, "Times New Roman", serif`,
    color: '#ffb347', textTransform: 'none', letterSpacing: 'normal', textShadow: 'none',
  });
  Object.assign(dot.style, {
    width: '7px', height: '7px', borderRadius: '50%',
    background: 'radial-gradient(circle, #fff6d8 0 30%, #ffb347 60%, #ffb34700 100%)',
    boxShadow: '0 0 8px #ffb347aa',
  });
  if (look === 4) mark.style.boxShadow = 'inset 0 0 0 1px #9ad1c4';

  function update() {
    // Paper Pitch replaces its links on a language switch.
    const back = card.querySelector(':scope > .kit-home');
    if (back && back.nextElementSibling !== mark) back.after(mark);
    const language = (typeof lang === 'function' ? lang() : lang) || document.documentElement.lang || 'en';
    if (mark.lang !== language) {
      mark.lang = language;
      const name = markWords(language, look);
      if (rule) {
        const line = document.createElement('span');
        line.setAttribute('aria-hidden', 'true');
        Object.assign(line.style, { width: '24px', height: '2px', borderRadius: '2px', background: '#9ad1c4' });
        mark.replaceChildren(dot, line, name);
      } else if (name.endsWith(' party')) {
        const tail = document.createElement('span'); tail.textContent = 'party';
        if (look === 1) { tail.style.color = '#9ad1c4'; dot.style.alignSelf = 'flex-start'; dot.style.margin = '3px -3px 0'; }
        mark.replaceChildren(name.slice(0, -5), dot, tail);
      }
      else mark.replaceChildren(dot, name);
    }
    if (!card.getClientRects().length) return;
    const plum = look === 4 || backing(card);
    mark.style.backgroundColor = plum ? '#1b1630' : 'transparent';
    mark.style.padding = look === 4 ? '3px 12px' : plum ? '1px 9px' : '0';
    if (look === 1) { mark.style.paddingBottom = plum ? '4px' : '3px'; mark.style.backgroundImage = 'linear-gradient(90deg, #9ad1c400, #9ad1c4 18%, #9ad1c4 82%, #9ad1c400)'; mark.style.backgroundSize = plum ? 'calc(100% - 18px) 2px' : '100% 2px'; mark.style.backgroundPosition = 'center calc(100% - 1px)'; mark.style.backgroundRepeat = 'no-repeat'; mark.style.backgroundColor = plum ? '#1b1630' : 'transparent'; }
    // In a horizontal row, flex can wrap or clip a button label without overflowing the card.
    const row = getComputedStyle(card);
    const controls = [];
    if (row.display.includes('flex') && row.flexDirection.startsWith('row')) {
      mark.style.display = 'none';
      for (const el of card.querySelectorAll(':scope > :is(button, a)')) {
        controls.push({ el, min: Math.min(44, el.offsetWidth), height: el.offsetHeight });
      }
    }
    mark.style.display = 'flex';
    if (!fits(card, mark, avoid) || controls.some(({ el, min, height }) =>
      el.offsetWidth < min || el.offsetHeight > height || el.scrollWidth > el.clientWidth)) mark.style.display = 'none';
  }

  if (link) link.after(mark);
  else card.append(mark);
  updates.set(mark, update);
  if (!watching) {
    watching = true;
    addEventListener('resize', refresh);
    new MutationObserver(refresh).observe(document.documentElement, { attributeFilter: ['lang'] });
  }
  // Result cards usually start hidden. Measure again when shown or filled in.
  // A timer, not an animation frame: games own the frame loop, and Glance's tests replace requestAnimationFrame.
  let frame;
  function schedule() {
    if (!frame) frame = setTimeout(() => { frame = null; update(); }, 60);
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(card);
  if (avoid) resize.observe(avoid, { box: 'border-box' });
  new MutationObserver(schedule).observe(card, { childList: true, subtree: true, attributeFilter: ['hidden', 'open'] });
  update();
  return mark;
}
