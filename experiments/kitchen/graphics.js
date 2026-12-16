import { langLabel } from '../kit/lang.js';

export function openGraphics(canvas, createRenderer, { words, pause, verify, retext }) {
  const dialog = document.getElementById('nogl');
  const [heading, detail, games, resume, language] = ['h1', 'p', 'a', '[data-resume]', '[data-lang]'].map(s => dialog.querySelector(s));
  const { t, lang, setLang } = words;
  let reason;
  const blocked = () => dialog.hasAttribute('open');
  function paint() {
    heading.textContent = t(reason);
    detail.textContent = reason === 'graphicsRestored' ? '' : t(reason === 'graphicsLost' ? 'graphicsWait' : 'graphicsFix');
    games.textContent = t('graphicsGames');
    resume.textContent = t('graphicsResume');
    resume.hidden = reason !== 'graphicsRestored';
    langLabel(language, lang(), { globe: false });
  }
  function show(why) {
    reason = why;
    paint();
    if (!blocked()) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    (why === 'graphicsRestored' ? resume : heading).focus();
  }
  dialog.addEventListener('cancel', e => e.preventDefault());
  resume.addEventListener('click', () => {
    if (reason === 'graphicsRestored') {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  });
  language.addEventListener('click', () => { setLang(lang() === 'en' ? 'tr' : 'en'); retext(); paint(); });

  let renderer = null;
  try {
    renderer = createRenderer(canvas);
    if (!renderer) show(typeof WebGL2RenderingContext === 'undefined' ? 'graphicsUnavailable' : 'graphicsFailed');
  } catch (error) {
    console.error(error);
    show('graphicsFailed');
  }
  if (renderer) {
    // The renderer registers its handlers first. Its resources are restored before we try to draw again.
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      pause();
      show('graphicsLost');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      try {
        verify();
        show('graphicsRestored');
      } catch (error) {
        console.error(error);
        show('graphicsFailed');
      }
    });
  }
  return { renderer, blocked };
}

export function reserveRecordingNotice(menu, notice) {
  if (!notice) return;
  const measure = () => {
    const height = notice.getBoundingClientRect().height;
    if (height) menu.style.setProperty('--notice-space', `calc(${Math.ceil(height)}px + 16px + env(safe-area-inset-bottom))`);
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(notice);
  measure();
}
