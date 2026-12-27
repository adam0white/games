import {
  feedbackPersonaControl,
  feedbackSharePlay,
  setTelemetryOff,
  telemetryNotice,
  telemetryOn,
} from '@adam0white/lab-kit';
import { homePlay } from '../../../../experiments/kit/home.js';
import { siteMark } from '../../../../experiments/kit/mark.js';
import { required } from '../required.ts';
import { displayOwner } from '../sim/display.ts';
import { catchWords, durationWords, firstWatch, gateTargets, watchGoal } from './watch-copy.ts';

/**
 * The Glance UI: DOM for the board, the radio log and the sheets; one canvas for the dam. The UI reads state and
 * queues inputs; it never changes the sim directly. Real time drives sim minutes, continuously, and stops while a
 * sheet, a menu or the information is open.
 */

import {
  FEEDBACK_LABELS,
  type FeedbackLabel,
  personaChannel,
  sendFeedbackLabel,
  watchPersonaCheckpoint,
} from '@adam0white/lab-client';
import { Continuity, fileEntry, LOCAL_KEY, watchShelfPreference } from '../continuity.ts';
import { ALLOCATION, CAST } from '../sim/cast.ts';
import {
  clock,
  exportRun,
  GAME_VERSION,
  type GameState,
  type Gauge,
  type Hint,
  hint,
  type Job,
  keeperAsleep,
  keeperOf,
  type NewInput,
  nightTitle,
  planOf,
  type Report,
  WEEK,
  watchFrom,
} from '../sim/dam.ts';
import { endingOf } from '../sim/ending.ts';
import { FRAMEWORK_VERSION } from '../sim/hf4.ts';
import { KEEPERS, type KeeperId, NAMES } from '../sim/keepers.ts';
import { jobWords, turnsIn } from '../sim/orders.ts';
import { CREST, LIP, TURNS } from '../sim/water.ts';
import { CandidateValidation } from '../validation.ts';
import { drawDawn } from './dawn.ts';
import { doing, esc, feedLines, people, printed, readerName, speaker, tiles, treeRow } from './desk.ts';
import { lab } from './lab.ts';
import { SAMPLE_DAWN } from './opener.ts';
import { gameTime, keepPace, labPace, PACES, type Pace, rateOf, readPace } from './pace.ts';
import { patch, words } from './patch.ts';
import { eventStamp, playback } from './playback.ts';
import { reportBody } from './report.ts';
import { drawScene, type SceneFx, sceneHit } from './scene.ts';
import { watchStage } from './stage.ts';
import { readingTime } from './time.ts';

const SAVE = LOCAL_KEY;
const entryMode = fileEntry(location.search, location.pathname);
const fileMode = entryMode !== 'native';
const continuity = new Continuity(
  lab,
  fileMode ? undefined : personaChannel(),
  () => {
    if (s && !fileMode) writeSave();
  },
  fileMode,
);
continuity.inspectionChanged = () => {
  if (s) drawSheet();
};
// A file session stays in memory, so it neither reads nor writes the kept pace.
let paceChoice: Pace = fileMode ? 'Automatic' : readPace();
let selectedRate = rateOf(paceChoice);
let skipUntil = 0;
let screen = 'title';
let saveFailed = false;

interface Save {
  run: ReturnType<typeof exportRun>;
  runId: string;
  heads: unknown[];
  fileOrigin: boolean;
  sources: unknown[];
}

type Sheet =
  { kind: 'gauge'; gauge: Gauge; who: KeeperId } | { kind: 'keeper'; who: KeeperId } | { kind: 'inn' } | null;

const app = document.getElementById('app') as HTMLElement;
let s: GameState | null = null;
let readUntil = 0;
/** The man the player chose last, kept even when he does not answer. */
let chosen: KeeperId | null = null;
let sheet: Sheet = null;
let sheetKey = '';
let stage: ReturnType<typeof watchStage> | undefined;
let sceneBounds: { width: number; height: number } | undefined;
function destroyStage() {
  stage?.destroy();
  stage = undefined;
  sceneBounds = undefined;
}
let raf = 0;
let last = 0;
let carry = 0;
let seenFlashes = 0;
const fx: SceneFx = { flashAt: -1e9 };
/** The night's clock. It runs with real time unless a tester slows it. */
const gameNow = () => gameTime(performance.now());
let wake: { release(): Promise<void> } | null = null;

let openingAttempt = 0;
let tracked = false;
/** What the lab keeps of a run. A run on a slowed clock says so, so nobody reads its times as a player's. */
const recorded = (run: object) => (labPace === 1 ? run : { ...run, labPace });
function trackRun() {
  if (tracked) return;
  tracked = true;
  lab.trackRun(
    () => (s ? recorded(fileMode ? continuity.exportSession(s) : exportRun(s, FRAMEWORK_VERSION)) : null),
    {
      runKey: () => s?.seed ?? 'title',
      getLogs: () => s?.said.slice(-40).map((line) => line.text) ?? [],
    },
  );
}
if (!fileMode) trackRun();

// The worker owns every current actor and physical source step. The held page
// remains the last accepted inspection while a candidate operation is pending.
let mutating = 0;
async function mutateNow(state: GameState, request: { input?: NewInput; minutes?: number }) {
  const owner = displayOwner(state);
  if (!owner) throw Error('The watch could not be opened.');
  // Admission preferences can change without replacing this owning Run.
  const runId = continuity.runId;
  const current = () => state === s && displayOwner(state) === owner && continuity.runId === runId;
  mutating++;
  try {
    await owner.mutate(request);
    if (!current()) return;
    drawAll();
    writeSave();
    return true;
  } catch (error) {
    if (!current()) return;
    cancelAnimationFrame(raf);
    const d = dialog(
      'watch-work',
      'Keep this watch',
      `<p>The watch could not advance. The last accepted watch is unchanged. Download the complete current run before closing.</p>${technicalText(error)}<button id="capacity-download">Download this run</button>`,
    );
    d.querySelector('#capacity-download')?.addEventListener('click', download);
    return false;
  } finally {
    mutating--;
  }
}
function inputNow(state: GameState, input: NewInput) {
  return mutateNow(state, { input });
}
function stepNow(state: GameState) {
  return mutateNow(state, { minutes: 1 });
}

// ---------- save ----------

