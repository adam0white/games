import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { acquireSuiteLock, alive } from './suite-lock.ts';

const temporary: string[] = [];
function fixture() {
  const base = mkdtempSync(join(tmpdir(), 'hf-suite-lock-'));
  temporary.push(base);
  return { directory: join(base, 'full-suite'), repo: '/fixture', branch: 'test', env: {} };
}
afterEach(() => {
  for (const path of temporary.splice(0)) rmSync(path, { recursive: true, force: true });
});

describe('suite lock', () => {
  it('records ownership and releases, including repeated release', async () => {
    const options = fixture();
    const release = await acquireSuiteLock(options);
    expect(JSON.parse(readFileSync(join(options.directory, 'owner.json'), 'utf8'))).toMatchObject({
      pid: process.pid,
      repo: '/fixture',
      branch: 'test',
      started: expect.any(String),
    });
    release();
    release();
    expect(() => readFileSync(join(options.directory, 'owner.json'))).toThrow();
  });

  it.each([{ CI: 'true' }, { CI: '' }, { SUITE_LOCK: '0' }])('bypasses for %j', async (env) => {
    const options = { ...fixture(), env };
    const release = await acquireSuiteLock(options);
    expect(() => readFileSync(join(options.directory, 'owner.json'))).toThrow();
    release();
  });

  it('takes over an owner whose PID no longer exists', async () => {
    const options = fixture();
    const messages: string[] = [];
    expect(alive(2147483647)).toBe(false);
    mkdirSync(options.directory);
    writeFileSync(
      join(options.directory, 'owner.json'),
      JSON.stringify({
        pid: 2147483647,
        repo: '/old',
        branch: 'old',
        started: '2000-01-01T00:00:00.000Z',
      }),
    );
    const release = await acquireSuiteLock({ ...options, log: (message) => messages.push(message) });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('Taking over stale suite lock');
    expect(JSON.parse(readFileSync(join(options.directory, 'owner.json'), 'utf8')).pid).toBe(process.pid);
    release();
  });

  it('waits for a live owner in HF_SUITE_LOCK_DIR, announces once, and acquires after release', async () => {
    const options = fixture();
    const first = await acquireSuiteLock(options);
    const messages: string[] = [];
    let polls = 0;
    const second = await acquireSuiteLock({
      repo: options.repo,
      branch: options.branch,
      env: { HF_SUITE_LOCK_DIR: options.directory },
      log: (message) => messages.push(message),
      wait: async () => {
        if (++polls === 2) first();
      },
    });
    expect(polls).toBe(2);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(`Waiting for suite lock: PID ${process.pid}`);
    second();
  });
});

function subprocess(options: ReturnType<typeof fixture>, milliseconds = 0) {
  const script = `import { runSuite } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, 'suite-lock.ts')).href)};
    await runSuite(process.execPath, ['-e', ${JSON.stringify("process.on('SIGTERM', () => process.exit(42)); console.log('child-ready'); setTimeout(() => process.exit(0), ")} + ${milliseconds} + ');'], ${JSON.stringify(options)});`;
  return spawn(process.execPath, ['--input-type=module', '-e', script], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
function output(child: ChildProcess, wanted: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let text = '';
    child.stdout?.on('data', (chunk) => {
      text += chunk;
      if (text.includes(wanted)) resolve();
    });
    child.once('error', reject);
    child.once('exit', () => {
      if (!text.includes(wanted)) reject(new Error(`Exited before ${wanted}: ${text}`));
    });
  });
}

describe('suite lock subprocesses', () => {
  it('forwards SIGTERM by child PID and releases after its exit', async () => {
    const options = fixture();
    const child = subprocess(options, 60_000);
    const exited = once(child, 'exit');
    try {
      await output(child, 'child-ready');
      child.kill('SIGTERM');
      expect((await exited)[0]).toBe(42);
      expect(() => readFileSync(join(options.directory, 'owner.json'))).toThrow();
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    }
  });

  it('serializes independent processes and announces the owner', async () => {
    const options = fixture();
    const first = subprocess(options, 60_000);
    const firstExited = once(first, 'exit');
    let second: ChildProcess | undefined;
    try {
      await output(first, 'child-ready');
      second = subprocess(options);
      const secondExited = once(second, 'exit');
      const ready = output(second, 'child-ready');
      await output(second, 'Waiting for suite lock: PID');
      first.kill('SIGTERM');
      await firstExited;
      await ready;
      expect((await secondExited)[0]).toBe(0);
      expect(() => readFileSync(join(options.directory, 'owner.json'))).toThrow();
    } finally {
      for (const child of [first, second]) {
        if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      }
    }
  });
});

