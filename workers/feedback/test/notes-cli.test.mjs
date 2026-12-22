// notes.mjs against a local stand-in for the staff API and a fake `cf` CLI. No network, no Keychain, no Access
// policy is touched. Every address and note here is invented.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const CLI = new URL('../notes.mjs', import.meta.url).pathname;
const root = mkdtempSync(join(tmpdir(), 'feedback-cli-'));
after(() => rmSync(root, { recursive: true, force: true }));

// The staff API as the Worker pages it: oldest first, at most 500 rows after `after`.
function serve(messages, calls) {
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://x');
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      calls.push({ path: url.pathname, query: url.search, body: body ? JSON.parse(body) : null });
      response.setHeader('Content-Type', 'application/json');
      if (url.pathname === '/notes/api/staff/notes') {
        const from = Number(url.searchParams.get('after')) || 0;
        const open = url.searchParams.get('unhandled') === '1';
        const page = messages.filter(m => m.id > from && (!open || (m.dir === 'in' && !m.handled_at))).slice(0, 500);
        response.end(JSON.stringify({ testers: [], messages: page }));
      } else if (url.pathname === '/notes/api/staff/reply') {
        if (calls.length === 1) return response.destroy();
        response.end(JSON.stringify({ message: note(1, { dir: 'out' }) }));
      } else response.end(JSON.stringify({ ok: true, removed: 1 }));
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function run(server, args, extraEnv = {}) {
  const env = {
    ...process.env, GAMES_FEEDBACK_ORIGIN: `http://127.0.0.1:${server.address().port}`,
    GAMES_FEEDBACK_STAFF_TOKEN: 's'.repeat(40), GAMES_FEEDBACK_ACCESS_ID: 'id', GAMES_FEEDBACK_ACCESS_SECRET: 'secret', ...extraEnv,
  };
  return new Promise(resolve => execFile(process.execPath, [CLI, ...args], { env }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr })));
}

const note = (id, extra = {}) => ({ id, tester: 'u-0000000a', dir: 'in', kind: 'text', body: 'invented', status: 'ready', at: 0, handled_at: null, ...extra });

test('count reads past the first 500 open notes, so a newer ready note reaches the watcher', async () => {
  const messages = [];
  for (let id = 1; id <= 500; id++) messages.push(note(id, { tester: 't0' }));
  messages.push(note(501));
  const calls = [];
  const server = await serve(messages, calls);
  try {
    const { stdout } = await run(server, ['count', '--except', 't0']);
    assert.equal(stdout.trim(), 'open=1 ids=501 stuck=none');
    assert.equal(calls.length, 2);
  } finally { server.close(); }
});

test('asks pairs a question with an answer that sits on a later page', async () => {
  const messages = [{ id: 1, tester: 'u-0000000a', dir: 'out', ask: true, body: 'Which one?', at: 0, choices: ['a', 'b'] }];
  for (let id = 2; id <= 600; id++) messages.push(note(id, { handled_at: 1 }));
  messages.push(note(601, { reply_to: 1, body: 'a', handled_at: 1 }));
  const calls = [];
  const server = await serve(messages, calls);
  try {
    const { stdout } = await run(server, ['asks']);
    assert.match(stdout, /^ANSWERED/m);
    assert.match(stdout, /#601 from/);
  } finally { server.close(); }
});

test('all honors --after and prints the rest of the exchange across pages', async () => {
  const calls = [];
  const server = await serve(Array.from({ length: 503 }, (_, i) => note(i + 1)), calls);
  try {
    const { stdout } = await run(server, ['all', '--after', '2']);
    assert.doesNotMatch(stdout, /^#2 from/m);
    assert.match(stdout, /^#503 from/m);
    assert.deepEqual(calls.map(c => c.query), ['?after=2', '?after=502']);
  } finally { server.close(); }
});

test('reply and ask give staff a reusable request id when the response is lost', async () => {
  for (const command of ['reply', 'ask']) {
    const calls = [];
    const server = await serve([], calls);
    try {
      const args = [command, 't1', 'invented', '--as-is'];
      const first = await run(server, args);
      assert.notEqual(first.code, 0);
      const id = calls[0].body.client_id;
      assert.match(id, /^[a-f0-9-]{36}$/);
      assert.ok(first.stderr.includes('--request-id ' + id));
      const retry = await run(server, [...args, '--request-id', id]);
      assert.equal(retry.code, 0);
      assert.deepEqual(calls[1].body, calls[0].body);
      await run(server, args);
      assert.notEqual(calls[2].body.client_id, id, 'a deliberate repeat is a new message');
    } finally { server.close(); }
  }
});

test('tester remove tells the Worker first, and a policy it cannot empty still leaves the person refused', async () => {
  const bin = join(root, 'bin');
  const log = join(root, 'cf.log');
  rmSync(bin, { recursive: true, force: true });
  writeFileSync(log, '');
  // A fake cf: the policy lists only this person; any update is recorded.
  const cf = join(root, 'cf');
  writeFileSync(cf, `#!/bin/sh\necho "$@" >> "${log}"\necho '{"id":"970d7dc1-42b6-4ae7-957d-cfc57834ee68","name":"Play testers","include":[{"email":{"email":"only@example.test"}}]}'\n`);
  chmodSync(cf, 0o755);
  const calls = [];
  const server = await serve([], calls);
  try {
    const { code, stdout } = await run(server, ['tester', 'remove', 'only@example.test'], { PATH: `${root}:${process.env.PATH}` });
    assert.deepEqual(calls.map(c => c.path), ['/notes/api/staff/tester-remove']);
    assert.deepEqual(calls[0].body, { email: 'only@example.test' });
    assert.match(stdout, /refuses them now/);
    assert.match(stdout, /Not taken out of the Access policy/);
    assert.equal(code, 1);
    assert.doesNotMatch(readFileSync(log, 'utf8'), /update/);
  } finally { server.close(); }
});