function readSave(): Save | null {
  if (fileMode) return null;
  try {
    const raw = localStorage.getItem(SAVE);
    return raw ? (JSON.parse(raw) as Save) : null;
  } catch {
    return null;
  }
}
/** Something is saved, and this version of the game cannot go on with it. */
function earlierSave(): boolean {
  if (fileMode) return false;
  let raw: string | null;
  try {
    raw = localStorage.getItem(SAVE);
  } catch {
    return false;
  }
  if (raw === null) return false;
  const run = readSave()?.run;
  return (
    run?.framework !== FRAMEWORK_VERSION || run.game !== GAME_VERSION || run.state?.version !== GAME_VERSION
  );
}
function saveNow() {
  if (fileMode) throw new Error('File sessions stay in memory.');
  if (!s) throw new Error('No run to save');
  const text = continuity.localSave(s);
  localStorage.setItem(SAVE, text);
  lab.captureSave(recorded(exportRun(s, FRAMEWORK_VERSION)));
}
function writeSave() {
  if (!s) return;
  if (fileMode) {
    lab.captureSave(recorded(continuity.exportSession(s)));
    return;
  }
  closeOwnedDeaths();
  try {
    saveNow();
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  const host = app.querySelector('.desk-context, .page-body');
  let warning = document.getElementById('save-warning');
  if (saveFailed && host && !warning) {
    warning = document.createElement('p');
    warning.id = 'save-warning';
    warning.className = 'save-warning';
    warning.setAttribute('role', 'status');
    warning.textContent =
      'This browser could not save your progress. Keep this page open. The game will try saving again as you play.';
    host.prepend(warning);
  } else if (!saveFailed) warning?.remove();
}
function clearSave() {
  if (fileMode) return;
  try {
    localStorage.removeItem(SAVE);
  } catch {}
}

// ---------- helpers ----------

/** An error's own words are for whoever repairs the game. A player reads the plain sentence beside them. */
const technicalText = (error: unknown) =>
  new URLSearchParams(location.search).get('lab') === '1'
    ? `<pre class="technical">${esc(String(error))}</pre>`
    : '';
const GAMES = 'https://pocketpicnic.party/?who=story';
const PRIVACY = 'https://pocketpicnic.party/about/#privacy';
function topbar(label: string, home = false) {
  return `<header class="topbar"><div class="topbar-label">${home ? `<a href="${GAMES}" target="_top">All games</a>` : label}</div><div class="topbar-actions"><button id="help" class="info" aria-label="Information" popovertarget="about">i</button><button id="menu" aria-label="Game menu" aria-haspopup="dialog">≡</button></div></header>`;
}
function bindTopbar() {
  showAbout();
  document.getElementById('menu')?.addEventListener('click', gameMenu);
}
function closeDialogs() {
  app.querySelectorAll('dialog').forEach((d) => {
    d.remove();
  });
  carry = 0;
  last = gameNow();
}
function dialog(
  id: string,
  heading: string,
  body: string,
  actions = '<button class="primary" id="dialog-back">Back</button>',
) {
  skipUntil = 0;
  closeDialogs();
  const d = document.createElement('dialog');
  d.id = id;
  d.className = 'game-dialog';
  d.innerHTML = `<div class="dialog-head"><h2>${heading}</h2><button class="x" aria-label="Close">×</button></div><div class="dialog-body">${body}</div><div class="dialog-actions">${actions}</div>`;
  app.append(d);
  d.querySelector('.x')?.addEventListener('click', closeDialogs);
  d.querySelector('#dialog-back')?.addEventListener('click', closeDialogs);
  d.addEventListener('click', (e) => {
    if (e.target === d) closeDialogs();
  });
  d.showModal();
  return d;
}

/** Write markup only when it changed, so a press in progress is not torn out from under the finger. */
function setHtml(el: HTMLElement, html: string): boolean {
  if (el.dataset.h === html) return false;
  el.dataset.h = html;
  el.innerHTML = html;
  return true;
}

/** Handwriting: the looser his true state, the more each letter wanders. Deterministic per key. */
function hand(text: string, loose: number, key: number): string {
  if (loose < 0.25) return esc(text);
  const a = (loose - 0.25) * 1.6;
  let i = 0;
  return text
    .split(' ')
    .map((word) => `<span class="w">${[...word].map((ch) => letter(ch, i++)).join('')}</span>`)
    .join(' ');
  function letter(ch: string, i: number): string {
    {
      const r = Math.sin(key * 7.13 + i * 3.71);
      const q = Math.cos(key * 2.31 + i * 5.17);
      return `<span style="display:inline-block;transform:translate(${(q * a).toFixed(1)}px,${(r * a * 1.6).toFixed(1)}px) rotate(${(r * a * 4).toFixed(1)}deg)">${esc(ch)}</span>`;
    }
  }
}

// ---------- title ----------

export function start() {
  if (fileMode) {
    const notice = telemetryNotice(undefined, { preservation: 'preserve' });
    if (notice) document.body.append(notice);
  }
  if (entryMode === 'invalid') {
    app.innerHTML = '<p>This file address is invalid. Use /glance/file/ to choose a saved file.</p>';
    return;
  }
  if (fileMode) {
    fileChooser();
    return;
  }
  if (
    !import.meta.env.DEV &&
    'serviceWorker' in navigator &&
    !['localhost', '127.0.0.1'].includes(location.hostname)
  )
    navigator.serviceWorker.register('/glance/sw.js', { scope: '/glance/' }).catch(() => {});
  title();
  const notice = telemetryNotice();
  if (notice) {
    const footer = document.getElementById('lab-notice') ?? document.createElement('footer');
    footer.id = 'lab-notice';
    footer.append(notice);
    document.body.append(footer);
  }
}

function title() {
  if (fileMode) {
    fileChooser();
    return;
  }
  openingAttempt++;
  destroyStage();
  continuity.invalidate();
  cancelAnimationFrame(raf);
  screen = 'title';
  sheet = null;
  skipUntil = 0;
  lab.screen('title');
  if (earlierSave()) {
    earlierSavePage();
    return;
  }
  const save = readSave();
  app.innerHTML = `<div class="page screen title-screen">${topbar('', true)}
    <div class="page-body"><h1>The Glance</h1><p class="subtitle">You work at a night desk above a valley town.</p>
    <button class="sample-morning" id="sample" aria-label="Read a sample morning"><canvas id="sample-chart" aria-label="A good morning: the water fell and the town stayed dry"></canvas><span>A good morning: the gate opened early, the level fell, the river rose later, and the town stayed dry.</span></button>
    <p id="goal">${firstWatch.goal} ${durationWords()}</p>
    <div id="prepared-openings" role="status"></div>${helpFooter()}</div>
    <div class="actionbar title-actions">${save ? `<button class="primary" id="cont">Resume</button><p class="save-time">Saved watch</p><p id="resume-status" role="status"></p><button id="cancel-resume" hidden>Cancel opening</button><button id="new">New game</button><div id="restart-confirm" hidden><p>Start a new game? This replaces your saved watch after the new game is ready.</p><button id="confirm-new">Yes, start again</button><button id="cancel-new">No</button></div>` : '<button class="primary" id="new">Start game</button>'}
    </div></div>`;
  bindTopbar();
  drawDawn(document.getElementById('sample-chart') as HTMLCanvasElement, SAMPLE_DAWN, true);
  document.getElementById('sample')?.addEventListener('click', () => {
    const d = dialog('sample-page', 'A sample morning', reportBody(SAMPLE_DAWN, true));
    drawDawn(d.querySelector('#chart') as HTMLCanvasElement, SAMPLE_DAWN, true);
  });
  const titleGeneration = continuity.generation;
  void continuity
    .pendingPreparations(() => localStorage.getItem(SAVE))
    .then((records) => {
      if (screen !== 'title' || continuity.generation !== titleGeneration) return;
      const pending = records;
      const host = document.getElementById('prepared-openings');
      if (!host || !pending.length) return;
      host.innerHTML = '<p>A saved game is ready to check. Your saved watch stays available.</p>';
      for (const record of pending) {
        const button = document.createElement('button');
        button.textContent = 'Check prepared opening';
        button.addEventListener('click', async () => {
          const attempt = ++openingAttempt;
          continuity.invalidate();
          cancelAnimationFrame(raf);
          button.disabled = true;
          try {
            const state = await continuity.recoverPrepared(record.id, () => localStorage.getItem(SAVE));
            if (attempt !== openingAttempt) return;
            s = state;
            enter();
          } catch (error) {
            if (attempt !== openingAttempt || !host.isConnected) return;
            const message = document.createElement('p');
            message.textContent = 'Could not open the saved game. Your saved watch is unchanged.';
            host.append(message);
            message.insertAdjacentHTML('afterend', technicalText(error));
          } finally {
            if (button.isConnected) button.disabled = false;
          }
        });
        host.append(button);
      }
    })
    .catch(() => {});
  document.getElementById('cancel-resume')?.addEventListener('click', () => {
    openingAttempt++;
    continuity.invalidate();
    const status = document.getElementById('resume-status');
    if (status) status.textContent = 'Opening cancelled. Your saved watch is unchanged.';
    document.getElementById('cancel-resume')?.setAttribute('hidden', '');
  });
  document.getElementById('cont')?.addEventListener('click', async () => {
    const attempt = ++openingAttempt;
    document.getElementById('cancel-resume')?.removeAttribute('hidden');
    const status = document.getElementById('resume-status');
    if (status) status.textContent = 'Opening your saved watch…';
    try {
      const loaded = await continuity.loadLocal(JSON.stringify(save));
      if (attempt !== openingAttempt) return;
      s = loaded;
      const generation = continuity.generation;
      await continuity.recording();
      if (generation !== continuity.generation || s !== loaded) return;
      readUntil = gameNow() + 6000;
      enter();
    } catch (error) {
      if (attempt === openingAttempt)
        startError(error, () => document.getElementById('cont')?.click(), 'load');
    }
  });
  document.getElementById('new')?.addEventListener('click', () => {
    if (!save) beginWeek();
    else {
      required(document.getElementById('restart-confirm')).hidden = false;
      required(document.getElementById('new')).hidden = true;
    }
  });
  document.getElementById('confirm-new')?.addEventListener('click', () => {
    void beginWeek();
  });
  document.getElementById('cancel-new')?.addEventListener('click', () => {
    required(document.getElementById('restart-confirm')).hidden = true;
    required(document.getElementById('new')).hidden = false;
  });
  document.getElementById('run-download')?.addEventListener('click', download);
}

function earlierSavePage() {
  lab.screen('earlier save');
  app.innerHTML = `<div class="page screen title-screen">${topbar('', true)}
    <div class="page-body"><h1>The Glance</h1>
    <p id="earlier-save">Your saved watch was made in an earlier version of the game, so it can’t continue.</p></div>
    <div class="actionbar title-actions"><p id="resume-status" role="status"></p><button class="primary" id="new">Start a new game</button></div></div>`;
  bindTopbar();
  document.getElementById('new')?.addEventListener('click', () => {
    void beginWeek();
  });
}

function fileChooser() {
  continuity.beginFileSelection();
  destroyStage();
  cancelAnimationFrame(raf);
  screen = 'title';
  sheet = null;
  app.innerHTML = `<div class="page"><div class="page-body"><h1>Play a saved file</h1>
    <p>Progress stays in memory. Download this run before closing the page. Reload this page to choose a file again.</p>
    <button id="choose-file">${s ? 'Choose another file' : 'Choose a saved file'}</button>
    <input type="file" id="file" accept="application/json" hidden>
    <p id="file-result" role="status"></p><button id="file-cancel" hidden>Cancel checking</button>
    ${s ? '<button id="file-download">Download this run</button><button id="file-resume">Resume current file</button>' : ''}${recordSwitch('record-file')}<p>Recording links new play across games on this device. Your browser’s privacy signal keeps recording off unless you choose to turn it on.</p></div></div>`;
  bindRecord(app, 'record-file');
  const file = required(document.querySelector<HTMLInputElement>('#file'));
  document.getElementById('choose-file')?.addEventListener('click', () => file.click());
  document.getElementById('file-download')?.addEventListener('click', download);
  document.getElementById('file-resume')?.addEventListener('click', () => {
    continuity.beginFileSelection();
    enter();
  });
  document.getElementById('file-cancel')?.addEventListener('click', () => {
    continuity.beginFileSelection();
    const status = document.getElementById('file-result');
    if (status) status.textContent = 'Checking cancelled. The current watch is unchanged.';
    document.getElementById('file-cancel')?.setAttribute('hidden', '');
  });
  file.addEventListener('change', async () => {
    const selection = continuity.beginFileSelection();
    const selected = file.files?.[0];
    if (!selected) return;
    const result = document.getElementById('file-result');
    if (result) result.textContent = 'Checking the complete saved watch…';
    document.getElementById('file-cancel')?.removeAttribute('hidden');
    try {
      if (selected.size > 16 * 1024 * 1024) throw new Error('File exceeds complete import capacity.');
      const loaded = await continuity.importSelected(await selected.arrayBuffer(), selection);
      if (!continuity.isFileSelection(selection)) return;
      s = loaded;
      await continuity.recording();
      if (!continuity.isFileSelection(selection)) return;
      trackRun();
      enter();
    } catch (error) {
      if (continuity.isFileSelection(selection) && result?.isConnected)
        result.textContent = `${/older or unsupported version/.test(String(error)) ? 'That file was made in an earlier version of the game, so it can’t continue.' : 'That saved file could not be loaded.'} Your current game is unchanged. Choose another file, or start a new game at pocketpicnic.party/glance/.`;
    }
    if (continuity.isFileSelection(selection)) {
      file.value = '';
      document.getElementById('file-cancel')?.setAttribute('hidden', '');
    }
  });
}

function helpFooter() {
  return `<section class="help-footer" aria-labelledby="help-heading"><h3 id="help-heading">Help and version</h3>${s ? '<button id="run-download">Download this run</button>' : ''}<a href="/glance/file/">Play a saved file without replacing the local week</a><a href="${PRIVACY}" target="_blank" rel="noopener">Lab privacy</a><small>${GAME_VERSION} · Human Framework ${FRAMEWORK_VERSION}</small></section>`;
}

async function beginWeek(localOnly = false) {
  if (fileMode) return;
  // Nothing can go on from such a save, and preparing a new game would stop at it.
  if (earlierSave()) clearSave();
  const attempt = ++openingAttempt;
  continuity.invalidate();
  cancelAnimationFrame(raf);
  const previous = s;
  // The pressed button says so at once, and takes no second press.
  const pressed = ['confirm-new', 'new']
    .map((id) => document.getElementById(id) as HTMLButtonElement | null)
    .find((button) => button && !button.hidden);
  const label = pressed?.textContent ?? '';
  if (pressed) {
    pressed.disabled = true;
    pressed.textContent = 'Preparing the first night…';
  }
  try {
    const pending = document.getElementById('resume-status');
    if (pending)
      pending.textContent = readSave()
        ? 'Preparing the first night… Your saved watch stays until it is ready.'
        : 'Preparing the first night…';
    const prepared = await continuity.fresh(Date.now() >>> 0, localOnly === true);
    if (attempt !== openingAttempt) return;
    s = prepared;
    const generation = continuity.generation;
    clearSave();
    await continuity.recording();
    if (attempt !== openingAttempt || generation !== continuity.generation || s !== prepared) return;
    enter();
    window.scrollTo(0, 0);
  } catch (error) {
    if (attempt !== openingAttempt) return;
    s = previous;
    if (s?.phase === 'watch') {
      last = gameNow();
      raf = requestAnimationFrame(frame);
    }
    startError(error, () => void beginWeek(localOnly));
  } finally {
    if (pressed?.isConnected) {
      pressed.disabled = false;
      pressed.textContent = label;
    }
  }
}

function startError(error: unknown, retry: () => void, action = 'start') {
  console.error('Glance chapter failed', error);
  const permanent =
    action === 'load' &&
    /This (saved watch uses an older or unsupported version|file does not replay the same way)/.test(
      String(error),
    );
  const message = permanent
    ? 'This saved watch could not be replayed. Start a new game. Your saved watch is unchanged.'
    : `We could not ${action === 'load' ? 'resume' : 'start'} the watch.${readSave() ? ' Your saved watch is unchanged.' : ''} You can try again or send Feedback.`;
  const d = dialog(
    'start-error',
    action === 'load' ? 'Could not resume' : 'Could not start',
    `<p>${message}</p>${technicalText(error)}`,
    `${permanent ? '' : '<button id="retry-start">Try again</button>'}<button id="error-feedback">Feedback</button><button id="dialog-back">Back</button>`,
  );
  d.querySelector('#retry-start')?.addEventListener('click', retry);
  d.querySelector('#error-feedback')?.addEventListener('click', sendWord);
  // The title page lists them. Most players have none, so the button appears only when there is one to see.
  void continuity
    .pendingPreparations(() => localStorage.getItem(SAVE))
    .then((records) => {
      if (!records.length || !d.isConnected) return;
      const recover = document.createElement('button');
      recover.textContent = 'Review saved preparations';
      recover.addEventListener('click', () => {
        closeDialogs();
        title();
      });
      d.querySelector('.dialog-actions')?.append(recover);
    })
    .catch(() => {});
}

function showAbout() {
  document.getElementById('about')?.remove();
  const about = document.createElement('div');
  about.setAttribute('popover', 'auto');
  about.id = 'about';
  let heading = 'The night desk';
  let words = `You work at the river authority’s night desk. One old dam stands above a town. You can’t see it from the desk. A keeper reads the gauges with a flashlight and tells you the figures by radio. He can be tired, frightened or wrong. Tap a gauge or a person to ask for something. Hold the button to insist. ${durationWords()}`;
  if (screen === 'watch') {
    heading = 'The desk';
    words = `Level is the height of the water behind the dam, in metres, as the keeper read it. At ${LIP} it runs over the spillway lip. At ${CREST}.0 it goes over the top, and the dam is lost. Gate is how many turns the gate is open. More turns let out more water, and it reaches the town about forty minutes later. Each figure has the name of the person who read it and the time he wrote beside it. Time stops while you look at a gauge or a person.`;
    if (s && s.night >= 2)
      words +=
        ' River is the step the water stands at behind the Bridge Inn. Over the top step, it is in Mill Lane. Call Nerys to ask. Hold Warn Mill Lane to send the warden to knock on the doors. If you warn people and the river stays low, they will be slower the next time.';
    if (s && s.night >= 3)
      words += ' Two men are on watch now. Choose who goes. They can read the same gauge differently.';
    if (s && s.night >= 4)
      words +=
        ' When the radio is out, nobody hears you. A keeper still follows a standing order, which you can give on the gate page.';
  } else if (screen === 'dawn') {
    heading = 'The morning page';
    words = `The red line is what the water did. The dots are what you were told, at the time they were read. ${catchWords()}`;
  } else if (screen === 'end') {
    heading = 'The end of the week';
    words = 'What became of five people, and the choices of yours that led there.';
  }
  about.innerHTML = `<div class="dialog-head"><h2>${heading}</h2><button id="close-about" class="x" aria-label="Close information" popovertarget="about" popovertargetaction="hide">×</button></div><p>${esc(words)}</p>`;
  app.append(about);
  about.addEventListener('toggle', () => {
    skipUntil = 0;
    carry = 0;
    last = gameNow();
  });
}

function enter() {
  if (!s) return;
  seenFlashes = s.flashes.length;
  if (s.phase === 'watch') watch();
  else if (s.phase === 'dawn') dawn();
  else ending();
}

function recordSwitch(id: string) {
  return `<label class="record-switch"><input type="checkbox" id="${id}" ${telemetryOn(lab) ? 'checked' : ''}>Record play for the lab</label>`;
}
function bindRecord(d: HTMLElement, id: string, changed?: () => void) {
  d.querySelector<HTMLInputElement>(`#${id}`)?.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    setTelemetryOff(lab, !input.checked);
    input.checked = telemetryOn(lab);
    changed?.();
  });
}
function paceSetting() {
  return `<fieldset class="pace-setting"><legend>The night’s pace</legend>${PACES.map((name) => `<button data-pace="${name}" aria-pressed="${paceChoice === name}">${name}</button>`).join('')}</fieldset>`;
}
function bindPace(d: HTMLElement) {
  d.querySelectorAll<HTMLButtonElement>('[data-pace]').forEach((b) => {
    b.addEventListener('click', () => {
      paceChoice = required(PACES.find((pace) => pace === b.dataset.pace));
      selectedRate = rateOf(paceChoice);
      if (!fileMode) keepPace(paceChoice);
      d.querySelectorAll('[data-pace]').forEach((x) => {
        x.setAttribute('aria-pressed', String(x === b));
      });
    });
  });
}
/** Saved individual refusals stay visible after native reload; this notice grants no write permission. */
function carryNotice() {
  const blocked = s?.chapter?.blocked ?? [];
  if (!blocked.length) return '';
  const names = blocked.map(
    (b) => ALLOCATION.find((c) => c.castId === b.castId)?.name ?? 'someone from another game',
  );
  const diagnostics =
    new URLSearchParams(location.search).get('lab') === '1'
      ? `<ul>${blocked.map((b) => `<li>${esc(b.reason)}</li>`).join('')}</ul>`
      : '';
  return `<details class="continuity-notice" role="status"><summary>Saved histories could not carry over: ${esc(names.join(', '))}.</summary><p>They start this game new, without their past from other games. Their saved past stays on this device.</p>${diagnostics}</details>`;
}

