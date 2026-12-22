import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { handleApi, sameSecret } from '../src/core.mjs';

// Who Cloudflare Access vouched for (src/access.mjs turns its signed token into one of these).
const TESTER = { email: 'one@example.test' };
const OTHER = { email: 'Two@Example.test' };
const NEWCOMER = { email: 'three@example.test' };
const SERVICE = { service: 'staff-cli.access' };
const STAFF = 'c'.repeat(40);

// In-memory stand-ins for D1, R2 and Workers AI, with the real migration.
function fakeEnv({ ai, email } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_init.sql', '0002_questions.sql', '0003_testers.sql', '0004_testers_removed.sql', '0005_notified.sql']) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  const prepare = (sql, args = []) => ({
    bind: (...next) => prepare(sql, next),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => { const info = sqlite.prepare(sql).run(...args); return { meta: { last_row_id: Number(info.lastInsertRowid), changes: Number(info.changes) } }; },
  });
  sqlite.exec("INSERT INTO testers (id, email, lang, created_at) VALUES ('t1', 'one@example.test', 'tr', 1), ('t2', 'two@example.test', 'en', 2)");
  const objects = new Map();
  const calls = [];
  const mail = [];
  return {
    calls, objects, mail, sqlite,
    EMAIL: { send: async message => { if (email) await email(message); mail.push(message); return { messageId: 'x' }; } },
    DB: { prepare, batch: async statements => { sqlite.exec('BEGIN'); try { const out = []; for (const s of statements) out.push(await s.run()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } },
    LAB: {
      put: async (key, bytes) => { objects.set(key, bytes); },
      get: async key => (objects.has(key) ? { body: objects.get(key), arrayBuffer: async () => objects.get(key).buffer } : null),
      delete: async key => { objects.delete(key); },
    },
    AI: { run: async (model, input) => { calls.push({ model, input }); return (ai ?? defaultAi)(model, input); } },
    TRANSCRIBE_MODEL: 'whisper', TRANSLATE_MODEL: 'chat', STAFF_TOKEN: STAFF,
  };
}
const defaultAi = (model, input) => (model === 'whisper'
  ? { text: ' merhaba oyun güzel ', transcription_info: { language: 'tr' } }
  : { response: `[${/into (\w+)/.exec(input.messages[0].content)[1]}] ${input.messages[1].content}` });

// `token` is either an Access identity (a tester) or the staff token, which is sent with the service identity.
const call = (env, path, { token = TESTER, who, method = 'GET', body, type = 'application/json' } = {}) => handleApi(new Request(`https://play.adamwhite.work/notes/api/${path}`, {
  method, body: body === undefined ? undefined : (body instanceof Uint8Array ? body : JSON.stringify(body)),
  headers: { ...(typeof token === 'string' ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'Content-Type': type }) },
}), env, who !== undefined ? who : (typeof token === 'string' ? SERVICE : token));
// A one-second MP4 movie header for the storage and transcription tests.
const audio = Buffer.alloc(400);
audio.writeUInt32BE(400);
audio.write('moov', 4);
audio.writeUInt32BE(108, 8);
audio.write('mvhd', 12);
audio.writeUInt32BE(1000, 28);
audio.writeUInt32BE(1000, 32);

test('without a person Access vouched for, tester paths give nothing; staff paths need Access and the staff token', async () => {
  const env = fakeEnv();
  // No Access identity, the service token, or an identity without a usable email: nothing, whatever the header says.
  for (const who of [null, SERVICE, { email: 'not-an-email' }, {}]) {
    for (const [path, method] of [['thread', 'GET'], ['notes', 'POST'], ['image?id=1', 'GET']]) {
      const response = await call(env, path, { token: STAFF, who, method, body: method === 'POST' ? { text: 'x' } : undefined });
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: 'unauthorized' });
    }
  }
  // Staff: the staff token without an Access identity, or a tester without the staff token, both fail.
  assert.equal((await call(env, 'staff/notes', { token: STAFF, who: null })).status, 401);
  for (const token of [TESTER, 'z'.repeat(40)]) assert.equal((await call(env, 'staff/notes', { token })).status, 401);
  assert.equal((await call(env, 'staff/notes', { token: STAFF })).status, 200);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM messages').first()).n, 0);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM testers').first()).n, 2, 'a refused request adds no tester');
});

