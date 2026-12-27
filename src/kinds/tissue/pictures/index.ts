import type { Thing } from '../../../things/things.js';
import type { Drawn } from '../cuts.js';
import type { PICTURES } from '../schema.js';
import { hammock } from './hammock.js';
import { home } from './home.js';
import { outside } from './outside.js';
import { road } from './road.js';
import { table } from './table.js';
import { drawnThing } from './thing.js';

type Name = (typeof PICTURES)[number];

const DRAWN: Readonly<Record<Name, Drawn>> = { table, outside, home, road, hammock };
const isName = (picture: Name | Thing): picture is Name => typeof picture === 'string' && picture in DRAWN;

export const drawn = (picture: Name | Thing, sheets: number): Drawn => (isName(picture) ? DRAWN[picture] : drawnThing(picture, sheets));