function firstWatchGuide() {
  return `<details class="first-watch-guide"><summary>How to play the first watch</summary>
    <p>${firstWatch.goal} ${durationWords()}</p>
    <ol><li>${firstWatch.level}</li>
    <li>Check the time beside the reading. Dai can be wrong. Tap the level to ask him to read it again.</li>
    <li>Tap the gate to choose how far to open it. ${firstWatch.gate}</li></ol></details>`;
}

function gameMenu() {
  if (fileMode) {
    writeSave();
    const d = dialog(
      'file-menu',
      'Game menu',
      `<p>Progress stays in memory. Download this run before closing the page.</p>${firstWatchGuide()}${paceSetting()}<button id="file-download">Download this run</button><button id="choose-another">Choose another file</button>${recordSwitch('record-file-menu')}<p>Recording links new play across games on this device. Your browser’s privacy signal keeps recording off unless you choose to turn it on.</p>`,
      '<button class="primary" id="dialog-back">Resume current file</button>',
    );
    bindRecord(d, 'record-file-menu');
    bindPace(d);
    d.querySelector('#file-download')?.addEventListener('click', download);
    d.querySelector('#choose-another')?.addEventListener('click', () => {
      d.remove();
      fileChooser();
    });
    d.querySelector('#dialog-back')?.addEventListener('click', writeSave);
    return;
  }
  writeSave();
  const d = dialog(
    'game-menu',
    `Game menu${s ? ` · ${planOf(s).title} ${clock(s.minute)}` : ''}`,
    `<p>Time stops while this menu is open.</p>${firstWatchGuide()}${carryNotice()}
    ${paceSetting()}${s?.dawns.length ? '<button class="reading-row" id="mornings">This week’s mornings</button>' : ''}<button class="reading-row" id="to-title">To the title page</button>
    <button class="reading-row" id="send-word">Feedback</button><button class="reading-row" id="fullscreen">Full screen</button><a class="reading-row" href="${GAMES}" target="_top">All games</a>${recordSwitch('record-menu')}<button id="menu-new">New game</button><div id="menu-confirm" hidden><p>Start a new game? This replaces your saved watch after the new game is ready.</p><button id="menu-confirm-new">Yes, start again</button><button id="menu-cancel-new">Cancel</button></div>${helpFooter()}`,
    '<button class="primary" id="dialog-back">Resume</button>',
  );
  d.querySelector('#run-download')?.addEventListener('click', download);
  siteMark(d.querySelector('.dialog-body > a.reading-row'));
  d.querySelector('#menu-new')?.addEventListener('click', () => {
    required(d.querySelector<HTMLElement>('#menu-confirm')).hidden = false;
  });
  d.querySelector('#menu-cancel-new')?.addEventListener('click', () => {
    required(d.querySelector<HTMLElement>('#menu-confirm')).hidden = true;
  });
  d.querySelector('#menu-confirm-new')?.addEventListener('click', () => void beginWeek());
  bindRecord(d, 'record-menu');
  bindPace(d);
  d.querySelector('#to-title')?.addEventListener('click', title);
  d.querySelector('#send-word')?.addEventListener('click', sendWord);
  d.querySelector('#fullscreen')?.addEventListener('click', () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
  });
  d.querySelector('#mornings')?.addEventListener('click', mornings);
}
function mornings() {
  if (!s) return;
  const d = dialog(
    'mornings',
    'This week’s mornings',
    [...s.dawns]
      .reverse()
      .map(
        (dawn) =>
          `<button class="reading-row" data-morning="${dawn.night}">${nightTitle(dawn.night)} · first light ▸</button>`,
      )
      .join(''),
  );
  d.querySelectorAll<HTMLButtonElement>('[data-morning]').forEach((b) => {
    b.addEventListener('click', () => {
      const morning = s?.dawns.find((x) => x.night === Number(b.dataset.morning));
      if (!morning) return;
      const page = dialog('past-morning', `${nightTitle(morning.night)} · first light`, reportBody(morning));
      drawDawn(page.querySelector('#chart') as HTMLCanvasElement, morning);
      page.querySelector('#dialog-back')?.addEventListener('click', mornings);
    });
  });
  d.querySelector('#dialog-back')?.addEventListener('click', gameMenu);
}
function feedbackName() {
  try {
    return localStorage.getItem('hf-lab-feedback-name:glance') ?? '';
  } catch {
    return '';
  }
}
function sendWord() {
  let sent = false;
  let feedbackLabel: FeedbackLabel | undefined;
  const d = dialog(
    'feedback',
    'Feedback',
    `<p>Send a note about this game. Recorded play links across games on this device. You can switch recording off in the menu.</p>
    <div class="verdicts" role="group" aria-label="Your verdict">${[
      ['keep', "I'd keep playing"],
      ['mixed', 'Not sure'],
      ['quit', "I'd stop here"],
    ]
      .map(([id, label]) => `<button data-verdict="${id}" aria-pressed="false">${label}</button>`)
      .join('')}</div>
    <div class="verdicts" role="group" aria-label="What is happening?">${Object.entries(FEEDBACK_LABELS)
      .map(
        ([label, words]) =>
          `<button data-feedback-label="${label}" aria-pressed="false">${esc(words)}</button>`,
      )
      .join('')}</div>
    <label class="feedback-note">What happened? What did you want to do? What got in the way?<textarea id="feedback-note" rows="4"></textarea></label>
    <label>Your name (optional)<input id="feedback-name" type="text" maxlength="60" value="${esc(feedbackName())}" autocomplete="name"></label><p class="soft">A name links this device’s past and future play history. Leave it empty to avoid linking a name to your play history.</p>
    <p class="soft">We send your note, verdict and optional name. With recording off, we send no run or linked history unless you choose to share it below. <a href="${PRIVACY}" target="_blank" rel="noopener">Lab privacy</a></p><p id="feedback-result" role="status"></p>`,
    '<button id="feedback-back">← Back</button><button class="primary" id="feedback-send">Submit</button>',
  );
  const back = d.querySelector('#feedback-back');
  if (back) d.querySelector('.dialog-head')?.prepend(back);
  const feedbackRun = () => {
    try {
      return s ? exportRun(s, FRAMEWORK_VERSION) : {};
    } catch {
      return undefined;
    }
  };
  const personaChoice = feedbackPersonaControl(lab);
  if (personaChoice) d.querySelector('textarea')?.closest('label')?.after(personaChoice);

  let verdict = '';
  const send = d.querySelector('#feedback-send') as HTMLButtonElement;
  const update = () => {
    send.disabled = false;
  };
  update();
  d.querySelector('#feedback-back')?.addEventListener('click', gameMenu);
  d.querySelector('#keep-copy')?.addEventListener('click', download);
  d.querySelectorAll<HTMLButtonElement>('[data-verdict]').forEach((b) => {
    b.addEventListener('click', () => {
      verdict = verdict === b.dataset.verdict ? '' : required(b.dataset.verdict);
      d.querySelectorAll<HTMLButtonElement>('[data-verdict]').forEach((x) => {
        x.setAttribute('aria-pressed', String(x.dataset.verdict === verdict));
      });
    });
  });
  d.querySelectorAll<HTMLButtonElement>('[data-feedback-label]').forEach((button) => {
    button.addEventListener('click', () => {
      if (sent || send.disabled) return;
      const label = button.dataset.feedbackLabel as FeedbackLabel;
      feedbackLabel = feedbackLabel === label ? undefined : label;
      d.querySelectorAll<HTMLButtonElement>('[data-feedback-label]').forEach((other) => {
        other.setAttribute('aria-pressed', String(other.dataset.feedbackLabel === feedbackLabel));
      });
    });
  });
  send.addEventListener('click', async () => {
    if (sent) {
      closeDialogs();
      return;
    }
    send.disabled = true;
    const note = (d.querySelector('#feedback-note') as HTMLTextAreaElement).value;
    const who = (d.querySelector('#feedback-name') as HTMLInputElement).value.trim().slice(0, 60);
    try {
      const text = `${verdict ? `[${verdict}] ` : ''}${note}`;
      const message = feedbackLabel
        ? [FEEDBACK_LABELS[feedbackLabel], text].filter(Boolean).join('\n\n')
        : text;
      const sharePlay = feedbackSharePlay(personaChoice);
      const options = { name: who, run: feedbackRun(), sharePlay };
      const receipt =
        feedbackLabel && !text
          ? await sendFeedbackLabel(lab, feedbackLabel, options)
          : await lab.sendFeedback(message, options);
      const sentMessage = `Sent. Your note is stored. Reference ${receipt}.`;
      try {
        localStorage.setItem('hf-lab-feedback-name:glance', who);
      } catch {
        /* The note was stored even when this device cannot remember its name. */
      }
      sent = true;
      required(d.querySelector('#feedback-result')).textContent = sentMessage;
      send.textContent = 'Back to the desk';
      send.disabled = false;
    } catch {
      required(d.querySelector('#feedback-result')).textContent =
        'We could not send your feedback. Please try again.';
      update();
    }
  });
}

