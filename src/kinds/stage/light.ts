import { INK, type InkName } from '../../ink.js';
import { type RGB, mix3 } from '../../math.js';

export type Light = 'day' | 'evening' | 'night';
export const LIGHTS = ['day', 'evening', 'night'] as const;

/** How much there is of each light. They add up to 1, and while the light changes there are two of them. */
export type Mood = Readonly<Record<Light, number>>;

/** What scenery is told about the moment. */
export interface Air {
  readonly wide: number;
  /** On twos, like everything that moves. */
  readonly t: number;
  /** Where somebody is looking from, -1 to 1. What is further back moves less. */
  readonly lean: number;
  readonly mood: Mood;
  /** 0 to 1 while something is going on that somebody has found, and 0 otherwise. */
  readonly trick: number;
  /** The colour of a piece of scenery in this light. */
  readonly tone: (ink: InkName, darker?: number) => RGB;
  /** One colour for each light. */
  readonly by: (day: RGB, evening: RGB, night: RGB) => RGB;
}

const EVENING: RGB = [1, 0.8, 0.74];
const NIGHT: RGB = [0.4, 0.46, 0.74];

const under = (c: RGB, { day, evening, night }: Mood): RGB => [
  c[0] * (day + evening * EVENING[0] + night * NIGHT[0]),
  c[1] * (day + evening * EVENING[1] + night * NIGHT[1]),
  c[2] * (day + evening * EVENING[2] + night * NIGHT[2]),
];

export const air = (wide: number, t: number, lean: number, mood: Mood, trick: number): Air => {
  const known = new Map<string, RGB>();
  return {
    wide, t, lean, mood, trick,
    tone: (ink, darker = 0) => {
      const key = `${ink}${darker}`;
      const now = known.get(key) ?? under(darker ? mix3(INK[ink], INK.night, darker) : INK[ink], mood);
      known.set(key, now);
      return now;
    },
    by: (a, b, c) => mix3(mix3(a, b, mood.evening / Math.max(0.001, mood.day + mood.evening)), c, mood.night),
  };
};
