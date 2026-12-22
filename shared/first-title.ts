/**
 * The title page that is already in a game's index.html, until the game's own code has arrived.
 *
 * index.html holds the name, the premise, the picture's space and a start button that says "Loading…". This file is
 * the whole first script: it offers that button as soon as it is certain that nothing is saved here, fetches the
 * game, and passes an early press on to the game's own button. It decides nothing else: saves, recording and every
 * other start belong to the game.
 */
export interface FirstTitle {
  /** Where the game draws. */
  root: string;
  /** The game's own start button, once its title is up. */
  start: string;
  /** Its button for a saved game. With one on the page an early press is dropped, so it can replace nothing. */
  resume: string;
  /** Anything else the game may draw that is not its title, where the static one does not stand inside `root`. */
  other?: string;
  /** The names of everything the game stores. One of them here, and the button waits for the game itself. */
  kept: RegExp;
  load(): Promise<unknown>;
  /** A large file the game asks for when play starts, such as its worker. Fetched once the game has drawn. */
  next?: string;
  /** This address opens something else. Its start is not offered, and whether play is recorded is the game's to say. */
  elsewhere?: boolean;
}

const NOTICE_SEEN = 'hf-lab:once:telemetry-notice-v1';

/**
 * True only if no stored value and no database here has a name like this. It opens no database: opening one would
 * create it. A browser that does not say gets false, and its player waits for the game as before.
 */
async function nothingKept(names: RegExp): Promise<boolean> {
  try {
    if (Object.keys(localStorage).some((key) => names.test(key))) return false;
    return !(await indexedDB.databases()).some((database) => names.test(database.name ?? ''));
  } catch {
    return false;
  }
}

/**
 * The fonts are declared for print, so no browser holds the words back for them. They are fetched once the game has
 * drawn: on a slow connection they are as large as a third of the game, and would arrive instead of it.
 */
function useFonts(): void {
  for (const sheet of document.head.querySelectorAll('[media=print]')) sheet.setAttribute('media', 'all');
}

/**
 * When a file the game needs for play has arrived. With play already asked for, the game fetches it itself, and
 * this only watches: two requests at once sometimes download it twice.
 */
function arrival(url: string, asked: boolean): Promise<unknown> {
  if (!asked) return fetch(url).then((answer) => answer.blob());
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 10_000);
    new PerformanceObserver((list, watch) => {
      if (!list.getEntries().some((entry) => entry.name.endsWith(url))) return;
      watch.disconnect();
      resolve();
    }).observe({ type: 'resource', buffered: true });
  });
}

export async function firstTitle({
  root,
  start,
  resume,
  other,
  kept,
  load,
  next,
  elsewhere,
}: FirstTitle): Promise<void> {
  // This script has arrived, so the link for when it does not (shared/first-title-plugin.ts) has no more use.
  document.querySelector('[data-first-late]')?.remove();
  const first = document.querySelector<HTMLElement>('[data-first-title]');
  const button = first?.querySelector<HTMLButtonElement>('[data-first-start]');
  const place = document.querySelector<HTMLElement>(root);
  if (!first || !button || !place) {
    useFonts();
    await load();
    return;
  }
  const notice = document.querySelector<HTMLElement>('[data-first-notice]');
  // Match the kit before it loads. Only the kit may claim the once-per-origin notice.
  const privacySignal =
    Reflect.get(navigator, 'globalPrivacyControl') === true ||
    navigator.doNotTrack === '1' ||
    Reflect.get(globalThis, 'doNotTrack') === '1';
  let seen = false;
  let recordingOff = false;
  try {
    seen = localStorage.getItem(NOTICE_SEEN) !== null;
    recordingOff = localStorage.getItem('hf-lab-recording-off') === '1';
  } catch {}
  if (notice && (seen || elsewhere || recordingOff || privacySignal)) notice.hidden = true;

  let pressed = false;
  let taken = false;
  const own = (selector?: string) =>
    selector
      ? [...place.querySelectorAll<HTMLElement>(selector)].find((found) => !first.contains(found))
      : undefined;
  const take = () => {
    if (taken || (first.isConnected && !own(start) && !own(resume) && !own(other))) return;
    taken = true;
    watch.disconnect();
    // Play comes before its typeface: both are large, and on a slow connection they would share it.
    (next ? arrival(next, pressed) : Promise.resolve()).catch(() => {}).finally(useFonts);
    first.remove();
    notice?.remove();
    // After the game has finished drawing, so that its button does what it says.
    setTimeout(() => {
      const saved = own(resume);
      if (pressed && !saved) own(start)?.click();
      else if (focused && document.activeElement === document.body) (saved ?? own(start))?.focus();
    });
  };
  const watch = new MutationObserver(take);
  watch.observe(place, { childList: true, subtree: true });

  // A removed button gives its focus to nobody, so who was here is kept.
  let focused = false;
  button.addEventListener('focus', () => {
    focused = true;
  });
  button.addEventListener('click', () => {
    pressed = true;
    button.disabled = true;
    button.textContent = 'Opening…';
  });
  const loading = load();
  loading.catch(() => {
    if (taken) return;
    // A lost connection: the page stays, and says what to do.
    const again = button.cloneNode() as HTMLButtonElement;
    again.disabled = false;
    again.textContent = 'The game did not load. Try again';
    again.addEventListener('click', () => location.reload());
    button.replaceWith(again);
  });
  if (!elsewhere && (await nothingKept(kept)) && !taken) {
    button.disabled = false;
    button.textContent = button.dataset.firstStart ?? '';
  }
  await loading;
}
