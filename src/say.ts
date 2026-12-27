import { KIND_WORDS } from './kinds/schemas.js';

/** Every word the page says by itself, in English. A parcel in another language brings its own. {like this} is filled in later. */
const CORE = {
  title: '{name}’s {year}',
  next: 'Next',
  back: 'Back',
  close: 'Close',
  sound: 'Sound',
  tools: 'Tools',
  turn: 'Turn the page',
  floor: 'The floor: pick up any layer',
  smallPrint: 'Small print',
  how: 'How do I know?',
  paper: 'The paper',
  share: 'Read it once as a stranger, then show it to one.',
  shareButton: 'Share',
  counted: 'counted',
  estimated: 'estimated',
  told: 'you told me',
  opinion: 'my opinion',
  start: 'Start the music',
  silence: 'Start in silence',
  pile: 'Back to the pile',
  to: 'To',
  from: 'From',
  contents: 'Contents',
  weight: 'Weight',
  rules: 'The music plays. When it stops, tear off a layer. You are the only one playing, so you win every round.',
  tearFirst: 'The music has stopped. Pull down to tear.',
  tear: 'Pull down to tear',
  pick: 'Pick up a piece to open it again',
  goose: 'A goose',
  honk: 'Honk.',
  /** What evidence.py counts, as it stands in "3 of 412 chats". */
  chats: 'chats',
  messages: 'messages',
  plain: 'This was going to be a parcel, but your browser can’t draw it, so here is everything that was inside. It is much better in a browser with WebGL turned on.',
} as const;

export const WORDS = { page: CORE, ...KIND_WORDS } as const;
export const ENGLISH = {
  ...CORE,
  ...KIND_WORDS.calendar, ...KIND_WORDS.heap, ...KIND_WORDS.clock, ...KIND_WORDS.critic,
  ...KIND_WORDS.theatre, ...KIND_WORDS.posters, ...KIND_WORDS.graves, ...KIND_WORDS.temple,
  ...KIND_WORDS.door, ...KIND_WORDS.dreams, ...KIND_WORDS.rival, ...KIND_WORDS.tissue,
  ...KIND_WORDS.places, ...KIND_WORDS.stage, ...KIND_WORDS.middle,
} as const;
export type Phrase = keyof typeof ENGLISH;
export const PHRASES = Object.keys(ENGLISH) as [Phrase, ...Phrase[]];
export type Say = Readonly<Record<Phrase, string>>;

export const fill = (text: string, values: Readonly<Record<string, string | number>>): string => text.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));