test('a new person gets their own empty thread with a random id; staff can tie them to an existing thread', async () => {
  const env = fakeEnv();
  await call(env, 'notes', { method: 'POST', body: { text: 'from t1' } });
  const first = await (await call(env, 'thread', { token: NEWCOMER })).json();
  assert.deepEqual(first.messages, [], 'a newcomer sees nobody else\'s notes');
  assert.equal(first.lang, 'en');
  const row = await env.DB.prepare('SELECT * FROM testers WHERE email = ?').bind('three@example.test').first();
  assert.match(row.id, /^u-[0-9a-f]{8}$/);
  await call(env, 'notes', { token: NEWCOMER, method: 'POST', body: { text: 'hello from three' } });
  // Same person again, same id; the email is matched without regard to case.
  await call(env, 'thread', { token: { email: 'THREE@example.test' } });
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM testers').first()).n, 3);
  // Mixed-case email from Access still finds t2.
  await call(env, 'notes', { token: OTHER, method: 'POST', body: { text: 'from t2' } });
  assert.equal((await env.DB.prepare("SELECT tester FROM messages WHERE body = 'from t2'").first()).tester, 't2');

  const listed = await (await call(env, 'staff/testers', { token: STAFF })).json();
  assert.deepEqual(listed.testers.map(t => [t.id, t.notes]), [['t1', 1], ['t2', 1], [row.id, 1]]);
  // An id another email holds is refused; a bad id or email is refused.
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'three@example.test', id: 't1' } })).status, 409);
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'three@example.test', id: 'Bad Id' } })).status, 400);
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'nope' } })).status, 400);
  // Moving an email to a free id moves its notes with it.
  const moved = await (await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'three@example.test', id: 't3', lang: 'tr' } })).json();
  assert.deepEqual([moved.tester.id, moved.tester.lang], ['t3', 'tr']);
  const thread = await (await call(env, 'thread', { token: NEWCOMER })).json();
  assert.deepEqual(thread.messages.map(m => m.body), ['hello from three']);
  assert.equal(thread.lang, 'tr');
  // Pre-adding an email before their first visit ties that visit to the chosen id (how t1's history is kept).
  await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'four@example.test', id: 't4' } });
  await call(env, 'notes', { token: { email: 'four@example.test' }, method: 'POST', body: { text: 'four' } });
  assert.equal((await env.DB.prepare("SELECT tester FROM messages WHERE body = 'four'").first()).tester, 't4');
  // Removing keeps the notes and the row; the person is refused even with a live Access session, and no new id is made.
  await call(env, 'staff/tester-remove', { token: STAFF, method: 'POST', body: { email: 'four@example.test' } });
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE tester = 't4'").first()).n, 1);
  for (const [path, method] of [['thread', 'GET'], ['notes', 'POST'], ['image?id=1', 'GET']]) {
    const refused = await call(env, path, { token: { email: 'four@example.test' }, method, body: method === 'POST' ? { text: 'still here' } : undefined });
    assert.equal(refused.status, 403);
    assert.deepEqual(await refused.json(), { error: 'removed' });
  }
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM testers WHERE email = 'four@example.test'").first()).n, 1);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE body = 'still here'").first()).n, 0);
  // Their id stays theirs: another email cannot take it.
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'five@example.test', id: 't4' } })).status, 409);
  // A removed person's id can move to their new address, but only when asked for by name.
  await call(env, 'notes', { token: { email: 'six@example.test' }, method: 'POST', body: { text: 'six' } });
  const sixId = (await env.DB.prepare("SELECT id FROM testers WHERE email = 'six@example.test'").first()).id;
  await call(env, 'staff/tester-remove', { token: STAFF, method: 'POST', body: { email: 'six@example.test' } });
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'six-new@example.test', id: sixId } })).status, 409);
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'six-new@example.test', id: sixId, adopt: true } })).status, 200);
  assert.deepEqual((await (await call(env, 'thread', { token: { email: 'six-new@example.test' } })).json()).messages.map(m => m.body), ['six']);
  // Sweep 2026-12-02: until then the old address was a stranger again (200, an empty thread) and could post. Its
  // removal now stays with it; adding it again by name is the only way back.
  assert.equal((await call(env, 'thread', { token: { email: 'six@example.test' } })).status, 403, 'the old address stays removed');
  assert.equal((await call(env, 'notes', { token: { email: 'six@example.test' }, method: 'POST', body: { text: 'back' } })).status, 403);
  assert.deepEqual((await (await call(env, 'thread', { token: { email: 'six-new@example.test' } })).json()).messages.map(m => m.body), ['six'], 'the thread stays with the new address');
  // A live holder's id is never taken, adopt or not.
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'six@example.test', id: 't1', adopt: true } })).status, 409);
  // Adding them again lets them back into their own thread.
  await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'four@example.test' } });
  assert.deepEqual((await (await call(env, 'thread', { token: { email: 'four@example.test' } })).json()).messages.map(m => m.body), ['four']);
});

test('notes under an id nobody holds are only handed over with adopt', async () => {
  const env = fakeEnv();
  // Notes left under an id whose row is gone (an old link, a database fix).
  await env.DB.prepare("INSERT INTO messages (tester, dir, kind, body, status, created_at) VALUES ('t9', 'in', 'text', 'old', 'ready', 1)").run();
  const refused = await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'new@example.test', id: 't9' } });
  assert.equal(refused.status, 409);
  assert.deepEqual(await refused.json(), { error: 'id-has-notes' });
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM testers WHERE email = 'new@example.test'").first()).n, 0);
  // Moving an existing tester onto that id is refused the same way, so threads are never merged by accident.
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'two@example.test', id: 't9' } })).status, 409);
  assert.equal((await env.DB.prepare("SELECT id FROM testers WHERE email = 'two@example.test'").first()).id, 't2');
  const adopted = await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'new@example.test', id: 't9', adopt: true } });
  assert.equal(adopted.status, 200);
  assert.deepEqual((await (await call(env, 'thread', { token: { email: 'new@example.test' } })).json()).messages.map(m => m.body), ['old']);
  // An unused id needs no adopt.
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'fresh@example.test', id: 't7' } })).status, 200);
});

test('emails are plain ASCII, lowercased A-Z only', async () => {
  const env = fakeEnv();
  // U+212A KELVIN SIGN lowercases to "k" under Unicode rules; it must not become someone else's address.
  await env.DB.prepare("INSERT INTO testers (id, email, lang, created_at) VALUES ('tk', 'kim@example.test', 'en', 1)").run();
  await env.DB.prepare("INSERT INTO messages (tester, dir, kind, body, status, created_at) VALUES ('tk', 'in', 'text', 'private', 'ready', 1)").run();
  for (const email of ['\u212Aim@example.test', 'kïm@example.test', 'a@b@example.test']) {
    assert.equal((await call(env, 'thread', { token: { email } })).status, 401, email);
    assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email } })).status, 400, email);
  }
  assert.deepEqual((await (await call(env, 'thread', { token: { email: 'KIM@Example.TEST' } })).json()).messages.map(m => m.body), ['private']);
});

test('two sends of the same note that race leave one row and no stray audio', async () => {
  for (const kind of ['text', 'voice']) {
    const env = fakeEnv();
    // Let the first duplicate check miss, as when two requests run side by side.
    const prepare = env.DB.prepare;
    let missed = false;
    env.DB.prepare = sql => (!missed && /client_id = \?$/.test(sql) && kind
      ? { bind: () => ({ first: async () => { missed = true; return null; } }) } : prepare(sql));
    const send = () => (kind === 'text'
      ? call(env, 'notes', { method: 'POST', body: { text: 'twice', client_id: 'abcdefgh12' } })
      : call(env, 'notes?client_id=abcdefgh12', { method: 'POST', body: audio, type: 'audio/webm' }));
    missed = true;
    const first = await send();
    assert.equal(first.status, 200);
    missed = false;
    const second = await send();
    assert.equal(second.status, 200, kind);
    assert.equal((await second.json()).message.id, (await first.json()).message.id, kind);
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM messages').first()).n, 1, kind);
    if (kind === 'voice') assert.equal(env.objects.size, 1, 'the losing copy of the audio is deleted');
  }
});

