// Local workerd fixture. Each invocation uses a fresh runtime. SQL retains
// one checkpoint and a short command tail between the two invocations.
import { save, load } from './people-run-check.mjs';
import { race, start, play } from './people-events-check.mjs';

const stream = (data, codec) => new Response(new Response(data).body.pipeThrough(codec));
export class Posts {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS bench(id INTEGER PRIMARY KEY, state BLOB NOT NULL, tail TEXT NOT NULL)');
  }
  async fetch() {
    const row = this.sql.exec('SELECT state,tail FROM bench WHERE id=1').toArray()[0];
    const s = row ? load(await stream(row.state, new DecompressionStream('gzip')).text()) : start();
    const origin = s.w.tick;
    if (!row) {
      play(s, 6140);
      const bytes = await stream(save(s), new CompressionStream('gzip')).arrayBuffer();
      this.sql.exec('INSERT INTO bench VALUES (1, ?, ?)', bytes, JSON.stringify(race));
    }
    play(s, row ? 12000 : 6249, row ? JSON.parse(row.tail) : race);
    const text = save(s);
    if (row) {
      const control = start();
      play(control, s.w.tick);
      if (text !== save(control)) throw Error('Restart diverged from continuous play');
    }
    // A separate comparison against Node checks all state except wildlife
    // byte-for-byte. The test reports floating point drift in herds separately.
    const copy = JSON.parse(text), { herds } = copy.w;
    delete copy.w.herds;
    const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(copy)));
    return Response.json({ origin, tick: s.w.tick, bytes: row?.state.byteLength, sum: [...new Uint8Array(sum)], herds });
  }
}
export default {
  fetch(request, env) {
    return env.ROOM.get(env.ROOM.idFromName('fixture')).fetch(request);
  },
};
