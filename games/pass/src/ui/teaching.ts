/** Kitchen-specific teaching uses ordinary controls and never changes simulation inputs. */
type Step =
  | 'plan'
  | 'station'
  | 'break'
  | 'cover'
  | 'done'
  | 'ask-plan'
  | 'open'
  | 'crew'
  | 'ask'
  | 'result'
  | 'waiting'
  | 'continue';
let step: Step | null = null;
let revealedAnchor: string | null = null;
let panelHeight = 0;
let onResize = () => {};
let resized: ResizeObserver | undefined;
let requestedCook: string | null = null;
let replyReady: (() => boolean) | null = null;
const cues: Record<Step, [string, string]> = {
  continue: [
    '#cont:not([disabled]), #open:not([disabled]), #end, #again, #fresh, #new, [data-jar], [data-key]:not([disabled])',
    'Choose your next step. Practice goes on before the next service.',
  ],
  waiting: ['#caption', 'The cook is thinking about it.'],
  plan: ['.board-change', 'Press Change to choose where a cook works and when they eat.'],
  station: ['[data-field="station"][aria-pressed="true"]', 'Choose where this cook works tonight.'],
  break: ['[data-field="break"]', 'Choose when this cook eats. Customers still wait for food then.'],
  cover: [
    '[data-field="cover"]',
    'Choose who takes over during the break. That cook leaves their own station.',
  ],
  done: ['#board-done', 'Press Done when the plan is right.'],
  'ask-plan': ['#ask-board, #open-service', 'Ask the cooks. Each of them can agree or refuse.'],
  open: ['#open-service', 'You can still change a plan. Then open the doors.'],
  crew: ['[data-pick]', 'Tap a cook in the picture, or their button.'],
  ask: [
    '[data-v]:not([disabled])',
    'Choose a job to ask for. The one marked “now” keeps them where they are.',
  ],
  result: ['#caption', 'Read the reply under the picture, and watch where the cook goes.'],
};

export function beginTeaching(phase: string, replay = false) {
  if (!replay) {
    try {
      if (step === null && localStorage.getItem('pass-teaching-done')) return;
    } catch {
      /* Teaching still works without storage. */
    }
  }
  requestedCook = null;
  replyReady = null;
  revealedAnchor = null;
  step = phase === 'service' ? 'crew' : phase === 'board' ? 'plan' : 'continue';
}

function finish() {
  step = null;
  try {
    localStorage.setItem('pass-teaching-done', '1');
  } catch {
    /* Optional device preference. */
  }
  mountTeaching();
}

export function mountTeaching() {
  document.querySelectorAll('.teaching-cue').forEach((node) => {
    node.remove();
  });
  document.querySelectorAll('.teaching-target').forEach((node) => {
    node.classList.remove('teaching-target');
  });
  if (!step) return;
  if (
    document.querySelector('.people-service') &&
    ['plan', 'station', 'break', 'cover', 'done', 'ask-plan', 'open', 'continue'].includes(step)
  )
    step = 'crew';
  const boardVisible = !!document.querySelector('.board-change');
  const serviceVisible = !!document.querySelector('.people-service');
  if (boardVisible && ['crew', 'ask', 'waiting', 'result', 'continue'].includes(step)) {
    step = 'plan';
    requestedCook = null;
    replyReady = null;
  } else if (!boardVisible && !serviceVisible) {
    step = 'continue';
    requestedCook = null;
    replyReady = null;
  }
  if (step === 'continue' && document.querySelector('[data-pick]')) step = 'crew';
  if (['station', 'break', 'cover', 'done'].includes(step) && !document.querySelector('.board-editor'))
    step = 'plan';
  if (step === 'ask' && !document.querySelector('[data-v]')) step = 'crew';
  if (step === 'ask-plan' && !document.querySelector('#ask-board')) step = 'open';
  const [selector, words] = cues[step];
  const requestedSelected =
    requestedCook &&
    document.querySelector(`[data-pick="${CSS.escape(requestedCook)}"][aria-pressed="true"]`);
  const showingReply = !['waiting', 'result'].includes(step) || !!requestedSelected;
  const target =
    !showingReply && requestedCook
      ? document.querySelector<HTMLElement>(`[data-pick="${CSS.escape(requestedCook)}"]`)
      : ((step === 'ask' ? document.querySelector<HTMLElement>('[data-now]:not([disabled])') : null) ??
        document.querySelector<HTMLElement>(selector));
  if (!target) return;
  target.classList.add('teaching-target');
  const cue = document.createElement('aside');
  cue.className = 'teaching-cue';
  cue.dataset.tutorialStep = step;
  cue.setAttribute('aria-label', 'Kitchen practice');
  const line = document.createElement('p');
  line.textContent =
    step === 'result' && !showingReply ? 'Your cook has answered. Tap their name to see the reply.' : words;
  cue.append(line);
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.dataset.tutorialSkip = '';
  skip.textContent = 'Skip practice';
  skip.addEventListener('click', finish);
  cue.append(skip);
  if (step === 'result' && showingReply) {
    const done = document.createElement('button');
    done.type = 'button';
    done.dataset.tutorialFinish = '';
    done.textContent = 'Run the kitchen';
    done.addEventListener('click', finish);
    cue.insertBefore(done, skip);
  }
  // Crew buttons live in a fixed-height horizontal strip; keep the attached cue outside its clipping box.
  const chips = target.closest('.board-chips');
  const verbs = target.closest('.verbs');
  const anchor = target.closest('.crew')?.parentElement ?? target;
  // The first step comes before the page it is about, so the page is read from its beginning.
  const page = step === 'plan' ? target.closest('.board-body') : null;
  if (page) page.prepend(cue);
  else if (chips) chips.insertAdjacentElement('afterend', cue);
  else if (verbs) verbs.insertAdjacentElement('beforebegin', cue);
  // The reply stands in a row of fixed height, so the practice goes under the cooks' buttons.
  else if (target.id === 'caption')
    document.querySelector('.sheet .who')?.insertAdjacentElement('afterend', cue);
  else anchor.insertAdjacentElement('afterend', cue);
  const anchorKey = `${step}:${target.id}:${target.dataset.pick ?? ''}:${target.dataset.v ?? ''}:${target.id === 'caption'}`;
  const reveal = () => {
    if (!cue.isConnected) return;
    cue.scrollIntoView({ block: 'nearest' });
    if (!page) target.scrollIntoView({ block: 'nearest' });
    revealedAnchor = anchorKey;
  };
  if (anchorKey !== revealedAnchor) requestAnimationFrame(reveal);
  // The words above the panel get longer and shorter, which moves the panel and can cover the practice.
  resized ??= new ResizeObserver(() => onResize());
  resized.disconnect();
  const panel = target.closest('.sheet');
  if (panel) {
    onResize = () => {
      if (panel.clientHeight !== panelHeight) reveal();
      panelHeight = panel.clientHeight;
    };
    resized.observe(panel);
  }
}

