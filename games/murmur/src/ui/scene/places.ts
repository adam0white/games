import type { Kit, PlaceOut } from './kit.ts';
import { drawDepot } from './place-depot.ts';
import { drawFlat } from './place-flat.ts';
import { drawClinic, drawKitchen, drawLanding } from './place-halil-home.ts';
import { drawGate, drawGrave, drawStreet } from './place-halil-town.ts';
import { drawAylin, drawBowling, drawBus } from './place-out.ts';
import { drawCanteen, drawYard } from './place-work.ts';
import type { Resolved } from './render.ts';
import type { Place } from './types.ts';

export const PLACE_DRAW: Record<Place, (k: Kit, s: Resolved) => PlaceOut> = {
  bed: drawFlat,
  home: drawFlat,
  phone: drawFlat,
  depot: drawDepot,
  canteen: drawCanteen,
  yard: drawYard,
  bus: drawBus,
  aylin: drawAylin,
  bowling: drawBowling,
  'hl-kitchen': drawKitchen,
  'hl-landing': drawLanding,
  'hl-street': drawStreet,
  'hl-gate': drawGate,
  'hl-clinic': drawClinic,
  'hl-grave': drawGrave,
};
