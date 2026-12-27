import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { expect, it } from 'vitest';
import { CANONICAL_CAST, type CanonicalCast } from '../packages/lab-client/src/cast.ts';

const script = join(import.meta.dirname, 'cast-artifact.py');
it('parses the current padded registry and preserves released admissions, jobs and traits', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lab-cast-'));
  try {
    const target = join(folder, 'candidate.ts');
    const summary = execFileSync('python3', ['-B', script, '--output', target], { encoding: 'utf8' });
    expect(summary).toContain('40 assigned people.');
    const text = readFileSync(target, 'utf8');
    const rows = JSON.parse(
      text.split('CANONICAL_CAST: readonly CanonicalCast[] = ')[1]?.split(';\nexport function')[0] ?? 'null',
    ) as CanonicalCast[];
    // Text edits in the registry stay in the review candidate. Never log a biography.
    const contract = ({ name: _n, place: _p, work: _w, introduction: _i, ...bound }: CanonicalCast) => bound;
    expect(isDeepStrictEqual(rows.map(contract), CANONICAL_CAST.map(contract))).toBe(true);
    expect(rows.every((row) => !!row.name && !!row.work && !!row.place && !!row.introduction)).toBe(true);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

it('anchors assignments by id and excludes every paragraph after the public opening', () => {
  const test = `import runpy,sys
ns=runpy.run_path(sys.argv[1])
text=(ns['ROOT']/'docs/lab/cast-registry.md').read_text(encoding='utf8')
read=ns['read_registry']
rows,_=read(text)
lines=text.splitlines()
indices=[i for i,s in enumerate(lines) if s.startswith('| ') and 'hf.cast.' in s]
a,b=indices[0],indices[1]
lines[a],lines[b]=lines[b],lines[a]
other,_=read('\\n'.join(lines))
assert rows==other
before,content=text.split('**Authored life**',1)
intro,tail=content.lstrip().split('\\n\\n',1)
changed=before+'**Authored life**\\n\\n'+intro+'\\n\\nPRIVATE_SENTINEL\\n\\n'+tail
assert read(changed)[0]==rows
try:
    read(text+'\\n'+lines[a])
except ValueError:
    pass
else:
    raise AssertionError('duplicate accepted')`;
  expect(() => execFileSync('python3', ['-B', '-c', test, script], { stdio: 'pipe' })).not.toThrow();
});