it('an old release callback cannot release a later acquisition', async () => {
  const options = fixture();
  const first = await acquireSuiteLock(options);
  first();
  const second = await acquireSuiteLock(options);
  first();
  expect(JSON.parse(readFileSync(join(options.directory, 'owner.json'), 'utf8')).pid).toBe(process.pid);
  second();
});

it('recovers a dead reaper before taking over its stale owner', async () => {
  const options = fixture();
  mkdirSync(options.directory);
  writeFileSync(join(options.directory, 'owner.json'), JSON.stringify({ pid: 2147483647 }));
  mkdirSync(join(options.directory, '.reaper'));
  writeFileSync(join(options.directory, '.reaper', '2147483647-old-token'), '');
  const release = await acquireSuiteLock({ ...options, wait: async () => {}, log: () => {} });
  expect(JSON.parse(readFileSync(join(options.directory, 'owner.json'), 'utf8')).pid).toBe(process.pid);
  release();
});

describe.skipIf(process.platform === 'win32')('abrupt suite owner exit', () => {
  it('publishes the suite PID before it runs and preserves literal arguments', async () => {
    const options = fixture();
    const args = ['two words', '$HOME', "it's mine", 'λ', ''];
    const script = `
      const { readFileSync, writeFileSync } = require('node:fs');
      const owner = JSON.parse(readFileSync(${JSON.stringify(join(options.directory, 'owner.json'))}));
      if (owner.pid !== process.pid || owner.group !== process.pid) process.exit(81);
      writeFileSync(${JSON.stringify(`${options.directory}.args`)}, JSON.stringify(process.argv.slice(1)));
    `;
    const entry = pathToFileURL(join(import.meta.dirname, 'suite-lock.ts')).href;
    const run = `import { runSuite } from ${JSON.stringify(entry)};
      await runSuite(process.execPath, ${JSON.stringify(['-e', script, ...args])}, ${JSON.stringify(options)});`;
    const wrapper = spawn(process.execPath, ['--input-type=module', '-e', run]);
    expect((await once(wrapper, 'close'))[0]).toBe(0);
    expect(JSON.parse(readFileSync(`${options.directory}.args`, 'utf8'))).toEqual(args);
    expect(existsSync(options.directory)).toBe(false);
  });

  it('a finishing launcher cannot remove a suite that already reaped its exited child', async () => {
    const options = fixture();
    const entry = pathToFileURL(join(import.meta.dirname, 'suite-lock.ts')).href;
    // Pause immediately after the last liveness check. A waiter now sees our
    // dead group, retires the directory and takes the next lease. This is the
    // same order as two independent processes without a timing assumption.
    const run = `
      import fs from 'node:fs';
      import { runSuite } from ${JSON.stringify(entry)};
      const lock = ${JSON.stringify(options.directory)};
      const kill = process.kill.bind(process);
      let takeover = false;
      process.kill = (pid, signal) => {
        try { return kill(pid,signal); }
        catch(e) {
          if(!takeover && signal===0 && pid<0 && e.code==='ESRCH' && !fs.existsSync(lock+'/.reaper')){
            takeover = true;
            fs.renameSync(lock,lock+'.retired');
            fs.mkdirSync(lock);
            fs.writeFileSync(lock+'/owner.json',JSON.stringify({pid: process.ppid, started:'replacement'}));
          }
          throw e;
        }
      };
      await runSuite(process.execPath,['-e',''], ${JSON.stringify(options)});
      if (!takeover) process.exit(82);
    `;
    const wrapper = spawn(process.execPath, ['--input-type=module', '-e', run]);
    expect((await once(wrapper, 'close'))[0]).toBe(0);
    expect(JSON.parse(readFileSync(join(options.directory, 'owner.json'), 'utf8'))).toEqual({
      pid: process.pid,
      started: 'replacement',
    });
  });

  it('does not start a suite if the wrapper dies while publishing the owner', async () => {
    const options = fixture();
    const path = `${options.directory}.started`;
    const script = `require('node:fs').writeFileSync(${JSON.stringify(path)}, 'started')`;
    const entry = pathToFileURL(join(import.meta.dirname, 'suite-lock.ts')).href;
    const run = `import { runSuite } from ${JSON.stringify(entry)};
      import fs from 'node:fs';
      import { syncBuiltinESMExports } from 'node:module';
      fs.renameSync = () => process.kill(process.pid, 'SIGKILL');
      syncBuiltinESMExports();
      await runSuite(process.execPath, ['-e', ${JSON.stringify(script)}], ${JSON.stringify(options)});`;
    const wrapper = spawn(process.execPath, ['--input-type=module', '-e', run]);
    // close waits for the gate to drop the inherited stdout and stderr handles.
    expect((await once(wrapper, 'close'))[1]).toBe('SIGKILL');
    expect(existsSync(path)).toBe(false);
    const release = await acquireSuiteLock({
      ...options,
      log() {},
      wait: async () => {
        throw new Error('Stale wrapper blocked the next run');
      },
    });
    release();
  });

  it.each(['wrapper', 'launcher'])('does not take over a running suite after its %s dies', async (role) => {
    const options = fixture();
    const { directory } = options;
    const stopped = `${directory}.stop`;
    const readyFile = `${directory}.pid`;
    const script = `
      const { writeFileSync, existsSync } = require('node:fs');
      writeFileSync(${JSON.stringify(readyFile)}, String(process.pid));
      console.log('worker-ready');
      const deadline = Date.now() + 5000;
      const finish = () => existsSync(${JSON.stringify(stopped)}) || Date.now() > deadline
        ? process.exit(0) : setTimeout(finish, 15);
      finish();
    `;
    const launcher =
      role === 'wrapper'
        ? script
        : `
      const work = require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(script)}],
        { stdio: 'inherit' });
      work.unref();
    `;
    const entry = pathToFileURL(join(import.meta.dirname, 'suite-lock.ts')).href;
    const run = `import { runSuite } from ${JSON.stringify(entry)};
      await runSuite(process.execPath, ['-e', ${JSON.stringify(launcher)}], ${JSON.stringify(options)});`;
    const wrapper = spawn(process.execPath, ['--input-type=module', '-e', run]);
    const exit = once(wrapper, 'exit');
    try {
      if (role === 'wrapper') {
        await output(wrapper, 'worker-ready');
        wrapper.kill('SIGKILL');
      }
      await exit;
      const deadline = Date.now() + 2000;
      const wait = async () => {
        if (Date.now() > deadline) throw new Error('Worker did not reach expected state');
        await new Promise((done) => setTimeout(done, 10));
      };
      while (!existsSync(readyFile)) await wait();
      const worker = Number(readFileSync(readyFile, 'utf8'));
      const log: string[] = [];
      let waited = false;
      const release = await acquireSuiteLock({
        ...options,
        log: (message) => log.push(message),
        async wait() {
          if (!waited) {
            expect(alive(worker)).toBe(true);
            writeFileSync(stopped, '');
            waited = true;
          }
          await wait();
        },
      });
      try {
        expect(waited).toBe(true);
        expect(alive(worker)).toBe(false);
        expect(log[0]).toContain('Waiting for suite lock');
        expect(log[1]).toContain('Taking over stale suite lock');
      } finally {
        release();
      }
    } finally {
      writeFileSync(stopped, '');
      if (wrapper.exitCode === null && wrapper.signalCode === null) wrapper.kill('SIGTERM');
      if (wrapper.stdout && !wrapper.stdout.destroyed) await once(wrapper.stdout, 'close');
    }
  });
});

