import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { VOTE_NOTE } from '../../src/sim/building-copy.ts';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../../src/sim/hf-game.ts';
import { nativeNotebook } from '../../src/ui/native-notebook.ts';

const url = process.env.STAIRWELL_TEST_URL ?? 'http://127.0.0.1:5179/stairwell/';
const browser = await chromium.launch({ headless: true });

async function fullyReachable(locator, label, scroll = true) {
  await locator.waitFor();
  const geometry = await locator.evaluate((element, scroll) => {
    if (scroll) element.scrollIntoView({ block: 'nearest' });
    const rect = element.getBoundingClientRect();
    const bar = document.querySelector('#app .action-bar');
    const notice = document.querySelector('#telemetry-footer');
    const boundaries = [innerHeight];
    if (bar?.clientHeight && !bar.contains(element)) boundaries.push(bar.getBoundingClientRect().top);
    if (notice?.clientHeight) boundaries.push(notice.getBoundingClientRect().top);
    const x = rect.left + rect.width / 2;
    const reaches = (y) => element.contains(document.elementFromPoint(x, y));
    return {
      top: rect.top,
      bottom: rect.bottom,
      footerTop: Math.min(...boundaries),
      receivesTap: reaches(rect.top + 2) && reaches(rect.bottom - 2),
      footerAtBottom:
        !bar?.clientHeight ||
        Math.abs(
          bar.getBoundingClientRect().bottom - document.querySelector('#app').getBoundingClientRect().bottom,
        ) <= 1,
    };
  }, scroll);
  assert.ok(
    geometry.top >= -1 &&
      geometry.bottom <= geometry.footerTop + 1 &&
      geometry.receivesTap &&
      geometry.footerAtBottom,
    `${label} must be fully visible and tappable ${scroll ? 'after' : 'before'} scrolling: ${JSON.stringify(geometry)}`,
  );
}