test('a voice insert that landed but reported an error keeps its audio', async () => {
  const env = fakeEnv();
  const prepare = env.DB.prepare;
  env.DB.prepare = sql => {
    const statement = prepare(sql);
    if (!sql.startsWith('INSERT INTO messages')) return statement;
    return { bind: (...args) => { const bound = statement.bind(...args); return { ...bound, run: async () => { await bound.run(); throw new Error('network'); } }; } };
  };
  const response = await call(env, 'notes?client_id=abcdefgh12', { method: 'POST', body: audio, type: 'audio/webm' });
  assert.equal(response.status, 200);
  assert.equal(env.objects.size, 1);
  // Older clients without a receipt id still have a committed row pointing to the unique key.
  await assert.rejects(call(env, 'notes', { method: 'POST', body: audio, type: 'audio/webm' }), /network/);
  const row = env.sqlite.prepare('SELECT audio_key FROM messages WHERE client_id IS NULL').get();
  assert.ok(env.objects.has(row.audio_key));
});

test('a reply marks handled only the notes of the tester it goes to', async () => {
  const env = fakeEnv();
  const mine = (await (await call(env, 'notes', { method: 'POST', body: { text: 'from t1' } })).json()).message.id;
  const theirs = (await (await call(env, 'notes', { token: OTHER, method: 'POST', body: { text: 'from t2' } })).json()).message.id;
  await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Done', translate: false, handled: [mine, theirs] } });
  const handled = id => env.DB.prepare('SELECT handled_at FROM messages WHERE id = ?').bind(id).first().then(r => r.handled_at);
  assert.ok(await handled(mine));
  assert.equal(await handled(theirs), null);
});

test('secrets: empty and malformed values admit nobody', async () => {
  assert.equal(await sameSecret('', ''), false);
  assert.equal(await sameSecret(undefined, undefined), false);
  assert.equal(await sameSecret(STAFF, STAFF), true);
  const env = fakeEnv();
  env.STAFF_TOKEN = undefined;
  assert.equal((await call(env, 'staff/notes', { token: STAFF })).status, 401);
});

test('a typed note is stored with its game and build, translated, and visible only to its tester', async () => {
  const env = fakeEnv();
  const sent = await (await call(env, 'notes', { method: 'POST', body: { text: ' Fener çok güzel ', game: 'lantern', build: 'ab12cd34ef', client_id: 'client-0001' } })).json();
  assert.deepEqual({ ...sent.message, at: 0 }, { id: 1, dir: 'in', kind: 'text', game: 'lantern', body: 'Fener çok güzel', status: 'ready', at: 0, reply_to: null });
  // The same client id does not store a second note.
  await call(env, 'notes', { method: 'POST', body: { text: 'Fener çok güzel', client_id: 'client-0001' } });
  assert.equal((await (await call(env, 'thread')).json()).messages.length, 1);
  assert.equal((await (await call(env, 'thread', { token: OTHER })).json()).messages.length, 0);
  const staff = await (await call(env, 'staff/notes?unhandled=1', { token: STAFF })).json();
  assert.equal(staff.messages[0].translated, '[English] Fener çok güzel');
  assert.equal(staff.messages[0].build, 'ab12cd34ef');
  assert.equal(staff.messages[0].tester, 't1');
  // Review 2026-12-07: this compared against the object TESTER, so it could not fail. No fixture address appears.
  for (const who of [TESTER, OTHER, NEWCOMER]) assert.equal(JSON.stringify(staff).toLowerCase().includes(who.email.toLowerCase()), false, 'no email in staff notes');
  assert.deepEqual(Object.keys(staff), ['testers', 'messages']);
  assert.deepEqual(Object.keys(staff.testers[0]), ['id', 'lang']);
});

test('bad input is refused', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, 'notes', { method: 'POST', body: { text: '   ' } })).status, 400);
  assert.equal((await call(env, 'notes', { method: 'POST', body: { text: 'x'.repeat(6001) } })).status, 400);
  assert.equal((await call(env, 'notes', { method: 'POST', body: audio, type: 'video/mp4' })).status, 415);
  assert.equal((await call(env, 'notes', { method: 'POST', body: new Uint8Array(10), type: 'audio/mp4' })).status, 400);
  assert.equal((await call(env, 'notes', { method: 'POST', body: new Uint8Array(400), type: 'audio/webm' })).status, 400);
  const odd = await (await call(env, 'notes', { method: 'POST', body: { text: 'ok', game: '../x', build: '<b>' } })).json();
  assert.equal(odd.message.game, null);
});

test('a voice note keeps its audio, then gets a transcript and an English text', async () => {
  const env = fakeEnv();
  const sent = await (await call(env, 'notes?game=ant-promotion&build=0011223344&client_id=client-0002', { method: 'POST', body: audio, type: 'audio/mp4;codecs=mp4a' })).json();
  assert.equal(sent.message.body, 'merhaba oyun güzel');
  assert.equal(sent.message.status, 'ready');
  assert.equal(env.objects.size, 1);
  assert.match([...env.objects.keys()][0], /^private\/feedback\/t1\/\d+-[0-9a-f-]+\.m4a$/);
  const [note] = (await (await call(env, 'staff/notes', { token: STAFF })).json()).messages;
  assert.deepEqual([note.lang, note.translated, note.audio, note.game], ['tr', '[English] merhaba oyun güzel', true, 'ant-promotion']);
  const played = await call(env, 'staff/audio?id=1', { token: STAFF });
  assert.equal(played.headers.get('Content-Type'), 'audio/mp4');
});

