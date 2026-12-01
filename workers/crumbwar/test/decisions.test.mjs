import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const decisions = readFileSync(new URL('../DECISIONS.md', import.meta.url), 'utf8');

test('the alias and bot-habit decisions document their exceptions', () => {
  const aliases = decisions.split('\n').find(line => line.startsWith('- **Aliases.**'));
  assert.match(aliases, /rudeName/);
  const habits = decisions.split('## Haul lobby and bot habits')[1].split('\n## ')[0];
  assert.match(habits, /tester unlock[^.]*marks every bot beaten/i);
});
