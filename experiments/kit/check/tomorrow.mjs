// The line on a daily's result card (kit/tomorrow.js), as each wired game's check.mjs asserts it:
//   await assertTomorrow(page, true);            // after a finished daily: shown, worded, linked to /today/, nothing on top
//   await assertTomorrow(page, false);           // after a normal run: not there
//   await assertTomorrow(page, true, 'tr');      // the Turkish words and ?lang=tr
// The time in it depends on the clock, so the text is matched by shape. No overlap: no other visible button or link
// crosses it, and the point at its middle is the link itself once it is scrolled into view.
import assert from 'node:assert/strict';

const SHAPE = {
  en: /^(New daily (in about \d{1,2} h|within the hour)|A new daily is out) · Today's dailies →$/,
  tr: /^(Yeni günlük (yaklaşık \d{1,2} sa sonra|bir saat içinde)|Yeni günlük çıktı) · Bugünün oyunları →$/,
};

export async function assertTomorrow(page, on, lang = 'en') {
  const links = page.locator('a.kit-tomorrow');
  if (!on) { assert.equal(await links.count(), 0, 'no line to /today/ after a run that was not the daily'); return; }
  assert.equal(await links.count(), 1, 'one line to /today/ on the daily result');
  const a = links.first();
  assert.match((await a.textContent()).trim(), SHAPE[lang], 'the line says when the next daily comes');
  assert.equal(await a.getAttribute('href'), lang === 'tr' ? '/today/?lang=tr' : '/today/');
  await a.scrollIntoViewIfNeeded();
  const r = await a.evaluate(el => {
    const box = el.getBoundingClientRect(), mid = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const hit = [...document.querySelectorAll('button, a, input, [role=button]')].filter(o => o !== el && o.offsetParent !== null && !o.contains(el)).map(o => [o, o.getBoundingClientRect()])
      .filter(([, b]) => b.width > 0 && b.height > 0 && b.left < box.right - 0.5 && b.right > box.left + 0.5 && b.top < box.bottom - 0.5 && b.bottom > box.top + 0.5)
      .map(([o]) => o.id || o.className || o.tagName);
    return { h: box.height, inView: box.top >= -0.5 && box.bottom <= innerHeight + 0.5 && box.left >= -0.5 && box.right <= innerWidth + 0.5, top: !!mid && (mid === el || el.contains(mid)), hit };
  });
  assert.ok(r.h >= 44, `the line is 44 px tall to tap (${r.h})`);
  assert.ok(r.inView, 'the line can be scrolled into view');
  assert.ok(r.top, 'nothing is drawn on top of the line');
  assert.deepEqual(r.hit, [], 'no control overlaps the line');
}
