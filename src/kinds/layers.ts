import type { Chapter } from '../content.js';
import type { Env } from '../env.js';
import type { Layer } from '../types.js';
import { calendar } from './calendar/index.js';
import { clock } from './clock/index.js';
import { critic } from './critic/index.js';
import { door } from './door/index.js';
import { dreams } from './dreams/index.js';
import { graves } from './graves/index.js';
import { heap } from './heap/index.js';
import { middle } from './middle/index.js';
import { places } from './places/index.js';
import { posters } from './posters/index.js';
import { rival } from './rival/index.js';
import { stage } from './stage/index.js';
import { temple } from './temple/index.js';
import { theatre } from './theatre/index.js';
import { tissue } from './tissue/index.js';

/** Puts a chapter on its stage. */
export const open = (data: Chapter, env: Env): Omit<Layer, 'id'> => {
  switch (data.kind) {
    case 'calendar': return calendar(data, env);
    case 'heap': return heap(data, env);
    case 'clock': return clock(data, env);
    case 'critic': return critic(data, env);
    case 'theatre': return theatre(data, env);
    case 'posters': return posters(data, env);
    case 'graves': return graves(data, env);
    case 'temple': return temple(data, env);
    case 'door': return door(data, env);
    case 'dreams': return dreams(data, env);
    case 'rival': return rival(data, env);
    case 'tissue': return tissue(data, env);
    case 'places': return places(data, env);
    case 'stage': return stage(data, env);
    case 'middle': return middle(data, env);
  }
};
