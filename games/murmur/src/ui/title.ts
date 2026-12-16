/** The two people on the title page. Dilan's buttons come from app.ts; Halil's side lives here. index.html holds the
 * same page for the seconds before the game arrives. */
import './title.css';
import { dayName, PARTS_OF_MONTH } from '../campaign/halil/cards.ts';
import { openingPicture } from '../campaign/halil/pictures.ts';
import { clear, HALIL_SAVE, load } from '../campaign/halil/save.ts';
import { begin, partOf } from '../campaign/halil/view.ts';
import { dayStart } from '../sim/dilan-content.ts';
import { momentById } from '../sim/moments.ts';
import { HALIL_ANNOUNCED } from './halil-announced.ts';
import { sceneForMoment } from './scene/data.ts';
import type { SceneSpec } from './scene/types.ts';
import type { WeekLog } from './week-save.ts';

/** Her room a minute before the alarm on the first Monday. */
export const BEFORE_MONDAY: SceneSpec = {
  place: 'bed',
  minuteOfDay: 399,
  day: 1,
  mood: { tired: 0.8 },
  props: { asleep: true, phoneLit: false },
};

/** Where and when a saved week was left: the open card's place, or else that of the last one she answered that day. */
export function titleScene(saved: WeekLog | null): SceneSpec {
  if (!saved) return BEFORE_MONDAY;
  const today =
    saved.answered && saved.answered.at >= dayStart(saved.day) ? saved.answered.moment : undefined;
  const id = saved.card ?? today;
  const when = { minuteOfDay: saved.minute % 1440, day: saved.day, mood: { tired: 0.4 } };
  try {
    const at = sceneForMoment(id ?? '', id ? momentById(id).place : 'home');
    // An alarm she has answered no longer rings.
    const props = saved.card ? at.props : { ...at.props, alarm: false };
    return { ...at, ...when, props: { ...props, shelf: saved.shelf || (at.props.shelf ?? 0) } };
  } catch {
    return { place: 'home', ...when };
  }
}

/** The sentence under the game's name. */
export const PREMISE = HALIL_ANNOUNCED
  ? 'You’re one of two voices in somebody’s head. You suggest what to do, and they decide.'
  : 'You’re a voice in Dilan’s head. You suggest what to do, and she decides.';

/** His kitchen on the first evening, before anyone has spoken. */
export function halilScene(): SceneSpec {
  const picture = openingPicture(begin(), 1);
  return {
    ...picture,
    minuteOfDay: 1130,
    props: { ...picture.props, spot: 0, dark: false, glass2: true, newspaper: true },
  };
}

const CONFIRM = `<div id="halil-confirm" hidden><p>Start his month again? This replaces your saved month with Halil. Dilan’s notebook stays as it is.</p>
        <div class="confirm-actions"><button id="halil-confirm-go">Start again</button><button id="halil-cancel">Cancel</button></div></div>`;

/** For a month this version cannot play: it can be kept as a file, and is replaced only when asked. */
const FOREIGN = {
  about: 'His saved month was made by another version and cannot be played here.',
  actions: `<button class="row" id="halil-download">Download his saved month</button>
         <button id="halil-again">Start Halil’s month again</button>${CONFIRM}`,
};
/** The same on a page of its own, for his own address. */
export const foreignHtml = () => `<p>${FOREIGN.about}</p>${FOREIGN.actions}`;

function halilActions(storage: Storage | null): { about?: string; actions: string } {
  const saved = storage ? load(storage) : { kind: 'none' as const };
  if (saved.kind === 'foreign') return FOREIGN;
  if (saved.kind !== 'ok' || saved.inputs.length === 0)
    return {
      actions: '<button class="primary" id="halil-go" aria-label="Start Halil’s month">Start</button>',
    };
  const part = partOf(saved.story.step);
  const where = part > PARTS_OF_MONTH.length - 1 ? 'the holiday' : dayName(part);
  return {
    actions: `<button class="primary" id="halil-go">${saved.story.step.kind === 'last' ? 'Look back' : `Resume · ${where}`}</button>
         <button id="halil-again" aria-label="Start again: Halil’s month">Start again</button>${CONFIRM}`,
  };
}

/** The buttons under the pictures: Dilan's and Halil's side by side, then what belongs to neither. */
export function peopleHtml(
  dilan: { about?: string; actions: string },
  more: string,
  storage: Storage | null,
): string {
  if (!HALIL_ANNOUNCED)
    return `<div class="page-actions actions">${dilan.about ?? ''}${dilan.actions}${more}</div>`;
  const halil = halilActions(storage);
  return `<div class="people">
    <section class="person" aria-labelledby="person-dilan"><h2 id="person-dilan">Dilan</h2>
      ${dilan.about ?? '<p>A week at a time. She is tired, and everyone needs an answer.</p>'}
      <div class="page-actions actions">${dilan.actions}</div></section>
    <section class="person" aria-labelledby="person-halil"><h2 id="person-halil">Halil</h2>
      <p>${halil.about ?? 'A month. He is 61, and it is his first Ramadan since his wife died.'}</p>
      <div class="page-actions actions">${halil.actions}</div></section></div>
    ${more ? `<div class="page-actions actions title-more">${more}</div>` : ''}`;
}

export function bindPeople(root: HTMLElement, open: () => void, storage: Storage | null) {
  const $ = (id: string) => root.querySelector<HTMLElement>(`#${id}`);
  $('halil-go')?.addEventListener('click', open);
  $('halil-download')?.addEventListener('click', () => {
    const raw = storage?.getItem(HALIL_SAVE);
    if (!raw) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    a.download = 'two-voices-halil.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  const ask = (asking: boolean) => {
    $('halil-confirm')?.toggleAttribute('hidden', !asking);
    $('halil-again')?.toggleAttribute('hidden', asking);
    $(asking ? 'halil-confirm-go' : 'halil-again')?.focus();
  };
  $('halil-again')?.addEventListener('click', () => ask(true));
  $('halil-cancel')?.addEventListener('click', () => ask(false));
  $('halil-confirm-go')?.addEventListener('click', () => {
    if (storage) clear(storage);
    open();
  });
}
