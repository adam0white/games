import { gunzipSync, gzipSync } from 'node:zlib';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';
import { linkedTransport } from '../src/linked.ts';

afterEach(() => vi.unstubAllGlobals());

it('retries only this game and preserves foreign pending bytes, including pre-migration rows', async () => {
  const database = new IDBFactory();
  vi.stubGlobal('indexedDB', database);
  const player = 'a'.repeat(32);
  const rows = ['murmur', 'pass'].flatMap((game, index) =>
    [true, false].map((metadata, old) => {
      const id = `${index}${old}`.padEnd(32, '0');
      const envelope = { id, game, player, kind: 'run', data: { seed: index } };
      return {
        id,
        player,
        kind: 'run',
        at: Date.now(),
        attempts: 0,
        next: 0,
        ...(metadata ? { game } : {}),
        body: new Blob([gzipSync(JSON.stringify(envelope))]),
      };
    }),
  );
  const connection = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = database.open('hf-lab-pending', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pieces', { keyPath: 'id' });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = connection.transaction('pieces', 'readwrite');
    for (const row of rows) tx.objectStore('pieces').put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const sent: { id: string; game: string }[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const envelope = JSON.parse(
      gunzipSync(new Uint8Array(await (init.body as Blob).arrayBuffer())).toString(),
    );
    sent.push(envelope);
    return Response.json({ ok: true, id: envelope.id });
  });
  const transport = linkedTransport({
    game: 'murmur',
    endpoint: '/lab/api',
    link: () => ({ player, session: 'b'.repeat(32), runId: 'c'.repeat(32) }),
    build: () => ({}),
    enabled: () => true,
    override: () => false,
  });
  try {
    await transport.drain();
    expect(sent.map((row) => row.id).sort()).toEqual(
      rows
        .slice(0, 2)
        .map((row) => row.id)
        .sort(),
    );
    const remaining = await new Promise<typeof rows>((resolve, reject) => {
      const get = connection.transaction('pieces').objectStore('pieces').getAll();
      get.onsuccess = () => resolve(get.result);
      get.onerror = () => reject(get.error);
    });
    expect(remaining.map((row) => row.id).sort()).toEqual(
      rows
        .slice(2)
        .map((row) => row.id)
        .sort(),
    );
    for (const row of remaining) {
      const original = rows.find((value) => value.id === row.id);
      if (!original) throw new Error('Missing original pending row');
      expect(new Uint8Array(await row.body.arrayBuffer())).toEqual(
        new Uint8Array(await original.body.arrayBuffer()),
      );
    }
  } finally {
    transport.dispose();
    connection.close();
  }
});

it("counts another game's retained records toward the shared queue capacity", async () => {
  const database = new IDBFactory();
  vi.stubGlobal('indexedDB', database);
  const connection = await new Promise<IDBDatabase>((resolve) => {
    const open = database.open('hf-lab-pending', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pieces', { keyPath: 'id' });
    open.onsuccess = () => resolve(open.result);
  });
  await new Promise<void>((resolve) => {
    const tx = connection.transaction('pieces', 'readwrite');
    for (let i = 0; i < 256; i++)
      tx.objectStore('pieces').put({
        id: `foreign-${i}`,
        game: 'pass',
        kind: 'run',
        body: new Blob(['retained foreign bytes']),
        player: 'a'.repeat(32),
        at: Date.now(),
        next: 0,
        attempts: 0,
      });
    tx.oncomplete = () => resolve();
  });
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const transport = linkedTransport({
    game: 'murmur',
    endpoint: '/lab/api',
    link: () => ({ player: 'a'.repeat(32), session: 'b'.repeat(32), runId: 'c'.repeat(32) }),
    build: () => ({}),
    enabled: () => true,
    override: () => false,
  });
  try {
    await expect(transport.send('note', { note: 'No room' })).rejects.toThrow('queue');
    expect(fetch).not.toHaveBeenCalled();
    const count = await new Promise<number>((resolve) => {
      const request = connection.transaction('pieces').objectStore('pieces').count();
      request.onsuccess = () => resolve(request.result);
    });
    expect(count).toBe(256);
  } finally {
    transport.dispose();
    connection.close();
  }
});

const player = 'a'.repeat(32);
/** A browser queue holding these rows, with a way to read it back. */
async function queueWith(rows: Record<string, unknown>[]) {
  const database = new IDBFactory();
  vi.stubGlobal('indexedDB', database);
  const connection = await new Promise<IDBDatabase>((resolve) => {
    const open = database.open('hf-lab-pending', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pieces', { keyPath: 'id' });
    open.onsuccess = () => resolve(open.result);
  });
  await new Promise<void>((resolve) => {
    const tx = connection.transaction('pieces', 'readwrite');
    for (const row of rows) tx.objectStore('pieces').put(row);
    tx.oncomplete = () => resolve();
  });
  const ids = () =>
    new Promise<string[]>((resolve) => {
      const request = connection.transaction('pieces').objectStore('pieces').getAllKeys();
      request.onsuccess = () => resolve(request.result as string[]);
    });
  return { connection, ids };
}
const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  game: 'pass',
  kind: 'run',
  body: new Blob([gzipSync(JSON.stringify({ id }))]),
  player,
  at: Date.now(),
  next: 0,
  attempts: 0,
  ...extra,
});
const tab = (game: string, session: string) =>
  linkedTransport({
    game,
    endpoint: '/lab/api',
    link: () => ({ player, session: session.repeat(32), runId: 'c'.repeat(32) }),
    build: () => ({}),
    enabled: () => true,
    override: () => false,
  });

