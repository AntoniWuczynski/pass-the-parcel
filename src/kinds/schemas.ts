import { CALENDAR_WORDS, calendarSchema } from './calendar/schema.js';
import { CLOCK_WORDS, clockSchema } from './clock/schema.js';
import { CRITIC_WORDS, criticSchema } from './critic/schema.js';
import { DOOR_WORDS, doorSchema } from './door/schema.js';
import { DREAMS_WORDS, dreamsSchema } from './dreams/schema.js';
import { GRAVES_WORDS, gravesSchema } from './graves/schema.js';
import { HEAP_WORDS, heapSchema } from './heap/schema.js';
import { MIDDLE_WORDS, middleSchema } from './middle/schema.js';
import { PLACES_WORDS, placesSchema } from './places/schema.js';
import { POSTERS_WORDS, postersSchema } from './posters/schema.js';
import { RIVAL_WORDS, rivalSchema } from './rival/schema.js';
import { STAGE_WORDS, stageSchema } from './stage/schema.js';
import { TEMPLE_WORDS, templeSchema } from './temple/schema.js';
import { THEATRE_WORDS, theatreSchema } from './theatre/schema.js';
import { TISSUE_WORDS, tissueSchema } from './tissue/schema.js';

/** Every kind of chapter there is. */
export const SCHEMAS = [
  calendarSchema, heapSchema, clockSchema, criticSchema, theatreSchema, postersSchema, gravesSchema, templeSchema, doorSchema, dreamsSchema, rivalSchema, tissueSchema, placesSchema, stageSchema, middleSchema,
] as const;

/** The words each of them says by itself. */
export const KIND_WORDS = {
  calendar: CALENDAR_WORDS,
  heap: HEAP_WORDS,
  clock: CLOCK_WORDS,
  critic: CRITIC_WORDS,
  theatre: THEATRE_WORDS,
  posters: POSTERS_WORDS,
  graves: GRAVES_WORDS,
  temple: TEMPLE_WORDS,
  door: DOOR_WORDS,
  dreams: DREAMS_WORDS,
  rival: RIVAL_WORDS,
  tissue: TISSUE_WORDS,
  places: PLACES_WORDS,
  stage: STAGE_WORDS,
  middle: MIDDLE_WORDS,
} as const;
