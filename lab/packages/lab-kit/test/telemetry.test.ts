import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setTelemetryOff, TELEMETRY_NOTICE, telemetryNotice, telemetryToggle } from '../src/telemetry.ts';

const { claim, check } = vi.hoisted(() => ({ claim: vi.fn(), check: vi.fn() }));
let intersect: (visible: boolean) => void;
vi.mock('@adam0white/lab-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@adam0white/lab-client')>()),
  claimLabNotice: claim,
  checkLabNotice: check,
}));
beforeEach(() => {
  check.mockReset().mockResolvedValue(true);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
        intersect = (visible) => callback([{ isIntersecting: visible, intersectionRatio: Number(visible) }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  claim.mockReset().mockResolvedValue(true);
});
afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
  vi.unstubAllGlobals();
});
function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}
it('counts four uninterrupted foreground seconds on screen and retries after navigation', async () => {
  const storage = memoryStorage();
  const key = 'hf-lab:once:telemetry-notice-v1';
  const mount = async () => {
    const node = telemetryNotice(storage);
    if (!node) throw Error('Missing disclosure');
    expect(storage.getItem(key)).toBeNull();
    await vi.waitFor(() => expect(node.style.visibility).toBe('visible'));
    document.body.append(node);
    return node;
  };
  const first = await mount();
  vi.useFakeTimers();
  vi.advanceTimersByTime(5000);
  document.body.click();
  vi.advanceTimersByTime(20);
  expect(first.isConnected).toBe(true);
  intersect(true);
  vi.advanceTimersByTime(2000);
  window.dispatchEvent(new Event('pagehide'));
  first.remove();
  vi.useRealTimers();
  await mount();
  vi.useFakeTimers();
  intersect(true);
  vi.advanceTimersByTime(3000);
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  vi.advanceTimersByTime(5000);
  visibility.mockReturnValue('visible');
  document.dispatchEvent(new Event('visibilitychange'));
  vi.advanceTimersByTime(3000);
  intersect(false);
  vi.advanceTimersByTime(5000);
  intersect(true);
  vi.advanceTimersByTime(3999);
  expect(storage.getItem(key)).toBeNull();
  expect(claim).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(storage.getItem(key)).toBe('1');
  expect(claim).toHaveBeenCalledOnce();
});

it('resumes the display interval after a cached navigation', async () => {
  const storage = memoryStorage();
  const node = telemetryNotice(storage);
  if (!node) throw Error('Missing disclosure');
  document.body.append(node);
  await vi.waitFor(() => expect(node.style.visibility).toBe('visible'));
  vi.useFakeTimers();
  intersect(true);
  vi.advanceTimersByTime(3000);
  window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
  vi.advanceTimersByTime(5000);
  expect(claim).not.toHaveBeenCalled();
  window.dispatchEvent(new Event('pageshow'));
  vi.advanceTimersByTime(4000);
  expect(claim).toHaveBeenCalledOnce();
});

it('refreshes Recording on preference, storage and focus until the sheet closes', async () => {
  let on = false;
  const read = vi.fn(() => on);
  const label = telemetryToggle({
    get telemetryOn() {
      return read();
    },
  });
  const input = label.querySelector('input');
  if (!input) throw Error('Missing recording switch');
  const sheet = document.createElement('dialog');
  sheet.append(label);
  document.body.append(sheet);
  sheet.showModal();
  for (const event of ['hf-lab-preference', 'storage', 'focus']) {
    on = !on;
    window.dispatchEvent(new Event(event));
    expect(input.checked).toBe(on);
  }
  sheet.close();
  read.mockClear();
  for (const event of ['hf-lab-preference', 'storage', 'focus']) window.dispatchEvent(new Event(event));
  expect(read).not.toHaveBeenCalled();
  const custom = telemetryToggle({
    get telemetryOn() {
      return read();
    },
  });
  document.body.append(custom);
  custom.remove();
  await new Promise((resolve) => setTimeout(resolve, 0));
  read.mockClear();
  window.dispatchEvent(new Event('focus'));
  expect(read).not.toHaveBeenCalled();
});

