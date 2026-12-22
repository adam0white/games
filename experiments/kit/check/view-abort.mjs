// Only the request we actually abort can excuse an error, and only until the fallback is on screen.
export async function withViewAbort(page, check) {
  const context = page.context(), path = '**/lantern/view3d.js*';
  const abort = route => {
    const request = route.request(), url = request.url();
    let accessError = false;
    context.viewAbort = {
      request,
      expected(message) {
        const source = message.location().url, text = message.text();
        // WebKit can follow an exact access error with a single locationless import error (as in sling/check.mjs).
        const followup = accessError && !source && text === 'Importing a module script failed.';
        accessError = text === `Cannot load ${url} due to access control checks.`;
        return accessError || followup || (source === url && /^(Failed to load resource\b|Importing a module script failed\.$)/.test(text));
      },
    };
    return route.abort();
  };
  await page.route(path, abort, { times: 1 });
  try { await check(); }
  finally { delete context.viewAbort; await page.unroute(path, abort); }
}
