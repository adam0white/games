/** People this game shares with other story games: what each side says must stay true of the same person. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARDS, CAST } from '../src/campaign/halil/cards.ts';
import { EID_TEXT, eidVersion } from '../src/campaign/halil/eid.ts';
import { THREADS } from '../src/campaign/halil/rules.ts';
import { textOf } from '../src/campaign/halil/text.ts';
import { accepts, apply, begin, type Story } from '../src/campaign/halil/view.ts';
import { ctxOf, newGame, optionsOf } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';

/** Everything Halil's month can print, over many different months. */
function halilsWords(): string {
  const seen = new Set<string>();
  const add = (raw: readonly (string | false | null | undefined)[]) => {
    for (const line of raw) if (line) seen.add(line);
  };
  const outcome = (s: Story) => {
    if (s.step.kind !== 'after') return;
    const d = s.did[s.step.card.id];
    const version = d && textOf(s.step.card.id)[d.outcome];
    if (d && version) add(version(s, d.wording));
  };
  for (let seed = 1; seed <= 400; seed++) {
    let x = seed * 104729;
    let s = begin();
    while (s.step.kind !== 'last') {
      if (s.step.kind === 'card') add(textOf(s.step.card.id).scene(s));
      outcome(s);
      const offered = accepts(s);
      x = (x * 1103515245 + 12345) % 2147483648;
      s = apply(s, offered[Math.floor(x / 65536) % offered.length] ?? 'go');
    }
    for (const t of THREADS) {
      add(EID_TEXT[t].lead(s));
      add(eidVersion(s, t, s.eid[t] ?? 'not'));
    }
  }
  for (const card of CARDS) {
    const { look } = textOf(card.id);
    if (look) add([look.text]);
  }
  return [...seen].join('\n');
}

describe('Rıza, the old caretaker of The Stairwell', () => {
  const words = halilsWords();
  it('was away for forty years, home only in summer', () => {
    expect(CAST.riza.relation).toBe('his friend since they were boys');
    expect(words).toContain('Mine still takes the bins down at a quarter to nine.');
    expect(words).toContain('when he was home for the summer');
    expect(words).not.toMatch(/asked (?:after it|about it) (?:every|once a) month/i);
    expect(words).not.toMatch(/friend of forty years/i);
  });
  it('tells Hacer about the room she later takes, and nobody explains who he was', () => {
    expect(words).toContain('Rıza is telling Hacer about a room in Istanbul.');
    expect(words).not.toMatch(/caretaker|Lale/i);
  });
  it('leaves the city Selin lives in without a name', () => {
    for (const line of words.split('\n').filter((line) => line.includes('Istanbul')))
      expect(line).not.toContain('Selin');
  });
});

describe('Ece, the courier of The Stairwell', () => {
  const tuesday = (helped: boolean) => {
    const s = newGame(17);
    s.day = 2;
    s.flags.helpedEce = helped;
    const sit = optionsOf(s, momentById('lunch-2')).find((option) => option.id === 'sit');
    return typeof sit?.done === 'function' ? sit.done(ctxOf(s)) : sit?.done;
  };
  it('has been to Lale Apartmanı by Tuesday lunch', () => {
    expect(tuesday(false)).toContain(
      'Ece said the new caretaker at Lale Apartmanı (Lale Apartments) let her sit on the step for a cup of tea.',
    );
    expect(tuesday(false)).not.toContain('by herself');
    expect(tuesday(true)).toContain('Dilan’s directions');
    expect(tuesday(false)).not.toContain('Dilan’s directions');
  });
  it('lives with an aunt and has no child', () => {
    expect(tuesday(false)).toContain('her aunt’s football team');
    // Every file of Dilan's weeks that names her, so a new one is guarded too.
    const hers = ['sim', 'ui'].flatMap((folder) => {
      const at = new URL(`../src/${folder}/`, import.meta.url);
      return readdirSync(at)
        .filter((file) => file.endsWith('.ts'))
        .map((file) => ({ file, text: readFileSync(new URL(file, at), 'utf8') }))
        .filter(({ text }) => /\bEce\b/u.test(text));
    });
    expect(hers.map(({ file }) => file)).toEqual(
      expect.arrayContaining([
        'moments.ts',
        'week2.ts',
        'week3.ts',
        'dilan-content.ts',
        'remembered.ts',
        'choices.ts',
      ]),
    );
    for (const { file, text } of hers)
      expect(text, file).not.toMatch(/her son’s|Ece’s (?:son|daughter|child)/);
  });
});