test('recording timestamps over three minutes are refused before R2, D1 or AI', async () => {
  const env = fakeEnv();
  // WebM Info (two milliseconds per tick), or a streaming Cluster with no declared duration.
  function webm(ms, live) {
    const bytes = Buffer.alloc(220);
    bytes.set([0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, 0xff]);
    if (live) {
      bytes.set([0x1f, 0x43, 0xb6, 0x75, 0xff, 0xe7, 0x83, 0x02, 0xbf, 0x20, 0xa3, 0x85, 0x81], 10);
      bytes.writeInt16BE(ms - 180000, 23);
    } else {
      bytes.set([0x15, 0x49, 0xa9, 0x66, 0x91, 0x2a, 0xd7, 0xb1, 0x83, 0x1e, 0x84, 0x80, 0x44, 0x89, 0x88], 10);
      bytes.writeDoubleBE(ms / 2, 25);
    }
    return bytes;
  }
  function ogg(ms) {
    const bytes = Buffer.alloc(220);
    bytes.write('OggS');
    bytes.set([1, 19], 26);
    bytes.write('OpusHead', 28);
    bytes.writeUInt16LE(312, 38);
    bytes.write('OggS', 47);
    bytes.writeBigInt64LE(BigInt(48 * ms + 312), 53);
    bytes.set([1, 145], 73);
    return bytes;
  }
  function mp4(ms) {
    const bytes = Buffer.from(audio);
    bytes.writeUInt32BE(ms, 32);
    return bytes;
  }
  function fragmented(ms) {
    const bytes = mp4(0);
    bytes.write('mdhd', 12);
    // Two short trun boxes using the default sample duration from tfhd.
    bytes.writeUInt32BE(20, 116);
    bytes.write('tfhd', 120);
    bytes.writeUInt32BE(8, 124);
    bytes.writeUInt32BE(1, 132);
    for (const at of [136, 156]) {
      bytes.writeUInt32BE(20, at);
      bytes.write('trun', at + 4);
      bytes.writeUInt32BE(1, at + 8);
      bytes.writeUInt32BE(at === 136 ? 90000 : ms - 90000, at + 12);
    }
    return bytes;
  }
  for (const [type, clip] of [['audio/webm', webm], ['audio/webm', ms => webm(ms, true)], ['audio/ogg', ogg], ['audio/mp4', mp4], ['audio/mp4', fragmented]]) {
    const send = ms => call(env, 'notes', { method: 'POST', body: clip(ms), type });
    const count = env.objects.size;
    const response = await send(180001);
    assert.equal(response.status, 413, type);
    assert.equal(env.objects.size, count);
    assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM messages').get().n, count);
    assert.equal(env.calls.length, count * 2);
    assert.equal((await send(180000)).status, 200, type);
  }
});

test('the duration limit also applies to WAV, MP3 and ADTS AAC uploads', async () => {
  const env = fakeEnv();
  for (const time of [179, 181]) {
    const wav = Buffer.alloc(44 + time * 8000);
    wav.write('RIFF');
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt32LE(8000, 28);
    wav.write('data', 36);
    wav.writeUInt32LE(time * 8000, 40);
    const frames = (size, samples, header) => {
      const bytes = Buffer.alloc(size * Math.floor(time * 48000 / samples));
      for (let at = 0; at < bytes.length; at += size) bytes.set(header, at);
      return bytes;
    };
    const mp3 = frames(384, 1152, [0xff, 0xfb, 0x94]);
    const aac = frames(16, 1024, [0xff, 0xf1, 0x4c, 0x40, 2, 0, 0]);
    for (const [type, body] of [['audio/wav', wav], ['audio/mpeg', mp3], ['audio/aac', aac]]) {
      assert.equal((await call(env, 'notes', { method: 'POST', body, type })).status, time < 180 ? 200 : 413, type);
    }
  }
});

test('a failed transcription keeps the note and the audio, and a retry completes it', async () => {
  let broken = true;
  const env = fakeEnv({ ai: (model, input) => { if (broken) throw new Error('model down'); return defaultAi(model, input); } });
  const sent = await (await call(env, 'notes', { method: 'POST', body: audio, type: 'audio/webm' })).json();
  assert.deepEqual([sent.message.status, sent.message.body], ['failed', null]);
  assert.equal(env.objects.size, 1);
  const open = (await (await call(env, 'staff/notes?unhandled=1', { token: STAFF })).json()).messages;
  assert.deepEqual([open[0].status, open[0].error], ['failed', 'model down']);
  broken = false;
  const retried = await (await call(env, 'staff/retry', { token: STAFF, method: 'POST', body: { ids: [1] } })).json();
  assert.deepEqual([retried.messages[0].status, retried.messages[0].body, retried.messages[0].error], ['ready', 'merhaba oyun güzel', null]);
});

test('a reply is translated for the tester, marks notes handled, and records when it was seen', async () => {
  const env = fakeEnv();
  await call(env, 'notes', { method: 'POST', body: { text: 'Not bir' } });
  await call(env, 'notes', { method: 'POST', body: { text: 'Not iki' } });
  const reply = await (await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Thanks, fixed.', handled: [1] } })).json();
  assert.equal(reply.message.translated, '[Turkish] Thanks, fixed.');
  assert.equal(reply.message.seen_at, null);
  const open = (await (await call(env, 'staff/notes?unhandled=1', { token: STAFF })).json()).messages;
  assert.deepEqual(open.map(m => m.id), [2]);
  const thread = (await (await call(env, 'thread?after=2')).json()).messages;
  assert.deepEqual(thread.map(m => [m.dir, m.body, m.original]), [['out', '[Turkish] Thanks, fixed.', 'Thanks, fixed.']]);
  const all = (await (await call(env, 'staff/notes', { token: STAFF })).json()).messages;
  assert.equal(typeof all[2].seen_at, 'number');
  // A supplied translation is used as written; an unknown tester is refused.
  const own = await (await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Hi', translated: 'Selam' } })).json();
  assert.equal(own.message.translated, 'Selam');
  assert.equal((await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 'nobody', text: 'Hi' } })).status, 400);
  await call(env, 'staff/handled', { token: STAFF, method: 'POST', body: { ids: [2] } });
  assert.equal((await (await call(env, 'staff/notes?unhandled=1', { token: STAFF })).json()).messages.length, 0);
});

