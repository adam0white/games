import { words } from '../kit/i18n.js';
import { langLabel } from '../kit/lang.js';

const text = {
  en: {
    unavailable: 'This game needs 3D graphics. They are turned off or unavailable in this browser.',
    failed: 'This game needs 3D graphics, but the browser could not start them.',
    fix: 'Turn on hardware acceleration in your browser settings, or try another browser.',
    lost: 'The browser lost the 3D graphics. Any progress already saved is still there.',
    wait: 'Wait for the picture to come back, or reopen the game from the games list.',
    restored: 'The 3D graphics are back.', resume: 'Continue', games: 'Back to games',
  },
  tr: {
    unavailable: 'Bu oyun 3B grafik gerektiriyor. Bu tarayıcıda 3B grafikler kapalı ya da kullanılamıyor.',
    failed: 'Bu oyun 3B grafik gerektiriyor, ancak tarayıcı grafikleri başlatamadı.',
    fix: 'Tarayıcı ayarlarından donanım hızlandırmayı aç veya başka bir tarayıcı dene.',
    lost: 'Tarayıcı 3B grafikleri kaybetti. Daha önce kaydedilen ilerlemen duruyor.',
    wait: 'Görüntünün geri gelmesini bekle veya oyun listesinden oyunu yeniden aç.',
    restored: '3B grafikler geri geldi.', resume: 'Devam et', games: 'Oyun listesine dön',
  },
};

export function openGraphics(dialog, create, { pause, restore, error, languageChanged }) {
  const [heading, detail, games, resume, language] = ['h1', 'p', 'a', '[data-resume]', '[data-lang]'].map(s => dialog.querySelector(s));
  let copy, reason;
  function paint() {
    dialog.lang = copy.lang();
    heading.textContent = copy.t(reason);
    detail.textContent = reason === 'restored' ? '' : copy.t(reason === 'lost' ? 'wait' : 'fix');
    games.textContent = copy.t('games');
    resume.textContent = copy.t('resume');
    resume.hidden = reason !== 'restored';
    langLabel(language, copy.lang(), { globe: false });
  }
  const blocked = () => dialog.hasAttribute('open');
  function show(why) {
    if (!copy) {
      const pageLang = document.documentElement.lang;
      copy = words(text);
      document.documentElement.lang = pageLang;
    }
    reason = why;
    paint();
    if (!blocked()) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    (why === 'restored' ? resume : heading).focus();
  }
  dialog.addEventListener('cancel', e => e.preventDefault());
  resume.addEventListener('click', () => {
    if (reason !== 'restored') return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  });
  language.addEventListener('click', () => {
    const pageLang = document.documentElement.lang;
    copy.setLang(copy.lang() === 'en' ? 'tr' : 'en');
    document.documentElement.lang = pageLang;
    languageChanged?.(copy.lang());
    paint();
  });

  let renderer = null;
  try {
    renderer = create({
      lost: () => { pause(); show('lost'); },
      restored: () => { restore(); show('restored'); },
      failed: e => { error(e); show('failed'); },
    });
    if (!renderer) show(typeof WebGL2RenderingContext === 'undefined' ? 'unavailable' : 'failed');
  } catch (e) {
    error(e);
    show('failed');
  }
  return { renderer, blocked };
}
