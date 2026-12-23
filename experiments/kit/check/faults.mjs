// Errors a check causes on purpose. A check names each request it breaks, as it breaks it, and only that request's own
// diagnostics are excused, each kind once. The same status or the same words from any other request still fail the check.
const once = (seen, kind) => !seen.has(kind) && Boolean(seen.add(kind));

export function faults() {
  const broken = new Map(), thrown = [];
  const find = (url, ok) => { for (const [request, fault] of broken) if (request.url() === url && ok(fault)) return true; return false; };
  return {
    // Call before the route answers: the page's error can arrive before the answer's own promise settles.
    // status: the bad status the route answers with; leave it out for a request that is aborted.
    request(request, status = null) { broken.set(request, { status, seen: new Set() }); },
    // One exception the check throws inside the page, by its exact message.
    throws(message) { thrown.push(message); },
    failed: request => broken.has(request) && broken.get(request).status === null,
    answered: response => broken.has(response.request()) && broken.get(response.request()).status === response.status(),
    logged(message) {
      const text = message.text().replace('http: /', 'http://'), source = message.location().url;
      const access = /^Fetch API cannot load (\S+) due to access control checks\.$/.exec(text);
      if (access) return find(access[1], f => f.status === null && once(f.seen, 'access'));
      const status = /^Failed to load resource: the server responded with a status of (\d+)\b/.exec(text);
      if (status) return find(source, f => f.status === Number(status[1]) && once(f.seen, 'load'));
      return /^Failed to load resource\b/.test(text) && find(source, f => f.status === null && once(f.seen, 'load'));
    },
    raised(error) {
      const at = thrown.indexOf(error.message);
      return at >= 0 && Boolean(thrown.splice(at, 1));
    },
  };
}
