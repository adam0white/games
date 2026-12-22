import { expect, it, vi } from 'vitest';
import {
  feedbackPersonaControl,
  feedbackShareOptions,
  feedbackSharePlay,
  personaControls,
} from '../src/persona.ts';

it('shows one unticked share choice only when recording is off and defers enabling until Submit', () => {
  expect(feedbackPersonaControl({ telemetryOn: true })).toBeNull();
  const panel = feedbackPersonaControl({ telemetryOn: false });
  expect(panel?.textContent).toBe(' Share this run and my play with the lab');
  expect(feedbackSharePlay(panel)).toBe(false);
  expect(feedbackShareOptions(null)).toEqual({ sharePlay: false });
  expect(feedbackShareOptions(panel)).toEqual({ sharePlay: false, unlinked: true });
  const input = panel?.querySelector('input');
  if (input) input.checked = true;
  expect(feedbackSharePlay(panel)).toBe(true);
  expect(feedbackShareOptions(panel)).toEqual({ sharePlay: true });
});
it('keeps continuity controls without separate recording linkage consent', () => {
  const allowRecording = vi.fn();
  const panel = personaControls({
    enabled: true,
    setEnabled: vi.fn(),
    recordingAllowed: false,
    allowRecording,
  });
  expect(panel.querySelector('a')?.textContent).toBe('People across games');
  expect(panel.querySelectorAll('input')).toHaveLength(1);
  expect(panel.querySelectorAll('button')).toHaveLength(0);
  expect(allowRecording).not.toHaveBeenCalled();
});

it('accepts continuity controls without legacy recording fields', () => {
  const setEnabled = vi.fn();
  const panel = personaControls({ enabled: false, setEnabled });
  const input = panel.querySelector('input');
  if (!input) throw Error('Missing continuity switch');
  input.checked = true;
  input.dispatchEvent(new Event('change'));
  expect(setEnabled).toHaveBeenCalledWith(true);
});
