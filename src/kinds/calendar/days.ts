import type { Chapter } from '../../content.js';
import { DAY, type Env, between, dateOf } from '../../env.js';
import { views } from '../../layer.js';
import { clamp } from '../../math.js';

export type Calendar = Extract<Chapter, { readonly kind: 'calendar' }>;

export interface Leaf {
  readonly number: string;
  readonly month: string;
  readonly week: string;
  /** Printed in red, as calendars do with days off. */
  readonly red: boolean;
  /** Written under the weekday. */
  readonly note: string;
  /** How much of its year is still to come, from 1 down to 0. */
  readonly left: number;
}

export interface Mark {
  readonly d: number;
  readonly label: string;
}

interface Weeks {
  getWeekInfo(): { readonly weekend: readonly number[] };
}
/** Newer than the types that come with the compiler, and than some browsers. */
const knowsWeeks = (locale: Intl.Locale): locale is Intl.Locale & Weeks => 'getWeekInfo' in locale;
/** Days off where the language is at home. Sunday is 0. */
const weekend = (language: string): ReadonlySet<number> => {
  const locale = new Intl.Locale(language);
  return new Set(knowsWeeks(locale) ? locale.getWeekInfo().weekend.map((d) => d % 7) : [0]);
};

/** The days this calendar has leaves for, numbered from the first. */
export class Days {
  readonly first: string;
  /** Where it hangs when the chapter opens. */
  readonly start: number;
  /** The day the parcel was made. */
  readonly last: number;
  readonly marks: readonly Mark[];
  /** The first day that was counted. */
  readonly from: number;
  readonly counts: readonly number[];
  readonly total: number;
  readonly most: number;
  private readonly leaves = new Map<number, Leaf>();
  private readonly notes: ReadonlyMap<number, string>;
  private readonly off: ReadonlySet<number>;

  constructor(data: Calendar, private readonly env: Env) {
    const { page } = views(data.pages);
    const { counts } = env;
    const day = page('day');
    const opening = day?.date ?? counts?.from ?? `${env.year}-01-01`;
    // Dates compare as text. A flag for a day that has not come yet would be a promise.
    const marks = (page('pass')?.marks ?? []).filter((m) => m.date <= env.date);
    this.first = [opening, env.date, ...marks.map((m) => m.date)].reduce((a, b) => (b < a ? b : a));
    this.start = between(this.first, opening);
    this.last = Math.max(this.start, between(this.first, env.date));
    this.marks = marks.map(({ date, label }) => ({ d: between(this.first, date), label })).sort((a, b) => a.d - b.d);
    this.from = counts ? between(this.first, counts.from) : 0;
    this.counts = counts?.days ?? [];
    this.total = this.counts.reduce((a, b) => a + b, 0);
    this.most = Math.max(1, ...this.counts);
    this.notes = new Map([...this.marks.map((m) => [m.d, m.label] as const), ...(day?.note ? [[this.start, day.note] as const] : [])]);
    this.off = weekend(env.language);
  }

  date(d: number): string {
    return new Date(dateOf(this.first).getTime() + d * DAY).toISOString().slice(0, 10);
  }

  isOff(d: number): boolean {
    return this.off.has(dateOf(this.date(d)).getUTCDay());
  }

  leaf(d: number): Leaf {
    let leaf = this.leaves.get(d);
    if (!leaf) {
      const { env } = this;
      const date = this.date(d);
      const year = date.slice(0, 4);
      leaf = {
        // Some languages say "4th day", and there is no room for that.
        number: env.when(date, { day: 'numeric' }).replace(/[^\p{N}]/gu, ''),
        month: env.when(date, { month: 'long', ...(Number(year) === env.year ? {} : { year: 'numeric' }) }),
        week: env.when(date, { weekday: 'long' }),
        red: this.isOff(d),
        note: this.notes.get(d) ?? '',
        left: clamp(between(date, `${year}-12-31`) / 365),
      };
      this.leaves.set(d, leaf);
    }
    return leaf;
  }
}
