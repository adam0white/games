// Full-page cards (menu, shop, paused). Each is an element with an id; the one showing has class "on".
//   const show = screens(['menu', 'shop', 'paused'], name => { per-game work after a switch });
//   show('shop'); show('play')   a name not in the list hides every card
import { cardKeys, mainButton } from './keys.js';

export function screens(ids, after = null) {
  let current, timer;
  const quiet = 700;
  const main = () => {
    if (!current) return null;
    const modal = document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])');
    if (modal && !modal.contains(current) && modal.getClientRects().length) return null;
    return mainButton(current);
  };
  const keys = cardKeys(main, { quiet });
  return name => {
    const card = ids.includes(name) ? document.getElementById(name) : null;
    for (const id of ids) document.getElementById(id).classList.toggle('on', id === name);
    if (current !== card) {
      clearTimeout(timer);
      // The first menu has no preceding play to guard against. Enter on Play works immediately.
      if (card && (current !== undefined || !['menu', 'start'].includes(name))) keys.shown();
      current = card;
      // Let the game finish drawing, including any focus it restores to the opener.
      if (card) queueMicrotask(() => {
        if (current !== card) return;
        const active = document.activeElement;
        const focus = () => main()?.focus({ preventScroll: true });
        if (!card.contains(active)) focus();
        else if (active.matches('h1, h2, h3')) {
          // Give a result heading its announcement first. Never take focus back from a player.
          timer = setTimeout(() => { if (document.activeElement === active) focus(); }, quiet);
        }
      });
    }
    after?.(name);
  };
}
