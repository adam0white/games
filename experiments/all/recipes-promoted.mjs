// The three games that moved from Pocket to Picnic on 2026-12-23: Two Advisors, Know Each Other and Thankful Garden.
// Each loop is the game itself, played with taps on its own controls. Only the opening is set up: a saved garden, a
// season already begun, a round already answered by one player.
export const make = ({ sleep }) => {
  // The two advisors speak, a tap follows one of them, the village changes and the next question comes.
  const advisors = {
    view: { width: 390, height: 700 }, scale: 2, clip: { x: 0, y: 116, width: 390, height: 487.5 },
    query: { seed: '5' }, warm: 0, fps: 10, seconds: 6, quality: [74, 66, 58, 50, 42],
    async start(page) {
      await page.evaluate(() => localStorage.setItem('advisors:hint', '1'));
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.advisorsState?.().screen === 'menu');
      await page.click('#play');
      await page.waitForFunction(() => window.advisorsState().screen === 'play');
      await page.evaluate(() => window.advisorsPlay(['left', 'right', 'right', 'left']));
      await sleep(1600);
    },
    async step(page, my) {
      if (!my.rec) return;
      my.t0 ??= Date.now();
      if (Date.now() - my.t0 < 1300 + 2400 * (my.taps ?? 0)) return;
      const s = await this.probe(page);
      if (s.busy || !s.panels) return;
      my.taps = (my.taps ?? 0) + 1;
      const at = s.quiet ? { x: 195, y: s.panels.left.y } : s.panels[my.taps % 2 ? 'left' : 'right'];
      await page.touchscreen.tap(at.x, at.y);
    },
    probe: page => page.evaluate(() => { const { screen, acts, day, season, busy, quiet, panels } = window.advisorsState(); return { screen, acts, day, season, busy, quiet, panels }; }),
    verify: (a, b) => a.screen === 'play' && b.screen === 'play' && b.acts - a.acts >= 2,
  };

  // The second player answers and guesses, and the reveal shows who knew whom.
  const pair = {
    view: { width: 390, height: 700 }, scale: 2, clip: { x: 0, y: 70, width: 390, height: 487.5 },
    warm: 0, fps: 10, seconds: 5.5, quality: [74, 66, 58, 50, 42],
    async start(page) {
      await page.waitForFunction(() => window.pairState?.().screen === 'menu');
      await page.evaluate(() => window.pairCheck.begin(0, 3));
      await this.answer(page);
      await page.waitForFunction(() => window.pairState().screen === 'pass');
      await page.click('#ready');
      await page.waitForFunction(() => window.pairState().screen === 'ask');
      await sleep(700);
    },
    // Each player sees the cards in their own order, so a card is found by the answer on it.
    card: (page, id) => page.evaluate(id => window.pairCheck.cards().indexOf(id), id),
    // The first player: their own answer is the first card, and they guess the second for their friend.
    async answer(page) {
      await page.click('#ready');
      await page.waitForFunction(() => window.pairState().screen === 'ask');
      await sleep(400);
      this.ids = await page.evaluate(() => window.pairCheck.cards());
      await page.locator('#choices > *').nth(0).click();
      await page.locator('#guesses > *').nth(1).click();
      await page.click('#submit');
    },
    async step(page, my) {
      if (!my.rec) return;
      my.t0 ??= Date.now(); my.at ??= 0;
      const [first, second] = this.ids;
      const next = [[700, '#choices > *', second], [1400, '#guesses > *', first], [2000, '#submit']][my.at];
      if (!next || Date.now() - my.t0 < next[0]) return;
      my.at++;
      await page.locator(next[1]).nth(next[2] ? await this.card(page, next[2]) : 0).click();
    },
    probe: page => page.evaluate(() => { const { screen, i, phase } = window.pairState(); return { screen, i, phase, verdict: document.querySelector('#verdict').textContent }; }),
    verify: (a, b) => a.screen === 'ask' && b.screen === 'reveal' && /both/i.test(b.verdict),
  };

  // A garden of some weeks. Three thanks are given and three flowers open.
  const thankful = {
    view: { width: 390, height: 844 }, scale: 2, clip: { x: 0, y: 40, width: 390, height: 487.5 }, warm: 0, fps: 8, seconds: 5.6, quality: [66, 58, 50, 42, 34], loopWidths: [480, 384],
    async start(page) {
      await page.evaluate(async () => {
        const { demo, localDay } = await import('/small/thankful/sim.js');
        localStorage.setItem('thankful:v1', JSON.stringify({ ...demo(localDay(), 24), look: 'garden', sound: false }));
      });
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.__thankful?.lights.length > 0);
      await sleep(1200);
    },
    async step(page, my) {
      if (!my.rec) return;
      my.t0 ??= Date.now(); my.given ??= 0;
      if (my.given >= 3 || Date.now() - my.t0 < 400 + 1500 * my.given) return;
      await page.locator('#tray button').nth([4, 9, 3][my.given++]).click();
    },
    probe: page => page.evaluate(() => { const g = window.__thankful; return { look: g.look, today: g.state.days[g.today]?.length ?? 0, days: Object.keys(g.state.days).length }; }),
    verify: (a, b) => a.look === 'garden' && a.today === 0 && b.today === 3,
  };
  return { advisors, pair, thankful };
};
