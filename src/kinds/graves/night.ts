import { INK } from '../../ink.js';
import { mix3 } from '../../math.js';

/** The colours of the night, shared by everything that stands in it. */
export const NIGHT = {
  far: mix3(INK.night, INK.cornflower, 0.2),
  hills: mix3(INK.night, INK.petrol, 0.55),
  brow: mix3(INK.aubergine, INK.beetroot, 0.12),
  bark: mix3(INK.snow, INK.night, 0.3),
  twig: mix3(INK.aubergine, INK.lilac, 0.12),
  moon: mix3(INK.lilac, INK.snow, 0.3),
} as const;
