// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { required } from '../src/ui/dom.ts';
import { showFeedback } from '../src/ui/feedback.ts';
import type { lab as gameLab } from '../src/ui/lab.ts';

it('discloses the notebook and linked history before opted-in feedback with recording off', async () => {
  const app = document.createElement('main');
  document.body.append(app);
  const run = { inputs: [{ kind: 'quiet' }], state: { day: 8 } };
  const sendFeedback = vi.fn().mockResolvedValue('local-test');
  const lab = { telemetryOn: false, sendFeedback } as unknown as typeof gameLab;
  showFeedback({ app, lab, getRun: () => run, close: vi.fn() });
  try {
    const preview = required(app.querySelector('.feedback-preview'));
    const share = required(app.querySelector<HTMLInputElement>('input[type=checkbox]'));
    expect(share.checked).toBe(false);
    expect(preview.textContent).toContain('no saved game or linked play history');
    share.checked = true;
    share.dispatchEvent(new Event('change', { bubbles: true }));
    expect(preview.textContent).toContain('saved game, including your choices and game state');
    expect(preview.textContent).toContain('link your feedback to play history');
    expect(preview.textContent).toContain('Submitting with sharing checked turns on recording.');
    expect(preview.textContent).not.toContain('no saved game');
    required(app.querySelector<HTMLButtonElement>('#feedback-send')).click();
    await vi.waitFor(() => expect(sendFeedback).toHaveBeenCalledWith('', { name: '', run, sharePlay: true }));
  } finally {
    app.querySelector<HTMLButtonElement>('#feedback-back')?.click();
    app.remove();
  }
});
