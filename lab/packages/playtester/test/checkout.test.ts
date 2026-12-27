import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { SeenEntries } from '../adapters/screen-copy.ts';

it('rejects a bad cohort size or time limit before loading an adapter', () => {
  const cli = fileURLToPath(new URL('../examples/cohort.ts', import.meta.url));
  for (const arg of ['seeds=many', 'seeds=0', 'seeds=0.1', 'minutes=0', 'minutes=Infinity']) {
    const r = spawnSync(process.execPath, [cli, 'run', 'game=absent', arg], { encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(`${arg.split('=')[0]} must be`);
    expect(r.stderr).not.toContain('ERR_MODULE_NOT_FOUND');
  }
});

it('distinguishes equal entries after the log rolls over', () => {
  const entries = new SeenEntries();
  const line = { text: 'Yes.', at: 3 };
  const log = [line, { ...line }];
  expect(entries.take(log)).toHaveLength(2);
  log.splice(0, 1);
  log.push({ ...line });
  expect(entries.take(log)).toHaveLength(1);
  expect(entries.take(log)).toHaveLength(0);
});

// The Lab lane does not install any of the games. A tiny independent kitchen
// checks the protocol at the actual Node import boundary, with no engine involved.
it('resolves a relative checkout from the caller, opens service and rejects edition drift', () => {
  const dir = mkdtempSync(join(tmpdir(), 'playtester-'));
  try {
    const game = 'cooks #1';
    const file = (name: string, src: string) => writeFileSync(join(dir, game, 'src', name), src);
    for (const part of ['sim', 'ui']) mkdirSync(join(dir, game, 'src', part), { recursive: true });
    file(
      'sim/kitchen.ts',
      `
      export const GAME_VERSION='test-kitchen@1';
      export const newGame=()=>({
        night:1,minute:1080,cooks:[],tickets:[],inputs:[],said:[],reports:[],
        phase:'board',board:{agreed:false,rows:[]},till:0,carry:0,wagesDue:0
      });
      export const stationsTonight=()=>['grill','cold'];
      export const nameOf=(_,id)=>id;
      export const boardDefaults=()=>[{cook:'A',station:'grill',breakAt:1120,cover:null}];
      export function queueInput(s,input) {
        s.inputs.push(input);
        if (input.kind==='board') s.board={agreed:true,rows:input.rows};
        if (input.kind==='open' && s.board.agreed) s.phase='service';
      }
      export const step=s=>{s.phase='new-phase'};
    `,
    );
    file(
      'sim/campaign.ts',
      `
      export const planOf=()=>({week:1,weekday:0,title:'Monday'});
      export const weekOf=()=>({bill:70,owed:'the landlord'});
    `,
    );
    file(
      'ui/board.ts',
      `
      export const boardReplies=s=>s.board.agreed?s.board.rows:[
        {cook:'A',station:'grill',breakAt:1120,cover:null,accepted:true},
        {cook:'B',station:'cold',breakAt:1130,cover:null,accepted:true}
      ];
      export const breakSlots=()=>[{minute:1190,label:'after the rush'}];
    `,
    );
    file('ui/status.ts', `export const serviceStatus=()=>({text:'Serve dinner.'});`);
    const adapter = new URL('../adapters/pass.ts', import.meta.url).href;
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
      import assert from 'node:assert/strict';
      import {make} from ${JSON.stringify(adapter)};
      for (const edited of [false,true]){
        const p=make(1);
        assert.equal(p.observe().phase,'board');
        assert.deepEqual(p.edgeActions(),[]);
        const choices=p.actions().map(a=>a.id);
        assert.equal(p.s.inputs.length,0);
        assert(choices.includes('board:A:station:cold'));
        assert(choices.includes('board:A:break:1190'));
        assert(!choices.includes('board:A:cover:B'));
        if(edited) {
          p.apply('board:A:break:1190');
          assert(p.actions().some(a=>a.id==='board:A:cover:B'));
        }
        p.apply('open');
        assert.equal(p.observe().next,'Serve dinner.');
        assert.deepEqual(p.s.inputs.map(a=>a.kind),['board','open']);
        assert.deepEqual(p.s.inputs[0].rows[0],{cook:'A',station:'grill',breakAt:edited?1190:1120,cover:null});
        assert.throws(()=>p.advance(2),/test-kitchen@1.+new-phase/);
        assert.throws(()=>p.actions(),/test-kitchen@1.+new-phase/);
      }
    `,
      ],
      { cwd: dir, env: { ...process.env, PASS_DIR: game }, encoding: 'utf8' },
    );
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
