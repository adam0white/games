import './ui/style.css';
import './ui/layout.css';
import './ui/board-layout.css';
import './ui/pages-layout.css';
import './ui/service-layout.css';
import { firstTitle } from '../../../shared/first-title.ts';

void firstTitle({
  root: '#app',
  start: '#new',
  resume: '#cont',
  kept: /^pass/,
  load: async () => {
    const { _debug, start } = await import('./ui/app.ts');
    if (import.meta.env.DEV) (window as unknown as { __pass: typeof _debug }).__pass = _debug;
    await start();
  },
});
