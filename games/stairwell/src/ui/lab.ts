import { createLab, FEEDBACK_LABELS, type FeedbackLabel } from '@adam0white/lab-client';
import { feedbackPersonaControl, feedbackSharePlay } from '@adam0white/lab-kit';
import { homePlay } from '../../../../experiments/kit/home.js';
import { siteMark } from '../../../../experiments/kit/mark.js';
import './lab.css';

import { fileLab } from './file-lab.ts';
import { fileMode } from './session-route.ts';

export { fileMode } from './session-route.ts';
export const lab = fileMode === 'file' ? fileLab('stairwell') : createLab({ game: 'stairwell' });

interface MenuOptions {
  getRun: () => unknown;
  beforeOpen: () => void;
  beforeClose?: () => void;
  onClose?: () => void;
  readNotebook?: () => void;
  replayTutorial?: () => void;
  title?: () => void;
  newGame?: () => void;
  speeds?: readonly (readonly [string, number | null])[];
  speed?: () => number | null;
  setSpeed?: (speed: number | null) => void;
  mornings?: { label: string; action: () => void }[];
  importRun?: (file: File) => void;
  hasRun: boolean;
  chooseFile?: () => void;
  chooseRecording?: (allow: boolean) => Promise<void>;
}

const NAME_KEY = 'stairwell-hf-lab-feedback-name';
/** SDK0.5.2 owns the single Recording gate. A complete replay archive cannot
 * be partially redacted while retaining its verification contract. */
async function feedbackRun(getRun: () => unknown): Promise<unknown> {
  try {
    return await getRun();
  } catch {
    return undefined;
  }
}

function stored(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function rememberName(name: string): void {
  try {
    if (name) localStorage.setItem(NAME_KEY, name);
    else localStorage.removeItem(NAME_KEY);
  } catch {
    /* Storage failure does not prevent feedback. */
  }
}
function button(label: string, action: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', action);
  return el;
}
function privacyLink(): HTMLButtonElement {
  return button('Lab privacy', () => {
    const dialog = document.createElement('dialog');
    dialog.className = 'other-ways';
    dialog.setAttribute('aria-label', 'Lab privacy');
    const body = document.createElement('div');
    body.className = 'sheet-body';
    const words = document.createElement('p');
    words.textContent = 'Use Recording in the game menu to choose whether to record your play.';
    const policy = document.createElement('a');
    policy.href = 'https://pocketpicnic.party/about/#privacy';
    policy.target = '_blank';
    policy.rel = 'noopener';
    policy.textContent = 'Read the lab privacy policy (new tab)';
    body.append(words, policy);
    dialog.append(
      body,
      button('Back to game', () => dialog.close()),
    );
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
  });
}
function recordingSwitch(changed: () => void = () => {}): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'sw-recording';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.role = 'switch';
  input.checked = lab.telemetryOn;
  const refresh = () => {
    input.checked = lab.telemetryOn;
  };
  window.addEventListener('hf-lab-preference', refresh);
  input.addEventListener('change', () => {
    lab.setTelemetryOff(!input.checked);
    changed();
  });
  queueMicrotask(() =>
    label
      .closest('dialog')
      ?.addEventListener('close', () => window.removeEventListener('hf-lab-preference', refresh), {
        once: true,
      }),
  );
  label.append(input, 'Recording');
  return label;
}
function dialogShell(kind: 'menu' | 'feedback', title: string, requestClose?: () => void): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = `sw-${kind}`;
  dialog.setAttribute('aria-label', title);
  const heading = document.createElement('header');
  heading.className = 'sw-dialog-header';
  const h2 = document.createElement('h2');
  h2.textContent = title;
  const closeDialog = requestClose ?? (() => dialog.close());
  const close = button('Back', closeDialog);
  heading.append(h2, close);
  dialog.append(heading);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        closeDialog();
    }
  });
  if (requestClose)
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeDialog();
    });
  return dialog;
}

