import { PERSONA_ORIGINS } from '../../../../packages/lab-client/src/persona.ts';

export const identityParentAllowed = (origin: string): boolean => PERSONA_ORIGINS.has(origin);
