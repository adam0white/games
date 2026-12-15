import { archiveNotice } from '/kit/save-export.js';
import { SPEC } from './spec.js';
archiveNotice({ ...SPEC, closed: true }, document.querySelector('main'));