test('a reply still goes out when translation fails; delete removes rows and audio', async () => {
  const env = fakeEnv({ ai: () => { throw new Error('model down'); } });
  const reply = await (await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Hello' } })).json();
  assert.match(reply.warning, /not translated/);
  assert.equal((await (await call(env, 'thread')).json()).messages[0].body, 'Hello');
  await call(env, 'notes', { method: 'POST', body: audio, type: 'audio/mp4' });
  assert.equal(env.objects.size, 1);
  await call(env, 'staff/delete', { token: STAFF, method: 'POST', body: { ids: [1, 2] } });
  assert.equal(env.objects.size, 0);
  assert.equal((await (await call(env, 'staff/notes', { token: STAFF })).json()).messages.length, 0);
});

test('the daily limit stops a flood', async () => {
  const env = fakeEnv();
  const insert = env.DB.prepare("INSERT INTO messages (tester, dir, kind, body, status, created_at) VALUES ('t1', 'in', 'text', 'x', 'ready', ?)");
  for (let i = 0; i < 150; i++) await insert.bind(Date.now()).run();
  assert.equal((await call(env, 'notes', { method: 'POST', body: { text: 'one more' } })).status, 429);
  assert.equal((await call(env, 'notes', { token: OTHER, method: 'POST', body: { text: 'other tester' } })).status, 200);
});

test('a reply link may point at an experiment in the new or the old URL shape, and nowhere else', async () => {
  const env = fakeEnv();
  const links = { '/lantern/': '/lantern/', '/lantern/?night=6': '/lantern/?night=6', '/lab/ant-nest/': '/lab/ant-nest/', '/proto/lantern/': '/proto/lantern/', '/proto/lab/ant-nest/': '/proto/lab/ant-nest/',
    '/small/night-sand/?daily': '/small/night-sand/?daily', '/small/a/b/': null, '/lab/small/x/': null,
    '//evil.example/': null, 'https://evil.example/': null, '/lantern/x.js': null, '/a/b/c/': null, '/../lantern/': null, '/lantern': null };
  for (const link of Object.keys(links)) await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'x', translate: false, link } });
  const thread = await (await call(env, 'thread')).json();
  assert.deepEqual(thread.messages.map(m => m.link), Object.values(links));
});

test('a question carries choices and a link; an answer is tied to it and marks it answered', async () => {
  const env = fakeEnv();
  const asked = await (await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Is night 6 too hard?', translated: '6. gece çok mu zor?', game: 'lantern', ask: true, choices: ['Kolay', 'Tam kararında', 'Çok zor', ''], link: '/proto/lantern/?night=6' } })).json();
  assert.equal(asked.message.ask, true);
  assert.deepEqual(asked.message.choices, ['Kolay', 'Tam kararında', 'Çok zor']);
  let thread = await (await call(env, 'thread')).json();
  assert.deepEqual({ ...thread.messages[0], at: 0 }, { id: 1, dir: 'out', game: 'lantern', body: '6. gece çok mu zor?', original: 'Is night 6 too hard?', at: 0, link: '/proto/lantern/?night=6', image: false, ask: true, choices: ['Kolay', 'Tam kararında', 'Çok zor'], answered: false, closed: false });
  const answer = await (await call(env, 'notes', { method: 'POST', body: { text: 'Çok zor', reply_to: 1 } })).json();
  assert.equal(answer.message.reply_to, 1);
  assert.equal(answer.message.game, 'lantern');
  thread = await (await call(env, 'thread')).json();
  assert.equal(thread.messages[0].answered, true);
  const staff = await (await call(env, 'staff/notes?unhandled=1', { token: STAFF })).json();
  assert.equal(staff.messages[0].reply_to, 1);
  // Another tester cannot answer it, and a plain reply is not a question.
  const other = await (await call(env, 'notes', { token: OTHER, method: 'POST', body: { text: 'hi', reply_to: 1 } })).json();
  assert.equal(other.message.reply_to, null);
  await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Thanks', translate: false } });
  const plain = await (await call(env, 'notes', { method: 'POST', body: { text: 'ok', reply_to: 4 } })).json();
  assert.equal(plain.message.reply_to, null);
  await call(env, 'staff/close', { token: STAFF, method: 'POST', body: { ids: [1] } });
  assert.equal((await (await call(env, 'thread')).json()).messages[0].closed, true);
});

test('a reply can skip translation, refuses an outside link, and serves its image only to its tester', async () => {
  const env = fakeEnv();
  const png = Buffer.from(new Uint8Array(120).fill(9)).toString('base64');
  const sent = await (await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Here is the new boat', translate: false, link: 'https://evil.example/', image: { type: 'image/png', data: png } } })).json();
  assert.equal(sent.message.translated, null);
  assert.equal(sent.message.link, null);
  assert.equal(sent.message.image, true);
  assert.equal(env.calls.length, 0);
  const thread = await (await call(env, 'thread')).json();
  assert.equal(thread.messages[0].body, 'Here is the new boat');
  assert.equal(thread.messages[0].original, null);
  const image = await call(env, 'image?id=1');
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('Content-Type'), 'image/png');
  assert.equal((await call(env, 'image?id=1', { token: OTHER })).status, 404);
  assert.equal((await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'x', image: { type: 'image/svg+xml', data: png } } })).status, 400);
  await call(env, 'staff/delete', { token: STAFF, method: 'POST', body: { ids: [1] } });
  assert.equal(env.objects.size, 0);
});

