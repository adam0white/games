// Looking back (2026-12-22): a card that reads the saved days a month at a time, with the month's flowers laid in a
// wreath, what the month was made of, and each day's three thanks with the player's own words. It reads the save
// that is already on the device and shows it; it writes nothing, sends nothing and puts nothing in the address.
// A day without thanks is not listed: the diary never shows a gap or counts one.
import { months, made, wreath } from './back.js';
import { species, ALIAS } from './sim.js';
import { flower } from './garden.js';
import { t, lang } from './words.js';

const TAU = Math.PI * 2, $ = id => document.getElementById(id);
const locale = () => (lang() === 'tr' ? 'tr-TR' : 'en-GB');
// A narrow screen's month picker has room for the short name only; the year must stay readable (a diary of 13 months has two Decembers).
const monthName = (ym, short = false) => new Date(`${ym}-15T12:00:00`).toLocaleDateString(locale(), { month: short ? 'short' : 'long', year: 'numeric' });
const dayName = day => new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric' }).replaceAll(',', '');
const said = item => item.t || (item.k === 'spark' ? t('sparkLabel') : t(ALIAS[item.k] || item.k));
const tally = (n, d) => (n === 1 ? t('countOne') : d === 1 ? t('count1', { n }) : t('count', { n, d }));

// The wreath: leaves round a ring, then one flower head for every thanks of the month, oldest first from the top.
export function drawWreath(g, days, list, cx, cy, R) {
  const heads = []; for (const day of [...list].sort()) for (const item of days[day] || []) heads.push(species(day, item.k));
  g.save(); g.translate(cx, cy);
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, r = R * (0.9 + (i % 2) * 0.12); g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5)); g.fillStyle = i % 2 ? '#4f8f58' : '#3c7a4c'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(R * 0.06, -R * 0.07, R * 0.16, -R * 0.05, R * 0.2, 0); g.bezierCurveTo(R * 0.16, R * 0.05, R * 0.06, R * 0.07, 0, 0); g.fill(); g.restore(); }
  g.strokeStyle = 'rgba(92,156,98,.5)'; g.lineWidth = Math.max(1, R * 0.02); g.beginPath(); g.arc(0, 0, R * 0.92, 0, TAU); g.stroke();
  wreath(heads.length).forEach((p, i) => flower(g, heads[i], p.x * R, p.y * R, p.size * R * 2));
  g.restore(); return heads.length;
}

// o: days() the saved days, onDay(day) show that day in the garden, onTurn() a sound for a page turn,
// onKeep(blob, name) keep or share a picture.
export function diary(o) {
  let list = [], at = 0, mark = '';
  function draw() {
    list = months(o.days()); at = Math.max(0, Math.min(list.length - 1, at)); const m = list[at];
    // Clear first: when the days are gone (cleared here or in another tab) no old row may stay on the screen.
    const sel = $('month'), host = $('dayList'); sel.textContent = ''; host.textContent = ''; $('made').textContent = ''; $('monthLine').textContent = '';
    if (!m) { const c = $('wreath'); c.getContext('2d').clearRect(0, 0, c.width, c.height); o.onEmpty?.(); return; }
     list.forEach((x, i) => { const op = document.createElement('option'); op.value = i; op.textContent = monthName(x.ym, innerWidth < 380); sel.append(op); }); sel.value = at;
    sel.setAttribute('aria-label', t('chooseMonth')); $('olderMonth').disabled = at >= list.length - 1; $('newerMonth').disabled = at <= 0;
    $('olderMonth').setAttribute('aria-label', t('olderMonth')); $('newerMonth').setAttribute('aria-label', t('newerMonth'));
    const c = $('wreath'), g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); drawWreath(g, o.days(), m.days, c.width / 2, c.height / 2, c.width * 0.36);
    c.setAttribute('aria-label', t('wreathAlt'));
    $('monthLine').textContent = tally(m.thanks, m.days.length);
    const top = $('made'); top.textContent = '';
    for (const { k, count } of made(o.days(), m.days).slice(0, 3)) { const el = document.createElement('span'); el.textContent = `${t(k)} ${count}`; top.append(el); }
    let n = 0;
    for (const day of m.days) {
      const items = o.days()[day], row = document.createElement('button'); row.type = 'button'; row.className = 'dayRow' + (day === mark ? ' mark' : ''); row.dataset.day = day;
      const date = document.createElement('b'); date.textContent = dayName(day);
      const pic = document.createElement('canvas'); pic.width = 56 * items.length; pic.height = 56; pic.style.width = 28 * items.length + 'px'; pic.setAttribute('aria-hidden', 'true');
      items.forEach((item, i) => flower(pic.getContext('2d'), species(day, item.k), 28 + i * 56, 28, 54));
      const text = document.createElement('span'); text.textContent = items.map(said).join(' · ');
      // The button's own label says only what it does. The date and the words are its description (read aloud after the
      // label), so nothing that records a pressed button's label can ever carry a typed word (kit/lab.js reads aria-label).
      date.id = `back-date-${++n}`; text.id = `back-text-${n}`; row.append(date, pic, text); row.setAttribute('aria-label', t('showDay')); row.setAttribute('aria-describedby', `${date.id} ${text.id}`);
      row.onclick = () => o.onDay(day); host.append(row);
    }
    const marked = host.querySelector('.mark'); if (marked) marked.scrollIntoView({ block: 'center' }); else $('backCard').scrollTop = 0;
  }
  const turn = n => { const to = Math.max(0, Math.min(list.length - 1, n)); if (to === at) return; at = to; mark = ''; o.onTurn(); draw(); };
  $('olderMonth').onclick = () => turn(at + 1); $('newerMonth').onclick = () => turn(at - 1); $('month').onchange = () => turn(+$('month').value);
  $('wreathKeep').onclick = async () => {
    const m = list[at]; if (!m) return;
    const c = document.createElement('canvas'); c.width = c.height = 1080; const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 1080); bg.addColorStop(0, '#06131f'); bg.addColorStop(1, '#173a2c'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1080);
    const n = drawWreath(g, o.days(), m.days, 540, 500, 360);
    g.textAlign = 'center'; g.fillStyle = 'rgba(255,248,230,.95)'; g.font = '500 44px system-ui, sans-serif'; g.fillText(monthName(m.ym), 540, 490);
    g.font = '30px system-ui, sans-serif'; g.fillStyle = 'rgba(255,248,230,.7)'; g.fillText(tally(n, m.days.length), 540, 540);
    g.font = '500 30px system-ui, sans-serif'; g.fillStyle = 'rgba(255,248,230,.8)'; g.fillText(t('nameGarden').toLocaleUpperCase(lang()), 540, 1010);
    c.toBlob(blob => blob && o.onKeep(blob, `thankful-${m.ym}.png`), 'image/png');
  };
  return {
    // Open on the month that holds `day` (or the newest month), with that day marked.
    open(day = '') { list = months(o.days()); mark = day; at = Math.max(0, list.findIndex(m => m.days.includes(day))); draw(); },
    redraw: draw, get month() { return list[at]?.ym || ''; }, get months() { return list.length; },
  };
}
