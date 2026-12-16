import { supportButton } from '../kit/income.js';

if (supportButton(document.getElementById('support-slot'), { game: 'about', profile: true })) document.getElementById('support').hidden = false;