// Review round 2 (2026-12-01): a body with no Content-Length (chunked) was read whole before any size check. A signed-in
// tester could send the platform's maximum for each request. Each body is now read through a cap and stops there.
function endless(type, chunk = new Uint8Array(64 * 1024).fill(32)) {
  let pulled = 0;
  const body = new ReadableStream({ pull(c) { pulled += chunk.length; if (pulled > 200 * 1024 * 1024) c.close(); else c.enqueue(chunk); } });
  return { request: new Request('https://play.adamwhite.work/notes/api/notes', { method: 'POST', body, duplex: 'half', headers: { 'Content-Type': type } }), read: () => pulled };
}
test('an endless body with no Content-Length is cut off at the cap, not read whole', async () => {
  for (const [type, limit] of [['application/json', 64 * 1024], ['audio/webm', 12 * 1024 * 1024]]) {
    const env = fakeEnv(), { request, read } = endless(type);
    const response = await handleApi(request, env, TESTER);
    assert.equal(response.status, 413, type);
    assert.ok(read() <= limit + 256 * 1024, `${type}: read ${read()} bytes`);
  }
  const env = fakeEnv(), { request, read } = endless('application/json');
  const staffRequest = new Request('https://play.adamwhite.work/notes/api/staff/reply', { method: 'POST', body: request.body, duplex: 'half', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${STAFF}` } });
  assert.equal((await handleApi(staffRequest, env, SERVICE)).status, 413);
  assert.ok(read() <= 6 * 1024 * 1024, `staff: read ${read()} bytes`);
});

// Sweep 2026-12-02: reading one page marked every unseen reply seen, including replies the page did not return.
test('a thread page marks only the replies it returned as seen', async () => {
  const env = fakeEnv();
  await call(env, 'notes', { method: 'POST', body: { text: 'hi' } });
  const insert = env.DB.prepare("INSERT INTO messages (tester, dir, kind, body, status, created_at) VALUES ('t1', 'out', 'text', 'r', 'ready', 1)");
  for (let i = 0; i < 500; i++) await insert.run();
  const page = (await (await call(env, 'thread')).json()).messages;
  assert.equal(page.length, 500);
  const unseen = async () => (await env.DB.prepare("SELECT id FROM messages WHERE dir = 'out' AND seen_at IS NULL").all()).results.map(r => r.id);
  assert.deepEqual(await unseen(), [501], 'the reply past the page is still unseen');
  await call(env, `thread?after=${page.at(-1).id}`);
  assert.deepEqual(await unseen(), []);
});

test('a resend of the note that reached the daily limit gets its receipt, not 429', async () => {
  const env = fakeEnv();
  const insert = env.DB.prepare("INSERT INTO messages (tester, dir, kind, body, status, created_at) VALUES ('t1', 'in', 'text', 'x', 'ready', ?)");
  for (let i = 0; i < 149; i++) await insert.bind(Date.now()).run();
  const first = await call(env, 'notes', { method: 'POST', body: { text: 'last one', client_id: 'cid-last-0001' } });
  assert.equal(first.status, 200);
  const again = await call(env, 'notes', { method: 'POST', body: { text: 'last one', client_id: 'cid-last-0001' } });
  assert.equal(again.status, 200, 'the same note sent again');
  assert.equal((await again.json()).message.id, (await first.json()).message.id);
  assert.equal((await call(env, 'notes', { method: 'POST', body: { text: 'new', client_id: 'cid-next-0001' } })).status, 429);
  assert.equal((await call(env, 'notes', { method: 'POST', body: audio, type: 'audio/webm' })).status, 429, 'voice too');
});

test('only one concurrent submission takes the last slot in either rolling quota', async () => {
  for (const [kind, limit] of [['text', 150], ['voice', 60]]) {
    const env = fakeEnv();
    const seed = env.sqlite.prepare("INSERT INTO messages (tester, dir, kind, created_at) VALUES ('t1', 'in', ?, ?)");
    for (let i = 1; i < limit; i++) seed.run(kind, Date.now());
    const send = id => kind === 'text'
      ? call(env, 'notes', { method: 'POST', body: { text: 'last', client_id: id } })
      : call(env, 'notes?client_id=' + id, { method: 'POST', body: audio, type: 'audio/webm' });
    const responses = await Promise.all(['last-slot-a', 'last-slot-b'].map(send));
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 429], kind);
    assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM messages').get().n, limit);
    assert.equal(env.calls.filter(c => c.model === 'chat').length, 1);
    assert.equal(env.objects.size, kind === 'voice' ? 1 : 0);
    const winner = await responses.find(r => r.ok).json();
    const retry = await send(responses[0].ok ? 'last-slot-a' : 'last-slot-b');
    assert.equal((await retry.json()).message.id, winner.message.id);
  }
});

test('an R2 put that stores the upload but loses its response leaves no unclaimed file', async () => {
  for (const path of ['notes', 'staff/reply']) {
    const env = fakeEnv();
    const put = env.LAB.put;
    env.LAB.put = async (...args) => { await put(...args); throw new Error('response lost'); };
    const opts = path === 'notes' ? { body: audio, type: 'audio/webm' }
      : { token: STAFF, body: { tester: 't1', text: 'Done', image: { type: 'image/png', data: Buffer.alloc(120).toString('base64') } } };
    await assert.rejects(call(env, path, { method: 'POST', ...opts }), /response lost/);
    assert.equal(env.objects.size, 0, path);
    assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 0);
  }
});

test('a lost staff receipt can be retried without another message, picture, translation or email', async () => {
  const env = fakeEnv();
  const client_id = 'request-001';
  await call(env, 'notes', { method: 'POST', body: { text: 'note', client_id } });
  const send = id => call(env, 'staff/reply', { token: STAFF, method: 'POST', body: {
    tester: 't1', text: 'Done', client_id: id, handled: [1], image: { type: 'image/png', data: Buffer.alloc(120).toString('base64') },
  } });
  const first = await (await send(client_id)).json();
  assert.equal(first.message.dir, 'out');
  await call(env, 'thread'); // Reading the first reply would allow a second email.
  const again = await (await send(client_id)).json();
  assert.equal(again.message.id, first.message.id);
  assert.equal(again.emailed, false);
  assert.equal(env.calls.length, 2);
  assert.equal(env.mail.length, 1);
  // Simulate two sends both missing the initial lookup. The unique index must settle the race.
  const prepare = env.DB.prepare;
  let missed = false;
  env.DB.prepare = sql => !missed && /client_id = \?/.test(sql)
    ? { bind: () => ({ first: async () => { missed = true; return null; } }) } : prepare(sql);
  assert.equal((await (await send(client_id)).json()).message.id, first.message.id);
  assert.ok(missed);
  assert.equal(env.objects.size, 1);
  assert.equal(env.mail.length, 1);
  assert.equal((await (await call(env, 'thread')).json()).messages.length, 2);
  assert.equal((await send('bad')).status, 400);
  assert.notEqual((await (await send('request-002')).json()).message.id, first.message.id);
});

test('a retry after a failed translation keeps the transcript: no second transcription', async () => {
  let translating = false;
  const env = fakeEnv({ ai: (model, input) => { if (model !== 'whisper' && !translating) throw new Error('chat down'); return defaultAi(model, input); } });
  const sent = await (await call(env, 'notes', { method: 'POST', body: audio, type: 'audio/webm' })).json();
  assert.deepEqual([sent.message.status, sent.message.body], ['failed', 'merhaba oyun güzel']);
  for (let i = 0; i < 3; i++) await call(env, 'staff/retry', { token: STAFF, method: 'POST', body: { ids: [1] } });
  translating = true;
  const done = (await (await call(env, 'staff/retry', { token: STAFF, method: 'POST', body: { ids: [1] } })).json()).messages[0];
  assert.equal(done.status, 'ready');
  assert.equal(env.calls.filter(c => c.model === 'whisper').length, 1, 'transcribed once');
  // A ready voice note asked to retry is still transcribed again from its audio.
  await call(env, 'staff/retry', { token: STAFF, method: 'POST', body: { ids: [1] } });
  assert.equal(env.calls.filter(c => c.model === 'whisper').length, 2);
});

test('a reply whose write fails leaves no reply, no closed note and no stored picture', async () => {
  const env = fakeEnv();
  const note = (await (await call(env, 'notes', { method: 'POST', body: { text: 'from t1' } })).json()).message.id;
  const prepare = env.DB.prepare;
  env.DB.prepare = (sql, args) => { const st = prepare(sql, args); if (!/^UPDATE messages SET handled_at/.test(sql)) return st; const bound = st.bind; return { ...st, bind: (...a) => ({ ...bound(...a), run: async () => { throw new Error('D1 down'); } }) }; };
  const png = Buffer.from(new Uint8Array(120).fill(9)).toString('base64');
  const put = env.LAB.put;
  const stored = [];
  env.LAB.put = async (key, bytes) => { stored.push(key); return put(key, bytes); };
  // Review 2026-12-07: the request must reach the write and fail with the injected error, not stop early at a check.
  await assert.rejects(call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Fixed', translate: false, handled: [note], image: { type: 'image/png', data: png } } }), /D1 down/);
  assert.equal(stored.filter(k => k.includes('/out-')).length, 1, 'the picture was stored before the write');
  env.DB.prepare = prepare;
  const staff = await (await call(env, 'staff/notes', { token: STAFF })).json();
  assert.deepEqual(staff.messages.map(m => m.dir), ['in']);
  assert.equal(staff.messages[0].handled_at, null);
  assert.equal([...env.objects.keys()].filter(k => k.includes('/out-')).length, 0);
});

test('a reply emails the tester once per visit, never carries the message, and survives a failed email', async () => {
  const env = fakeEnv();
  const reply = (text, extra = {}, now) => handleApi(new Request('https://play.adamwhite.work/notes/api/staff/reply', {
    method: 'POST', body: JSON.stringify({ tester: 't1', text, translate: false, ...extra }), headers: { Authorization: `Bearer ${STAFF}`, 'Content-Type': 'application/json' },
  }), env, SERVICE, now).then(r => r.json());
  const first = await reply('secret words one', {}, 1000);
  assert.equal(first.emailed, true);
  assert.equal(env.mail.length, 1);
  assert.equal(env.mail[0].to, 'one@example.test');
  assert.ok(!JSON.stringify(env.mail[0]).includes('secret words'));
  assert.ok(env.mail[0].text.includes('https://pocketpicnic.party/notes/'));
  assert.ok(env.mail[0].html.includes('href="https://pocketpicnic.party/notes/"'));
  // A burst: no second email until the tester has opened the page or about a day has passed.
  assert.equal((await reply('two', {}, 2000)).emailed, false);
  assert.equal(env.mail.length, 1);
  env.sqlite.exec("UPDATE testers SET last_seen = 3000 WHERE id = 't1'");
  assert.equal((await reply('three', {}, 4000)).emailed, true);
  assert.equal((await reply('four', {}, 4000 + 21 * 60 * 60 * 1000)).emailed, true);
  assert.equal(env.mail.length, 3);
  // --quiet sends nothing; a hand nudge always sends; an unknown or removed tester gets nothing.
  env.sqlite.exec("UPDATE testers SET last_seen = 9e13 WHERE id = 't1'");
  assert.equal((await reply('five', { quiet: true }, 9e13 + 1)).emailed, false);
  assert.equal(env.mail.length, 3);
  assert.deepEqual(await (await call(env, 'staff/notify', { token: STAFF, method: 'POST', body: { tester: 't1' } })).json(), { sent: true });
  assert.deepEqual(await (await call(env, 'staff/notify', { token: STAFF, method: 'POST', body: { tester: 't1' } })).json(), { sent: true });
  assert.equal((await call(env, 'staff/notify', { token: STAFF, method: 'POST', body: { tester: 'nobody' } })).status, 400);
  assert.equal((await call(env, 'staff/notify', { token: TESTER, method: 'POST', body: { tester: 't1' } })).status, 401);
  env.sqlite.exec("UPDATE testers SET removed_at = 5 WHERE id = 't2'");
  assert.deepEqual(await (await call(env, 'staff/notify', { token: STAFF, method: 'POST', body: { tester: 't2' } })).json(), { skipped: 'no-tester' });
  assert.equal(env.mail.length, 5);
});

test('a failed email leaves the reply stored, warns without the address, and the next reply tries again', async () => {
  let fail = true;
  const env = fakeEnv({ email: async () => { if (fail) throw Object.assign(new Error('rejected one@example.test'), { code: 'E_SENDER_NOT_VERIFIED' }); } });
  const send = now => handleApi(new Request('https://play.adamwhite.work/notes/api/staff/reply', {
    method: 'POST', body: JSON.stringify({ tester: 't1', text: 'hello', translate: false }), headers: { Authorization: `Bearer ${STAFF}`, 'Content-Type': 'application/json' },
  }), env, SERVICE, now).then(async r => ({ status: r.status, ...(await r.json()) }));
  const failed = await send(1000);
  assert.equal(failed.status, 200);
  assert.equal(failed.emailed, false);
  assert.equal(failed.warning, 'not emailed: E_SENDER_NOT_VERIFIED');
  assert.equal(env.sqlite.prepare("SELECT notified_at FROM testers WHERE id = 't1'").get().notified_at, null);
  assert.equal(env.sqlite.prepare("SELECT COUNT(*) AS n FROM messages WHERE dir = 'out'").get().n, 1);
  fail = false;
  assert.equal((await send(2000)).emailed, true);
  // Without the binding a reply still goes out.
  delete env.EMAIL;
  env.sqlite.exec("UPDATE testers SET last_seen = 5000 WHERE id = 't1'");
  const bare = await send(6000);
  assert.equal(bare.status, 200);
  assert.equal(bare.emailed, false);
});

// Review 2026-12-07 (findings F3, F8, F9, F11, F12, F15, F17, F24 of the feedback Worker review).

test('staff paths need the staff service identity: a person with the staff token is refused', async () => {
  const env = fakeEnv();
  for (const path of ['staff/notes', 'staff/testers']) assert.equal((await call(env, path, { token: STAFF, who: TESTER })).status, 401);
  assert.equal((await call(env, 'staff/reply', { token: STAFF, who: TESTER, method: 'POST', body: { tester: 't1', text: 'x' } })).status, 401);
  assert.equal((await call(env, 'staff/notes', { token: STAFF, who: { ...SERVICE, email: 'one@example.test' } })).status, 401);
  assert.equal((await call(env, 'staff/notes', { token: STAFF })).status, 200);
});

test('removing an address that never visited keeps it out when it visits later', async () => {
  const env = fakeEnv();
  const removed = await (await call(env, 'staff/tester-remove', { token: STAFF, method: 'POST', body: { email: 'Never@example.test' } })).json();
  assert.equal(removed.removed, 1);
  for (const [path, method] of [['thread', 'GET'], ['notes', 'POST']]) {
    assert.equal((await call(env, path, { token: { email: 'never@example.test' }, method, body: method === 'POST' ? { text: 'hi' } : undefined })).status, 403);
  }
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM messages").first()).n, 0);
  // Removing again changes nothing; adding them by name lets them in.
  assert.equal((await (await call(env, 'staff/tester-remove', { token: STAFF, method: 'POST', body: { email: 'never@example.test' } })).json()).removed, 0);
  assert.equal((await call(env, 'staff/tester', { token: STAFF, method: 'POST', body: { email: 'never@example.test' } })).status, 200);
  assert.equal((await call(env, 'thread', { token: { email: 'never@example.test' } })).status, 200);
});

test('reading a reply on the page rearms the email within the hour; an image fetch alone does not', async () => {
  const env = fakeEnv();
  const at = (path, now, opts = {}) => handleApi(new Request(`https://play.adamwhite.work/notes/api/${path}`, {
    method: opts.body ? 'POST' : 'GET', body: opts.body ? JSON.stringify(opts.body) : undefined,
    headers: opts.staff ? { Authorization: `Bearer ${STAFF}`, 'Content-Type': 'application/json' } : {},
  }), env, opts.staff ? SERVICE : TESTER, now).then(r => r.json());
  const reply = (text, now) => at('staff/reply', now, { staff: true, body: { tester: 't1', text, translate: false } });
  const MIN = 60 * 1000;
  await at('thread', 0);
  assert.equal((await reply('one', 10 * MIN)).emailed, true);
  const seen = await at('thread', 20 * MIN);
  assert.equal(seen.messages.at(-1).body, 'one');
  assert.equal((await reply('two', 30 * MIN)).emailed, true, 'the tester read the first reply, so the second is emailed');
  await at('image?id=2', 40 * MIN);
  assert.equal((await reply('three', 50 * MIN)).emailed, false, 'fetching a picture is not reading the new reply');
  await at('thread?after=2', 55 * MIN);
  assert.equal((await reply('four', 58 * MIN)).emailed, true);
});