// ---------- the watch ----------

function watch() {
  destroyStage();
  if (!s) return;
  lab.screen(`night ${s.night}: watch`);
  homePlay('glance', Date.now());
  sheet = null;
  sheetKey = '';
  note = '';
  chosen = null;
  requestWake();
  writeSave();
  readUntil = gameNow() + 6000;
  screen = 'watch';
  skipUntil = 0;
  const goal = watchGoal(s.night);
  app.innerHTML = `<div class="watch lk-stage">${topbar('<span id="night"></span> · <span class="clock" id="clock"></span>')}
    ${goal ? `<p id="desk-goal">${esc(goal)}</p>` : ''}
    <div class="desk">
      <div class="desk-picture"><canvas id="scene" class="scene lk-scene" aria-label="The dam, as reported"></canvas>
        <div class="board" id="board"></div></div>
      <div class="desk-context"><div class="people lk-strip" id="people"></div>
        <div id="radio"><div class="log" id="log" role="log" aria-label="The radio log"></div></div>
        <div id="next-step"></div>
        <div class="actionbar" id="skip-bar"><span id="clock-rate" role="status"></span><button id="skip">Skip ⏩</button></div></div>
    </div>
    <div class="sheet lk-sheet" id="sheet" hidden></div></div>`;
  bindTopbar();
  document.getElementById('skip')?.addEventListener('click', () => {
    if (!s) return;
    skipUntil = skipUntil ? 0 : s.minute + 60;
    if (!skipUntil) readUntil = gameNow() + 6000;
    carry = 0;
    drawTop();
  });
  document.getElementById('people')?.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>('.chip');
    if (chip?.dataset.k) openSheet({ kind: 'keeper', who: chip.dataset.k as KeeperId });
    else if (chip?.dataset.inn) openSheet({ kind: 'inn' });
  });
  document.getElementById('board')?.addEventListener('click', (e) => {
    const tile = (e.target as HTMLElement).closest<HTMLElement>('[data-g]');
    if (tile?.dataset.g) openGauge(tile.dataset.g as Gauge);
  });
  document.getElementById('next-step')?.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest<HTMLElement>('[data-clear], [data-open]');
    if (button?.dataset.clear) ask(button.dataset.clear as KeeperId, 'clear', undefined, false);
    else if (button?.dataset.open) openGauge(button.dataset.open as Gauge);
  });
  keepNewestLine(document.getElementById('radio'));
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  canvas.addEventListener('click', (e) => {
    if (!s) return;
    const r = canvas.getBoundingClientRect();
    const hit = sceneHit(s, e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    if (hit === 'inn') openGauge('bridge');
    else if (hit === 'dam') openGauge('level');
    else if (hit) openSheet({ kind: 'keeper', who: hit });
  });
  stage = watchStage(required(app.querySelector<HTMLElement>('.watch')), (rect) => {
    sceneBounds = rect;
    if (s) drawScene(canvas, s, fx, gameNow(), rect);
  });
  stage.sheet(null);
  drawAll();
  last = gameNow();
  carry = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

/** The man the player last chose stays chosen, whether or not he answers. Otherwise it is whoever is free. */
function freeKeeper(st: GameState): KeeperId {
  const on = planOf(st).keepers;
  if (chosen && on.includes(chosen)) return chosen;
  const awake = on.filter((id) => !keeperAsleep(st, id));
  return awake.find((id) => !keeperOf(st, id).job) ?? awake[0] ?? on[0] ?? 'dai';
}

function openGauge(gauge: Gauge) {
  if (!s) return;
  if (gauge === 'bridge') openSheet({ kind: 'inn' });
  else openSheet({ kind: 'gauge', gauge, who: freeKeeper(s) });
}

const held = () => !!document.querySelector('dialog[open], .hflab-veil, #about:popover-open');

async function frame(now: number) {
  if (!s) return;
  const t = gameTime(now);
  const elapsed = Math.max(0, t - last);
  const dt = Math.min(0.25, elapsed / 1000);
  const state = s;
  const owner = displayOwner(state);
  const runId = continuity.runId;
  const current = () =>
    s === state && displayOwner(state) === owner && continuity.runId === runId && screen === 'watch';
  const paused = held();
  if (paused) {
    skipUntil = 0;
    carry = 0;
  }
  if ((paused || sheet) && readUntil > last) readUntil += elapsed;
  last = t;
  if (s.phase === 'watch' && !paused && !mutating) {
    const rateNow = () => playback(sheet !== null, t < readUntil, selectedRate, skipUntil > 0).rate;
    const rate = rateNow();
    if (rate === 0) carry = 0;
    carry += dt * rate;
    const permitted = () =>
      current() && !document.hidden && !held() && !mutating && state.phase === 'watch' && rateNow() === rate;
    while (carry >= 1 && state.phase === 'watch') {
      if (!permitted()) {
        carry = 0;
        break;
      }
      carry -= 1;
      const before = eventStamp(s);
      const advanced = await stepNow(state);
      if (!current()) {
        carry = 0;
        return;
      }
      if (!advanced || !permitted()) {
        carry = 0;
        break;
      }
      if (eventStamp(s) !== before || (skipUntil > 0 && s.minute >= skipUntil)) {
        skipUntil = 0;
        readUntil = t + 6000;
        carry = 0;
        break;
      }
    }
    if (s.flashes.length > seenFlashes) {
      seenFlashes = s.flashes.length;
      fx.flashAt = t;
    }
    // mutateNow has already drawn and saved each minute.
    drawTop();
    drawPicture(t);
  }
  if (s.phase !== 'watch') {
    writeSave();
    releaseWake();
    dawn();
    return;
  }
  raf = requestAnimationFrame(frame);
}

function drawPicture(t: number) {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  if (canvas && s) drawScene(canvas, s, fx, t, sceneBounds);
}

function drawAll() {
  drawTop();
  drawBoard();
  drawLog();
  drawSheet();
  drawPicture(gameNow());
}

function drawTop() {
  if (!s) return;
  words(document.getElementById('night'), `${planOf(s).title} night`);
  words(document.getElementById('clock'), clock(s.minute));
  words(
    document.getElementById('clock-rate'),
    note || playback(sheet !== null, gameNow() < readUntil, selectedRate, skipUntil > 0).reason,
  );
  words(document.getElementById('skip'), skipUntil ? 'Stop' : 'Skip ⏩');
}

/** A short receipt beside Skip. It clears by itself. */
let note = '';
let noteTimer = 0;
function tell(text: string) {
  note = text;
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => {
    note = '';
    drawTop();
  }, 6000);
  drawTop();
}