it('keeps the shared queue within its limit when two tabs add to it at the same time', async () => {
  const { connection, ids } = await queueWith(Array.from({ length: 255 }, (_, i) => row(`foreign-${i}`)));
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  const tabs = [tab('murmur', 'b'), tab('murmur', 'e')];
  try {
    // Both tabs have read the queue while it still had room for one more.
    await Promise.all(tabs.map((transport) => transport.drain()));
    const results = await Promise.allSettled(tabs.map((transport) => transport.send('logs', ['line'])));
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(String((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason)).toContain(
      'queue is full',
    );
    expect(await ids()).toHaveLength(256);
  } finally {
    for (const transport of tabs) transport.dispose();
    connection.close();
  }
});

it('counts what another tab has stored since, and stores all pieces of a snapshot or none', async () => {
  const { connection, ids } = await queueWith(Array.from({ length: 254 }, (_, i) => row(`foreign-${i}`)));
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  const [first, second] = [tab('murmur', 'b'), tab('murmur', 'e')];
  try {
    await Promise.all([first.drain(), second.drain()]);
    await first.send('logs', ['line']);
    // Two pieces, room for one: this tab still counts 254 rows.
    await expect(second.send('run', { text: 'x'.repeat(100_000) })).rejects.toThrow('queue is full');
    expect(await ids()).toHaveLength(255);
    await second.send('logs', ['line']);
    expect(await ids()).toHaveLength(256);
  } finally {
    first.dispose();
    second.dispose();
    connection.close();
  }
});

it('delivers valid records beside a row it cannot use, and leaves that row in place', async () => {
  const { connection, ids } = await queueWith([
    row('1'.repeat(32)),
    row('2'.repeat(32), { player: undefined }),
    row('3'.repeat(32), {
      kind: 'clip',
      next: Number.MAX_SAFE_INTEGER,
      retryAfterUntil: Number.MAX_SAFE_INTEGER,
    }),
    row('4'.repeat(32)),
  ]);
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { id } = JSON.parse(
      gunzipSync(new Uint8Array(await (init.body as Blob).arrayBuffer())).toString(),
    ) as { id: string };
    sent.push(id);
    return Response.json({ ok: true, id });
  });
  const transport = tab('pass', 'b');
  try {
    await transport.drain();
    await vi.waitFor(() => expect([...sent].sort()).toEqual(['1'.repeat(32), '4'.repeat(32)]));
    await transport.send('note', { note: 'still accepted' }, undefined, undefined, true);
    expect(sent).toHaveLength(3);
    await transport.send('events', ['automatic'], undefined, undefined, 'due');
    expect(sent).toHaveLength(4);
    await vi.waitFor(async () => expect(await ids()).toEqual(['2'.repeat(32), '3'.repeat(32)]));
  } finally {
    transport.dispose();
    connection.close();
  }
});

it('accepts new records once another tab has emptied the full queue it read at startup', async () => {
  const { connection, ids } = await queueWith(Array.from({ length: 256 }, (_, i) => row(`foreign-${i}`)));
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  const transport = tab('murmur', 'b');
  try {
    await transport.drain();
    await expect(transport.send('logs', ['refused'])).rejects.toThrow('queue is full');
    await new Promise<void>((resolve) => {
      const tx = connection.transaction('pieces', 'readwrite');
      tx.objectStore('pieces').clear();
      tx.oncomplete = () => resolve();
    });
    await transport.send('logs', ['line']);
    expect(await ids()).toHaveLength(1);
  } finally {
    transport.dispose();
    connection.close();
  }
});

it('checks a second tab for server deadlines only for the same game and player', async () => {
  const { connection } = await queueWith([]);
  const attempts: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const record = JSON.parse(gunzipSync(new Uint8Array(await (init.body as Blob).arrayBuffer())).toString());
    attempts.push(record.game);
    return new Response(null, { status: 429, headers: { 'Retry-After': '7200' } });
  });
  const [first, second, other] = [tab('pass', 'b'), tab('pass', 'e'), tab('murmur', 'd')];
  try {
    await Promise.all([first.drain(), second.drain(), other.drain()]);
    await expect(first.send('events', [1], undefined, undefined, 'due')).rejects.toThrow('saved');
    await expect(second.send('events', [2], undefined, undefined, 'due')).rejects.toThrow('saved');
    await expect(other.send('events', [3], undefined, undefined, 'due')).rejects.toThrow('saved');
    expect(attempts).toEqual(['pass', 'murmur']);
  } finally {
    for (const transport of [first, second, other]) transport.dispose();
    connection.close();
  }
});
