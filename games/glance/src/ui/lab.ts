
import { createLab } from '@adam0white/lab-client';
import { fileEntry } from '../entry.ts';
import { fileLab } from './file-lab.ts';
import { labPace } from './pace.ts';

// Resolve file and invalid routes before any SDK initialization.
export const entryMode = fileEntry(location.search, location.pathname);

export const lab = entryMode === 'native' ? createLab({ game: 'glance' }) : fileLab('glance');

/** A slowed run says so straight after the client's own start event, which has no room for it. */
if (labPace !== 1) lab.milestone(`labPace ${labPace}`);
