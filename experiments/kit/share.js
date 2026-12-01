// Share a picture the game made: the phone's share sheet with the image file where the browser can
// share files, else a download of the same picture. Moved here from Night Sand (then lab/night-sand, now small/night-sand) when
// Saltplate needed the same thing.
//   import { shareImage } from '../kit/share.js';
//   const how = await shareImage(canvas, { name: 'my-garden.png', text: 'My garden, 87%' });
//   how is 'shared', 'saved' (downloaded), 'cancelled' (the player closed the sheet) or 'failed'.
// source is a canvas or a Blob. It never throws.
import { cardWords } from './daycard.js';
export function canvasBlob(canvas, type = 'image/png') {
  return new Promise(resolve => {
    try { canvas.toBlob(resolve, type); } catch { resolve(null); }
  });
}

export async function shareImage(source, { name = 'picture.png', text = '' } = {}) {
  try {
    const blob = source instanceof Blob ? source : await canvasBlob(source);
    if (!blob) return 'failed';
    const file = new File([blob], name, { type: blob.type || 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return 'shared';
      }
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
    // No file sharing here (most desktop browsers): save the picture instead.
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    return 'saved';
  } catch {
    return 'failed';
  }
}

// Share a line of text (a daily's card from daycard.js): the phone's share sheet with the text alone, link inside it,
// else the clipboard. 'shared', 'copied', 'cancelled' (the player closed the sheet) or 'failed'. It never throws.
// No `url` goes to the sheet: some apps then drop the text, and the card already ends with its link.
export async function shareText(text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return 'shared'; }
  } catch (error) {
    if (error?.name === 'AbortError') return 'cancelled';
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'failed'; }
}

// The "Share today" button on a daily's end card. The game keeps the button in its own markup, styled like its other
// buttons; this gives it its words and its tap. Nothing is shared until the player taps, and nothing goes to a server.
//   import { dayShare } from '../kit/share.js';
//   const day = dayShare($('shareDay'), () => dayCard({ ... }), { lang });
//   day.show(isDaily)   on every end card: shows or hides the button and writes its words in the language in use
// make() runs inside the tap, before any wait, so the phone still counts the tap as the player's own for the share sheet.
// done(how) is optional. The dailies leave it out: a lab event after a run ends is sent at once (lab.js), and the button
// makes no network call.
// The button says "Copied" (or "Could not share") for two seconds, then its own words again; data-shared keeps the answer.
export function dayShare(button, make, { lang = () => 'en', done = () => {} } = {}) {
  let timer = 0;
  const label = () => { button.textContent = cardWords(lang()).share; };
  button.addEventListener('click', async () => {
    const text = make();
    if (!text) return;
    const how = await shareText(text);
    button.dataset.shared = how;
    if (how === 'copied' || how === 'failed') {
      button.textContent = cardWords(lang())[how];
      clearTimeout(timer); timer = setTimeout(label, 2000);
    }
    try { done(how); } catch { /* a recorder must never break the button */ }
  });
  // show() sets display too, because a game's own `button { display: ... }` rule beats the hidden attribute.
  return { show(on) { button.hidden = !on; button.style.display = on ? '' : 'none'; clearTimeout(timer); label(); delete button.dataset.shared; } };
}
