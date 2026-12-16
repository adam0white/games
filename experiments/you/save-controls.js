import { PREVIEWS } from '/all/facts.js';
import { MAIN } from '/experiments/catalog.js';
import { SMALL } from '/small/catalog.js';
import { artFrame, fillArt } from '/today/art.js';
import { downloadSave } from '/kit/save-export.js';
import { ALL, backupFile, readBackup, resetGames, restoreGames, savedGames, UnsupportedDatabase } from './local-saves.js';

const archived = ['smallworks', 'neighbours', 'lefthand', 'warren', 'word'];
const links = new Map([
  ...MAIN.map(([path]) => [path.slice(1, -1), path]),
  ...SMALL.map(g => [g.slug, g.href]),
  ...archived.map(slug => [slug, `/saves/${slug}/`]),
]);
const small = new Set(SMALL.map(g => g.slug));
const $ = id => document.getElementById(id);

export function saveGameHref(slug, lang) {
  const path = links.get(slug);
  return path ? path + (lang === 'tr' ? '?lang=tr' : '') : null;
}

export function saveControls({ t, lang, names, signedIn }) {
  const list = $('local-games'), dialog = $('reset-saves'), file = $('save-file');
  let groups = new Map(), selected = null, busy = false, refreshId = 0;
  const name = slug => names()[slug] ?? slug;
  const labels = slugs => [...slugs].map(name).join(', ');
  const say = message => { $(dialog.open ? 'reset-saves-status' : 'local-status').textContent = message; };
  const unsupported = () => lang() === 'tr'
    ? 'Bu kayıt veritabanları burada güvenle değiştirilemiyor. İstersen bir yedek indirebilirsin.'
    : 'These save databases cannot be changed safely here. You can still download a backup.';
  const one = slug => new Map([[slug, groups.get(slug)]]);
  const button = (key, handler) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(key) });
    b.addEventListener('click', handler);
    return b;
  };

  function draw() {
    list.replaceChildren();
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
      const back = button('localBackup', () => backup(one(slug), slug)), reset = button('localReset', () => ask(one(slug), slug));
      back.className = 'local-backup'; reset.className = 'local-reset danger';
      actions.append(back, reset);
      li.append(game, actions); list.append(li);
    }
    fillArt(list);
    $('no-local-saves').hidden = groups.size > 0;
    $('backup-all').disabled = $('reset-all').disabled = !groups.size;
  }

  async function refresh() {
    const id = ++refreshId;
    try {
      const current = await savedGames();
      if (id === refreshId) { groups = current; draw(); }
    } catch { say(t('localFailed')); }
  }

  function backup(saves, slug) {
    try { downloadSave(backupFile(saves, slug)); say(t('localBackupDone')); }
    catch { say(t('localFailed')); }
  }

  function ask(saves, slug) {
    if (busy || dialog.open) return;
    selected = { saves, slug };
    $('reset-saves-status').textContent = '';
    $('reset-saves-text').textContent = t('localConfirm', { names: labels(saves.keys()) });
    $('local-account-note').hidden = !signedIn();
    dialog.showModal();
  }

  async function work(action) {
    if (busy) return;
    busy = true;
    $('local-saves').inert = true;
    try { await action(); }
    catch (error) { say(error instanceof UnsupportedDatabase ? unsupported() : t('localFailed')); }
    finally {
      await refresh();
      $('local-saves').inert = false;
      busy = false;
    }
  }

  $('backup-all').addEventListener('click', () => backup(groups, ALL));
  $('reset-all').addEventListener('click', () => ask(groups, ALL));
  $('backup-first').addEventListener('click', () => backup(selected.saves, selected.slug));
  $('reset-cancel').addEventListener('click', () => dialog.close());
  $('reset-confirm').addEventListener('click', () => {
    const { saves } = selected;
    dialog.close();
    work(async () => say(t(await resetGames(saves) ? 'localResetDone' : 'localChanged')));
  });
  $('restore-saves').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const chosen = file.files[0]; file.value = '';
    if (!chosen) return;
    work(async () => {
      let incoming;
      try { incoming = readBackup(await chosen.text()); }
      catch (error) { say(error instanceof UnsupportedDatabase ? unsupported() : t('localInvalid')); return; }
      const { restored, kept } = await restoreGames(incoming);
      say([
        restored.length && t('localRestored', { names: labels(restored) }),
        kept.length && t('localKept', { names: labels(kept) }),
      ].filter(Boolean).join(' '));
    });
  });
  window.addEventListener('storage', event => { if (event.key === null || !/^(?:hub|kit|all|hf)[-:]/.test(event.key)) refresh(); });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  return { draw, refresh, get busy() { return busy; } };
}
