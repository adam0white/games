import { PREVIEWS } from '/all/facts.js';
import { MAIN, UNLISTED, slugOf } from '/experiments/catalog.js';
import { SMALL, LEFT } from '/small/catalog.js';
import { artFrame, fillArt } from '/today/art.js';
import * as saveFiles from '/kit/save-export.js';
import { WATCH_SCENE_KEYS } from '/kit/move.js';
import { refuseEarlierUploads, resetInTurn } from '/kit/account.js';
import { ALL, backupFile, readBackup, resetSelectedGames, restoreGames, savedGames, selectSaves, UnsupportedDatabase } from './local-saves.js';

// Exile handles its own exports. A cached helper can predate its presence check.
const hasHouseholds = () => saveFiles.hasRecords?.('exile:alder:residents', 'households').catch(() => null) ?? false;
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

  // Unsupported databases still belong on the list. Show which operations this page can perform before a press.
  const choices = saves => {
    const backups = selectSaves(saves).ready, resets = selectSaves(saves, { reset: true }).ready;
    const shape = [...saves.keys()].sort().map(slug => [slug, backups.has(slug), resets.has(slug)]);
    return { backups, resets, signature: JSON.stringify(shape) };
  };
  // A household is managed only in Exile. Recheck on each press in case a game tab just saved.
  async function selection(slug, reset = false) {
    const [saves, alder] = await Promise.all([savedGames(), (slug === ALL || slug === 'exile') && hasHouseholds()]);
    const result = selectSaves(only(saves, slug), { reset });
    if (alder !== false) result.skipped.push('exile-households');
    return result;
  }
  let available;
  function draw() {
    if (!available) return;
    // A failed household check says nothing about the other saves.
    const unknown = available.alder === null;
    $('local-retry').hidden = !unknown;
    if (unknown) $('local-retry').firstElementChild.textContent = t('localAlderFailed');
    list.replaceChildren();
    if (available.alder) {
      const row = document.createElement('li');
      row.dataset.slug = 'exile-households';
      const name = Object.assign(document.createElement('span'), { className: 'local-game' });
      name.append(Object.assign(document.createElement('img'), { src: '/all/previews/exile-s.webp', loading: 'lazy', alt: '' }), t('localAlder'));
      const actions = Object.assign(document.createElement('span'), { className: 'local-actions' });
      actions.append(Object.assign(document.createElement('a'), {
        className: 'local-jump', href: '/exile/?households=1', textContent: t('localAlderExport'),
      }));
      row.append(name, actions);
      list.append(row);
    }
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
      back.ariaLabel = t('localBackup') + ' · ' + name(slug);
      reset.ariaLabel = t('localReset') + ' · ' + name(slug);
      if (available.backups.has(slug)) actions.append(back);
      if (available.resets.has(slug)) actions.append(reset);
      else actions.append(Object.assign(document.createElement('span'), { className: 'quiet',
        textContent: t(available.backups.has(slug) ? 'localBackupOnly' : 'localReadOnly') }));
      li.append(game, actions); list.append(li);
    }
    fillArt(list);
    const count = groups.size + Number(available.alder);
    $('no-local-saves').hidden = unknown || count > 0;
    $('local-count').textContent = String(count);
    $('local-count').hidden = unknown || !count;
    $('restore-saves').disabled = false;
    $('backup-all').disabled = !available.backups.size;
    $('reset-all').disabled = !available.resets.size;
  }

  async function refresh() {
    const id = ++refreshId;
    try {
      const [current, alder] = await Promise.all([savedGames(), hasHouseholds()]);
      if (id !== refreshId) return;
      // The rows say which games have a save. The same games: leave the rows, and the focus on their buttons, alone.
      const next = { ...choices(current), alder };
      const same = available?.signature === next.signature && available.alder === alder;
      groups = current; available = next; if (!same) draw();
    } catch {
      if (id !== refreshId) return;
      // A failed read says nothing about whether there are saves. Clear stale rows until the next successful read.
      available = null;
      list.replaceChildren();
      $('local-count').hidden = $('no-local-saves').hidden = true;
      $('backup-all').disabled = $('restore-saves').disabled = $('reset-all').disabled = true;
      $('local-retry').firstElementChild.textContent = t('localReadFailed');
      $('local-retry').hidden = false;
    }
  }

  function backup(slug) {
    return work(async () => {
      const { ready, skipped } = await selection(slug);
      if (ready.size) saveFiles.downloadSave(backupFile(ready, slug));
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
      const { ready, skipped } = await selection(slug, true);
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

  $('retry-saves').addEventListener('click', refresh);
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
      catch (error) { say(t(error?.household ? 'localAlderImport' : error instanceof UnsupportedDatabase ? 'localUnsupported' : 'localInvalid')); return; }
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