function drawBoard() {
  if (!s) return;
  const board = document.getElementById('board');
  const pressed = sheet?.kind === 'gauge' ? sheet.gauge : sheet?.kind === 'inn' ? 'bridge' : null;
  if (board) patch(board, tiles(s, pressed));
  const crew = document.getElementById('people');
  if (crew)
    patch(crew, people(s, sheet?.kind === 'keeper' ? sheet.who : sheet?.kind === 'inn' ? 'inn' : null));
}

/** When a note takes room from the radio, a reader at its newest line stays there. */
function keepNewestLine(el: HTMLElement | null) {
  if (!el || typeof ResizeObserver === 'undefined') return;
  let height = el.clientHeight;
  new ResizeObserver(() => {
    const atEnd = el.scrollHeight - el.scrollTop - height <= 4;
    height = el.clientHeight;
    if (atEnd) el.scrollTop = el.scrollHeight;
  }).observe(el);
}

function drawLog() {
  if (!s) return;
  const st = s;
  const el = document.getElementById('log');
  if (!el) return;
  const lines = feedLines(st);
  const key = lines.map((x) => `${x.at}${x.text}`).join('|');
  if (el.dataset.k !== key) {
    el.dataset.k = key;
    patch(
      el,
      lines
        .map((x) => {
          const report =
            x.kind === 'report' ? st.reports.findLast((r) => r.who === x.who && r.at <= x.at) : undefined;
          const spoke = x.who !== 'narrator' && x.who !== 'radio';
          const body = spoke ? hand(x.text, report ? 1 - report.clarity : 0, x.at) : esc(x.text);
          const kind = spoke ? 'p' : x.who === 'radio' ? 'r' : 'n';
          const name = speaker(x);
          return `<div class="line ${kind}"><span class="t">${clock(x.at)}</span> ${name ? `<b>${name}</b> ` : ''}<span class="${spoke ? 'hand' : ''}">${body}</span></div>`;
        })
        .join(''),
    );
    const radio = document.getElementById('radio');
    if (radio) radio.scrollTop = radio.scrollHeight;
  }
  drawNextStep();
}

