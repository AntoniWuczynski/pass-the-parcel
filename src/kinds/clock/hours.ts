import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type RGB, mix3, smooth } from '../../math.js';
import { fill } from '../../say.js';

/** What a time of day looks like. A time is a number of minutes since midnight, a day has 1440 of them. */

export const DAY = 1440;

export const minutes = (time: string): number => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
};

/** From one time forward to another, over midnight if need be. */
export const until = (from: number, to: number): number => (to - from + DAY) % DAY;

/** Hours that run on past midnight, so that a night is in one piece. Noon is 12 and eleven in the morning is 35. */
const onwards = (m: number): number => (m < DAY / 2 ? m / 60 + 24 : m / 60);

/** 0 for daylight, 1 for the middle of the night. */
export const dark = (m: number): number => Math.min(smooth(onwards(m), 20, 23), 1 - smooth(onwards(m), 28.5, 31));

/** 0 for wide awake, 1 for the hours at which everybody ought to be asleep. */
export const sleepy = (m: number): number => Math.min(smooth(onwards(m), 21.5, 25), 1 - smooth(onwards(m), 28, 30.5));

const { night, petrol, lilac, pink, tissue, sky, marigold, cornflower } = INK;

/** The colour of the sky, one for every hour from midnight. */
const SKIES: readonly RGB[] = [
  night, night, night, night, mix3(night, petrol, 0.6), mix3(petrol, lilac, 0.5), mix3(lilac, pink, 0.5), pink, tissue,
  sky, sky, sky, sky, sky, sky, sky, sky, tissue, pink, mix3(pink, marigold, 0.34), mix3(pink, lilac, 0.6), mix3(lilac, cornflower, 0.4), cornflower, mix3(cornflower, night, 0.6),
];
export const skyOf = (m: number): RGB => SKIES[Math.floor(m / 60) % 24] ?? sky;

/** Writes times the way the language does, always on a clock of 24 hours: "21:40", "21.40", "٢١:٤٠". */
export const teller = ({ language }: Env): ((m: number) => string) => {
  const format = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
  return (m) => {
    const parts = format.formatToParts(new Date(m * 60_000));
    // Some languages put a word for "o'clock" behind it, and there is no room for that.
    return parts.slice(0, parts.findLastIndex((p) => p.type === 'minute') + 1).map((p) => p.value).join('');
  };
};

/** What was counted in each hour of the day, in words. */
export const hourly = (env: Env): readonly string[] => {
  const { counts, number, say } = env;
  const tell = teller(env);
  const hours = counts?.hours ?? [];
  const total = number(hours.reduce((a, b) => a + b, 0));
  return hours.map((n, h) => fill(n ? say.clockHour : say.clockQuiet, { from: tell(h * 60), to: tell(((h + 1) % 24) * 60), n: number(n), total, unit: counts?.unit ?? '' }));
};

/** In the order of the clock. The row begins after the longest gap, so that one evening is never cut in two at midnight. */
export const inOrder = <T extends { readonly at: number }>(all: readonly T[]): readonly T[] => {
  const sorted = [...all].sort((a, b) => a.at - b.at);
  const gaps = sorted.map((one, i) => until((sorted[i - 1] ?? sorted.at(-1) ?? one).at, one.at));
  const start = gaps.indexOf(Math.max(...gaps));
  return [...sorted.slice(start), ...sorted.slice(0, start)];
};
