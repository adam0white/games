// The private notes page. Cloudflare Access signs the tester in before this page loads and vouches for them on
// every API request, so the page holds no key. After the first good load it sets localStorage 'notes.k', the
// signal games use to show tester tools and the in-game notes button.
(() => {
  const KEY = 'notes.k';
  // Games offered for a new note and linked from the games menu: [slug, name] pairs, read from the site's shared
  // list (experiments/kit/games.json). Older notes about a dropped game still show under their own name.
  let GAMES = [];
  let FRESH = [];
  const NAMES = { 'long-road': 'The Long Road', 'copper-afternoon': 'Copper Afternoon' };
  const MAX_SECONDS = 180;
  const STRINGS = {
    tr: {
      title: 'Oyun notları',
      game: 'Hangi oyun?', general: 'Genel / başka bir şey', placeholder: 'Notunu yaz…',
      send: 'Gönder', mic: '🎤', games: 'Oyunlar', fresh: 'yeni', experiments: 'Deneyler', tester: 'Testçi notları', stop: 'Bitir ve gönder', cancel: 'Vazgeç',
      earlier: 'Önceki mesajlar', empty: 'Henüz not yok. İlk notunu gönder!', sending: 'Gönderiliyor…', working: 'Ses yazıya çevriliyor…',
      voice: 'Sesli not', failedVoice: 'Sesli not alındı, ama yazıya çevrilemedi. Kaydın bizde, tekrar deneyeceğiz.',
      badAudio: 'Kayıt gönderilemedi. Üç dakikadan kısa yeni bir kayıt yap veya notunu yaz.',
      failedText: 'Not alındı.', retry: 'Tekrar dene', notSent: 'Gönderilemedi. İnternetini kontrol et.',
      signIn: 'Oturumun süresi doldu. Yeniden giriş yapmak için buraya dokun.', removed: 'Bu not sayfası artık senin için kapalı.', limit: 'Bugünlük not sınırına ulaşıldı. Yarın tekrar dene.',
      noMic: 'Mikrofon açılamadı. Tarayıcıya mikrofon izni ver ya da yazarak gönder.', original: 'İngilizce aslı', heard: 'Anladığımız',
      question: 'Sana bir sorumuz var', open: 'Oyunu aç ▶', answer: 'Yazarak cevapla', answering: 'Cevaplanan soru', answered: 'Cevaplandı ✓', to: 'Soruya cevap',
    },
    en: {
      title: 'Game notes',
      game: 'Which game?', general: 'General / something else', placeholder: 'Write a note…',
      send: 'Send', mic: '🎤', games: 'Games', fresh: 'new', experiments: 'Experiments', tester: 'Tester notes', stop: 'Stop and send', cancel: 'Cancel',
      earlier: 'Earlier messages', empty: 'No notes yet. Send the first one!', sending: 'Sending…', working: 'Turning speech into text…',
      voice: 'Voice note', failedVoice: 'Voice note received, but we could not turn it into text. We kept the recording and will retry.',
      badAudio: 'Recording not sent. Record a new note under three minutes or type your note.',
      failedText: 'Note received.', retry: 'Try again', notSent: 'Could not send. Check your connection.',
      signIn: 'Your sign-in has expired. Tap here to sign in again.', removed: 'This notes page is no longer open to you.', limit: 'Daily note limit reached. Try again tomorrow.',
      noMic: 'Could not open the microphone. Allow microphone access, or type instead.', original: 'Original', heard: 'What we heard',
      question: 'A question for you', open: 'Open the game ▶', answer: 'Type an answer', answering: 'Answering', answered: 'Answered ✓', to: 'Answer to',
    },
  };
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

  // Old private links carried a key after #k=. It no longer means anything; drop it from the address bar.
  if (location.hash.startsWith('#k=')) history.replaceState(null, '', location.pathname + location.search);
  let lang = store.get('notes.lang') || ((navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'tr');
  let t = STRINGS[lang];
  let lastId = 0;
  let loaded = false;
  let recorder = null;
  let ticker = null;
  const builds = new Map();
  if (params.get('game') && params.get('build')) builds.set(params.get('game'), params.get('build'));
  const drafts = new Map();
  // Notes still being transcribed; each poll asks for them again until they settle.
  const waiting = new Set();
  const known = new Map();
  // What each shown message looked like when it was drawn, so a poll redraws only what changed (review 2026-12-07:
  // every poll rebuilt every bubble it returned and fetched each picture again).
  const drawn = new Map();
  let replyTo = null;
  const excerpt = text => (text.length > 70 ? `${text.slice(0, 68)}…` : text);

  function applyLanguage() {
    t = STRINGS[lang] || STRINGS.tr;
    document.documentElement.lang = lang;
    document.title = t.title;
    $('title').textContent = t.title;
    $('experiments').textContent = t.experiments;
    $('experiments').href = '/party/notes/?lang=' + (lang === 'tr' ? 'tr' : 'en');
    $('tester').textContent = t.tester;
    $('game').setAttribute('aria-label', t.game);
    $('text').placeholder = t.placeholder;
    $('send').textContent = t.send;
    $('stop').textContent = t.stop;
    $('cancel').textContent = t.cancel;
    const select = $('game');
    const chosen = select.value || params.get('game') || '';
    select.replaceChildren();
    const list = [...GAMES];
    if (/^[a-z0-9-]{1,40}$/.test(chosen) && !list.some(([slug]) => slug === chosen)) list.push([chosen, chosen]);
    for (const [slug, name] of [...list, ['', t.general]]) select.append(new Option(name, slug, false, slug === chosen));
    const empty = document.querySelector('.empty');
    if (empty) empty.textContent = t.empty;
    showGames();
  }

  // The games menu in the header: one line when closed, every game as a link when open.
  function showGames() {
    const menu = $('games');
    if (!menu || !GAMES.length) return;
    const tried = new Set((store.get('notes.tried') || '').split(',').filter(Boolean));
    const fresh = FRESH.filter(slug => !tried.has(slug)).length;
    $('games-summary').textContent = `🎮 ${t.games}${fresh ? ` · ${fresh} ${t.fresh}` : ''}`;
    $('games-summary').classList.toggle('fresh', fresh > 0);
    $('games-list').replaceChildren(...GAMES.map(([slug, name]) => {
      const link = document.createElement('a');
      link.href = `/${slug}/`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = `${tried.has(slug) ? '✓ ' : ''}${name}`;
      if (FRESH.includes(slug) && !tried.has(slug)) link.className = 'fresh';
      link.addEventListener('click', () => { tried.add(slug); store.set('notes.tried', [...tried].join(',')); setTimeout(() => { menu.open = false; showGames(); }, 500); });
      return link;
    }));
    menu.hidden = false;
  }

  async function loadGames() {
    try {
      const response = await fetch('/kit/games.json', { cache: 'no-store', signal: AbortSignal.timeout?.(4000) });
      const list = (await response.json()).games.filter(game => /^[a-z0-9-]{1,40}$/.test(game.slug) && typeof game.name === 'string');
      GAMES = list.map(game => [game.slug, game.name.slice(0, 40)]);
      FRESH = list.filter(game => game.fresh).map(game => game.slug);
    } catch { /* the page still takes notes; the picker offers only "general" */ }
    applyLanguage();
    showGames();
  }

  function notice(text) {
    $('notice').textContent = text || '';
    $('notice').hidden = !text;
  }

  const gameName = slug => (GAMES.find(([s]) => s === slug) || [null, NAMES[slug] || slug])[1];
  const clock = ms => new Date(ms).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // The lab's messages may name a game on Google Playground. Only that exact address shape becomes a link; the
  // rest stays text. Built from nodes, never from markup.
  function withLinks(text) {
    const parts = [];
    let from = 0;
    for (const match of String(text ?? '').matchAll(/https:\/\/playground\.google\/game\/[0-9]{6,24}(?![0-9A-Za-z_\/?#&=%.-]*[0-9A-Za-z_\/?#&=%-])/g)) {
      parts.push(text.slice(from, match.index));
      const link = document.createElement('a');
      link.href = match[0];
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = match[0];
      parts.push(link);
      from = match.index + match[0].length;
    }
    parts.push(String(text ?? '').slice(from));
    return parts.filter(Boolean);
  }

  function bubble(message) {
    const node = document.createElement('div');
    node.className = `msg ${message.dir}${message.status === 'failed' ? ' failed' : ''}`;
    node.dataset.id = message.id;
    if (message.dir === 'in') {
      const failed = message.status === 'failed';
      if (message.kind === 'voice') {
        const label = document.createElement('small');
        label.textContent = `🎤 ${t.voice}${message.body ? ` · ${t.heard}:` : ''}`;
        node.append(label);
      }
      const asked = message.reply_to ? known.get(message.reply_to) : null;
      if (asked) {
        const label = document.createElement('small');
        label.className = 'quote';
        label.textContent = `↩ ${t.to}: ${excerpt(asked.body)}`;
        node.append(label);
      }
      node.append(message.body || (failed ? (message.kind === 'voice' ? t.failedVoice : t.failedText) : t.working));
    } else {
      if (message.ask) {
        node.classList.add('ask');
        const label = document.createElement('small');
        label.textContent = `❓ ${t.question}`;
        node.append(label);
      }
      node.append(...withLinks(message.body));
      if (message.image) {
        const image = document.createElement('img');
        image.alt = '';
        node.append(image);
        fetch(`/notes/api/image?id=${message.id}`, { cache: 'no-store', redirect: 'manual' })
          .then(response => (response.ok ? response.blob() : null))
          .then(blob => { if (blob) image.src = URL.createObjectURL(blob); else image.remove(); }).catch(() => image.remove());
      }
      if (message.link && /^(?:\/proto)?(?:\/lab)?\/[a-z0-9-]+\//.test(message.link)) {
        const link = document.createElement('a');
        link.className = 'open';
        link.href = message.link;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = t.open;
        node.append(link);
      }
      if (message.ask && message.answered) {
        const done = document.createElement('small');
        done.textContent = t.answered;
        node.append(done);
      } else if (message.ask && !message.closed) {
        const row = document.createElement('div');
        row.className = 'choices';
        for (const choice of message.choices || []) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = choice;
          button.addEventListener('click', () => queue({ text: choice, replyTo: message.id, game: message.game || '' }));
          row.append(button);
        }
        const other = document.createElement('button');
        other.type = 'button';
        other.textContent = t.answer;
        other.addEventListener('click', () => answer(message.id));
        row.append(other);
        node.append(row);
      }
      if (message.original) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = t.original;
        details.append(summary, message.original);
        node.append(details);
      }
    }
    const meta = document.createElement('small');
    meta.textContent = [message.game ? gameName(message.game) : null, clock(message.at)].filter(Boolean).join(' · ');
    node.append(meta);
    return node;
  }

  function answer(id) {
    replyTo = id && known.has(id) ? id : null;
    const asked = replyTo ? known.get(replyTo) : null;
    $('answering').hidden = !asked;
    if (!asked) return;
    $('answering-text').textContent = `↩ ${t.answering}: ${excerpt(asked.body)}`;
    if (asked.game && [...$('game').options].some(option => option.value === asked.game)) $('game').value = asked.game;
    $('text').focus();
  }

  function markAnswered(id) {
    const asked = known.get(id);
    if (!asked || asked.answered) return;
    asked.answered = true;
    $('thread').querySelector(`[data-id="${id}"]`)?.replaceWith(bubble(asked));
  }

  const open = message => message.dir === 'out' && message.ask && !message.answered && !message.closed;

  // On the first load, everything already dealt with goes into a closed section, so open
  // questions and whatever arrived since the last note sit first without scrolling.
  function fold(messages) {
    for (const message of messages) if (message.reply_to) { const asked = messages.find(m => m.id === message.reply_to); if (asked) asked.answered = true; }
    const lastNote = Math.max(0, ...messages.filter(m => m.dir === 'in').map(m => m.id));
    const keep = m => open(m) || (m.dir === 'out' && m.id > lastNote) || (m.dir === 'in' && m.status !== 'ready');
    const old = messages.some(keep) ? messages.filter(m => !keep(m)) : messages.slice(0, -3);
    if (!old.length) return;
    const details = document.createElement('details');
    details.id = 'history';
    const summary = document.createElement('summary');
    summary.textContent = `${t.earlier} (${old.length})`;
    const list = document.createElement('div');
    for (const message of old) { known.set(message.id, message); list.append(bubble(message)); }
    details.append(summary, list);
    $('thread').append(details);
  }

  // `advance` is false for a send's receipt: only a thread page moves the poll cursor (review 2026-12-07). A receipt
  // has a newer id than a reply the lab sent just before it, and moving the cursor past it hid that reply.
  function show(messages, advance = true) {
    const thread = $('thread');
    const nearEnd = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
    const first = !loaded;
    if (first) { loaded = true; fold(messages); }
    for (const message of messages) {
      known.set(message.id, message);
      if (message.reply_to) markAnswered(message.reply_to);
      const old = thread.querySelector(`[data-id="${message.id}"]`);
      const look = JSON.stringify(message);
      if (old) { if (!first && drawn.get(message.id) !== look) old.replaceWith(bubble(message)); } else thread.append(bubble(message));
      drawn.set(message.id, look);
      if (advance) lastId = Math.max(lastId, message.id);
      if (message.status === 'pending') waiting.add(message.id); else waiting.delete(message.id);
    }
    const empty = thread.querySelector('.empty');
    if (thread.querySelector('.msg')) empty?.remove();
    else if (!empty) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = t.empty; thread.append(p); }
    const question = first ? thread.querySelector(':scope > .ask .choices')?.closest('.msg') : null;
    if (question) thread.scrollTop += question.getBoundingClientRect().top - thread.getBoundingClientRect().top - 44;
    else if (messages.length && (nearEnd || messages.some(m => m.dir === 'in'))) thread.scrollTop = thread.scrollHeight;
  }

  async function api(path, options = {}) {
    // When the Access session runs out, Access answers with a redirect to its sign-in page. Stop and offer a reload,
    // which walks through that sign-in, rather than polling into it.
    const response = await fetch(`/notes/api/${path}`, { ...options, cache: 'no-store', redirect: 'manual' });
    if (response.status === 403 && (await response.clone().json().catch(() => null))?.error === 'removed') {
      // The owner took this person off the list: no sign-in will help, and the in-game button goes away too.
      try { localStorage.removeItem('notes.k'); } catch { /* private mode */ }
      notice(t.removed);
      $('notice').onclick = null;
      $('composer').hidden = true;
      throw new Error('unauthorized');
    }
    if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403) {
      // A button, not a tappable paragraph, so a keyboard or screen reader can reach it; focus moves there because
      // the box that had it is hidden (review 2026-12-07).
      if (!$('notice').querySelector('button')) {
        const again = document.createElement('button');
        again.type = 'button';
        again.textContent = t.signIn;
        again.addEventListener('click', () => location.reload());
        $('notice').replaceChildren(again);
        $('notice').hidden = false;
        $('notice').onclick = null;
        const hadFocus = $('composer').contains(document.activeElement);
        $('composer').hidden = true;
        if (hadFocus) again.focus();
      }
      throw new Error('unauthorized');
    }
    if (response.status === 429) { notice(t.limit); throw new Error('limit'); }
    if (!response.ok) throw new Error(`status ${response.status}`);
    return response.json();
  }

  // A question the lab withdrew loses its answer buttons; a typed answer stays in the box as an ordinary note.
  function closeQuestions(ids) {
    for (const id of ids || []) {
      const asked = known.get(id);
      if (!asked || asked.closed) continue;
      asked.closed = true;
      $('thread').querySelector(`[data-id="${id}"]`)?.replaceWith(bubble(asked));
      if (replyTo === id) answer(null);
    }
  }

  async function refresh() {
    try {
      // The cursor moves forward only. Notes still being transcribed are asked for on their own page, which keeps
      // only those notes (review 2026-12-07: a pending note held the cursor back, so after 500 newer rows the same
      // page came back forever).
      const data = await api(`thread?after=${lastId}`);
      if (data.lang && data.lang !== lang && STRINGS[data.lang]) { lang = data.lang; store.set('notes.lang', lang); applyLanguage(); }
      $('composer').hidden = false;
      if (store.get(KEY) !== 'access') store.set(KEY, 'access');
      show(data.messages);
      closeQuestions(data.closed);
      if (waiting.size) {
        const pending = await api(`thread?after=${Math.min(...waiting) - 1}`);
        show(pending.messages.filter(message => waiting.has(message.id)), false);
      }
      restoreDrafts();
    } catch { /* shown by api(), or a network blip: the next poll retries */ }
  }

  async function buildFor(game) {
    if (!game) return null;
    if (builds.has(game)) return builds.get(game);
    try {
      // The new /<slug>/ first; /proto/<slug>/ while games-static still serves the old shape.
      let response = await fetch(`/${game}/`, { cache: 'no-store' });
      if (!response.ok) response = await fetch(`/proto/${game}/`, { cache: 'no-store' });
      if (!response.ok) return null;
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer()));
      const id = [...hash.slice(0, 5)].map(b => b.toString(16).padStart(2, '0')).join('');
      builds.set(game, id);
      return id;
    } catch { return null; }
  }

  function pendingBubble(id, text) {
    const node = document.createElement('div');
    node.className = 'msg in';
    node.dataset.draft = id;
    node.append(text);
    const meta = document.createElement('small');
    meta.textContent = t.sending;
    node.append(meta);
    $('thread').querySelector('.empty')?.remove();
    $('thread').append(node);
    $('thread').scrollTop = $('thread').scrollHeight;
    return node;
  }

  async function deliver(id) {
    const draft = drafts.get(id);
    const node = draft.node;
    node.classList.remove('failed');
    node.querySelector('button')?.remove();
    node.querySelector('small:last-of-type').textContent = draft.blob ? t.working : t.sending;
    try {
      const build = await buildFor(draft.game);
      let data;
      if (draft.blob) {
        const query = new URLSearchParams({ client_id: id });
        if (draft.game) query.set('game', draft.game);
        if (build) query.set('build', build);
        if (draft.replyTo) query.set('reply_to', draft.replyTo);
        data = await api(`notes?${query}`, { method: 'POST', headers: { 'Content-Type': draft.blob.type.split(';')[0] }, body: draft.blob });
      } else {
        data = await api('notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: draft.text, game: draft.game, build, client_id: id, reply_to: draft.replyTo || undefined }) });
      }
      drafts.delete(id);
      forget(id);
      node.remove();
      notice('');
      show([data.message], false);
    } catch (error) {
      node.classList.add('failed');
      if (draft.blob && ['status 400', 'status 413'].includes(error.message)) {
        node.querySelector('small:last-of-type').textContent = t.badAudio;
        drafts.delete(id);
        return;
      }
      node.querySelector('small:last-of-type').textContent = t.notSent;
      // The sign-in notice reloads the page; keep a typed note so it is waiting in the box afterwards.
      // Every note that failed this way is kept, with its question, game and client id, and sent again once the page
      // loads signed in (review 2026-12-07: each failure overwrote the last, and an answer lost its question). The
      // client id makes a resend of a note that did arrive return its receipt instead of a second copy.
      if (error.message === 'unauthorized' && draft.text) {
        try {
          const kept = JSON.parse(sessionStorage.getItem('notes.outbox') || '[]').filter(item => item.id !== id);
          kept.push({ id, text: draft.text, game: draft.game || '', replyTo: draft.replyTo || null });
          sessionStorage.setItem('notes.outbox', JSON.stringify(kept.slice(-20)));
        } catch { /* private mode */ }
      }
      if (error.message === 'unauthorized' || error.message === 'limit') return;
      const again = document.createElement('button');
      again.type = 'button';
      again.textContent = t.retry;
      again.addEventListener('click', () => deliver(id));
      node.append(again);
    }
  }

  function forget(id) {
    try {
      const kept = JSON.parse(sessionStorage.getItem('notes.outbox') || '[]');
      const left = kept.filter(item => item.id !== id);
      if (left.length !== kept.length) sessionStorage.setItem('notes.outbox', JSON.stringify(left));
    } catch { /* private mode */ }
  }

  // Notes that could not be sent because the sign-in had run out go out again after a signed-in load.
  function restoreDrafts() {
    let kept = [];
    try { kept = JSON.parse(sessionStorage.getItem('notes.outbox') || '[]'); } catch { return; }
    for (const item of Array.isArray(kept) ? kept : []) {
      if (!item || typeof item.id !== 'string' || typeof item.text !== 'string' || drafts.has(item.id)) continue;
      drafts.set(item.id, { text: item.text, game: item.game || '', replyTo: item.replyTo || null, node: pendingBubble(item.id, item.text) });
      deliver(item.id);
    }
  }

  function queue(draft) {
    const id = crypto.randomUUID();
    if (draft.replyTo === undefined && replyTo) { draft.replyTo = replyTo; answer(null); }
    drafts.set(id, { ...draft, game: draft.game ?? $('game').value, node: pendingBubble(id, draft.text || `🎤 ${t.voice}`) });
    deliver(id);
  }

  function endRecording() {
    clearInterval(ticker);
    $('recording').hidden = true;
    $('actions').hidden = false;
    $('text').disabled = false;
  }

  async function startRecording() {
    notice('');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { notice(t.noMic); return; }
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported(m));
    const chunks = [];
    let keep = true;
    try { recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined); } catch { stream.getTracks().forEach(track => track.stop()); notice(t.noMic); return; }
    recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
    recorder.addEventListener('stop', () => {
      stream.getTracks().forEach(track => track.stop());
      endRecording();
      const blob = new Blob(chunks, { type: (recorder.mimeType || type || 'audio/mp4').split(';')[0] });
      recorder = null;
      if (keep && blob.size > 200) queue({ blob });
    });
    recorder.cancel = () => { keep = false; recorder.stop(); };
    const started = Date.now();
    $('timer').textContent = '0:00';
    ticker = setInterval(() => {
      const elapsed = Date.now() - started;
      const seconds = Math.floor(elapsed / 1000);
      $('timer').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      // Leave room for the next timer tick and the encoder's final padded frame.
      if (elapsed >= MAX_SECONDS * 1000 - 500 && recorder?.state === 'recording') recorder.stop();
    }, 250);
    $('actions').hidden = true;
    $('recording').hidden = false;
    $('text').disabled = true;
    recorder.start(1000);
  }

  applyLanguage();
  try {
    // The single draft an older copy of this page kept.
    const kept = sessionStorage.getItem('notes.draft');
    if (kept) { $('text').value = kept; sessionStorage.removeItem('notes.draft'); }
  } catch { /* private mode */ }
  $('send').addEventListener('click', () => {
    const text = $('text').value.trim();
    if (!text) return;
    $('text').value = '';
    $('text').style.height = '';
    queue({ text });
  });
  // The tester never used voice notes (0 of 64 by 2026-11-24), so the page has no microphone button. An older cached
  // page may still have one; the recording code and the server side stay so it can come back.
  $('mic')?.addEventListener('click', startRecording);
  $('answering-clear').addEventListener('click', () => answer(null));
  $('stop').addEventListener('click', () => recorder?.stop());
  $('cancel').addEventListener('click', () => recorder?.cancel());
  if ($('mic') && (!navigator.mediaDevices || typeof MediaRecorder === 'undefined')) $('mic').hidden = true;
  // The box starts one line high and grows with the note.
  const grow = () => { $('text').style.height = 'auto'; $('text').style.height = `${Math.min($('text').scrollHeight + 2, 160)}px`; };
  $('text').addEventListener('input', grow);
  document.addEventListener('click', event => { if ($('games')?.open && !$('games').contains(event.target)) $('games').open = false; });
  loadGames().then(refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