/** Under the radio: the one thing to press first, what to do with the first figure, or the tree on the screen. */
function drawNextStep() {
  const el = document.getElementById('next-step');
  if (!s || !el || el.querySelector('.holding')) return;
  const first = nobodyHasRead(s);
  const gateNext =
    s.night === 1 && !!s.board.level && !s.inputs.some((i) => i.kind === 'ask' && i.job === 'gate');
  const html = first
    ? `<div class="first-call"><p>${firstWatch.level}</p>${verbButtons([{ h: deskHint(s, 'dai', 'level'), label: 'Ask Dai to read the level' }])}</div>`
    : gateNext
      ? `<div class="first-call"><p>${firstWatch.gate}</p><button data-open="gate">Set the gate</button></div>`
      : treeRow(s);
  const before = el.dataset.h;
  patch(el, html);
  el.dataset.h = html;
  if (first && !before?.includes('data-job')) {
    const button = el.querySelector<HTMLButtonElement>('[data-job]');
    if (button) bindHold(button, (insist) => ask('dai', 'level', undefined, insist));
  }
}

// ---------- sheets ----------

function openSheet(sh: Sheet) {
  const same = JSON.stringify(sheet) === JSON.stringify(sh);
  sheet = sh;
  stage?.sheet(
    sh
      ? sh.kind === 'gauge'
        ? `gauge-${sh.gauge}-${sh.who}`
        : sh.kind === 'keeper'
          ? `keeper-${sh.who}`
          : 'inn'
      : null,
  );
  skipUntil = 0;
  sheetKey = '';
  carry = 0;
  drawSheet();
  if (!same && sh) {
    const panel = document.getElementById('sheet');
    if (panel) panel.scrollTop = 0;
  }
  drawBoard();
  drawTop();
}

function drawSheet() {
  if (!s) return;
  const el = document.getElementById('sheet');
  if (!el || el.querySelector('.holding')) return;
  el.hidden = !sheet;
  if (!sheet) {
    sheetKey = '';
    el.innerHTML = '';
    return;
  }
  // A minute changes words, not controls. Patch the existing page when its controls are the same.
  const structure = `${JSON.stringify(sheet)}|${s.treeKnown && s.water.blocked}|${s.board.gate?.value}|${JSON.stringify(s.standing)}`;
  const fresh = sheetKey !== structure;
  sheetKey = structure;
  const html = sheet.kind === 'inn' ? innSheet(s) : keeperSheet(s, sheet);
  if (!fresh) {
    patch(el, html);
    return;
  }
  el.innerHTML = html;
  bindSheet(el);
}

const sheetHead = (title: string, words: string) =>
  `<div class="who"><h2>${title}</h2><button class="x" id="x" aria-label="Close">×</button></div>${words ? `<p class="soft">${esc(words)}</p>` : ''}`;

function innSheet(st: GameState): string {
  const warned = st.warnedAt !== null;
  const ringing = st.nerys.ringing !== null;
  return `${sheetHead('The Bridge Inn', 'Nerys looks at the river from the stone steps behind the inn. Water over the top step is in Mill Lane. After that it reaches the square.')}
    <div class="verbs one">
      <button id="ring" ${ringing ? 'disabled' : ''}><span>Call Nerys</span><span class="h">${ringing ? 'She has gone to look.' : st.nerys.phoneOff && st.nerys.calls > 0 ? 'The line was engaged. Her phone is off the hook.' : 'Ask how high the river is.'}</span></button>
      <button id="warn" ${warned ? 'disabled' : ''}><span class="fill"></span><span>Warn Mill Lane</span><span class="h">${warned ? `The warden was sent at ${clock(st.warnedAt ?? 0)}.` : `Hold to send the warden. ${warningWords(st)}`}</span></button>
    </div>${lastReadings(st, 'bridge')}${doubtButton(st, st.board.bridge)}`;
}

/** What a warning is worth tonight, as the warden would tell the desk. */
export function warningWords(st: GameState): string {
  if (st.distrust === 0)
    return 'People need about half an hour to carry their things upstairs. If the river stays low, they were got up for nothing.';
  if (st.distrust === 1) return 'They were got up for nothing once. This time they will need about an hour.';
  return 'They were got up for nothing twice. The warden doubts that they will get up again.';
}

function keeperSheet(st: GameState, sh: Exclude<Sheet, null | { kind: 'inn' }>): string {
  const who = sh.who;
  const crew = planOf(st).keepers;
  const crewRow =
    sh.kind === 'gauge' && crew.length > 1
      ? `<div class="crew" role="group" aria-label="Who goes">${crew
          .map(
            (id) =>
              `<button data-who="${id}" aria-pressed="${id === who}"><b>${NAMES[id]}</b> <span class="soft">${esc(doing(st, id))}</span></button>`,
          )
          .join('')}</div>`
      : '';
  const calling = callExplanation(st, who);
  const callNote = calling ? `<p class="soft call-note">${esc(calling)}</p>` : '';
  if (sh.kind === 'gauge' && sh.gauge === 'gate') {
    const report = st.board.gate;
    const options = gateTargets(TURNS, report?.value);
    return `${sheetHead('The gate', `${report ? `The gate is ${report.value ? `open by ${turnsIn(report.value)}` : 'shut'}, as ${readerName(report)} told me at ${clock(report.at)}. ` : ''}More turns let out more water. It reaches the town about forty minutes later.`)}${crewRow}
      <div class="verbs turns">${options
        .map((t) => {
          const h = deskHint(st, who, 'gate', t);
          return `<button data-job="gate" data-t="${t}"><span class="fill"></span><span>${t === 0 ? 'Shut' : `${t} ${t === 1 ? 'turn' : 'turns'}`}</span><span class="h ${h.verdict === 'refused' ? 'no' : ''}">${esc(h.short)}${h.minutes ? ` About ${h.minutes} min.` : ''}</span></button>`;
        })
        .join(
          '',
        )}</div><p class="soft">Tap to ask. Hold to insist. Insisting costs some of his trust.</p>${callNote}${standingForm(st, who)}`;
  }
  if (sh.kind === 'gauge') {
    const job: Job = sh.gauge === 'weir' ? 'weir' : 'level';
    return `${sheetHead('The level', `At ${LIP.toFixed(1)} the water runs over the spillway lip. At ${CREST.toFixed(1)} it goes over the top, and the dam is lost.`)}${crewRow}
      ${verbButtons([{ h: deskHint(st, who, job), label: `Ask ${NAMES[who]} to read the level`, insist: deskHint(st, who, job, undefined, true) }])}
      ${callNote}${lastReadings(st, sh.gauge)}${doubtButton(st, st.board[sh.gauge])}${observation(st)}`;
  }
  const jobs: { job: Job; label: string }[] = [
    { job: 'level', label: 'Read the level' },
    ...(planOf(st).weir ? [{ job: 'weir' as const, label: 'Read the weir' }] : []),
    ...(st.treeKnown && st.water.blocked ? [{ job: 'clear' as const, label: 'Clear the tree' }] : []),
    { job: 'stove', label: 'Sit by the stove' },
    { job: 'nap', label: 'Take a nap' },
  ];
  const weir = st.board.weir;
  return `${sheetHead(NAMES[who], `${CAST[who].role} Now: ${doing(st, who)}.`)}
    <div class="verbs grid">${jobs.map((j) => verb({ h: deskHint(st, who, j.job), label: j.label })).join('')}</div>${callNote}
    ${planOf(st).weir ? `<p class="soft">The weir is upstream. Its gauge shows how much water is on its way. ${weir ? `Last figure: ${weir.value.toFixed(2)}, ${readerName(weir)}, ${readingTime(weir)}.` : ''}</p>` : ''}`;
}

