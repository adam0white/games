import { PREVIEWS } from '/all/facts.js';
import { MAIN, UNLISTED, slugOf } from '/experiments/catalog.js';
import { SMALL, LEFT } from '/small/catalog.js';
import { artFrame, fillArt } from '/today/art.js';
import { downloadSave } from '/kit/save-export.js';
import { WATCH_SCENE_KEYS } from '/kit/move.js';
import { refuseEarlierUploads, resetInTurn } from '/kit/account.js';
import { ALL, backupFile, readBackup, resetSelectedGames, restoreGames, savedGames, selectSaves, UnsupportedDatabase } from './local-saves.js';

const archived = ['smallworks', 'neighbours', 'lefthand', 'warren', 'word'];
const links = new Map([
  ...MAIN.map(([path]) => [slugOf(path), path]),
  ...SMALL.map(g => [g.slug, g.href]),
  ...archived.map(slug => [slug, `/saves/${slug}/`]),
]);
const small = new Set(SMALL.map(g => g.slug));
const $ = id => document.getElementById(id);

export function saveGameHref(slug, lang) {
  const path = links.get(slug);
  return path ? path + (lang === 'tr' ? '?lang=tr' : '') : null;
}

export function saveControls({ t, lang, names, signedIn, onChange }) {
  const list = $('local-games'), dialog = $('reset-saves'), file = $('save-file');
  let groups = new Map(), selected = null, busy = false, refreshId = 0;
  // A page off the lists still has its name here: it can hold a save.
  const off = slug => LEFT.find(g => g.slug === slug)?.name[lang()] ?? UNLISTED.find(([href]) => slugOf(href) === slug)?.[1];
  const name = slug => names()[slug] ?? off(slug) ?? ({ commonstead: t('localCommonstead'), valley: t('localValley'), unity: t('localUnity') })[slug] ?? slug;
  const labels = slugs => [...slugs].map(name).join(', ');
  const say = message => { $(dialog.open ? 'reset-saves-status' : 'local-status').textContent = message; };
  const only = (saves, slug) => slug === ALL ? saves : new Map([...saves].filter(([game]) => game === slug));
  const button = (key, handler) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(key) });
    b.addEventListener('click', handler);
    return b;
  };

  let drawn = false;
  function draw() {
    drawn = true; list.replaceChildren();
    for (const slug of [...new Set([...links.keys(), ...groups.keys()])].filter(slug => groups.has(slug))) {
      const li = document.createElement('li'), path = saveGameHref(slug, lang());
      li.dataset.slug = slug;
      const game = document.createElement(path ? 'a' : 'span');
      game.className = 'local-game';
      if (path) game.href = path;
      if (PREVIEWS.has(slug)) {
        game.append(Object.assign(document.createElement('img'), { src: `/all/previews/${slug}-s.webp`, loading: 'lazy', alt: '' }));
      } else if (small.has(slug)) game.append(artFrame(document, slug, 'local-art'));
      game.append(document.createTextNode(name(slug)));
      const actions = document.createElement('span');
      actions.className = 'local-actions';
      const back = button('localBackup', () => backup(slug)), reset = button('localReset', () => ask(slug));
      back.className = 'local-backup'; reset.className = 'local-reset danger';
      actions.append(back, reset);
      li.append(game, actions); list.append(li);
    }
    fillArt(list);
    $('no-local-saves').hidden = groups.size > 0;
    $('backup-all').disabled = false;
    $('reset-all').disabled = !groups.size;
  }

  async function refresh() {
    const id = ++refreshId;
    try {
      const current = await savedGames();
      if (id !== refreshId) return;
      // The rows say which games have a save. The same games: leave the rows, and the focus on their buttons, alone.
      const same = drawn && [...current.keys()].sort().join('|') === [...groups.keys()].sort().join('|');
      groups = current; if (!same) draw();
    } catch { if (id === refreshId) say(t('localFailed')); }
  }

  function backup(slug) {
    return work(async () => {
      const saves = only(await savedGames(), slug);
      const { ready, skipped } = selectSaves(saves);
      if (ready.size) downloadSave(backupFile(ready, slug));
      say([
        ready.size ? t('localBackupDone') : t(skipped.length ? 'localNoBackup' : 'localEmpty'),
        skipped.length && t('localSkipped', { names: labels(skipped) }),
      ].filter(Boolean).join(' '));
    });
  }

  async function ask(slug) {
    if (busy || dialog.open) return;
    let confirm = false;
    await work(async () => {
      const { ready, skipped } = selectSaves(only(await savedGames(), slug), { reset: true });
      if (!ready.size) { say(skipped.length ? t('localCannotReset', { names: labels(skipped) }) : t('localEmpty')); return; }
      const note = skipped.length ? t('localWillSkip', { names: labels(skipped) }) : '';
      selected = { ready, skipped, slug };
      $('reset-saves-status').textContent = '';
      $('reset-saves-text').textContent = [t('localConfirm', { names: labels(ready.keys()) }), note].filter(Boolean).join(' ');
      $('local-account-note').hidden = !signedIn();
      confirm = true;
    });
    if (confirm) dialog.showModal();
  }

  async function work(action) {
    if (busy) return;
    busy = true;
    $('local-saves').inert = true;
    try { await action(); }
    catch (error) { say(t(error?.superseded ? 'otherTab' : 'localFailed')); }
    finally {
      await refresh();
      $('local-saves').inert = false;
      busy = false;
    }
  }

  $('backup-all').addEventListener('click', () => backup(ALL));
  $('reset-all').addEventListener('click', () => ask(ALL));
  $('backup-first').addEventListener('click', () => backup(selected.slug));
  $('reset-cancel').addEventListener('click', () => dialog.close());
  $('reset-confirm').addEventListener('click', () => {
    const { ready, skipped } = selected;
    dialog.close();
    return work(async () => {
      // Another tab may be syncing: say so once the wait can be felt.
      const waiting = setTimeout(() => say(t('localWaiting')), 1000);
      let result;
      try { result = await resetInTurn(step => { clearTimeout(waiting); return resetSelectedGames(ready, localStorage, { fence: refuseEarlierUploads, step }); }); }
      finally { clearTimeout(waiting); }
      say([
        result.reset.length && t('localResetDone', { names: labels(result.reset) }),
        skipped.length && t('localSkipped', { names: labels(skipped) }),
        result.skipped.length && t('localChanged', { names: labels(result.skipped) }),
        result.partial.length && t('localPartial', { names: labels(result.partial) }),
      ].filter(Boolean).join(' '));
      const changed = [...result.reset, ...result.partial];
      if (changed.length) await onChange(changed);
    });
  });
  $('restore-saves').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const chosen = file.files[0]; file.value = '';
    if (!chosen) return;
    return work(async () => {
      let incoming;
      try { incoming = readBackup(await chosen.text()); }
      catch (error) { say(t(error instanceof UnsupportedDatabase ? 'localUnsupported' : 'localInvalid')); return; }
      const { restored, kept } = await restoreGames(incoming);
      say([
        restored.length && t('localRestored', { names: labels(restored) }),
        kept.length && t('localKept', { names: labels(kept) }),
      ].filter(Boolean).join(' '));
      if (restored.length) await onChange(restored);
    });
  });
  window.addEventListener('storage', event => { if (event.key === null || WATCH_SCENE_KEYS.includes(event.key) || !/^(?:hub|kit|all|hf)[-:]/.test(event.key)) refresh(); });
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  return { draw, refresh, get busy() { return busy; } };
}
