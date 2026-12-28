// Run with the Party phone check. All tester responses are local fixtures.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { catalogue } from '../../party/notes/catalogue.js';

export async function checkNotes(page, base) {
  const privateTraffic = [];
  const record = req => {
    const { pathname } = new URL(req.url());
    if (pathname.startsWith('/notes/')) privateTraffic.push(pathname);
  };
  await page.goto(base + '/party/?lang=en');
  await page.evaluate(() => localStorage.removeItem('notes.k'));
  page.on('request', record);
  try {
    await page.locator('#notes').click();
    await page.waitForURL(u => u.pathname === '/party/notes/');
    const links = page.locator('a.game');
    await links.first().waitFor();
    const names = Object.values(catalogue()).flat();
    assert.deepEqual(await links.evaluateAll(as => as.map(a => a.pathname)), names.map(g => g.href));
    assert.equal(await page.locator('nav [aria-current]').innerText(), 'Experiments');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.locator('#lang').click();
    assert.equal(await page.locator('nav [aria-current]').innerText(), 'Deneyler');
    assert.equal(await links.evaluateAll(as => as.every(a => new URL(a.href).searchParams.get('lang') === 'tr')), true);
    assert.equal(await page.evaluate(() => localStorage.getItem('notes.k')), null);
    assert.deepEqual(privateTraffic, [], 'the public page never checks or loads the private thread');
  } finally {
    page.off('request', record);
  }

  const serve = async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/notes/api/thread') return route.fulfill({ json: { lang: 'tr', messages: [] } });
    const name = path.slice('/notes/'.length) || 'index.html';
    if (!['index.html', 'app.css', 'app.js'].includes(name)) return route.abort();
    const file = new URL('../../../workers/feedback/public/notes/' + name, import.meta.url);
    return route.fulfill({ path: fileURLToPath(file) });
  };
  await page.route(base + '/notes/**', serve);
  try {
    await page.locator('nav a[href^="/notes/"]').click();
    await page.locator('#composer').waitFor();
    assert.equal(await page.locator('#tester').innerText(), 'Testçi notları');
    assert.equal(await page.locator('#experiments').getAttribute('href'), '/party/notes/?lang=tr');
    assert.equal(await page.locator('#games-list a[href="/lab/"]').count(), 0);
    await page.fill('#text', 'A local draft');
    const [tab] = await Promise.all([page.waitForEvent('popup'), page.locator('#experiments').click()]);
    try {
      await tab.locator('#experiments a.game').first().waitFor();
      assert.equal(await tab.locator('nav [aria-current]').innerText(), 'Deneyler');
    } finally {
      await tab.close();
    }
    assert.equal(await page.locator('#text').inputValue(), 'A local draft');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  } finally {
    await page.unroute(base + '/notes/**', serve);
  }
}
