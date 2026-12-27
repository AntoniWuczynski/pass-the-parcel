import type { Content, Header } from './content.js';
import { Memory } from './memory.js';
import { ENGLISH, type Say, fill } from './say.js';
import type { Proof } from './types.js';

/** What every chapter may know about the parcel it is in. */
export interface Env extends Omit<Header, 'language' | 'title' | 'ui'> {
  readonly title: string;
  readonly language: string;
  readonly say: Say;
  readonly memory: Memory;
  /** What the layers are called, in order. */
  readonly names: readonly string[];
  /** The kinds of proof this parcel uses anywhere. */
  readonly proofs: ReadonlySet<Proof>;
  /** A date in the reader's language: "4 January", or whatever parts are asked for. */
  readonly when: (day: string, how?: Intl.DateTimeFormatOptions) => string;
  readonly number: (n: number) => string;
}

/** Midnight in no particular place, so that a day never slips. */
export const dateOf = (day: string): Date => new Date(`${day}T00:00:00Z`);
export const DAY = 864e5;
/** Whole days from one date to another. */
export const between = (from: string, to: string): number => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / DAY);

export const environment = (content: Content): Env => {
  const { layers, language = 'en-GB', title, ui, counts, ...rest } = content;
  const say = { ...ENGLISH, ...ui };
  const name = (title ?? fill(say.title, { name: content.name, year: content.year })).replace(/\*/g, '');
  const numbers = new Intl.NumberFormat(language);
  return {
    ...rest,
    counts: counts && { ...counts, unit: counts.unit === 'chats' || counts.unit === 'messages' ? say[counts.unit] : counts.unit },
    title: name,
    language,
    say,
    memory: new Memory(`parcel-${name.toLowerCase().replace(/\s+/g, '-')}`),
    names: layers.map((l) => l.name),
    proofs: new Set(layers.flatMap((l) => l.pages.flatMap((p) => p.proof ?? []))),
    when: (day, how = { day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat(language, { ...how, timeZone: 'UTC' }).format(dateOf(day)),
    number: (n) => numbers.format(n),
  };
};
