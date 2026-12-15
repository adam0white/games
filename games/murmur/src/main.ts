import './ui/style.css';
import './ui/scene/scene.css';
import './ui/title.css';
import { firstTitle } from '../../../shared/first-title.ts';

void firstTitle({
  root: '#app',
  start: '#new',
  resume: '#cont',
  kept: /^murmur/,
  elsewhere: new URLSearchParams(location.search).has('with'),
  load: async () => {
    const { start, tester } = await import('./ui/app.ts');
    // For automated playtesters, on every build: read the state, speak, turn the page, skip ahead.
    (window as unknown as { __murmur: typeof tester }).__murmur = tester;
    await start();
  },
});
