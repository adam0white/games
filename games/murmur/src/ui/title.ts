/** The two people on the title page. Dilan's buttons come from app.ts unchanged; Halil's side lives here. */
import './title.css';
import { dayName, PARTS_OF_MONTH } from '../campaign/halil/cards.ts';
import { openingPicture } from '../campaign/halil/pictures.ts';
import { clear, HALIL_SAVE, type Loaded, load } from '../campaign/halil/save.ts';
import { begin, partOf } from '../campaign/halil/view.ts';
import { dayStart } from '../sim/dilan-content.ts';
import { momentById } from '../sim/moments.ts';
import type { GameState, GameStateSnapshot } from '../sim/types.ts';
import { HALIL_ANNOUNCED } from './halil-announced.ts';
import { journalMinute } from './journal.ts';
import { resolveSpec, sceneForMoment } from './scene/data.ts';
import { renderView } from './scene/render.ts';
import type { Look, SceneSpec } from './scene/types.ts';

/** One still picture: no movement, no sound, nothing listening. */
function still(spec: SceneSpec, look: Look, id: string): string {
  if (look === 'off') return '';
  const W = 760;
  const H = 230;
  const r = renderView(resolveSpec(spec), look, id);
  const x = Math.max(0, Math.min(1600 - W, r.focus - W / 2));
  const html = r.html
    .replace('scn-view', 'scn-view is-in')
    .replaceAll('viewBox="0 0 1600 300"', `viewBox="0 ${292 - H} ${W} ${H}"`)
    .replaceAll('class="cam"', `class="cam" transform="translate(${-x},0)"`)
    .replaceAll(/class="fg fg-[lr]"/g, 'class="fg" display="none"');
  return `<div class="person-picture" aria-hidden="true"><div class="scn scn--still">${html}</div></div>`;
}

const HOME: SceneSpec = { place: 'home', minuteOfDay: 1140, day: 1, mood: { tired: 0.8 } };

/** Her room a minute before the alarm on the first Monday. */
export const BEFORE_MONDAY: SceneSpec = {
  place: 'bed',
  minuteOfDay: 399,
  day: 1,
  mood: { tired: 0.8 },
  props: { asleep: true, phoneLit: false },
};

/**
 * Where and when a saved week was left, from the save's own fields: this runs while the title loads, so it may not
 * replay anything. The place is the open card's, or else the last one she answered that day.
 */
export function titleScene(saved: GameState | GameStateSnapshot | null): SceneSpec {
  if (!saved) return BEFORE_MONDAY;
  const today = saved.answer && saved.answer.at >= dayStart(saved.day) ? saved.answer.moment : undefined;
  const id = saved.card?.moment ?? today;
  const when = {
    minuteOfDay: journalMinute(saved) % 1440,
    day: saved.day,
    mood: { tired: 0.4 },
  };
  try {
    const at = sceneForMoment(id ?? '', id ? momentById(id, saved.version).place : 'home');
    // An alarm she has answered no longer rings.
    const props = saved.card ? at.props : { ...at.props, alarm: false };
    return { ...at, ...when, props: { ...props, shelf: saved.flags.shelf ?? at.props.shelf ?? 0 } };
  } catch {
    return { place: 'home', ...when };
  }
}

/** The sentence under the game's name. */
export const PREMISE = HALIL_ANNOUNCED
  ? 'You’re one of two voices in somebody’s head. You suggest what to do, and they decide.'
  : 'You’re a voice in Dilan’s head. You suggest what to do, and she decides.';

const CONFIRM = `<div id="halil-confirm" hidden><p>Start his month again? This replaces your saved month with Halil. Dilan’s notebook stays as it is.</p>
        <div class="confirm-actions"><button id="halil-confirm-go">Start again</button><button id="halil-cancel">Cancel</button></div></div>`;
/** For a month this version cannot play: it can be kept as a file, and is replaced only when asked. */
export const foreignHtml =
  () => `<p class="small">His saved month was made by another version and cannot be played here.</p>
         <button class="row" id="halil-download">Download his saved month</button>
         <button id="halil-again">Start Halil’s month again</button>${CONFIRM}`;

export function peopleHtml(dilanActions: string, look: Look, storage: Storage | null): string {
  if (!HALIL_ANNOUNCED) return `<div class="page-actions actions">${dilanActions}</div>`;
  const saved = storage ? load(storage) : { kind: 'none' as const };
  const ended = saved.kind === 'ok' && saved.story.step.kind === 'last';
  const part = saved.kind === 'ok' ? partOf(saved.story.step) : 1;
  const where = part > PARTS_OF_MONTH.length - 1 ? 'the holiday' : dayName(part);
  const going = saved.kind === 'ok' && saved.inputs.length > 0;
  const halil =
    saved.kind === 'foreign'
      ? foreignHtml()
      : going
        ? `<button class="primary" id="halil-go">${ended ? 'Look back at Halil’s month' : `Resume Halil · ${where}`}</button>
           <button class="row" id="halil-again">Start Halil’s month again</button>${CONFIRM}`
        : '<button class="primary" id="halil-go">Start Halil’s month</button>';
  const picture = { ...openingPicture(begin(), 1), minuteOfDay: 1130 };
  picture.props = { ...picture.props, spot: 0, dark: false, glass2: true, newspaper: true };
  return `<div class="people">
    <section class="person" aria-labelledby="person-dilan">${still(HOME, look, 'ta')}
      <h2 id="person-dilan">Dilan</h2><p>A week. She is tired and everyone needs an answer.</p>
      <div class="page-actions actions">${dilanActions}</div></section>
    <section class="person" aria-labelledby="person-halil">${still(picture, look, 'tb')}
      <h2 id="person-halil">Halil</h2><p>A month. He is 61 and repairs things. This Ramadan he is cooking for one.</p>
      <p class="soft">It is his first Ramadan since his wife died.</p>
      <div class="actions">${halil}</div></section></div>`;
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
