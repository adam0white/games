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
let latestPlan = '';
let requestedCook: string | null = null;
let replyReady: (() => boolean) | null = null;
let bill = 5200;
let earned = 0;
export function teachingBill(due: number, till: number) {
  const changed = bill !== due || earned !== till;
  bill = due;
  earned = till;
  const picture = document.querySelector('.tutorial-stakes');
  if (changed && picture) picture.innerHTML = stakesPicture(picture.classList.contains('is-compact'));
}
function stakesPicture(compact = false) {
  const money = `${compact ? '' : '<div>Each table that eats pays you. The money must cover the bill on Saturday.</div>'}<meter min="0" max="${Math.max(1, bill)}" value="${Math.max(0, earned)}" aria-label="Money toward the bill"></meter> <b>₺${earned} / ₺${bill}</b>`;
  return compact
    ? money
    : `${money}<div>If you cannot pay it, you get a strike, and you owe the missing money and a tenth more the next week. Two strikes close the restaurant.</div>`;
}
const cues: Record<Step, [string, string]> = {
  continue: [
    '#cont:not([disabled]), #open:not([disabled]), #end, #again, #fresh, #new, [data-jar], [data-key]:not([disabled])',
    'Choose your next step. Practice returns when a kitchen plan opens.',
  ],
  waiting: ['.panel-reply', 'Your request is waiting for the cook’s answer. The kitchen keeps running.'],
  plan: [
    '.board-change',
    'Keep the kitchen earning enough to pay Saturday’s bill. Read tonight’s plan below, then change one cook’s plan.',
  ],
  station: [
    '[data-field="station"][aria-pressed="true"]',
    'This is where the cook works tonight. Tap it to keep it, or choose another station.',
  ],
  break: [
    '[data-field="break"]',
    'Choose a 20-minute meal break. Customers still need food while the cook eats.',
  ],
  cover: [
    '[data-field="cover"]',
    'Choose who takes over during the break. With Nobody, this station is empty for 20 minutes. Another cook leaves their own station to do it.',
  ],
  done: ['#board-done', 'This is the plan for this cook. Change it, or press Done.'],
  'ask-plan': [
    '#ask-board, #open-service',
    'Ask the cooks about the new plan. Each of them can agree or refuse.',
  ],
  open: [
    '#open-service',
    'Open the doors when you are ready. An empty station makes the food late, and customers who wait too long leave without paying.',
  ],
  crew: [
    '[data-pick]',
    'The kitchen is running, and the cooks are at work. Tap a cook to see what you can ask.',
  ],
  ask: [
    '[data-v]:not([disabled])',
    'Choose a job and watch the reply. To try it safely, choose the one marked “now”.',
  ],
  result: ['.panel-reply', 'Watch the reply and current job.'],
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
  latestPlan = '';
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

export function mountTeaching(plan = latestPlan) {
  latestPlan = plan;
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
  if (['plan', 'open', 'result'].includes(step)) {
    const stakes = document.createElement('div');
    stakes.className = step === 'result' ? 'tutorial-stakes is-compact' : 'tutorial-stakes';
    stakes.innerHTML = stakesPicture(step === 'result');
    cue.append(stakes);
  }
  if (['break', 'cover', 'done'].includes(step) && plan) {
    const picture = document.createElement('div');
    picture.className = 'tutorial-plan';
    picture.innerHTML = plan;
    cue.append(picture);
  }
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
  else if (target.matches('.panel-reply')) target.insertAdjacentElement('beforebegin', cue);
  else anchor.insertAdjacentElement('afterend', cue);
  const anchorKey = `${step}:${target.id}:${target.dataset.pick ?? ''}:${target.dataset.v ?? ''}:${target.matches('.panel-reply')}`;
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
      done: ['#board-done', 'ask-plan'],
      'ask-plan': ['#ask-board', 'open'],
      open: ['#open-service', 'crew'],
      crew: ['[data-pick]', 'ask'],
    };
    // The player has read the reply and closed the panel. Without this the practice says so all night.
    const readBy = document.querySelector(
      `[data-pick="${CSS.escape(requestedCook ?? '')}"][aria-pressed="true"]`,
    );
    if (step === 'result' && readBy && event.target.closest('#close'))
      setTimeout(() => {
        if (step === 'result' && !document.querySelector('[data-pick][aria-pressed="true"]')) finish();
      }, 8000);
    if (event.target.closest('#close, [data-pick]')) setTimeout(() => mountTeaching(), 0);
    const next = transitions[step];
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