it('shows one compact disclosure without another control and retains Recording off', async () => {
  const storage = memoryStorage();
  const notice = telemetryNotice(storage);
  expect(notice?.textContent).toBe(
    'We record and link play across games on this device; switch Recording off in the menu.',
  );
  expect(notice?.textContent).toBe(TELEMETRY_NOTICE);
  expect(notice?.querySelector('button,input,a')).toBeNull();
  expect(telemetryNotice(storage)).toBeNull();
  await vi.waitFor(() => expect(notice?.style.visibility).toBe('visible'));
  let on = true;
  const label = telemetryToggle({
    get telemetryOn() {
      return on;
    },
    setTelemetryOff: (off) => {
      on = !off;
    },
  });
  document.body.append(label);
  const input = label.querySelector('input');
  expect(input?.checked).toBe(true);
  if (input) {
    input.checked = false;
    input.dispatchEvent(new Event('change'));
  }
  expect(on).toBe(false);
  expect(input?.checked).toBe(false);
});
it('removes the same mounted node when the shared notice was already seen', async () => {
  let reply: ((show: boolean) => void) | undefined;
  check.mockImplementation(
    () =>
      new Promise<boolean>((resolve) => {
        reply = resolve;
      }),
  );
  const notice = telemetryNotice(memoryStorage());
  if (!notice) throw Error('Missing first disclosure');
  document.body.append(notice);
  expect(notice.style.visibility).toBe('hidden');
  await vi.waitFor(() => expect(reply).toBeDefined());
  reply?.(false);
  await vi.waitFor(() => expect(notice.isConnected).toBe(false));
  expect(document.querySelector('.lk-telemetry-notice')).toBeNull();
});
it('keeps the same readable node and once-origin fallback if the central check fails', async () => {
  check.mockRejectedValue(new Error('Blocked frame'));
  const storage = memoryStorage();
  const notice = telemetryNotice(storage);
  if (!notice) throw Error('Missing fallback disclosure');
  document.body.append(notice);
  await vi.waitFor(() => expect(notice.style.visibility).toBe('visible'));
  expect(document.querySelector('.lk-telemetry-notice')).toBe(notice);
  expect(telemetryNotice(storage)).toBeNull();
});
it('shows an informational preserving notice without claiming local or central notice state', async () => {
  const setItem = vi.fn();
  const storage = { getItem: () => '1', setItem };
  const notice = telemetryNotice(storage, { preservation: 'preserve' });
  expect(notice?.textContent).toBe(TELEMETRY_NOTICE);
  expect(notice?.style.visibility).toBe('visible');
  await Promise.resolve();
  expect(setItem).not.toHaveBeenCalled();
  expect(claim).not.toHaveBeenCalled();
});
it('lets clicks reach controls first and leaves on a click after it has been seen, with Recording unchanged', async () => {
  const notice = telemetryNotice(memoryStorage());
  if (!notice) throw Error('Missing disclosure');
  const control = document.createElement('button');
  let pressed = 0;
  control.addEventListener('click', () => pressed++);
  document.body.append(control, notice);
  expect(notice.style.pointerEvents).toBe('none');
  await vi.waitFor(() => expect(notice.style.visibility).toBe('visible'));
  control.click();
  await new Promise(requestAnimationFrame);
  expect(notice.isConnected).toBe(true);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  intersect(true);
  vi.advanceTimersByTime(4000);
  vi.useRealTimers();
  control.click();
  expect(notice.isConnected).toBe(true);
  await new Promise(requestAnimationFrame);
  expect(pressed).toBe(2);
  expect(notice.isConnected).toBe(false);
  vi.restoreAllMocks();
});
it.each([
  ['Global Privacy Control', () => vi.stubGlobal('navigator', { ...navigator, globalPrivacyControl: true })],
  ['Do Not Track', () => vi.stubGlobal('navigator', { ...navigator, doNotTrack: '1' })],
  ['the stored Recording switch', () => localStorage.setItem('hf-lab-recording-off', '1')],
])(
  'shows no recording claim when %s has recording off, and keeps the once flag for later',
  async (_, off) => {
    off();
    const setItem = vi.fn();
    const storage = { getItem: () => null, setItem };
    expect(telemetryNotice(storage)).toBeNull();
    expect(telemetryNotice(storage, { preservation: 'preserve' })).toBeNull();
    await Promise.resolve();
    expect(setItem).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    localStorage.clear();
    const later = telemetryNotice(memoryStorage());
    expect(later?.textContent).toBe(TELEMETRY_NOTICE);
  },
);
it('reads the same off flag the lab client writes when its Recording switch turns off', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => {})),
  );
  const { createLab } = await import('@adam0white/lab-client');
  const lab = createLab({ game: 'notice-test' });
  setTelemetryOff(lab, true);
  expect(telemetryNotice(memoryStorage())).toBeNull();
  setTelemetryOff(lab, false);
  expect(telemetryNotice(memoryStorage())?.textContent).toBe(TELEMETRY_NOTICE);
  lab.dispose();
});
