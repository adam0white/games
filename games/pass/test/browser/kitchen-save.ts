/** Puts a kitchen on the device the way the game saves one, and reads back what the game saved. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { FIRST_WEEKS } from '../../src/sim/firstweek.ts';
import { frameworkEngine } from '../../src/sim/hf4-person.ts';
import { copyKitchen, type GameState, type Input, openKitchen } from '../../src/sim/kitchen.ts';

// The same two values as in src/ui/app.ts, which needs a page to load. A difference here stops Resume.
const SAVE_FORMAT = 4;
const FRAMEWORK_VERSION = '4.17.0';

/** A kitchen on the first Sunday, from the files that the two later starts use. */
export function firstSunday(): GameState {
  const file = new URL(`../../src/starts/usual-${FIRST_WEEKS.usual[0]}.bin`, import.meta.url);
  return openKitchen(JSON.parse(gunzipSync(readFileSync(file)).toString()));
}

/** Call it before the page opens the game. Press Resume afterwards. */
export async function keepKitchen(page: Page, s: GameState) {
  const { state, people, host: run, run: copy } = copyKitchen(s);
  const { body, ...rest } = copy;
  const host = {
    format: SAVE_FORMAT,
    game: s.version,
    framework: FRAMEWORK_VERSION,
    hf4Engine: frameworkEngine(),
    plainNarration: true,
    seed: s.seed,
    inputs: state.inputs,
    minute: s.minute,
    state,
    pages: [],
    firstPartyStart: false,
    partyHandover: null,
    castChapter: state.castChapter,
  };
  const record = { stamp: { kitchen: 'test', revision: 1 }, host, people, run, copy: rest, body };
  const blank = '**/pass/blank-for-test';
  await page.route(blank, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/pass/blank-for-test');
  await page.evaluate(
    (text) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('pass-journal', 1);
        open.onupgradeneeded = () => {
          open.result.createObjectStore('head');
          open.result.createObjectStore('chunks', { keyPath: ['lineage', 'first'] });
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('head', 'readwrite');
          tx.objectStore('head').put(JSON.parse(text), 'kitchen');
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    JSON.stringify(record),
  );
  await page.unroute(blank);
}

/** The inputs and the kept Sundays in the latest save. */
export const keptKitchen = (page: Page): Promise<{ revision: number; inputs: Input[]; pages: number[] }> =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('pass-journal', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const read = open.result.transaction('head', 'readonly').objectStore('head').get('kitchen');
          read.onerror = () => reject(read.error);
          read.onsuccess = () => {
            const host = read.result?.host;
            open.result.close();
            resolve({
              revision: read.result?.stamp?.revision ?? 0,
              inputs: host?.inputs ?? [],
              pages: host?.pages ?? [],
            });
          };
        };
      }),
  );
