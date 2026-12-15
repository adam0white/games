/**
 * Long kitchen work without a frozen page. The press is answered at once by a panel that says what is
 * happening, then the work runs in short pieces with room between them for the browser to draw and to listen.
 * The panel shows where the work has really got to, never an invented percentage.
 */
import { WEEKDAYS } from '../sim/campaign.ts';
import type { Pause, Slices } from '../sim/slices.ts';

let running = 0;
/** The kitchen is between two moments. It must not be saved, exported or given another input. */
export const isWorking = () => running > 0;

/** How long the pieces may run together before the browser gets a turn. */
const TURN_MS = 24;

/** The browser has drawn what is on the page now. A hidden page draws nothing, so do not wait for it. */
export const painted = () =>
  new Promise<void>((resolve) => {
    if (document.hidden) return void setTimeout(resolve, 0);
    const late = setTimeout(resolve, 120);
    requestAnimationFrame(() =>
      setTimeout(() => {
        clearTimeout(late);
        resolve();
      }, 0),
    );
  });

const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const pad = (n: number) => String(n).padStart(2, '0');
/** A kitchen minute as a player reads it: “Thursday, week 1, 18:40”. */
export function momentWords(minute: number): string {
  const whole = Math.floor(minute);
  const day = Math.floor(whole / 1440);
  return `${WEEKDAYS[day % 7]}, week ${Math.floor(day / 7) + 1}, ${pad(Math.floor((whole % 1440) / 60))}:${pad(whole % 60)}`;
}

/** Run the pieces, giving the browser a turn between them. */
export async function inPieces<T>(work: Slices<T>, show: (pause: Pause) => void = () => {}): Promise<T> {
  for (;;) {
    const until = performance.now() + TURN_MS;
    let latest: Pause | undefined;
    do {
      const piece = work.next();
      if (piece.done) return piece.value;
      latest = piece.value;
    } while (performance.now() < until);
    if (latest !== undefined) show(latest);
    await turn();
  }
}

export interface Waiting {
  /** What is happening, as a sentence. */
  title: string;
  /** Where the work has got to. Empty keeps the previous line. */
  describe?: (pause: Pause) => string;
}

/** Answer the press, then do the work. Presses made meanwhile reach nothing. */
export async function whileWorking<T>(
  { title, describe = () => '' }: Waiting,
  work: (pieces: <R>(slices: Slices<R>) => Promise<R>) => Promise<T>,
): Promise<T> {
  running += 1;
  const panel = document.createElement('dialog');
  panel.className = 'working';
  const card = document.createElement('div');
  card.className = 'working-card';
  const heading = document.createElement('p');
  heading.className = 'working-title';
  heading.setAttribute('role', 'status');
  const detail = document.createElement('p');
  detail.className = 'working-detail';
  const mark = document.createElement('span');
  mark.className = 'working-mark';
  mark.setAttribute('aria-hidden', 'true');
  card.append(mark, heading, detail);
  panel.append(card);
  // A dialog covers everything, an open menu included, and nothing under it can be pressed.
  panel.addEventListener('cancel', (event) => event.preventDefault());
  document.body.append(panel);
  heading.textContent = title;
  panel.showModal();
  try {
    await painted();
    return await work((slices) =>
      inPieces(slices, (pause) => {
        const words = describe(pause);
        if (words && detail.textContent !== words) detail.textContent = words;
      }),
    );
  } finally {
    running -= 1;
    panel.close();
    panel.remove();
  }
}
