import { expect, test } from '@playwright/test';
import { partyOf } from '../../src/sim/campaign.ts';
import { episodeText } from '../../src/sim/cast-scenes.ts';
import { firstPartyBoard } from '../../src/sim/firstweek.ts';
import { boardDefaults, queueInput, step } from '../../src/sim/kitchen.ts';
import { firstSunday, keepKitchen } from './kitchen-save.ts';

for (const [width, height] of [
  [360, 690],
  [390, 844],
  [820, 1180],
  [1180, 820],
  [1280, 800],
] as const) {
  test(`people-run party keeps its promise visible without cooking controls at ${width}x${height}`, async ({
    page,
  }) => {
    const s = firstSunday();
    for (const id of s.sunday?.parties ?? [])
      queueInput(s, { kind: 'choose', key: `promise:${id}`, value: 'promise' });
    const booking = firstPartyBoard(s);
    queueInput(s, { kind: 'board', rows: boardDefaults(s) });
    queueInput(s, { kind: 'open' });
    while (s.minute <= booking.at) {
      // No clean plate, so the party's order is still open when it is looked at.
      if (s.minute === booking.at - 1) s.plates = { clean: 0, pile: 0, dirty: [] };
      step(s);
    }
    const party = partyOf(booking.party);
    if (!party) throw new Error('Expected party');
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: new Date('2026-10-21T12:00:00Z') });
    await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
    await keepKitchen(page, s);
    await page.goto('/');
    await page.locator('#cont').click();
    await expect(page.locator(`#scene [data-slip="${booking.ticket}"]`).first()).toBeVisible();
    await expect(page.locator('#scene svg')).toHaveAttribute(
      'aria-label',
      /which you promised to serve first/,
    );
    await page.locator('#more').click();
    const card = page.locator('.party-slip').filter({ hasText: episodeText(party.host) });
    await expect(card).toContainText('promised: their food first');
    await expect(card).toContainText('serve by');
    await expect(card).toContainText(`table ${s.tickets.find((t) => t.id === booking.ticket)?.table}`);
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.locator('#rail').evaluate((row) => row.scrollHeight - row.clientHeight),
      'the row is as tall as its slips',
    ).toBeLessThanOrEqual(0);
    await expect(
      page.locator('#chef-work, [data-cook-step], [data-cook-choice], [data-call-plate], [data-ticket]'),
    ).toHaveCount(0);
    await page.locator('#more').click();
    await expect(page.locator('.crew button').first()).toBeVisible();
  });
}