it('keeps earlier contenders ahead even when the latest one wakes first', async () => {
  const options = { ...fixture(), log: () => {} };
  const release = await acquireSuiteLock(options);
  const wakes: Array<Array<() => void>> = [[], []];
  const order: number[] = [];
  const contenders = wakes.map(async (q, i) => {
    const done = await acquireSuiteLock({
      ...options,
      wait: () => new Promise<void>((next) => q.push(next)),
    });
    order.push(i);
    done();
  });
  const turn = () => new Promise<void>((done) => setImmediate(done));
  await turn();
  release();
  for (const index of [1, 0, 1]) {
    wakes[index]?.shift()?.();
    await turn();
  }
  await Promise.all(contenders);
  expect(order).toEqual([0, 1]);
  expect(readdirSync(dirname(options.directory))).toEqual([]);
});

it('a cancelled wait leaves no ticket and a dead predecessor does not stall the queue', async () => {
  const options = { ...fixture(), log: () => {} };
  const release = await acquireSuiteLock(options);
  await expect(
    acquireSuiteLock({
      ...options,
      wait: async () => {
        throw Error('cancelled');
      },
    }),
  ).rejects.toThrow('cancelled');
  release();
  const dir = dirname(options.directory);
  expect(readdirSync(dir)).toEqual([]);
  const dead =
    options.directory + '.wait-000000000000000000000000-2147483647-81f076ba-b279-4cef-bd58-6c81ad2fa02a';
  writeFileSync(dead, '');
  const done = await acquireSuiteLock({
    ...options,
    wait: async () => {
      throw Error('stuck on dead process');
    },
  });
  done();
  expect(readdirSync(dir)).toEqual([]);
});
