import './ui/style.css';
import { firstTitle } from '../../../shared/first-title.ts';
import { startAtAddress } from './ui/file-route.ts';

startAtAddress(
  location.href,
  (destination) => location.replace(destination),
  () =>
    void firstTitle({
      root: '#app',
      start: '.page-title [data-a=new]',
      resume: '.page-title [data-a=continue]',
      other: '.page',
      kept: /^(games-)?rope/,
      load: () => import('./boot.ts'),
    }),
);