test('a withdrawn question takes no answer: the note is kept unattached, and the page learns it closed', async () => {
  const env = fakeEnv();
  const q = (await (await call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Which?', translate: false, ask: true, choices: ['a', 'b'] } })).json()).message.id;
  const before = await (await call(env, 'thread')).json();
  assert.deepEqual(before.closed, []);
  await call(env, 'staff/close', { token: STAFF, method: 'POST', body: { ids: [q] } });
  const after = await (await call(env, `thread?after=${q}`)).json();
  assert.deepEqual(after.closed, [q], 'a forward poll still reports the closed question');
  const sent = await (await call(env, 'notes', { method: 'POST', body: { text: 'a', reply_to: q, client_id: 'client-late-1' } })).json();
  assert.equal(sent.message.body, 'a');
  assert.equal(sent.message.reply_to, null);
});

test('an older failed attempt does not overwrite a note a newer attempt made ready', async () => {
  let release;
  let first = true;
  const env = fakeEnv({ ai: async (model, input) => {
    if (first) { first = false; await new Promise(r => { release = r; }); throw new Error('model timeout'); }
    return defaultAi(model, input);
  } });
  const sending = call(env, 'notes', { method: 'POST', body: { text: 'merhaba' } });
  while (!release) await new Promise(r => setTimeout(r, 1));
  const retried = await (await call(env, 'staff/retry', { token: STAFF, method: 'POST', body: { ids: [1] } })).json();
  assert.equal(retried.messages[0].status, 'ready');
  release();
  await sending;
  const row = env.sqlite.prepare('SELECT status, error, translated FROM messages WHERE id = 1').get();
  assert.deepEqual({ ...row }, { status: 'ready', error: null, translated: '[English] merhaba' });
});

test('delete removes the rows before their files, so a storage failure leaves no message with a missing file', async () => {
  const env = fakeEnv();
  await call(env, 'notes', { method: 'POST', body: audio, type: 'audio/mp4' });
  await call(env, 'notes', { method: 'POST', body: audio, type: 'audio/mp4' });
  const del = env.LAB.delete;
  let n = 0;
  env.LAB.delete = async key => { if (++n === 2) throw new Error('R2 down'); return del(key); };
  const response = await call(env, 'staff/delete', { token: STAFF, method: 'POST', body: { ids: [1, 2] } });
  assert.equal(response.status, 200);
  assert.match((await response.json()).warning, /not deleted/);
  assert.equal((await (await call(env, 'thread')).json()).messages.length, 0, 'no message points at a missing file');
});

test('a reply whose write commits and then reports an error keeps its picture', async () => {
  const env = fakeEnv();
  const batch = env.DB.batch;
  env.DB.batch = async statements => { await batch(statements); throw new Error('network lost after commit'); };
  const png = Buffer.from(new Uint8Array(120).fill(9)).toString('base64');
  await assert.rejects(call(env, 'staff/reply', { token: STAFF, method: 'POST', body: { tester: 't1', text: 'Look', translate: false, image: { type: 'image/png', data: png } } }), /after commit/);
  env.DB.batch = batch;
  const row = env.sqlite.prepare("SELECT image_key FROM messages WHERE dir = 'out'").get();
  assert.ok(row?.image_key);
  assert.ok(env.objects.has(row.image_key), 'the committed reply still has its picture');
});