/** An order the keeper carries out by himself, also while the radio is out. It shows what stands now. */
function standingForm(st: GameState, who: KeeperId): string {
  const now = st.standing[who];
  const options = (values: number[], label: (v: number) => string, chosen: number) =>
    values.map((v) => `<option value="${v}" ${v === chosen ? 'selected' : ''}>${label(v)}</option>`).join('');
  const state = !now
    ? 'None now.'
    : now.used !== undefined
      ? `He carried out the last one at ${clock(now.used)}.`
      : `He has one: at ${now.threshold.toFixed(1)} or more, he opens the gate to ${turnsIn(now.target)}.`;
  return `<section class="standing" aria-label="Standing order"><h3>Standing order for ${NAMES[who]}</h3><p>${state} He can follow it while the radio is out. It only ever opens the gate further.</p>
    <p class="standing-row"><label>If he reads <select id="standing-threshold">${options([4, 4.5, 5, 5.5], (v) => v.toFixed(1), now?.threshold ?? 5)}</select></label> <label>open to <select id="standing-target">${options([1, 2, 3, 4, 5, 6], (v) => turnsIn(v), now?.target ?? Math.min(6, (st.board.gate?.value ?? 2) + 1))}</select></label></p>
    <div class="standing-row"><button data-stand="${who}" ${st.radioOut ? 'disabled' : ''}>Give this order</button>${now && now.used === undefined ? `<button data-unstand="${who}" ${st.radioOut ? 'disabled' : ''}>Take it back</button>` : ''}</div></section>`;
}

function bindSheet(el: HTMLElement) {
  el.onclick = (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
    if (!s || !sheet || !target || target.disabled) return;
    if (target.id === 'x') openSheet(null);
    else if (target.id === 'reading-note') void markReading(target);
    else if (target.id === 'ring') send({ kind: 'ring' });
    else if (target.dataset.who && sheet.kind === 'gauge') {
      chosen = target.dataset.who as KeeperId;
      openSheet({ ...sheet, who: chosen });
    } else if (target.dataset.stand)
      send({
        kind: 'standing',
        keeper: target.dataset.stand as KeeperId,
        threshold: Number(el.querySelector<HTMLSelectElement>('#standing-threshold')?.value),
        target: Number(el.querySelector<HTMLSelectElement>('#standing-target')?.value),
      });
    else if (target.dataset.unstand)
      send({ kind: 'cancel-standing', keeper: target.dataset.unstand as KeeperId });
  };
  el.querySelectorAll<HTMLButtonElement>('[data-job]').forEach((button) => {
    bindHold(button, (insist) => {
      if (!sheet || sheet.kind === 'inn') return;
      ask(
        sheet.who,
        button.dataset.job as Job,
        button.dataset.t === undefined ? undefined : Number(button.dataset.t),
        insist,
      );
    });
  });
  const warn = el.querySelector<HTMLButtonElement>('#warn');
  if (warn)
    bindHold(warn, (long) => {
      if (long) send({ kind: 'warn' });
      else warn.classList.add('nudge');
    });
}

/** Sends one thing to the watch and goes back to the radio, where the answer comes. */
function send(input: NewInput) {
  if (!s) return;
  void inputNow(s, input);
  openSheet(null);
}

/** A personal desk note. It does not tell the keeper or reveal whether a report is right. */
function doubtButton(st: GameState, report: Report | null): string {
  if (!report) return '';
  return `<div class="reading-note"><button id="reading-note" data-report="${st.reports.indexOf(report)}" aria-pressed="${report.doubted === true}">${report.doubted ? 'Take back my doubt' : 'I doubt this figure'}</button><span class="soft">${report.doubted ? 'I wrote a question mark beside it.' : 'A note for the morning. Nobody else sees it.'}</span></div>`;
}
async function markReading(button: HTMLButtonElement) {
  const state = s;
  if (!state) return;
  const marked = button.getAttribute('aria-pressed') !== 'true';
  openSheet(null);
  const taken = await inputNow(state, { kind: 'doubt', report: Number(button.dataset.report), marked });
  if (taken === undefined || s !== state) return;
  tell(
    !taken
      ? 'Your note could not be saved.'
      : marked
        ? 'You wrote a question mark beside that figure.'
        : 'You took back your doubt.',
  );
}

/** The last figures for one gauge, newest first: who read it, when, and what he said. */
export function lastReadings(st: GameState, gauge: Gauge): string {
  const from = watchFrom(st.night) - 1;
  const got = st.reports.filter((r) => r.gauge === gauge && !st.held.includes(r) && r.at >= from).slice(-4);
  if (!got.length) return '<p class="soft">Nobody has read it yet tonight.</p>';
  return `<ul class="readings">${got
    .reverse()
    .map(
      (r) =>
        `<li><span class="t">${clock(r.wrote)}</span> ${readerName(r)}: <b>${printed(r, gauge)}</b>${r.at - r.wrote >= 10 ? `, told me at ${clock(r.at)}` : ''}${r.doubted ? ' (doubted)' : ''}</li>`,
    )
    .join('')}</ul>`;
}

/** The last lightning, drawn against the last figure. Both carry their number and their time. */
function observation(st: GameState): string {
  const flash = st.flashes.at(-1);
  if (!flash) return '';
  const report = st.board.level;
  const y = (level: number) => Math.round(Math.max(22, Math.min(112, 22 + (6 - level) * 30)));
  const seen = y(flash.level);
  const said = report ? y(report.value) : null;
  // Two close lines keep their labels apart: the higher line has its label above, the lower one below.
  const above = said === null || seen <= said;
  return `<section id="observation" aria-label="What the lightning showed">
    <p>Lightning showed me the dam wall at ${clock(flash.at)}.</p>
    <svg viewBox="0 0 300 130" role="img" aria-label="The lightning showed ${flash.level.toFixed(1)} at ${clock(flash.at)}.${report ? ` ${readerName(report)} said ${report.value.toFixed(1)} at ${clock(report.wrote)}.` : ''}">
      <path d="M262 128V22H282L296 128" fill="none" stroke="currentColor"/>
      <path d="M4 22H262" stroke="currentColor" stroke-dasharray="2 5"/><text x="4" y="14">Top of the dam, 6.0</text>
      <path d="M4 ${seen}H262" stroke="var(--rope)" stroke-width="3" stroke-dasharray="6 4"/><text x="4" y="${above ? seen - 5 : seen + 15}">Lightning ${flash.level.toFixed(1)}</text>
      ${report && said !== null ? `<path d="M4 ${said}H262" stroke="var(--sky)" stroke-width="2"/><text x="140" y="${above ? said + 15 : said - 5}">${readerName(report)} ${report.value.toFixed(1)}, ${clock(report.wrote)}</text>` : ''}
    </svg></section>`;
}

/** Describe the call before commitment; sleeping and radio silence do not promise queued work. */
function deskHint(st: GameState, who: KeeperId, job: Job, target?: number, insist = false): Hint {
  const h = hint(st, who, job, target, insist);
  if (st.radioOut) return { ...h, short: 'The radio is out.', minutes: 0, forecast: '' };
  if (keeperAsleep(st, who))
    return { ...h, short: 'He does not answer. Call him.', minutes: 0, forecast: '' };
  return h;
}

/**
 * True on the first night while no level has been reported and no request is under way. If he refuses, or
 * does something else first, the request comes back, so there is always something to press.
 */
function nobodyHasRead(st: GameState): boolean {
  if (st.night !== 1 || st.board.level) return false;
  if (st.inputs.slice(st.applied).some((i) => i.kind === 'ask')) return false;
  return !planOf(st).keepers.some((id) => {
    const k = keeperOf(st, id);
    return !!k.pending || !!k.deferred || (!!k.job && k.job.job !== 'stove' && k.job.job !== 'nap');
  });
}

/** What a new call does to the work he is doing. Said once for the sheet, before anything is pressed. */
export function callExplanation(st: GameState, who: KeeperId): string {
  if (st.radioOut || keeperAsleep(st, who)) return '';
  const k = keeperOf(st, who);
  const under = (k.pending ?? k.owed ?? k.deferred)?.job ?? k.job?.job;
  if (!under || under === 'stove' || under === 'nap') return '';
  return `A new order takes the place of the one ${NAMES[who]} has now: ${jobWords(under, k.pending?.target ?? k.owed?.target ?? k.deferred?.target ?? k.job?.target)}.`;
}

interface Verb {
  h: Hint;
  label: string;
  insist?: Hint;
}
const verb = ({ h, label, insist }: Verb) =>
  `<button data-job="${h.job}"><span class="fill"></span><span>${esc(label)}</span><span class="h ${h.verdict === 'refused' ? 'no' : ''}">${esc(h.short)}${h.minutes && h.job !== 'stove' && h.job !== 'nap' ? ` About ${h.minutes} min.` : ''}${insist && insist.verdict !== 'unknown' && insist.verdict !== h.verdict ? ` If you hold: ${esc(insist.short)}` : ''}</span></button>`;
const verbButtons = (items: Verb[]) => `<div class="verbs one">${items.map(verb).join('')}</div>`;

