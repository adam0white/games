/** Shared origin-wide telemetry preference and first-visit notice. Transport belongs to the client. */
import { type FlagStorage, reserveOnce } from './once.ts';

export type TelemetryLab = {
  readonly telemetryOn?: boolean;
  setTelemetryOff?: (off: boolean) => void;
  readonly eventsOn?: boolean;
  setEventsOff?: (off: boolean) => void;
};

export const TELEMETRY_NOTICE =
  'We record and link play across games on this device; switch Recording off in the menu.';
/** The lab client's origin-wide off flag (lab-client identity.ts OFF_KEY); kit reads it without importing the optional peer. */
const RECORDING_OFF_KEY = 'hf-lab-recording-off';

/**
 * Whether recording is off on this origin before any game override: the stored switch, Do Not Track or Global Privacy
 * Control. The notice then says nothing rather than claim recording, and keeps its once flag for when recording is on.
 */
function recordingOffHere(): boolean {
  const g = globalThis as {
    navigator?: { globalPrivacyControl?: boolean; doNotTrack?: string | null };
    doNotTrack?: string;
  };
  if (g.navigator?.globalPrivacyControl === true || g.navigator?.doNotTrack === '1' || g.doNotTrack === '1')
    return true;
  try {
    return globalThis.localStorage?.getItem(RECORDING_OFF_KEY) === '1';
  } catch {
    return false;
  }
}
export function telemetryOn(lab: TelemetryLab): boolean {
  return lab.telemetryOn ?? lab.eventsOn ?? false;
}
export function setTelemetryOff(lab: TelemetryLab, off: boolean): void {
  if (lab.setTelemetryOff) lab.setTelemetryOff(off);
  else lab.setEventsOff?.(off);
}

// Hosts can remove a whole custom sheet without dispatching a dialog close event.
function onRemoval(node: HTMLElement, cleanup: () => void) {
  const observer = new MutationObserver((changes) => {
    if (!node.isConnected && changes.some((c) => [...c.removedNodes].some((n) => n.contains(node)))) {
      observer.disconnect();
      cleanup();
    }
  });
  observer.observe(node.ownerDocument, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/** The recording notice stays at least this long before a click can dismiss it. */
const NOTICE_MIN_MS = 4000;

export function telemetryNotice(
  storage?: FlagStorage | null,
  options: { preservation?: 'preserve' } = {},
): HTMLElement | null {
  const preserve = options.preservation === 'preserve';
  if (recordingOffHere()) return null;
  const finish = preserve ? undefined : reserveOnce('telemetry-notice-v1', storage);
  if (!preserve && !finish) return null;
  const notice = document.createElement('p');
  notice.className = 'lk-telemetry-notice';
  notice.setAttribute('role', 'status');
  notice.textContent = TELEMETRY_NOTICE;
  Object.assign(notice.style, {
    position: 'static',
    boxSizing: 'border-box',
    width: '100%',
    margin: '0',
    padding: '0.25rem 0.5rem',
    background: '#fffaf0',
    color: '#2b2622',
    border: '1px solid #6b6158',
    font: 'max(14px, 0.875rem)/1.35 system-ui',
    // A status line, never a control: taps reach the game controls beneath it.
    pointerEvents: 'none',
  });
  // After a few seconds on screen, the next click or tap anywhere dismisses it. The click reaches its control first:
  // removal waits one frame, so the layout never moves under the finger. Tab and other keys leave it in place.
  // Recording stays on; the one menu switch is unchanged.
  const doc = notice.ownerDocument;
  const view = doc.defaultView ?? window;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onScreen = false;
  let done = false;
  const dismiss = () => {
    doc.removeEventListener('click', dismiss, true);
    view.requestAnimationFrame(() => notice.remove());
  };
  const stop = () => {
    done = true;
    clearTimeout(timer);
    observer.disconnect();
    stopWatching();
    doc.removeEventListener('visibilitychange', restart);
    view.removeEventListener('pagehide', hide);
    view.removeEventListener('pageshow', restart);
  };
  const cancel = () => {
    stop();
    finish?.(false);
  };
  const hide = (event: PageTransitionEvent) => {
    if (!event.persisted) return cancel();
    clearTimeout(timer);
    view.addEventListener('pageshow', restart, { once: true });
  };
  let claim: (() => Promise<boolean>) | undefined;
  function restart() {
    clearTimeout(timer);
    if (!onScreen || doc.visibilityState !== 'visible') return;
    timer = setTimeout(() => {
      if (!notice.isConnected || doc.visibilityState !== 'visible') return;
      stop();
      finish?.(true);
      void claim?.().catch(() => {
        // The local flag still applies if shared storage is blocked.
      });
      doc.addEventListener('click', dismiss, true);
    }, NOTICE_MIN_MS);
  }
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.at(-1);
      if (done || !entry) return;
      onScreen = entry.isIntersecting && entry.intersectionRatio >= 1;
      restart();
    },
    { threshold: 1 },
  );
  const show = () => {
    if (done) return;
    notice.style.visibility = 'visible';
    doc.addEventListener('visibilitychange', restart);
    observer.observe(notice);
  };
  const stopWatching = onRemoval(notice, cancel);
  view.addEventListener('pagehide', hide);
  if (preserve) show();
  else {
    notice.style.visibility = 'hidden';
    void import('@adam0white/lab-client')
      .then(async (client) => {
        if (typeof client.claimLabNotice === 'function') claim = client.claimLabNotice;
        if ('checkLabNotice' in client && !(await client.checkLabNotice())) {
          if (done) return;
          stop();
          finish?.(true);
          notice.remove();
        } else show();
      })
      .catch(show);
  }
  return notice;
}

/** Create on menu open. Keep the switch current until close or removal. */
export function telemetryToggle(lab: TelemetryLab): HTMLLabelElement {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  const refresh = () => {
    input.checked = telemetryOn(lab);
  };
  refresh();
  input.addEventListener('change', () => {
    setTelemetryOff(lab, !input.checked);
    refresh();
  });
  const events = ['storage', 'focus', 'hf-lab-preference'];
  const close = (event: Event) => {
    if (event.target === label.closest('dialog')) cleanup();
  };
  const cleanup = () => {
    stopWatching();
    for (const event of events) window.removeEventListener(event, refresh);
    document.removeEventListener('close', close, true);
  };
  const stopWatching = onRemoval(label, cleanup);
  for (const event of events) window.addEventListener(event, refresh);
  document.addEventListener('close', close, true);
  label.append(input, ' Recording');
  return label;
}
