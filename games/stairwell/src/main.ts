import '@adam0white/lab-kit/stage.css';
import './ui/style.css';
import './ui/scene/scene.css';
import { firstTitle } from '../../../shared/first-title.ts';
import worker from './ui/native-owner.worker.ts?worker&url';

void firstTitle({
  root: '#app',
  start: '[data-a=new]',
  resume: '[data-a=continue]',
  kept: /^stairwell/,
  next: worker,
  load: async () => {
    const { _debug, start } = await import('./ui/app.ts');
    if (import.meta.env.DEV) (window as unknown as { __st: typeof _debug }).__st = _debug;
    await start();
  },
});
