import '../shared/theme.css';
import '@adam0white/lab-kit/stage.css';
import '../shared/lab-notice.css';
import './ui/watch.css';
import { firstTitle } from '../../../../shared/first-title.ts';
import worker from './worker.ts?worker&url';

void firstTitle({
  root: '#root',
  start: '.phase-goal .w-primary',
  resume: '.phase-goal .w-primary + small',
  other: '.watch:not(.watch-loading), .cast-start-gate',
  kept: /^(night-)?watch/,
  load: () => {
    // The village on the title comes from the worker, so it is asked for together with the page.
    fetch(worker).catch(() => {});
    return import('./boot.tsx');
  },
});