try {
  for (const [width, height] of [
    [390, 844],
    [360, 640],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: 'block',
    });
    try {
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort(),
      );
      await page.goto(url);
      // The title stands in the page before the game arrives, and the game sets this in dev only.
      await page
        .waitForFunction(() => !!window.__st)
        .catch(() => {
          throw new Error('Serve Stairwell with Vite dev for recap fixtures');
        });
      await page.getByRole('button', { name: 'Begin on Monday' }).tap();
      if (width === 390 && height === 844) {
        await page.locator('[data-a=go]').tap();
        await fullyReachable(page.locator('[data-a=go].tutorial-target'), 'Bakery Go', false);
        await fullyReachable(page.locator('[data-rest-trip]'), 'Bakery break during tutorial', false);
      }

      // Here view at a door after a long day, with the first-day tutorial showing: the journal
      // must take only the space left and never squeeze the door actions into a sliver.
      await page.locator('[data-a=go]').waitFor();
      await page.evaluate(() => {
        const game = window.__st;
        game.clearSelection();
        game.s.k.at = 'door:hacer';
        game.s.residents.find((resident) => resident.id === 'hacer').where = 'home';
        for (let i = 0; i < 30; i++)
          game.s.said.push({
            at: game.s.minute,
            who: 'narrator',
            kind: 'journal',
            text: `A long day, line ${i}.`,
          });
        game.setSheet('none');
        game.render();
      });
      await page.getByRole('button', { name: 'Close conversation' }).tap();
      const talk = page.getByRole('button', { name: 'Talk to Hacer' });
      await talk.waitFor();
      const here = await page.locator('.play-panel > .sheet').evaluate((sheet) => ({
        scroll: sheet.scrollHeight,
        client: sheet.clientHeight,
      }));
      assert.ok(
        here.scroll <= here.client + 1,
        `The Here view clips its door actions: ${JSON.stringify(here)}`,
      );
      await fullyReachable(talk, 'Door action over a long journal');
      await talk.tap();
      await page.getByRole('button', { name: 'Close conversation' }).waitFor();
      if (height >= 800) {
        // A tall phone has room for every opening choice. Before, the choices got 156 px and hid
        // two of five buttons below the fold while the dialogue area above stood half empty.
        const choices = await page.locator('#app .action-bar').evaluate((bar) => ({
          buttons: bar.querySelectorAll('button').length,
          scroll: bar.scrollHeight,
          client: bar.clientHeight,
        }));
        assert.ok(choices.buttons >= 5, `Expected the opening choices: ${JSON.stringify(choices)}`);
        assert.ok(
          choices.scroll <= choices.client + 1,
          `Conversation choices are clipped on a tall phone: ${JSON.stringify(choices)}`,
        );
      }
      const toggleMap = page.locator('[data-map-toggle]');
      assert.equal(await toggleMap.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.locator('.scene').isVisible(), false);
      await fullyReachable(toggleMap, 'Map strip', false);
      await toggleMap.tap();
      assert.equal(await toggleMap.getAttribute('aria-expanded'), 'true');
      assert.equal(await page.locator('.scene').isVisible(), true);
      await toggleMap.tap();
      assert.equal(await page.locator('.scene').isVisible(), false);
      await page.locator('[data-tab=orders]').tap();
      // The list gets the space above the action bar, not a strip under the map.
      const listRoom = await page.evaluate(() => ({
        sheet: document.querySelector('.play-panel > .sheet').getBoundingClientRect().height,
        content: document.querySelector('.day-content').clientHeight,
      }));
      assert.ok(
        listRoom.sheet >= listRoom.content * 0.6,
        `Orders list is cramped: ${JSON.stringify(listRoom)}`,
      );
      await fullyReachable(page.locator('.sheet .task').first(), 'First order');
      await fullyReachable(page.locator('.sheet .task').last(), 'Last order');
      await page.locator('.sheet .task').last().tap();
      assert.equal(await page.locator('.sheet .task').last().getAttribute('aria-pressed'), 'true');

      await page.locator('[data-tab=residents]').tap();
      await fullyReachable(page.locator('.sheet [data-resident]').first(), 'First resident');
      await fullyReachable(page.locator('.sheet [data-resident]').last(), 'Last resident');
      await page.locator('.sheet [data-resident]').last().tap();
      assert.equal(await page.locator('.sheet [data-resident]').last().getAttribute('aria-pressed'), 'true');
      await page.waitForFunction(() => {
        const forecast = document.querySelector('.action-bar .trip-line .soft')?.textContent;
        return forecast && !forecast.startsWith('Checking');
      });

      await page.locator('[data-tab=notebook]').tap();
      await fullyReachable(page.locator('.nb > :last-child'), 'Notebook stamps');
      await fullyReachable(page.getByText('How you feel', { exact: true }), 'Notebook heading');

      // Use the dev display fixture for a conversation with a handoff. The UI uses the real game markup.
      await page.evaluate(() => {
        const game = window.__st;
        game.clearSelection();
        game.s.k.at = 'door:hacer';
        game.s.residents.find((resident) => resident.id === 'hacer').where = 'home';
        game.s.tasks.push({
          id: 10000,
          kind: 'parcel',
          from: game.s.minute,
          by: game.s.minute + 60,
          label: 'a paper parcel',
          carried: true,
          for: 'burak',
          place: 'door:burak',
        });
        game.setSheet('none');
        game.render();
      });
      await fullyReachable(page.locator('.sheet [data-mis]'), 'Parcel handoff');
      const cue = page.locator('[data-scroll-choices=actions]');
      if (await page.locator('.action-bar').evaluate((area) => area.scrollHeight - area.clientHeight > 1)) {
        await fullyReachable(cue, 'Conversation choice scroll cue', false);
        await cue.tap();
        assert.ok(await page.locator('.action-bar').evaluate((area) => area.scrollTop > 0));
        assert.match(await cue.getAttribute('aria-label'), /scroll choices (up|down)/i);
      }
      await fullyReachable(page.locator('.action-bar [data-a=word]'), 'Last conversation choice');
      await page.getByRole('button', { name: 'Tell…' }).tap();
      await fullyReachable(page.getByRole('button', { name: 'Make something up…' }), 'Tell footer');
      await page.getByRole('button', { name: 'Make something up…' }).tap();
      await page.getByRole('button', { name: 'Burak', exact: true }).tap();
      await fullyReachable(page.locator('.sheet [data-trait]').last(), 'Last invented claim');

      // Render the recap pages directly so this layout test does not play an entire week.
      await page.evaluate(() => {
        const game = window.__st;
        const bread = game.s.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer');
        bread.done = bread.by - 1;
        bread.hook = false;
        game.s.phase = 'night';
        game.s.minute = 1260;
        game.render();
      });
      await page.getByText(/^You completed 1 job on time\./).waitFor();
      await fullyReachable(page.getByText('Owed tomorrow', { exact: true }), 'Tomorrow’s work');
      await fullyReachable(page.locator('.night .page-body > :last-child'), 'Night recap ending');
      await page.evaluate(() => {
        const game = window.__st;
        const hacer = game.s.residents.find((resident) => resident.id === 'hacer');
        const bread = game.s.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer');
        const why = { at: 420, kind: 'missed', of: bread.id };
        hacer.memories = [why];
        hacer.word = 'no';
        hacer.answered = { at: 430, why, tookBack: true };
        const stands = game.s.residents.map(({ id }) =>
          id === 'hacer'
            ? { who: id, vote: 'no', basis: 'took-back', since: 430, why }
            : { who: id, vote: 'yes', basis: 'promise', since: 430 },
        );
        for (const stand of stands)
          game.s.residents.find((resident) => resident.id === stand.who).vote = stand.vote;
        game.s.meeting = { done: true, yes: 4, no: 1, raise: true, stands };
        game.s.phase = 'sunday';
        game.s.minute = 6 * 1440 + 660;
        game.render();
      });
      await fullyReachable(
        page.getByText(
          'I had promised you. Then I took it back, and you know it. On Monday I had no bread from you.',
          {
            exact: false,
          },
        ),
        'Reason for breaking a pledge',
      );
      await page.getByRole('button', { name: 'See the tally' }).tap();
      await fullyReachable(page.getByRole('button', { name: 'Copy', exact: true }), 'Sunday share button');
      await fullyReachable(page.locator('.sunday .page-body > :last-child'), 'Sunday recap ending');
      if (width === 390 && height === 844) {
        const file = new URL('file/', url);
        file.searchParams.set('lab', '1');
        await page.goto(file.href);
        const morning = openBuilding(8);
        const go = (to) => {
          actBuilding(morning, { kind: 'go', to });
          while (morning.k.walk) advanceBuildingMinute(morning);
        };
        go('bakery');
        for (const task of morning.tasks.filter((task) => task.kind === 'bread')) go(task.place);
        while (morning.minute < 510) advanceBuildingMinute(morning);
        go(`door:${morning.residents.find((resident) => resident.where === 'asleep').id}`);
        while (morning.minute < 519) advanceBuildingMinute(morning);
        await page.locator('input[type=file]').setInputFiles({
          name: 'door-at-0839.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(nativeNotebook(morning))),
        });
        await page.locator('[data-a=wait]').tap();
        await fullyReachable(page.getByText(VOTE_NOTE, { exact: true }), 'Full 08:40 note', false);
        await fullyReachable(page.locator('[data-a=knock]'), 'Bell above the note', false);
        await page.goto(file.href);
        // A portable notebook generated in Node must open and remain playable in Chromium.
        const world = openBuilding(8);
        while (world.minute < 19 * 60 + 30) advanceBuildingMinute(world);
        const bins = world.tasks.find((task) => task.kind === 'bins');
        assert.ok(bins);
        await page.locator('input[type=file]').setInputFiles({
          name: 'bins-at-1930.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(nativeNotebook(world))),
        });
        await page.locator('[data-tab=orders]').tap();
        await page.locator(`[data-t="${bins.id}"]`).tap();
        await page.getByText(/^If you do this work, you may feel/).waitFor();
        await fullyReachable(
          page.getByRole('button', { name: 'Go to the floor 4 landing' }),
          'Bins trip Go',
          false,
        );
      }
      console.log(`PASS: phone panels and recaps clear the footer at ${width}×${height}`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