function downloadJson(text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], {
      type: 'application/json',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'stairwell-playtest.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let downloadGame: (() => Promise<void>) | undefined;
export function setRunDownload(download: () => Promise<void>) {
  downloadGame = download;
}
export function downloadRun(run: unknown): void {
  downloadJson(JSON.stringify(run));
}

export function openFeedback(
  getRun: () => unknown,
  onClose?: () => void,
  _chooseRecording?: (allow: boolean) => Promise<void>,
): HTMLDialogElement {
  const dialog = dialogShell('feedback', 'Feedback');
  const form = document.createElement('form');
  form.className = 'sw-feedback-form';
  const body = document.createElement('div');
  body.className = 'sw-feedback-body';
  const lead = document.createElement('p');
  lead.textContent = 'Send a note about this game.';
  const labels = document.createElement('div');
  labels.className = 'row';
  labels.setAttribute('aria-label', 'What is happening?');
  let feedbackLabel: FeedbackLabel | undefined;
  for (const key of Object.keys(FEEDBACK_LABELS) as FeedbackLabel[]) {
    const label = document.createElement('button');
    label.type = 'button';
    label.textContent = FEEDBACK_LABELS[key];
    label.setAttribute('aria-pressed', 'false');
    label.addEventListener('click', () => {
      if (sending || sent) return;
      feedbackLabel = feedbackLabel === key ? undefined : key;
      for (const node of labels.querySelectorAll('button'))
        node.setAttribute('aria-pressed', String(node === label && feedbackLabel === key));
    });
    labels.append(label);
  }
  const verdicts = document.createElement('fieldset');
  verdicts.className = 'sw-feedback-verdict';
  const legend = document.createElement('legend');
  legend.textContent = 'Would you keep playing? (optional)';
  verdicts.append(legend);
  for (const [value, label] of [
    ['keep', "I'd keep playing"],
    ['mixed', 'Not sure'],
    ['quit', "I'd stop here"],
  ]) {
    const choice = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'verdict';
    radio.value = value ?? '';
    choice.append(radio, label ?? '');
    verdicts.append(choice);
  }
  const noteLabel = document.createElement('label');
  noteLabel.textContent = 'What happened? What did you want to do?';
  const note = document.createElement('textarea');
  note.rows = 4;
  noteLabel.append(note);
  const nameLabel = document.createElement('label');
  nameLabel.textContent = 'Your name or tester ID (optional)';
  const name = document.createElement('input');
  name.type = 'text';
  name.maxLength = 60;
  name.autocomplete = 'off';
  name.value = stored(NAME_KEY);
  nameLabel.append(name);
  const nameDetails = document.createElement('details');
  const nameSummary = document.createElement('summary');
  nameSummary.textContent = '+ Add a name';
  nameDetails.append(nameSummary, nameLabel);
  const explanation = document.createElement('p');
  explanation.className = 'soft';
  explanation.textContent =
    'Your name is saved on this device. It labels your player ID and the past and future play history linked to that ID. Leave it empty to use only your player ID.';
  nameDetails.append(explanation);
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'What is sent';
  const preview = document.createElement('p');
  preview.textContent =
    'If Recording is on or you choose Share, your feedback includes a short record of this game: what you did and how it went. It also links your play history across games on this device. Otherwise, only your note, answer and optional name are sent.';
  details.append(summary, preview, privacyLink());
  const preferences = document.createElement('div');
  const status = document.createElement('p');
  status.className = 'sw-feedback-status';
  status.role = 'status';
  const actions = document.createElement('div');
  actions.className = 'sw-dialog-actions';
  const send = document.createElement('button');
  send.type = 'submit';
  send.className = 'primary';
  send.textContent = 'Submit';
  const copy = button('Keep a copy of this run', () => void downloadGame?.());
  try {
    copy.disabled = !getRun();
  } catch {
    copy.disabled = true;
  }
  body.append(lead, labels, verdicts, noteLabel, nameDetails, details, preferences, copy, status);
  actions.append(send);
  form.append(body, actions);
  dialog.append(form);
  let sending = false;
  let sent = false;
  const choice = feedbackPersonaControl(lab);
  if (choice) preferences.append(choice);
  const update = () => {
    send.disabled = !sent && sending;
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sent) {
      dialog.close();
      return;
    }
    if (send.disabled) return;
    sending = true;
    update();
    const chosen = form.querySelector<HTMLInputElement>('input[name=verdict]:checked');
    const text = [
      feedbackLabel ? FEEDBACK_LABELS[feedbackLabel] : '',
      chosen ? `Verdict: ${chosen.value}` : '',
      note.value.trim(),
    ]
      .filter(Boolean)
      .join('\n\n');
    const submittedName = name.value.trim().slice(0, 60);
    try {
      const sharePlay = feedbackSharePlay(choice);
      const receipt = await lab.sendFeedback(text, {
        name: submittedName,
        run: await feedbackRun(getRun),
        sharePlay,
      });
      rememberName(submittedName);
      sent = true;
      status.textContent = `Sent. Your note is stored. Reference ${receipt}.`;
      send.textContent = 'Back to the game';
    } catch (error) {
      console.error('Feedback failed', error);
      status.textContent = 'Your note could not be sent. Please try again.';
    } finally {
      sending = false;
      update();
    }
  });
  const refresh = () => update();
  window.addEventListener('hf-lab-preference', refresh);
  dialog.addEventListener(
    'close',
    () => {
      window.removeEventListener('hf-lab-preference', refresh);
      dialog.remove();
      onClose?.();
    },
    { once: true },
  );
  update();
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export function gameMenu(options: MenuOptions): HTMLButtonElement {
  const entry = Object.assign(
    button('≡', () => {
      options.beforeOpen();
      let closeRequested = false;
      const requestClose = (): void => {
        if (closeRequested) return;
        closeRequested = true;
        options.beforeClose?.();
        dialog.close();
      };
      const dialog = dialogShell('menu', 'Game menu', options.beforeClose ? requestClose : undefined);
      const body = document.createElement('div');
      body.className = 'sw-menu-body';
      let transfer = false;
      const leave = (action: () => void) => {
        if (closeRequested) return;
        transfer = true;
        requestClose();
        action();
      };
      const feedback = button('Feedback', () =>
        leave(() => openFeedback(options.getRun, () => entry.click(), options.chooseRecording)),
      );
      body.append(feedback);
      const replayTutorial = options.replayTutorial;
      if (replayTutorial) body.append(button('Replay tutorial', () => leave(replayTutorial)));
      if (fileMode === 'file') {
        const explanation = document.createElement('p');
        explanation.textContent =
          'Progress stays in this page. Download this run before closing the page. Reload returns to the file chooser.';
        body.append(explanation);
        if (options.hasRun) body.append(button('Download this run', () => void downloadGame?.()));
        if (options.chooseFile) {
          const chooseFile = options.chooseFile;
          body.append(button('Choose another file', () => leave(chooseFile)));
        }
      }
      const full = button(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => {
        const result = document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen?.();
        void result
          ?.then(() => {
            full.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
          })
          .catch(() => {
            full.textContent = 'Full screen unavailable';
          });
      });
      full.className = 'sw-fullscreen';
      if (fileMode !== 'file' && options.hasRun)
        body.append(button('Download this run', () => void downloadGame?.()));
      body.append(full);
      if (options.speeds) {
        const group = document.createElement('details');
        group.className = 'clock-controls';
        const summary = document.createElement('summary');
        summary.textContent = 'Clock speed';
        group.append(summary);
        for (const [label, speed] of options.speeds) {
          const choice = button(speed === null ? label : `${label} · ${speed} min/s`, () => {
            options.setSpeed?.(speed);
            for (const sibling of group.querySelectorAll('button'))
              sibling.setAttribute('aria-pressed', String(sibling === choice));
          });
          choice.setAttribute('aria-pressed', String(options.speed?.() === speed));
          group.append(choice);
        }
        body.append(group);
      }
      if (fileMode !== 'file' && options.newGame) {
        const confirm = document.createElement('div');
        confirm.hidden = true;
        confirm.textContent = 'Replace the saved notebook and begin on Monday?';
        confirm.append(
          button('Yes, begin', () => {
            const newGame = options.newGame;
            if (!newGame) throw new Error('Missing Stairwell menu new game action');
            leave(newGame);
          }),
          button('Cancel', () => {
            confirm.hidden = true;
          }),
        );
        body.append(
          button('New game', () => {
            confirm.hidden = false;
          }),
          confirm,
        );
      }
      if (options.title)
        body.append(
          button('To the title page', () => {
            const title = options.title;
            if (!title) throw new Error('Missing Stairwell menu title action');
            leave(title);
          }),
        );
      const games = document.createElement('a');
      games.href = 'https://pocketpicnic.party/?who=story';
      games.textContent = 'All games (new tab)';
      games.target = '_blank';
      games.rel = 'noopener';
      body.append(games);
      const footer = document.createElement('footer');
      footer.className = 'sw-menu-footer';
      const links = document.createElement('div');
      links.className = 'sw-menu-links';
      links.append(privacyLink());
      if (new URLSearchParams(location.search).get('lab') === '1') {
        const debug = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Debug';
        const diagnostic = document.createElement('p');
        const build = lab.build();
        diagnostic.textContent = Object.keys(build).length
          ? JSON.stringify(build)
          : 'No build information is available.';
        debug.append(summary, diagnostic);
        links.append(debug);
      }
      footer.append(recordingSwitch(), links);
      body.append(footer);
      const actions = document.createElement('div');
      actions.className = 'sw-dialog-actions';
      const resume = button('Resume', requestClose);
      resume.className = 'primary';
      actions.append(resume);
      dialog.append(body, actions);
      dialog.addEventListener(
        'close',
        () => {
          dialog.remove();
          if (!transfer) options.onClose?.();
        },
        { once: true },
      );
      document.body.append(dialog);
      dialog.showModal();
      siteMark(games);
    }),
    { className: 'game-menu', ariaLabel: 'Game menu' },
  );
  return entry;
}

export function labScreen(screen: 'title' | 'play' | 'ending'): void {
  lab.screen(screen);
  if (screen === 'play') {
    lab.milestone('run started');
    homePlay('stairwell', Date.now());
  }
  if (screen === 'ending') lab.milestone('ending reached');
}
