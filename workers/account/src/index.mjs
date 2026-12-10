// The account Worker's entry. Everything is in core.mjs, which the tests run in Node.
import { handle, sweep } from './core.mjs';

export default {
  fetch: (request, env) => handle(request, env),
  // Just after midnight UTC: a past day's per-address counts and key are deleted (core.mjs sweep).
  scheduled: (event, env, ctx) => ctx.waitUntil(sweep(env, Date.now()).catch(error => console.error(error))),
};
