// Builds today's garden off the page's thread: the solver that checks it can take a second on a phone.
import { daily } from './sim.js';
onmessage = e => {
  try { postMessage({ key: e.data, garden: daily(e.data) }); }
  catch (error) { postMessage({ key: e.data, error: String(error) }); }
};
