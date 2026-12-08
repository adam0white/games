import { archiveNotice } from '/kit/save-export.js';
import { SPEC } from './spec.js';
archiveNotice({ ...SPEC, closed: Date.now() >= Date.parse(`${SPEC.closes}T00:00:00Z`) }, document.querySelector('main'));
