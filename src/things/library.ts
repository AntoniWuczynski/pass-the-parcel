import { ANIMALS } from './animals.js';
import { CELEBRATIONS } from './celebrations.js';
import { CLOTHES } from './clothes.js';
import { FAMILY } from './family.js';
import { FOOD } from './food.js';
import { GAMES } from './games.js';
import { GARDEN } from './garden.js';
import { HEALTH } from './health.js';
import { HOME } from './home.js';
import { IDEAS } from './ideas.js';
import { KITCHEN } from './kitchen.js';
import { MUSIC } from './music.js';
import { PEOPLE } from './people.js';
import { SCHOOL } from './school.js';
import { SPORT } from './sport.js';
import { STORIES } from './stories.js';
import { TECHNOLOGY } from './technology.js';
import { TOOLS } from './tools.js';
import { TRAVEL } from './travel.js';
import { WEATHER } from './weather.js';
import { WORK } from './work.js';

export type { Drawing, Part } from './drawing.js';

/** The library by subject. A thing is only ever on one of the shelves. */
export const SUBJECTS = {
  food: FOOD,
  kitchen: KITCHEN,
  home: HOME,
  tools: TOOLS,
  work: WORK,
  school: SCHOOL,
  health: HEALTH,
  family: FAMILY,
  people: PEOPLE,
  clothes: CLOTHES,
  sport: SPORT,
  music: MUSIC,
  games: GAMES,
  garden: GARDEN,
  animals: ANIMALS,
  weather: WEATHER,
  travel: TRAVEL,
  celebrations: CELEBRATIONS,
  technology: TECHNOLOGY,
  stories: STORIES,
  ideas: IDEAS,
} as const;

export const LIBRARY = {
  ...FOOD,
  ...KITCHEN,
  ...HOME,
  ...TOOLS,
  ...WORK,
  ...SCHOOL,
  ...HEALTH,
  ...FAMILY,
  ...PEOPLE,
  ...CLOTHES,
  ...SPORT,
  ...MUSIC,
  ...GAMES,
  ...GARDEN,
  ...ANIMALS,
  ...WEATHER,
  ...TRAVEL,
  ...CELEBRATIONS,
  ...TECHNOLOGY,
  ...STORIES,
  ...IDEAS,
} as const;

export type ThingName = keyof typeof LIBRARY;
export const THING_NAMES = Object.keys(LIBRARY) as [ThingName, ...ThingName[]];