document.addEventListener(
  'click',
  (event) => {
    if (!step || !(event.target instanceof Element)) return;
    const transitions: Partial<Record<Step, [string, Step]>> = {
      plan: ['.board-change', 'station'],
      station: ['[data-field="station"]', 'break'],
      break: ['[data-field="break"]', 'cover'],
      cover: ['[data-field="cover"]', 'done'],
      done: ['#board-done, .board-editor-close', 'ask-plan'],
      'ask-plan': ['#ask-board', 'open'],
      open: ['#open-service', 'crew'],
      crew: ['[data-pick], .scene [data-cook]', 'ask'],
    };
    // The player has read the reply and closed the panel. Without this the practice says so all night.
    const readBy = document.querySelector(
      `[data-pick="${CSS.escape(requestedCook ?? '')}"][aria-pressed="true"]`,
    );
    if (step === 'result' && readBy && event.target.closest('#close'))
      setTimeout(() => {
        if (step === 'result' && !document.querySelector('[data-pick][aria-pressed="true"]')) finish();
      }, 8000);
    if (event.target.closest('#close, [data-pick], .scene [data-cook]')) setTimeout(() => mountTeaching(), 0);
    // Done is done, whatever the player looked at in the plan. The practice then goes on with the cooks' answers.
    const closedPlan =
      ['station', 'break', 'cover'].includes(step) &&
      event.target.closest('#board-done, .board-editor-close');
    const next = closedPlan ? transitions.done : transitions[step];
    if (!next || !event.target.closest(next[0])) return;
    step = next[1];
    // The ordinary click handler renders the actual consequence first.
    setTimeout(() => mountTeaching(), 0);
  },
  true,
);

export function teachingRequestSent(ready: () => boolean, cook: string) {
  if (step && ['ask', 'waiting', 'result'].includes(step)) {
    step = 'waiting';
    replyReady = ready;
    requestedCook = cook;
  }
  mountTeaching();
}
/** The practice already says what to tap. */
export const teachingNow = () => step !== null;
export function refreshTeaching() {
  if (step === 'waiting' && replyReady?.()) {
    step = 'result';
    replyReady = null;
    mountTeaching();
  } else if (step && !document.querySelector('.teaching-cue')) mountTeaching();
}

document.defaultView?.addEventListener('resize', () => {
  if (!step) return;
  const focused =
    document.activeElement instanceof HTMLElement && document.activeElement.closest('.teaching-cue')
      ? document.activeElement.hasAttribute('data-tutorial-finish')
        ? '[data-tutorial-finish]'
        : '[data-tutorial-skip]'
      : null;
  revealedAnchor = null;
  mountTeaching();
  if (focused) document.querySelector<HTMLElement>(focused)?.focus({ preventScroll: true });
});
