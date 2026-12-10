// The account Worker's entry. Everything is in core.mjs, which the tests run in Node.
import { handle } from './core.mjs';

export default { fetch: (request, env) => handle(request, env) };
