import { canonicalPersona } from '@adam0white/lab-client';
import { expect, it } from 'vitest';
import { dayStart } from '../src/sim/dilan-content.ts';
import { cloneState, fingerprint, newGame, queueInput, restoreState, runToCard } from '../src/sim/game.ts';
import { compactNotebook, expandNotebook, savedLocation } from '../src/ui/notebook.ts';

it('compresses every current host and HF archive value, then cold restores it exactly', async () => {
  const s = newGame(17);
  runToCard(s);
  queueInput(s, { kind: 'say', option: 'up' });
  const value = { game: 'murmur', version: s.version, seed: s.seed, inputs: s.inputs, state: cloneState(s) };
  const packed = await compactNotebook(value);
  expect(packed.data.length).toBeLessThan(JSON.stringify(value).length);
  const expanded = await expandNotebook(JSON.parse(JSON.stringify(packed)));
  expect(canonicalPersona(expanded)).toBe(canonicalPersona(value));
  expect(fingerprint(restoreState(expanded.state))).toBe(fingerprint(s));
  await expect(expandNotebook({ ...packed, bytes: 64 * 1024 * 1024 + 1 })).rejects.toThrow('Malformed');
  await expect(expandNotebook({ ...packed, bytes: packed.bytes - 1 })).rejects.toThrow('size');
  await expect(expandNotebook({ ...packed, sha256: '0'.repeat(64) })).rejects.toThrow('checksum');
});

it('names the calendar day of a save just after midnight without moving the evening page', () => {
  expect(savedLocation({ day: 9, minute: dayStart(10) + 1, phase: 'evening' })).toContain(
    'Wednesday at 00:01',
  );
  expect(savedLocation({ day: 11, minute: dayStart(12) + 1, phase: 'evening' })).toContain('Friday at 00:01');
});