function bindHold(b: HTMLButtonElement, go: (insist: boolean) => void) {
  let timer = 0;
  let fired = false;
  b.addEventListener('click', (e) => {
    if (e.detail === 0) go(false);
  });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('pointerdown', () => {
    fired = false;
    b.classList.add('holding');
    timer = window.setTimeout(() => {
      fired = true;
      b.classList.remove('holding');
      go(true);
    }, 500);
  });
  const cancel = () => {
    clearTimeout(timer);
    b.classList.remove('holding');
  };
  b.addEventListener('pointerleave', cancel);
  b.addEventListener('pointercancel', cancel);
  b.addEventListener('pointerup', () => {
    const held = b.classList.contains('holding');
    cancel();
    if (!fired && held) go(false);
  });
}

function ask(who: KeeperId, job: Job, target: number | undefined, insist: boolean) {
  chosen = who;
  send({ kind: 'ask', keeper: who, job, insist, ...(target === undefined ? {} : { target }) });
}

// ---------- dawn ----------

function dawn() {
  destroyStage();
  if (!s) return;
  cancelAnimationFrame(raf);
  const d = s.dawns.at(-1);
  if (!d) return;
  const next = WEEK[d.night] ?? null;
  lab.screen(`night ${d.night}: dawn`);
  lab.milestone(`night ${d.night} done`);
  screen = 'dawn';
  app.innerHTML = `<div class="page screen dawn">${topbar(`${planOf(s).title} · first light`)}<div class="page-body">
    ${reportBody(d)}
    </div><div class="actionbar">
      ${fileMode ? '' : '<button id="practice">Try this night again for practice</button>'}
      ${s.phase === 'dawn' && next ? `<button class="primary" id="next">${esc(next.title)} night</button>` : ''}
      ${s.phase === 'end' ? '<button class="primary" id="end">What became of them</button>' : ''}
    </div>
  </div>`;
  bindTopbar();
  const chart = document.getElementById('chart') as HTMLCanvasElement;
  drawDawn(chart, d);
  document.getElementById('next')?.addEventListener('click', async () => {
    if (!s) return;
    const current = s;
    const owner = displayOwner(current);
    const runId = continuity.runId;
    if (!(await inputNow(current, { kind: 'next' }))) return;
    if (s !== current || displayOwner(current) !== owner || continuity.runId !== runId) return;
    if (current.phase === 'watch') watch();
    else dawn();
  });
  document.getElementById('practice')?.addEventListener('click', practiceDialog);
  document.getElementById('end')?.addEventListener('click', ending);
  document.getElementById('export')?.addEventListener('click', download);
  document.getElementById('send')?.addEventListener('click', sendWord);

  window.scrollTo(0, 0);
}

function practiceDialog() {
  if (fileMode) return;
  if (!s || s.phase === 'watch') return;
  const actual = s;
  const d = dialog(
    'practice',
    'Try a different opening request',
    '<p>Your watch stays in the logbook. Practice starts with the same people and weather as that night. You can ask for a different gate setting at the start. The keeper may refuse. Practice does not change your saved watch.</p><label for="practice-turns">Opening gate request</label><select id="practice-turns">' +
      Array.from({ length: 7 }, (_, n) => `<option value="${n}">${n} turns</option>`).join('') +
      '</select><button id="run-practice">Try this request</button><div id="practice-result"></div>',
  );
  const job = new CandidateValidation();
  let attempt = 0;
  const cancel = () => {
    attempt++;
    job.clear();
  };
  d.addEventListener('close', cancel);
  for (const button of d.querySelectorAll('.x,#dialog-back')) button.addEventListener('click', cancel);
  d.addEventListener('click', (event) => {
    if (event.target === d) cancel();
  });
  d.querySelector('#run-practice')?.addEventListener('click', async () => {
    const current = ++attempt;
    const button = d.querySelector<HTMLButtonElement>('#run-practice')!;
    const result = d.querySelector<HTMLElement>('#practice-result')!;
    button.disabled = true;
    result.innerHTML =
      '<p>Trying this request in a separate practice watch…</p><button id="practice-cancel">Cancel</button>';
    result.querySelector('#practice-cancel')?.addEventListener('click', () => {
      cancel();
      result.textContent = 'Practice cancelled. Your saved watch is unchanged.';
      button.disabled = false;
    });
    try {
      const branch = await job.load(exportRun(actual, FRAMEWORK_VERSION));
      const owner = displayOwner(branch);
      if (!owner) throw Error('Practice could not be opened.');
      const outcome = await owner.practice(
        Number(d.querySelector<HTMLSelectElement>('#practice-turns')!.value),
      );
      if (current !== attempt || !result.isConnected) return;
      if (!outcome.dawn) throw Error('No practice morning was reached.');
      result.innerHTML =
        '<p><b>Practice result. Your saved watch has not changed.</b></p>' + reportBody(outcome.dawn);
      drawDawn(result.querySelector('canvas')!, outcome.dawn);
    } catch (error) {
      if (current === attempt && result.isConnected)
        result.innerHTML = `<p>Practice could not be completed. Your saved watch is unchanged.</p>${technicalText(error)}`;
    } finally {
      job.clear();
      if (current === attempt) button.disabled = false;
    }
  });
}
// ---------- the week ----------

// The people of the week go to the browser shelf once for each finished state. The ending says nothing about it.
const endingPublications = new WeakSet<GameState>();
function publishEnding(state: GameState) {
  if (fileMode || endingPublications.has(state)) return;
  endingPublications.add(state);
  void continuity.checkpointAll().catch(() => endingPublications.delete(state));
}
function ending() {
  destroyStage();
  if (!s) return;
  cancelAnimationFrame(raf);
  lab.screen('ending');
  lab.milestone('ending reached');
  screen = 'end';
  const end = endingOf(s);
  app.innerHTML = `<div class="page screen dawn ending">${topbar('The end of the week')}<div class="page-body">
    <h2>${esc(end.title)}</h2>
    <p>${esc(end.opening)}</p>
    ${end.people.map((p) => `<section class="fate" data-fate="${p.id}"><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p></section>`).join('')}
    ${end.choices.length ? `<h3>What I did</h3><ul class="choices">${end.choices.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    <button class="reading-row" id="back">${nightTitle(s.night)}’s morning page ▸</button></div>
    <div class="actionbar ending-actions"><div><button id="send">Feedback</button><button id="export">Download this run</button></div><button class="primary" id="again">${fileMode ? 'Choose another file' : 'New game'}</button></div></div>`;
  bindTopbar();
  publishEnding(s);
  document.getElementById('again')?.addEventListener('click', () => {
    if (fileMode) {
      fileChooser();
      return;
    }
    gameMenu();
    document.getElementById('menu-new')?.click();
  });
  document.getElementById('export')?.addEventListener('click', download);
  document.getElementById('send')?.addEventListener('click', sendWord);
  document.getElementById('back')?.addEventListener('click', dawn);
  window.scrollTo(0, 0);
}

function download() {
  if (!s) return;
  const ex = fileMode ? continuity.exportSession(s) : continuity.export(s);
  const blob = new Blob([JSON.stringify(ex)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `the-glance-${s.seed}-night${s.night}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- phone niceties ----------

async function requestWake() {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: {
        request(t: 'screen'): Promise<{ release(): Promise<void> }>;
      };
    };
    if (nav.wakeLock && !wake) wake = await nav.wakeLock.request('screen');
  } catch {}
}
function releaseWake() {
  wake?.release().catch(() => {});
  wake = null;
}
if (!fileMode) watchShelfPreference(() => continuity.invalidate());
const terminalAttempts = new Set<string>();
function closeOwnedDeaths() {
  if (fileMode || !s || !continuity.shelf.enabled) return;
  for (const person of s.people) {
    const cast = ALLOCATION.find((c) => c.id === person.id);
    const key = `${continuity.runId}/${continuity.generation}/${cast?.castId}`;
    if (
      cast &&
      !person.body.alive &&
      continuity.heads.some((h) => h.castId === cast.castId && !h.terminal) &&
      !terminalAttempts.has(key)
    ) {
      terminalAttempts.add(key);
      void continuity.checkpoint(cast.castId).catch((error) => {
        if (!/stale|parent|conflict/i.test(String(error))) terminalAttempts.delete(key);
      });
    }
  }
}
if (!fileMode)
  watchPersonaCheckpoint(() => {
    if (s?.phase === 'end') void continuity.checkpointAll().catch(() => {});
  });
window.addEventListener('pagehide', () => writeSave());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && sheet && !held()) openSheet(null);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    writeSave();
    cancelAnimationFrame(raf);
  } else if (s && s.phase === 'watch' && app.querySelector('.watch')) {
    last = gameNow();
    raf = requestAnimationFrame(frame);
    requestWake();
  }
});

export const _debug = {
  step: async (n: number) => {
    for (let i = 0; i < n && s && s.phase === 'watch'; i++) await stepNow(s);
    if (s) s.phase === 'watch' ? drawAll() : dawn();
  },
  get state() {
    return s;
  },
  KEEPERS,
};
